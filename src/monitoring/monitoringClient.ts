import {
  linkWithPopup,
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import {
  db,
  founderAuth,
  googleProvider,
  handleFirestoreError,
  isFounderFirebaseConfigured,
  OperationType,
  participantAuth,
  testFirestoreConnection,
} from './firebaseClient';
import {
  canReuseParticipantUser,
  DEFAULT_LOCAL_CONSENT,
  generateLocalAnonymousUuid,
  isValidLocalAnonymousUuid,
  shouldSyncParticipantConsentOnStartup,
  shouldTrackParticipantEvent,
  type LocalConsentRecord,
} from './sessionPolicy';
import {
  FEATURE_LABELS_ID,
  FeatureEventInput,
  FounderDashboardReport,
  MONITORING_FEATURES,
  MonitoringFeatureKey,
  PilotImpactInput,
} from './types';

export type { LocalConsentRecord };

// Strictly isolated from CUKUP financial localStorage (cukup_mode_isi_v2 / cukup_mode_demo_v2)
const MONITORING_CONSENT_STORAGE_KEY = 'cukup_monitoring_consent_v1';
const MONITORING_ANON_UUID_STORAGE_KEY = 'cukup_monitoring_anon_uuid_v1';

export function loadLocalAnonymousUuid(): string | null {
  try {
    const raw = localStorage.getItem(MONITORING_ANON_UUID_STORAGE_KEY);
    if (isValidLocalAnonymousUuid(raw)) {
      return raw.trim().toLowerCase();
    }
    const consentRaw = localStorage.getItem(MONITORING_CONSENT_STORAGE_KEY);
    if (consentRaw) {
      const parsed = JSON.parse(consentRaw);
      if (isValidLocalAnonymousUuid(parsed?.anonymousParticipantId)) {
        const normalized = parsed.anonymousParticipantId.trim().toLowerCase();
        localStorage.setItem(MONITORING_ANON_UUID_STORAGE_KEY, normalized);
        return normalized;
      }
    }
    return null;
  } catch {
    return null;
  }
}

export function getOrCreateLocalAnonymousUuid(): string {
  const existing = loadLocalAnonymousUuid();
  if (existing) return existing;
  const fresh = generateLocalAnonymousUuid();
  try {
    localStorage.setItem(MONITORING_ANON_UUID_STORAGE_KEY, fresh);
  } catch {
    // ignore storage quota errors without breaking CUKUP
  }
  return fresh;
}

export function clearLocalAnonymousUuid(): void {
  try {
    localStorage.removeItem(MONITORING_ANON_UUID_STORAGE_KEY);
  } catch {
    // ignore
  }
}

export function loadLocalConsent(): LocalConsentRecord {
  try {
    const raw = localStorage.getItem(MONITORING_CONSENT_STORAGE_KEY);
    if (!raw) return DEFAULT_LOCAL_CONSENT;
    const parsed = JSON.parse(raw);
    const { anonymousAuthBlockedReason: _legacyBlocked, ...cleanParsed } = parsed || {};
    return {
      ...DEFAULT_LOCAL_CONSENT,
      ...cleanParsed,
    };
  } catch {
    return DEFAULT_LOCAL_CONSENT;
  }
}

export function saveLocalConsent(next: LocalConsentRecord): void {
  try {
    localStorage.setItem(MONITORING_CONSENT_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // ignore storage quota errors without breaking CUKUP
  }
}

export function dismissConsentPromptLocally(): LocalConsentRecord {
  const curr = loadLocalConsent();
  const next: LocalConsentRecord = {
    ...curr,
    promptDismissed: true,
    updatedAt: new Date().toISOString(),
  };
  saveLocalConsent(next);
  return next;
}

// Throttle repeated identical feature "open" events so backend monitoring stays efficient
const recentFeatureTimestamps = new Map<string, number>();

// Serialize participant session initialization cleanly
let participantSessionInFlight: Promise<{
  uid: string | null;
  isAnonymous?: boolean;
  errorCode?: string;
}> | null = null;

async function resolveParticipantCredentials(createAnonIfAccepted = false): Promise<{
  uid: string | null;
  isAnonymous: boolean;
  headers: Record<string, string>;
}> {
  const consent = loadLocalConsent();

  if (consent.linkedPermanently === true && participantAuth) {
    await participantAuth.authStateReady();
    if (participantAuth.currentUser && canReuseParticipantUser(participantAuth.currentUser, consent)) {
      const idToken = await participantAuth.currentUser.getIdToken();
      return {
        uid: participantAuth.currentUser.uid,
        isAnonymous: false,
        headers: { Authorization: `Bearer ${idToken}` },
      };
    }
  }

  let anonUuid = loadLocalAnonymousUuid();
  if (!anonUuid && createAnonIfAccepted && consent.status === 'accepted') {
    anonUuid = getOrCreateLocalAnonymousUuid();
  }
  if (!anonUuid) {
    return { uid: null, isAnonymous: true, headers: {} };
  }

  return {
    uid: anonUuid,
    isAnonymous: true,
    headers: { 'X-CUKUP-Anonymous-Id': anonUuid },
  };
}

async function syncParticipantConsentToBackend(
  authHeaders: Record<string, string>,
  lang: 'id' | 'en'
): Promise<boolean> {
  try {
    const res = await fetch('/api/monitoring/consent', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...authHeaders,
      },
      body: JSON.stringify({
        consentAccepted: true,
        consentVersion: 'v1.0',
        appLanguage: lang,
      }),
    });
    return res.ok;
  } catch {
    return false;
  }
}

export async function initializeMonitoringStartup(): Promise<{
  firestoreConnected: boolean;
  collectionEnabled: boolean;
  securityReady: boolean;
}> {
  let firestoreConnected = false;
  let collectionEnabled = true;
  let securityReady = false;

  try {
    const conn = await testFirestoreConnection();
    firestoreConnected = conn.connected;
  } catch {
    firestoreConnected = false;
  }

  try {
    const res = await fetch('/api/monitoring/status');
    if (res.ok) {
      const data = await res.json();
      collectionEnabled = Boolean(data.collectionEnabled);
      securityReady = Boolean(data.securityReady);
    }
  } catch {
    // keep defaults non-blocking
  }

  // Resume or establish local anonymous UUID participant session if user already consented
  const consent = loadLocalConsent();
  if (consent.status === 'accepted') {
    try {
      const session = await ensureAnonymousParticipantSession();
      const latestConsent = loadLocalConsent();
      if (session.uid && shouldSyncParticipantConsentOnStartup(session.uid, latestConsent)) {
        const creds = await resolveParticipantCredentials(true);
        const lang =
          typeof navigator !== 'undefined' && navigator.language?.startsWith('en') ? 'en' : 'id';
        const synced = await syncParticipantConsentToBackend(creds.headers, lang);
        if (synced) {
          saveLocalConsent({
            ...latestConsent,
            anonymousParticipantId: session.isAnonymous ? session.uid : latestConsent.anonymousParticipantId,
            lastParticipantUid: session.uid,
          });
        }
      }
    } catch {
      // handled silently on startup without blocking CUKUP core app
    }
  }

  return { firestoreConnected, collectionEnabled, securityReady };
}

export async function ensureAnonymousParticipantSession(): Promise<{
  uid: string | null;
  isAnonymous?: boolean;
  errorCode?: string;
}> {
  if (participantSessionInFlight) {
    return participantSessionInFlight;
  }

  participantSessionInFlight = (async () => {
    try {
      const consent = loadLocalConsent();

      if (consent.linkedPermanently === true && participantAuth) {
        await participantAuth.authStateReady();
        if (
          participantAuth.currentUser &&
          canReuseParticipantUser(participantAuth.currentUser, consent)
        ) {
          return {
            uid: participantAuth.currentUser.uid,
            isAnonymous: false,
          };
        }
      }

      // Isolate away any leftover Firebase Auth user in [DEFAULT] (never touching founderAuth)
      if (participantAuth) {
        await participantAuth.authStateReady();
        if (participantAuth.currentUser && !consent.linkedPermanently) {
          await signOut(participantAuth).catch(() => undefined);
        }
      }

      const localUuid = getOrCreateLocalAnonymousUuid();
      return {
        uid: localUuid,
        isAnonymous: true,
      };
    } catch (err: any) {
      return { uid: null, errorCode: String(err?.code || 'LOCAL_UUID_ERROR') };
    }
  })();

  try {
    return await participantSessionInFlight;
  } finally {
    participantSessionInFlight = null;
  }
}

export async function acceptMonitoringConsent(
  lang: 'id' | 'en'
): Promise<{
  ok: boolean;
  uid: string | null;
  errorMessage?: string;
}> {
  const session = await ensureAnonymousParticipantSession();
  if (!session.uid) {
    return {
      ok: false,
      uid: null,
      errorMessage: 'Gagal membuat ID acak anonim di browser.',
    };
  }

  const uid = session.uid;
  const isAnonymous = session.isAnonymous ?? true;
  const nowIso = new Date().toISOString();

  // Save local consent decision & generated random UUID immediately (zero PII, zero financial data)
  saveLocalConsent({
    status: 'accepted',
    consentVersion: 'v1.0',
    updatedAt: nowIso,
    promptDismissed: true,
    anonymousParticipantId: isAnonymous ? uid : loadLocalAnonymousUuid() || undefined,
    linkedPermanently: !isAnonymous,
    lastParticipantUid: uid,
  });

  // Sync owner document to Firestore only when user has explicitly linked a Firebase Auth account
  if (!isAnonymous && participantAuth?.currentUser && db) {
    const docPath = `monitoring_participants/${uid}`;
    try {
      const ref = doc(db, 'monitoring_participants', uid);
      const snap = await getDoc(ref);
      if (!snap.exists()) {
        await setDoc(ref, {
          uid,
          consentAccepted: true,
          consentStatus: 'accepted',
          consentVersion: 'v1.0',
          accountType: 'linked_permanent',
          appLanguage: lang,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } else {
        await updateDoc(ref, {
          consentAccepted: true,
          consentStatus: 'accepted',
          appLanguage: lang,
          updatedAt: serverTimestamp(),
        });
      }
    } catch (error) {
      try {
        handleFirestoreError(error, OperationType.WRITE, docPath);
      } catch {
        // non-blocking for UI; backend sync still executes
      }
    }
  }

  // Sync to backend monitoring database using local anonymous UUID (or linked Firebase ID Token)
  const creds = await resolveParticipantCredentials(true);
  const synced = await syncParticipantConsentToBackend(creds.headers, lang);
  if (!synced) {
    return {
      ok: false,
      uid,
      errorMessage: 'Gagal menghubungi server monitoring saat menyimpan persetujuan.',
    };
  }

  return { ok: true, uid };
}

export function declineMonitoringConsent(): LocalConsentRecord {
  const curr = loadLocalConsent();
  const next: LocalConsentRecord = {
    ...curr,
    status: 'declined',
    consentVersion: 'v1.0',
    updatedAt: new Date().toISOString(),
    promptDismissed: true,
  };
  saveLocalConsent(next);
  return next;
}

export async function revokeAndDeleteMonitoringData(): Promise<{
  ok: boolean;
  deletedRemote: boolean;
}> {
  const nowIso = new Date().toISOString();
  let deletedRemote = false;

  const creds = await resolveParticipantCredentials(false);
  if (creds.uid) {
    try {
      const res = await fetch('/api/monitoring/consent', {
        method: 'DELETE',
        headers: creds.headers,
      });
      deletedRemote = res.ok;
    } catch {
      deletedRemote = false;
    }

    // Delete participant Firestore records only when authenticated via linked permanent Firebase Auth
    if (!creds.isAnonymous && participantAuth?.currentUser && db) {
      const uid = participantAuth.currentUser.uid;
      try {
        const eventsSnap = await getDocs(
          query(collection(db, `monitoring_participants/${uid}/events`), where('uid', '==', uid))
        );
        for (const d of eventsSnap.docs) {
          await deleteDoc(d.ref);
        }
        const surveysSnap = await getDocs(
          query(collection(db, 'pilot_impact_surveys'), where('uid', '==', uid))
        );
        for (const d of surveysSnap.docs) {
          await deleteDoc(d.ref);
        }
        await deleteDoc(doc(db, 'monitoring_participants', uid));
      } catch (err) {
        try {
          handleFirestoreError(err, OperationType.DELETE, `monitoring_participants/${uid}`);
        } catch {
          // ignore if participant doc never existed in Firestore
        }
      }
    }
  }

  clearLocalAnonymousUuid();
  saveLocalConsent({
    status: 'revoked',
    consentVersion: 'v1.0',
    updatedAt: nowIso,
    promptDismissed: true,
    anonymousParticipantId: undefined,
    linkedPermanently: false,
    lastParticipantUid: undefined,
  });

  return { ok: true, deletedRemote };
}

export async function trackFeatureUsage(input: FeatureEventInput): Promise<void> {
  const consent = loadLocalConsent();
  if (!shouldTrackParticipantEvent(consent.status, input.featureKey)) return;

  const dedupeKey = `${input.featureKey}:${input.actionType}:${input.subTab || ''}`;
  const now = Date.now();
  const lastAt = recentFeatureTimestamps.get(dedupeKey) || 0;
  if (now - lastAt < 15000 && input.actionType === 'open') {
    return;
  }
  recentFeatureTimestamps.set(dedupeKey, now);

  const payload: FeatureEventInput = {
    featureKey: input.featureKey,
    actionType: input.actionType.slice(0, 40),
    appMode: input.appMode === 'demo' ? 'demo' : 'isi',
    appLanguage: input.appLanguage === 'en' ? 'en' : 'id',
    ...(input.subTab ? { subTab: input.subTab.slice(0, 40) } : {}),
  };

  const creds = await resolveParticipantCredentials(true);
  if (!creds.uid) return;

  try {
    await fetch('/api/monitoring/events', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...creds.headers,
      },
      body: JSON.stringify(payload),
      keepalive: true,
    });
  } catch {
    // non-blocking
  }
}

export async function submitPilotImpactSurvey(
  input: PilotImpactInput
): Promise<{ ok: boolean; error?: string }> {
  const consent = loadLocalConsent();
  if (consent.status !== 'accepted') {
    return { ok: false, error: 'Persetujuan analytics diperlukan sebelum mengirim evaluasi.' };
  }

  const creds = await resolveParticipantCredentials(true);
  if (!creds.uid) {
    return { ok: false, error: 'Persetujuan analytics diperlukan sebelum mengirim evaluasi.' };
  }

  try {
    const res = await fetch('/api/monitoring/impact', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...creds.headers,
      },
      body: JSON.stringify(input),
    });
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      return { ok: false, error: data.error || 'Gagal menyimpan evaluasi pilot.' };
    }

    if (!creds.isAnonymous && participantAuth?.currentUser && db) {
      const uid = creds.uid;
      const surveyId = `${uid}_${input.checkpoint}`;
      try {
        await setDoc(doc(db, 'pilot_impact_surveys', surveyId), {
          surveyId,
          uid,
          checkpoint: input.checkpoint,
          financialConfidenceScore: input.financialConfidenceScore,
          stressLevelScore: input.stressLevelScore,
          perceivedHelpfulnessScore: input.perceivedHelpfulnessScore,
          status: 'submitted',
          createdAt: serverTimestamp(),
        });
      } catch (err) {
        try {
          handleFirestoreError(err, OperationType.CREATE, `pilot_impact_surveys/${surveyId}`);
        } catch {
          // ignore if duplicate checkpoint update is blocked by terminal-state lock
        }
      }
    }

    return { ok: true };
  } catch {
    return { ok: false, error: 'Gagal menghubungi layanan evaluasi.' };
  }
}

export async function recordSanitizedHealthSignal(
  category: 'app_error' | 'auth_failure' | 'storage_failure',
  code: string,
  component: string
): Promise<void> {
  const consent = loadLocalConsent();
  if (consent.status !== 'accepted') return;
  const creds = await resolveParticipantCredentials(false);
  if (!creds.uid) return;
  try {
    await fetch('/api/monitoring/health-signal', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...creds.headers,
      },
      body: JSON.stringify({
        category,
        code: code.slice(0, 48),
        component: component.slice(0, 40),
      }),
      keepalive: true,
    });
  } catch {
    // ignore
  }
}

export async function linkAnonymousToGoogleAccount(): Promise<{
  ok: boolean;
  uid?: string;
  method?: 'firebase_link' | 'verified_mapping';
  error?: string;
}> {
  if (!participantAuth) return { ok: false, error: 'Firebase Auth tidak aktif.' };
  await participantAuth.authStateReady();
  const current = participantAuth.currentUser;
  const previousUid = current?.uid || loadLocalAnonymousUuid() || '';

  const markLinkedLocally = (uid: string) => {
    const curr = loadLocalConsent();
    saveLocalConsent({
      ...curr,
      linkedPermanently: true,
      lastParticipantUid: uid,
      updatedAt: new Date().toISOString(),
    });
  };

  try {
    if (current && current.isAnonymous) {
      const cred = await linkWithPopup(current, googleProvider);
      const idToken = await cred.user.getIdToken(true);
      await fetch('/api/monitoring/migration', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${idToken}`,
        },
        body: JSON.stringify({ previousUid, method: 'firebase_link' }),
      });
      markLinkedLocally(cred.user.uid);
      return { ok: true, uid: cred.user.uid, method: 'firebase_link' };
    }
    const cred = await signInWithPopup(participantAuth, googleProvider);
    if (previousUid && previousUid !== cred.user.uid) {
      const idToken = await cred.user.getIdToken(true);
      await fetch('/api/monitoring/migration', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${idToken}`,
        },
        body: JSON.stringify({ previousUid, method: 'verified_mapping' }),
      });
    }
    markLinkedLocally(cred.user.uid);
    return { ok: true, uid: cred.user.uid, method: 'verified_mapping' };
  } catch (err: any) {
    if (err?.code === 'auth/credential-already-in-use' && participantAuth) {
      try {
        const cred = await signInWithPopup(participantAuth, googleProvider);
        const idToken = await cred.user.getIdToken(true);
        if (previousUid) {
          await fetch('/api/monitoring/migration', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${idToken}`,
            },
            body: JSON.stringify({ previousUid, method: 'verified_mapping' }),
          });
        }
        markLinkedLocally(cred.user.uid);
        return { ok: true, uid: cred.user.uid, method: 'verified_mapping' };
      } catch (innerErr: any) {
        return { ok: false, error: innerErr?.message || 'Gagal menautkan akun Google.' };
      }
    }
    return { ok: false, error: err?.message || 'Gagal menautkan akun permanen.' };
  }
}

export async function signInFounderAdmin(): Promise<{
  ok: boolean;
  email?: string | null;
  error?: string;
}> {
  if (!founderAuth || !isFounderFirebaseConfigured()) {
    return { ok: false, error: 'Firebase Founder Admin belum terkonfigurasi.' };
  }
  try {
    const cred = await signInWithPopup(founderAuth, googleProvider);
    return { ok: true, email: cred.user.email };
  } catch (err: any) {
    return { ok: false, error: err?.message || 'Login Google Founder gagal.' };
  }
}

export async function signOutFounderAdmin(): Promise<void> {
  if (!founderAuth) return;
  await signOut(founderAuth);
}

export function subscribeAuthState(cb: (user: User | null) => void): () => void {
  if (!participantAuth) return () => {};
  return onAuthStateChanged(participantAuth, cb);
}

export function subscribeFounderAuthState(cb: (user: User | null) => void): () => void {
  if (!founderAuth) return () => {};
  return onAuthStateChanged(founderAuth, cb);
}

// Client-side purely synthetic preview so DATA DEMO mode never touches production data or exposes secrets
export function buildClientDemoFounderReport(securityReady: boolean): FounderDashboardReport {
  const now = new Date();
  const nowIso = now.toISOString();
  const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
  const baseActivities = [142, 268, 395, 512, 648, 784];
  const baseActive = [6, 11, 15, 17, 18, 19];
  const baseNew = [6, 5, 4, 3, 1, 1];
  let cumulative = 0;

  const sixMonthSeries = baseActivities.map((act, i) => {
    const offset = 5 - i;
    const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - offset, 1));
    const ym = `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
    cumulative += baseNew[i];
    return {
      month: ym,
      label: `${monthNames[d.getUTCMonth()]} ${String(d.getUTCFullYear()).slice(-2)}`,
      totalActivities: act,
      activeUsers: baseActive[i],
      newConsentedUsers: baseNew[i],
      cumulativeUsers: cumulative,
    };
  });

  const demoCounts = [740, 198, 610, 412, 285, 165, 224, 154, 192, 138, 176, 368];
  const demoUsers = [20, 17, 20, 19, 16, 15, 14, 12, 16, 14, 15, 18];
  const demoTrends = [18, 12, 14, 9, 24, 6, 15, 11, 8, 22, 19, 16];

  return {
    isDemoSimulation: true,
    demoBannerText: 'DATA DEMO — SIMULASI BUKAN DATA PESERTA NYATA',
    generatedAt: nowIso,
    securityReady,
    summary: {
      consentedParticipants: 20,
      registeredAnonymousIds: 17,
      linkedPermanentAccounts: 3,
      dau: 13,
      wau: 18,
      mau: 19,
      activeUsersLast7d: 18,
      inactiveConsentedUsers: 2,
      retentionD7Percent: 95,
      retentionD30Percent: 90,
      retentionD90Percent: 85,
      retentionD180Percent: 80,
      totalAppActivities: demoCounts.reduce((a, b) => a + b, 0),
    },
    sixMonthSeries,
    featureUsage: MONITORING_FEATURES.map((key: MonitoringFeatureKey, idx) => ({
      featureKey: key,
      label: FEATURE_LABELS_ID[key],
      totalEvents: demoCounts[idx],
      uniqueUsers: demoUsers[idx],
      last7DaysEvents: Math.round(demoCounts[idx] * 0.14),
      previous7DaysEvents: Math.round(demoCounts[idx] * 0.12),
      trendPercent: demoTrends[idx],
    })),
    aiUsage: {
      totalRequests: 1124,
      successfulRequests: 1098,
      failedRequests: 26,
      fallbackResponses: 31,
      totalInputTokens: 482400,
      totalOutputTokens: 214600,
      totalTokens: 697000,
      avgLatencyMs: 1840,
      estimatedDailyQuotaUsedPercent: 18,
      modelBreakdown: [
        {
          model: 'gemini-4-hydrogen',
          requests: 980,
          successes: 964,
          failures: 16,
          fallbacks: 0,
          inputTokens: 421000,
          outputTokens: 189400,
          avgLatencyMs: 1910,
        },
        {
          model: 'gemini-3.1-flash-lite',
          requests: 144,
          successes: 134,
          failures: 10,
          fallbacks: 31,
          inputTokens: 61400,
          outputTokens: 25200,
          avgLatencyMs: 1360,
        },
      ],
      recentEndpoints: [
        { endpoint: '/api/ai/parse-transaction', requests: 412, failures: 8, avgLatencyMs: 1420 },
        { endpoint: '/api/ai/chat', requests: 368, failures: 6, avgLatencyMs: 2190 },
        { endpoint: '/api/ai/analyze-cashflow', requests: 196, failures: 5, avgLatencyMs: 1980 },
        { endpoint: '/api/ai/scan-receipt', requests: 148, failures: 7, avgLatencyMs: 2640 },
      ],
    },
    systemHealth: {
      totalBackendRequests: 3842,
      avgBackendLatencyMs: 312,
      p95BackendLatencyMs: 1890,
      appErrorsCount: 2,
      authFailuresCount: 1,
      storageFailuresCount: 0,
      geminiApiFailuresCount: 26,
      estimatedFirestoreReads: 1240,
      estimatedFirestoreWrites: 920,
      estimatedCloudRunRequests: 3842,
      freeTierWarnings: [
        {
          level: 'ok',
          area: 'firestore_reads',
          message: 'Simulasi: Seluruh kuota Firestore & Cloud Run masih jauh di bawah batas free-tier.',
        },
      ],
      recentSanitizedErrors: [
        {
          id: 'demo-err-1',
          category: 'gemini_failure',
          code: 'GEMINI_TIMEOUT_FALLBACK',
          component: '/api/ai/parse-transaction',
          timestamp: nowIso,
        },
      ],
    },
    pilotImpact: [
      { checkpoint: 'D0', respondents: 20, avgFinancialConfidence: 2.3, avgStressLevel: 4.1, avgPerceivedHelpfulness: 3.9 },
      { checkpoint: 'D7', respondents: 19, avgFinancialConfidence: 3.1, avgStressLevel: 3.6, avgPerceivedHelpfulness: 4.3 },
      { checkpoint: 'D30', respondents: 18, avgFinancialConfidence: 3.7, avgStressLevel: 3.0, avgPerceivedHelpfulness: 4.5 },
      { checkpoint: 'D90', respondents: 17, avgFinancialConfidence: 4.1, avgStressLevel: 2.5, avgPerceivedHelpfulness: 4.7 },
      { checkpoint: 'D180', respondents: 16, avgFinancialConfidence: 4.4, avgStressLevel: 2.2, avgPerceivedHelpfulness: 4.8 },
    ],
    migrationStatus: {
      anonymousIdentitiesCount: 17,
      linkedPermanentCount: 3,
      identityMigrationsCount: 3,
      familySpaceReady: true,
      rolesSupported: ['owner', 'editor', 'viewer'],
      migrationModes: ['firebase_account_linking', 'verified_backend_mapping'],
    },
    lifecycle: {
      collectionEnabled: true,
      killSwitchReason: '',
      retentionDays: 180,
      legalHoldActive: true,
      autoDeleteEnabled: false,
      pilotStartDate: new Date(now.getTime() - 150 * 86400000).toISOString().slice(0, 10),
      grandFinalTargetDate: '2027-01-31',
      lastCleanupAudit: [],
    },
  };
}
