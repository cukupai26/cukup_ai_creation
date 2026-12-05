import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { getApps, getApp, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import {
  MONITORING_FEATURES,
  FEATURE_LABELS_ID,
  type AiUsageSummary,
  type CleanupAuditEntry,
  type CleanupCategory,
  type ConsentStatus,
  type FeatureEventInput,
  type FeatureUsageSummary,
  type FounderDashboardReport,
  type ImpactCheckpointAggregate,
  type LifecyclePolicyStatus,
  type MonitoringFeatureKey,
  type MonthlyTimePoint,
  type PilotCheckpoint,
  type PilotImpactInput,
  type SystemHealthSignalInput,
  type SystemHealthSummary,
} from '../src/monitoring/types.ts';
import { isValidLocalAnonymousUuid } from '../src/monitoring/sessionPolicy.ts';

export interface VerifiedTokenPayload {
  uid: string;
  email?: string;
  email_verified?: boolean;
  sign_in_provider?: string;
}

export type TokenVerifier = (idToken: string) => Promise<VerifiedTokenPayload>;

interface StoredParticipant {
  uid: string;
  consentAccepted: boolean;
  consentStatus: Exclude<ConsentStatus, 'pending'>;
  consentVersion: string;
  accountType: 'anonymous' | 'linked_permanent';
  appLanguage: 'id' | 'en';
  createdAt: string;
  updatedAt: string;
  revokedAt?: string;
  activeDays: string[]; // YYYY-MM-DD
}

interface StoredFeatureEvent {
  id: string;
  uid: string;
  featureKey: MonitoringFeatureKey;
  actionType: string;
  appMode: 'isi' | 'demo';
  appLanguage: 'id' | 'en';
  subTab?: string;
  timestamp: string;
}

interface StoredImpactRecord {
  id: string;
  uid: string;
  checkpoint: PilotCheckpoint;
  financialConfidenceScore: number;
  stressLevelScore: number;
  perceivedHelpfulnessScore: number;
  createdAt: string;
}

interface StoredMigrationRecord {
  id: string;
  previousUid: string;
  newPermanentUid: string;
  method: 'firebase_link' | 'verified_mapping';
  createdAt: string;
}

interface StoredAiRequest {
  endpoint: string;
  model: string;
  success: boolean;
  fallback: boolean;
  inputTokens: number;
  outputTokens: number;
  latencyMs: number;
  timestamp: string;
}

interface StoredHealthError {
  id: string;
  category: 'app_error' | 'auth_failure' | 'storage_failure' | 'gemini_failure';
  code: string;
  component: string;
  timestamp: string;
}

interface MonitoringStoreData {
  version: number;
  participants: Record<string, StoredParticipant>;
  events: StoredFeatureEvent[];
  impacts: StoredImpactRecord[];
  migrations: StoredMigrationRecord[];
  aiRequests: StoredAiRequest[];
  healthErrors: StoredHealthError[];
  backendLatenciesMs: number[];
  totalBackendRequests: number;
  firestoreOpsEstimate: {
    reads: number;
    writes: number;
  };
  lifecycle: LifecyclePolicyStatus;
}

const FORBIDDEN_PII_KEYS = new Set([
  'name',
  'nama',
  'fullname',
  'email',
  'phone',
  'telepon',
  'nohp',
  'whatsapp',
  'nik',
  'ktp',
  'kk',
  'address',
  'alamat',
  'amount',
  'nominal',
  'balance',
  'saldo',
  'income',
  'expense',
  'transaction',
  'transaksi',
  'prompt',
  'response',
  'chat',
  'message',
  'text',
  'accountnumber',
  'rekening',
  'password',
]);

const VALID_ID_REGEX = /^[a-zA-Z0-9_\-]{1,128}$/;

function createEmptyStore(): MonitoringStoreData {
  const envEnabled = process.env.MONITORING_ENABLED !== 'false';
  return {
    version: 1,
    participants: {},
    events: [],
    impacts: [],
    migrations: [],
    aiRequests: [],
    healthErrors: [],
    backendLatenciesMs: [],
    totalBackendRequests: 0,
    firestoreOpsEstimate: {
      reads: 0,
      writes: 0,
    },
    lifecycle: {
      collectionEnabled: envEnabled,
      killSwitchReason: envEnabled ? '' : 'Dinonaktifkan lewat MONITORING_ENABLED=false',
      retentionDays: 180,
      legalHoldActive: true,
      autoDeleteEnabled: false,
      pilotStartDate: new Date().toISOString().slice(0, 10),
      grandFinalTargetDate: '2027-01-31',
      lastCleanupAudit: [],
    },
  };
}

function loadFirebaseProjectId(): string | null {
  try {
    const configPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
    if (!fs.existsSync(configPath)) return null;
    const raw = JSON.parse(fs.readFileSync(configPath, 'utf-8'));
    if (
      typeof raw?.projectId === 'string' &&
      raw.projectId.trim() &&
      raw.projectId !== 'remixed-project-id'
    ) {
      return raw.projectId.trim();
    }
    return null;
  } catch {
    return null;
  }
}

export function createFirebaseTokenVerifier(): TokenVerifier | null {
  const projectId = loadFirebaseProjectId();
  if (!projectId) return null;

  const adminApp = getApps().length ? getApp() : initializeApp({ projectId });
  const adminAuth = getAuth(adminApp);

  return async (idToken: string): Promise<VerifiedTokenPayload> => {
    const decoded = await adminAuth.verifyIdToken(idToken);
    return {
      uid: decoded.uid,
      email: decoded.email,
      email_verified: decoded.email_verified,
      sign_in_provider: decoded.firebase?.sign_in_provider,
    };
  };
}

export function containsForbiddenPiiPayload(payload: unknown): string | null {
  if (!payload || typeof payload !== 'object') return null;
  if (Array.isArray(payload)) {
    for (const item of payload) {
      const hit = containsForbiddenPiiPayload(item);
      if (hit) return hit;
    }
    return null;
  }
  for (const [k, v] of Object.entries(payload as Record<string, unknown>)) {
    if (FORBIDDEN_PII_KEYS.has(k.toLowerCase())) {
      return k;
    }
    if (v && typeof v === 'object') {
      const nested = containsForbiddenPiiPayload(v);
      if (nested) return nested;
    }
  }
  return null;
}

export function sanitizeTelemetryString(value: unknown, maxLen = 40): string {
  if (typeof value !== 'string') return 'unknown';
  const cleaned = value
    .replace(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g, '[redacted]')
    .replace(/\b\d{10,16}\b/g, '[redacted]')
    .replace(/[^a-zA-Z0-9_\-./: ]/g, '')
    .trim();
  return (cleaned || 'unknown').slice(0, maxLen);
}

function isoDateOnly(iso: string): string {
  return iso.slice(0, 10);
}

function diffDays(dateA: string, dateB: string): number {
  const a = new Date(dateA + 'T00:00:00Z').getTime();
  const b = new Date(dateB + 'T00:00:00Z').getTime();
  return Math.floor((b - a) / 86400000);
}

function hashActor(uid: string): string {
  return crypto.createHash('sha256').update(uid).digest('hex').slice(0, 12);
}

export class FounderMonitoringEngine {
  private storePath: string | null;
  private store: MonitoringStoreData;
  private verifier: TokenVerifier | null;
  private getAdminEmails: () => string[];

  constructor(options?: {
    storePath?: string | null;
    tokenVerifier?: TokenVerifier | null;
    getAdminEmails?: () => string[];
  }) {
    this.storePath =
      options && 'storePath' in options
        ? options.storePath ?? null
        : path.resolve(process.cwd(), '.cukup-monitoring-store.json');
    this.verifier =
      options && 'tokenVerifier' in options
        ? options.tokenVerifier ?? null
        : createFirebaseTokenVerifier();
    this.getAdminEmails =
      options?.getAdminEmails ??
      (() =>
        (process.env.FOUNDER_ADMIN_EMAILS || '')
          .split(',')
          .map((s) => s.trim().toLowerCase())
          .filter(Boolean));
    this.store = this.loadStore();
  }

  private loadStore(): MonitoringStoreData {
    if (!this.storePath) return createEmptyStore();
    try {
      if (fs.existsSync(this.storePath)) {
        const parsed = JSON.parse(fs.readFileSync(this.storePath, 'utf-8'));
        return {
          ...createEmptyStore(),
          ...parsed,
          lifecycle: {
            ...createEmptyStore().lifecycle,
            ...(parsed.lifecycle || {}),
            autoDeleteEnabled: false,
          },
        };
      }
    } catch {
      // ignore corrupted store and start fresh
    }
    return createEmptyStore();
  }

  private persist(): void {
    if (!this.storePath) return;
    try {
      fs.writeFileSync(this.storePath, JSON.stringify(this.store, null, 2), 'utf-8');
    } catch {
      // non-fatal for core app
    }
  }

  public isSecurityReady(): boolean {
    return this.getAdminEmails().length > 0;
  }

  public isCollectionEnabled(): boolean {
    if (process.env.MONITORING_ENABLED === 'false') return false;
    return this.store.lifecycle.collectionEnabled;
  }

  public async verifyParticipantToken(authHeader?: string): Promise<VerifiedTokenPayload> {
    if (!this.verifier) {
      throw Object.assign(new Error('Firebase token verifier is not configured'), { status: 503 });
    }
    const token = authHeader?.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
    if (!token) {
      throw Object.assign(new Error('Missing Authorization Bearer token'), { status: 401 });
    }
    try {
      const decoded = await this.verifier(token);
      if (!decoded?.uid || !VALID_ID_REGEX.test(decoded.uid)) {
        throw new Error('Invalid token subject');
      }
      return decoded;
    } catch {
      this.recordHealthSignal({
        category: 'auth_failure',
        code: 'INVALID_FIREBASE_TOKEN',
        component: 'participant_auth',
      });
      throw Object.assign(new Error('Invalid or expired Firebase ID token'), { status: 401 });
    }
  }

  public async verifyParticipantOrAnonymousRequest(
    authHeader?: string,
    anonIdHeader?: string | string[]
  ): Promise<VerifiedTokenPayload> {
    if (authHeader && authHeader.startsWith('Bearer ') && authHeader.slice(7).trim()) {
      return this.verifyParticipantToken(authHeader);
    }

    const rawAnon = Array.isArray(anonIdHeader) ? anonIdHeader[0] : anonIdHeader;
    const anonId = typeof rawAnon === 'string' ? rawAnon.trim() : '';
    if (!anonId) {
      throw Object.assign(new Error('Missing participant Authorization or anonymous UUID'), {
        status: 401,
      });
    }
    if (!isValidLocalAnonymousUuid(anonId)) {
      this.recordHealthSignal({
        category: 'auth_failure',
        code: 'INVALID_LOCAL_ANON_UUID',
        component: 'participant_auth',
      });
      throw Object.assign(new Error('Invalid local anonymous participant UUID'), { status: 401 });
    }

    return {
      uid: anonId.toLowerCase(),
      sign_in_provider: 'local_uuid',
    };
  }

  public async verifyAdminToken(authHeader?: string): Promise<VerifiedTokenPayload> {
    const allowedEmails = this.getAdminEmails();
    if (allowedEmails.length === 0) {
      throw Object.assign(
        new Error('SECURITY NOT READY: FOUNDER_ADMIN_EMAILS is not configured'),
        { status: 503, code: 'SECURITY_NOT_READY' }
      );
    }

    const decoded = await this.verifyParticipantToken(authHeader);
    if (decoded.sign_in_provider === 'anonymous') {
      this.recordHealthSignal({
        category: 'auth_failure',
        code: 'ANON_DENIED_ADMIN_ROUTE',
        component: 'founder_admin_auth',
      });
      throw Object.assign(new Error('Anonymous accounts cannot access founder monitoring'), { status: 403 });
    }
    if (!decoded.email || decoded.email_verified !== true) {
      this.recordHealthSignal({
        category: 'auth_failure',
        code: 'UNVERIFIED_ADMIN_EMAIL',
        component: 'founder_admin_auth',
      });
      throw Object.assign(new Error('Verified email required for founder monitoring'), { status: 403 });
    }
    if (!allowedEmails.includes(decoded.email.toLowerCase())) {
      this.recordHealthSignal({
        category: 'auth_failure',
        code: 'UNAUTHORIZED_ADMIN_EMAIL',
        component: 'founder_admin_auth',
      });
      throw Object.assign(new Error('Forbidden: account is not an authorized founder admin'), { status: 403 });
    }
    return decoded;
  }

  public upsertConsent(
    uid: string,
    body: {
      consentAccepted: boolean;
      consentVersion?: string;
      appLanguage?: 'id' | 'en';
      accountType?: 'anonymous' | 'linked_permanent';
    },
    nowIso = new Date().toISOString()
  ) {
    const forbidden = containsForbiddenPiiPayload(body);
    if (forbidden) {
      throw Object.assign(new Error(`Rejected PII/financial field in telemetry: ${forbidden}`), {
        status: 400,
      });
    }

    const existing = this.store.participants[uid];
    const dayStr = isoDateOnly(nowIso);
    const activeDays = existing ? [...existing.activeDays] : [];
    if (body.consentAccepted && !activeDays.includes(dayStr)) {
      activeDays.push(dayStr);
    }

    const updated: StoredParticipant = {
      uid,
      consentAccepted: Boolean(body.consentAccepted),
      consentStatus: body.consentAccepted ? 'accepted' : 'revoked',
      consentVersion: sanitizeTelemetryString(body.consentVersion || 'v1.0', 24),
      accountType:
        body.accountType === 'linked_permanent'
          ? 'linked_permanent'
          : existing?.accountType || 'anonymous',
      appLanguage: body.appLanguage === 'en' ? 'en' : 'id',
      createdAt: existing?.createdAt || nowIso,
      updatedAt: nowIso,
      revokedAt: body.consentAccepted ? undefined : nowIso,
      activeDays,
    };

    this.store.participants[uid] = updated;
    this.store.firestoreOpsEstimate.writes += 1;
    this.persist();
    return {
      uid: updated.uid,
      consentAccepted: updated.consentAccepted,
      consentStatus: updated.consentStatus,
      accountType: updated.accountType,
    };
  }

  public revokeAndDeleteParticipant(uid: string) {
    const existed = Boolean(this.store.participants[uid]);
    delete this.store.participants[uid];
    const beforeEvents = this.store.events.length;
    this.store.events = this.store.events.filter((e) => e.uid !== uid);
    const beforeImpacts = this.store.impacts.length;
    this.store.impacts = this.store.impacts.filter((i) => i.uid !== uid);
    this.store.firestoreOpsEstimate.writes += 1;
    this.persist();
    return {
      deletedParticipant: existed,
      deletedEvents: beforeEvents - this.store.events.length,
      deletedImpacts: beforeImpacts - this.store.impacts.length,
    };
  }

  public recordFeatureEvent(
    uid: string,
    input: FeatureEventInput,
    nowIso = new Date().toISOString()
  ) {
    if (!this.isCollectionEnabled()) {
      return { recorded: false, reason: 'collection_paused_by_kill_switch' };
    }
    const forbidden = containsForbiddenPiiPayload(input);
    if (forbidden) {
      throw Object.assign(new Error(`Rejected PII/financial field in event: ${forbidden}`), {
        status: 400,
      });
    }

    const participant = this.store.participants[uid];
    if (!participant || !participant.consentAccepted || participant.consentStatus !== 'accepted') {
      return { recorded: false, reason: 'consent_not_accepted' };
    }

    if (!MONITORING_FEATURES.includes(input.featureKey)) {
      throw Object.assign(new Error('Invalid featureKey'), { status: 400 });
    }

    const dayStr = isoDateOnly(nowIso);
    if (!participant.activeDays.includes(dayStr)) {
      participant.activeDays.push(dayStr);
    }
    participant.updatedAt = nowIso;

    const event: StoredFeatureEvent = {
      id: `evt-${Date.now().toString(36)}-${crypto.randomBytes(3).toString('hex')}`,
      uid,
      featureKey: input.featureKey,
      actionType: sanitizeTelemetryString(input.actionType || 'open', 40),
      appMode: input.appMode === 'demo' ? 'demo' : 'isi',
      appLanguage: input.appLanguage === 'en' ? 'en' : 'id',
      subTab: input.subTab ? sanitizeTelemetryString(input.subTab, 40) : undefined,
      timestamp: nowIso,
    };

    this.store.events.push(event);
    // Keep up to 15,000 recent events in local store cleanly
    if (this.store.events.length > 15000) {
      this.store.events = this.store.events.slice(-15000);
    }
    this.store.firestoreOpsEstimate.writes += 1;
    this.persist();
    return { recorded: true, eventId: event.id };
  }

  public recordPilotImpact(
    uid: string,
    input: PilotImpactInput,
    nowIso = new Date().toISOString()
  ) {
    if (!this.isCollectionEnabled()) {
      return { recorded: false, reason: 'collection_paused_by_kill_switch' };
    }
    const forbidden = containsForbiddenPiiPayload(input);
    if (forbidden) {
      throw Object.assign(new Error(`Rejected PII/financial field in impact: ${forbidden}`), {
        status: 400,
      });
    }
    const participant = this.store.participants[uid];
    if (!participant || !participant.consentAccepted) {
      return { recorded: false, reason: 'consent_not_accepted' };
    }

    const clampScore = (n: unknown) => {
      const val = Math.round(Number(n));
      if (!Number.isFinite(val) || val < 1 || val > 5) {
        throw Object.assign(new Error('Impact score must be integer between 1 and 5'), {
          status: 400,
        });
      }
      return val;
    };

    const validCheckpoints: PilotCheckpoint[] = ['D0', 'D7', 'D30', 'D90', 'D180'];
    if (!validCheckpoints.includes(input.checkpoint)) {
      throw Object.assign(new Error('Invalid checkpoint'), { status: 400 });
    }

    // Replace existing checkpoint for same UID cleanly
    this.store.impacts = this.store.impacts.filter(
      (i) => !(i.uid === uid && i.checkpoint === input.checkpoint)
    );

    const record: StoredImpactRecord = {
      id: `imp-${Date.now().toString(36)}-${crypto.randomBytes(2).toString('hex')}`,
      uid,
      checkpoint: input.checkpoint,
      financialConfidenceScore: clampScore(input.financialConfidenceScore),
      stressLevelScore: clampScore(input.stressLevelScore),
      perceivedHelpfulnessScore: clampScore(input.perceivedHelpfulnessScore),
      createdAt: nowIso,
    };
    this.store.impacts.push(record);
    this.store.firestoreOpsEstimate.writes += 1;
    this.persist();
    return { recorded: true, surveyId: record.id };
  }

  public recordIdentityMigration(
    newPermanentUid: string,
    input: {
      previousUid: string;
      method: 'firebase_link' | 'verified_mapping';
      emailVerified?: boolean;
    },
    nowIso = new Date().toISOString()
  ) {
    if (!input.emailVerified) {
      throw Object.assign(new Error('Account migration requires verified permanent email'), {
        status: 403,
      });
    }
    if (!input.previousUid || !VALID_ID_REGEX.test(input.previousUid)) {
      throw Object.assign(new Error('Invalid previousUid'), { status: 400 });
    }

    // Carry over consented metadata safely under explicit verified request
    const prevParticipant = this.store.participants[input.previousUid];
    if (prevParticipant && input.previousUid !== newPermanentUid) {
      this.store.participants[newPermanentUid] = {
        ...prevParticipant,
        uid: newPermanentUid,
        accountType: 'linked_permanent',
        updatedAt: nowIso,
      };
      delete this.store.participants[input.previousUid];
      this.store.events = this.store.events.map((e) =>
        e.uid === input.previousUid ? { ...e, uid: newPermanentUid } : e
      );
      this.store.impacts = this.store.impacts.map((i) =>
        i.uid === input.previousUid ? { ...i, uid: newPermanentUid } : i
      );
    } else if (this.store.participants[newPermanentUid]) {
      this.store.participants[newPermanentUid].accountType = 'linked_permanent';
      this.store.participants[newPermanentUid].updatedAt = nowIso;
    }

    const migration: StoredMigrationRecord = {
      id: `mig-${Date.now().toString(36)}-${crypto.randomBytes(2).toString('hex')}`,
      previousUid: input.previousUid,
      newPermanentUid,
      method: input.method === 'firebase_link' ? 'firebase_link' : 'verified_mapping',
      createdAt: nowIso,
    };
    this.store.migrations.push(migration);
    this.persist();
    return { migrated: true, migrationId: migration.id };
  }

  public recordAiRequest(entry: {
    endpoint: string;
    model: string;
    success: boolean;
    fallback: boolean;
    inputTokens?: number;
    outputTokens?: number;
    latencyMs: number;
    errorCode?: string;
  }) {
    if (!this.isCollectionEnabled()) return;
    const nowIso = new Date().toISOString();
    this.store.aiRequests.push({
      endpoint: sanitizeTelemetryString(entry.endpoint, 48),
      model: sanitizeTelemetryString(entry.model || 'local-fallback', 48),
      success: Boolean(entry.success),
      fallback: Boolean(entry.fallback),
      inputTokens: Math.max(0, Math.round(Number(entry.inputTokens) || 0)),
      outputTokens: Math.max(0, Math.round(Number(entry.outputTokens) || 0)),
      latencyMs: Math.max(0, Math.round(Number(entry.latencyMs) || 0)),
      timestamp: nowIso,
    });
    if (this.store.aiRequests.length > 5000) {
      this.store.aiRequests = this.store.aiRequests.slice(-5000);
    }
    if (!entry.success) {
      this.store.healthErrors.push({
        id: `err-${Date.now().toString(36)}`,
        category: 'gemini_failure',
        code: sanitizeTelemetryString(entry.errorCode || 'GEMINI_CALL_FAILED', 48),
        component: sanitizeTelemetryString(entry.endpoint, 40),
        timestamp: nowIso,
      });
      if (this.store.healthErrors.length > 500) {
        this.store.healthErrors = this.store.healthErrors.slice(-500);
      }
    }
    this.persist();
  }

  public recordBackendLatency(latencyMs: number) {
    this.store.totalBackendRequests += 1;
    this.store.backendLatenciesMs.push(Math.max(0, Math.round(latencyMs)));
    if (this.store.backendLatenciesMs.length > 2000) {
      this.store.backendLatenciesMs = this.store.backendLatenciesMs.slice(-2000);
    }
  }

  public recordHealthSignal(signal: SystemHealthSignalInput) {
    if (!this.isCollectionEnabled()) return;
    const nowIso = new Date().toISOString();
    this.store.healthErrors.push({
      id: `err-${Date.now().toString(36)}-${crypto.randomBytes(2).toString('hex')}`,
      category: signal.category,
      code: sanitizeTelemetryString(signal.code, 48),
      component: sanitizeTelemetryString(signal.component, 40),
      timestamp: nowIso,
    });
    if (this.store.healthErrors.length > 500) {
      this.store.healthErrors = this.store.healthErrors.slice(-500);
    }
    this.persist();
  }

  public setKillSwitch(enabled: boolean, reason: string, actorUid: string) {
    this.store.lifecycle.collectionEnabled = Boolean(enabled);
    this.store.lifecycle.killSwitchReason = sanitizeTelemetryString(reason || '', 180);
    this.store.lifecycle.lastCleanupAudit.unshift({
      id: `aud-${Date.now().toString(36)}`,
      category: 'event_logs',
      deletedCount: 0,
      executedAt: new Date().toISOString(),
      actorHash: hashActor(actorUid),
      note: enabled ? 'Monitoring collection resumed' : `Kill-switch activated: ${this.store.lifecycle.killSwitchReason}`,
    });
    this.store.lifecycle.lastCleanupAudit = this.store.lifecycle.lastCleanupAudit.slice(0, 30);
    this.persist();
    return this.store.lifecycle;
  }

  public executeCleanupCategory(
    category: CleanupCategory,
    actorUid: string,
    confirmationText: string,
    overrideLegalHold = false
  ) {
    const expectedConfirm = `HAPUS_${category.toUpperCase()}`;
    if (confirmationText !== expectedConfirm) {
      throw Object.assign(
        new Error(`Confirmation mismatch. Type ${expectedConfirm} to confirm cleanup.`),
        { status: 400 }
      );
    }
    if (this.store.lifecycle.legalHoldActive && !overrideLegalHold) {
      throw Object.assign(
        new Error(
          'Retention guard active: pilot/competition legal hold prevents deletion until explicitly overridden by verified founder admin.'
        ),
        { status: 409 }
      );
    }

    let deletedCount = 0;
    if (category === 'event_logs') {
      deletedCount = this.store.events.length;
      this.store.events = [];
    } else if (category === 'anonymous_identities') {
      const anonKeys = Object.keys(this.store.participants).filter(
        (k) => this.store.participants[k].accountType === 'anonymous'
      );
      deletedCount = anonKeys.length;
      for (const k of anonKeys) {
        delete this.store.participants[k];
      }
    } else if (category === 'impact_surveys') {
      deletedCount = this.store.impacts.length;
      this.store.impacts = [];
    } else if (category === 'ai_health_aggregates') {
      deletedCount = this.store.aiRequests.length + this.store.healthErrors.length;
      this.store.aiRequests = [];
      this.store.healthErrors = [];
      this.store.backendLatenciesMs = [];
      this.store.totalBackendRequests = 0;
    } else {
      throw Object.assign(new Error('Unknown cleanup category'), { status: 400 });
    }

    const entry: CleanupAuditEntry = {
      id: `cln-${Date.now().toString(36)}`,
      category,
      deletedCount,
      executedAt: new Date().toISOString(),
      actorHash: hashActor(actorUid),
      note: `Manual verified cleanup for ${category} (financial data untouched)`,
    };
    this.store.lifecycle.lastCleanupAudit.unshift(entry);
    this.store.lifecycle.lastCleanupAudit = this.store.lifecycle.lastCleanupAudit.slice(0, 30);
    this.persist();
    return entry;
  }

  public getDashboardReport(now = new Date()): FounderDashboardReport {
    const nowIso = now.toISOString();
    const todayStr = isoDateOnly(nowIso);
    const allParticipants = Object.values(this.store.participants);
    const consented = allParticipants.filter(
      (p) => p.consentAccepted && p.consentStatus === 'accepted'
    );
    const consentedSet = new Set(consented.map((p) => p.uid));

    const dau = consented.filter((p) => p.activeDays.includes(todayStr)).length;
    const wau = consented.filter((p) =>
      p.activeDays.some((d) => diffDays(d, todayStr) >= 0 && diffDays(d, todayStr) < 7)
    ).length;
    const mau = consented.filter((p) =>
      p.activeDays.some((d) => diffDays(d, todayStr) >= 0 && diffDays(d, todayStr) < 30)
    ).length;
    const activeUsersLast7d = wau;
    const inactiveConsentedUsers = Math.max(0, consented.length - activeUsersLast7d);

    const calcRetention = (targetDays: number): number => {
      const eligible = consented.filter(
        (p) => diffDays(isoDateOnly(p.createdAt), todayStr) >= targetDays
      );
      if (eligible.length === 0) return 0;
      const retained = eligible.filter((p) => {
        const startDay = isoDateOnly(p.createdAt);
        return p.activeDays.some((d) => diffDays(startDay, d) >= targetDays);
      });
      return Math.round((retained.length / eligible.length) * 100);
    };

    // Valid events belonging only to consented users
    const validEvents = this.store.events.filter((e) => consentedSet.has(e.uid));

    // 6-Month Series
    const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
    const sixMonthSeries: MonthlyTimePoint[] = [];
    for (let offset = 5; offset >= 0; offset--) {
      const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - offset, 1));
      const ym = `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
      const label = `${monthNames[d.getUTCMonth()]} ${String(d.getUTCFullYear()).slice(-2)}`;
      const monthEvents = validEvents.filter((e) => e.timestamp.startsWith(ym));
      const monthActiveSet = new Set<string>();
      for (const p of consented) {
        if (p.activeDays.some((day) => day.startsWith(ym))) {
          monthActiveSet.add(p.uid);
        }
      }
      const newInMonth = consented.filter((p) => p.createdAt.startsWith(ym)).length;
      const cumulative = consented.filter((p) => p.createdAt.slice(0, 7) <= ym).length;
      sixMonthSeries.push({
        month: ym,
        label,
        totalActivities: monthEvents.length,
        activeUsers: monthActiveSet.size,
        newConsentedUsers: newInMonth,
        cumulativeUsers: cumulative,
      });
    }

    // 12-Feature Usage Summary
    const featureUsage: FeatureUsageSummary[] = MONITORING_FEATURES.map((featureKey) => {
      const evs = validEvents.filter((e) => e.featureKey === featureKey);
      const uniqueUsers = new Set(evs.map((e) => e.uid)).size;
      const last7 = evs.filter((e) => {
        const dd = diffDays(isoDateOnly(e.timestamp), todayStr);
        return dd >= 0 && dd < 7;
      }).length;
      const prev7 = evs.filter((e) => {
        const dd = diffDays(isoDateOnly(e.timestamp), todayStr);
        return dd >= 7 && dd < 14;
      }).length;
      const trendPercent =
        prev7 === 0 ? (last7 > 0 ? 100 : 0) : Math.round(((last7 - prev7) / prev7) * 100);
      return {
        featureKey,
        label: FEATURE_LABELS_ID[featureKey],
        totalEvents: evs.length,
        uniqueUsers,
        last7DaysEvents: last7,
        previous7DaysEvents: prev7,
        trendPercent,
      };
    });

    // AI Usage Summary
    const aiReqs = this.store.aiRequests;
    const totalInputTokens = aiReqs.reduce((acc, r) => acc + r.inputTokens, 0);
    const totalOutputTokens = aiReqs.reduce((acc, r) => acc + r.outputTokens, 0);
    const avgLatencyMs = aiReqs.length
      ? Math.round(aiReqs.reduce((acc, r) => acc + r.latencyMs, 0) / aiReqs.length)
      : 0;
    const todayAiCount = aiReqs.filter((r) => r.timestamp.startsWith(todayStr)).length;
    const modelMap = new Map<string, StoredAiRequest[]>();
    const endpointMap = new Map<string, StoredAiRequest[]>();
    for (const r of aiReqs) {
      modelMap.set(r.model, [...(modelMap.get(r.model) || []), r]);
      endpointMap.set(r.endpoint, [...(endpointMap.get(r.endpoint) || []), r]);
    }
    const aiUsage: AiUsageSummary = {
      totalRequests: aiReqs.length,
      successfulRequests: aiReqs.filter((r) => r.success).length,
      failedRequests: aiReqs.filter((r) => !r.success).length,
      fallbackResponses: aiReqs.filter((r) => r.fallback).length,
      totalInputTokens,
      totalOutputTokens,
      totalTokens: totalInputTokens + totalOutputTokens,
      avgLatencyMs,
      estimatedDailyQuotaUsedPercent: Math.min(100, Math.round((todayAiCount / 1500) * 100)),
      modelBreakdown: Array.from(modelMap.entries()).map(([model, list]) => ({
        model,
        requests: list.length,
        successes: list.filter((x) => x.success).length,
        failures: list.filter((x) => !x.success).length,
        fallbacks: list.filter((x) => x.fallback).length,
        inputTokens: list.reduce((a, b) => a + b.inputTokens, 0),
        outputTokens: list.reduce((a, b) => a + b.outputTokens, 0),
        avgLatencyMs: Math.round(list.reduce((a, b) => a + b.latencyMs, 0) / list.length),
      })),
      recentEndpoints: Array.from(endpointMap.entries()).map(([endpoint, list]) => ({
        endpoint,
        requests: list.length,
        failures: list.filter((x) => !x.success).length,
        avgLatencyMs: Math.round(list.reduce((a, b) => a + b.latencyMs, 0) / list.length),
      })),
    };

    // System Health
    const sortedLat = [...this.store.backendLatenciesMs].sort((a, b) => a - b);
    const avgBackendLat = sortedLat.length
      ? Math.round(sortedLat.reduce((a, b) => a + b, 0) / sortedLat.length)
      : 0;
    const p95BackendLat = sortedLat.length
      ? sortedLat[Math.min(sortedLat.length - 1, Math.floor(sortedLat.length * 0.95))]
      : 0;
    const errs = this.store.healthErrors;
    const estReads = this.store.firestoreOpsEstimate.reads + consented.length;
    const estWrites = this.store.firestoreOpsEstimate.writes;
    const freeTierWarnings: SystemHealthSummary['freeTierWarnings'] = [];
    if (estReads > 40000) {
      freeTierWarnings.push({
        level: 'warning',
        area: 'firestore_reads',
        message: 'Estimasi baca Firestore mendekati batas harian Spark free-tier (50.000/hari).',
      });
    }
    if (estWrites > 15000) {
      freeTierWarnings.push({
        level: 'warning',
        area: 'firestore_writes',
        message: 'Estimasi tulis Firestore mendekati batas harian Spark free-tier (20.000/hari).',
      });
    }
    if (aiUsage.estimatedDailyQuotaUsedPercent >= 80) {
      freeTierWarnings.push({
        level: 'warning',
        area: 'gemini_quota',
        message: 'Pemakaian kuota Gemini harian >= 80% estimasi tier gratis.',
      });
    }
    if (!this.isSecurityReady()) {
      freeTierWarnings.push({
        level: 'critical',
        area: 'auth_config',
        message: 'SECURITY NOT READY: FOUNDER_ADMIN_EMAILS belum dikonfigurasi.',
      });
    }
    if (freeTierWarnings.length === 0) {
      freeTierWarnings.push({
        level: 'ok',
        area: 'firestore_reads',
        message: 'Semua metrik layanan berada aman di bawah ambang free-tier.',
      });
    }

    const systemHealth: SystemHealthSummary = {
      totalBackendRequests: this.store.totalBackendRequests,
      avgBackendLatencyMs: avgBackendLat,
      p95BackendLatencyMs: p95BackendLat,
      appErrorsCount: errs.filter((e) => e.category === 'app_error').length,
      authFailuresCount: errs.filter((e) => e.category === 'auth_failure').length,
      storageFailuresCount: errs.filter((e) => e.category === 'storage_failure').length,
      geminiApiFailuresCount: errs.filter((e) => e.category === 'gemini_failure').length,
      estimatedFirestoreReads: estReads,
      estimatedFirestoreWrites: estWrites,
      estimatedCloudRunRequests: this.store.totalBackendRequests,
      freeTierWarnings,
      recentSanitizedErrors: errs.slice(-10).reverse(),
    };

    // Pilot Impact D0-D180
    const checkpoints: PilotCheckpoint[] = ['D0', 'D7', 'D30', 'D90', 'D180'];
    const validImpacts = this.store.impacts.filter((i) => consentedSet.has(i.uid));
    const pilotImpact: ImpactCheckpointAggregate[] = checkpoints.map((cp) => {
      const list = validImpacts.filter((i) => i.checkpoint === cp);
      const count = list.length;
      const avg = (fn: (r: StoredImpactRecord) => number) =>
        count ? Number((list.reduce((a, b) => a + fn(b), 0) / count).toFixed(2)) : 0;
      return {
        checkpoint: cp,
        respondents: count,
        avgFinancialConfidence: avg((r) => r.financialConfidenceScore),
        avgStressLevel: avg((r) => r.stressLevelScore),
        avgPerceivedHelpfulness: avg((r) => r.perceivedHelpfulnessScore),
      };
    });

    return {
      isDemoSimulation: false,
      generatedAt: nowIso,
      securityReady: this.isSecurityReady(),
      summary: {
        consentedParticipants: consented.length,
        registeredAnonymousIds: consented.filter((p) => p.accountType === 'anonymous').length,
        linkedPermanentAccounts: consented.filter((p) => p.accountType === 'linked_permanent').length,
        dau,
        wau,
        mau,
        activeUsersLast7d,
        inactiveConsentedUsers,
        retentionD7Percent: calcRetention(7),
        retentionD30Percent: calcRetention(30),
        retentionD90Percent: calcRetention(90),
        retentionD180Percent: calcRetention(180),
        totalAppActivities: validEvents.length,
      },
      sixMonthSeries,
      featureUsage,
      aiUsage,
      systemHealth,
      pilotImpact,
      migrationStatus: {
        anonymousIdentitiesCount: consented.filter((p) => p.accountType === 'anonymous').length,
        linkedPermanentCount: consented.filter((p) => p.accountType === 'linked_permanent').length,
        identityMigrationsCount: this.store.migrations.length,
        familySpaceReady: true,
        rolesSupported: ['owner', 'editor', 'viewer'],
        migrationModes: ['firebase_account_linking', 'verified_backend_mapping'],
      },
      lifecycle: this.store.lifecycle,
    };
  }

  public getDemoDashboardReport(now = new Date()): FounderDashboardReport {
    const nowIso = now.toISOString();
    const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
    const baseActivities = [142, 268, 395, 512, 648, 784];
    const baseActive = [6, 11, 15, 17, 18, 19];
    const baseNew = [6, 5, 4, 3, 1, 1];
    let cumulative = 0;
    const sixMonthSeries: MonthlyTimePoint[] = [];
    for (let i = 0; i < 6; i++) {
      const offset = 5 - i;
      const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - offset, 1));
      const ym = `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
      cumulative += baseNew[i];
      sixMonthSeries.push({
        month: ym,
        label: `${monthNames[d.getUTCMonth()]} ${String(d.getUTCFullYear()).slice(-2)}`,
        totalActivities: baseActivities[i],
        activeUsers: baseActive[i],
        newConsentedUsers: baseNew[i],
        cumulativeUsers: cumulative,
      });
    }

    const demoCounts = [740, 198, 610, 412, 285, 165, 224, 154, 192, 138, 176, 368];
    const demoUsers = [20, 17, 20, 19, 16, 15, 14, 12, 16, 14, 15, 18];
    const demoTrends = [18, 12, 14, 9, 24, 6, 15, 11, 8, 22, 19, 16];

    return {
      isDemoSimulation: true,
      demoBannerText: 'DATA DEMO — SIMULASI BUKAN DATA PESERTA NYATA',
      generatedAt: nowIso,
      securityReady: this.isSecurityReady(),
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
      featureUsage: MONITORING_FEATURES.map((key, idx) => ({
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
            message: 'Simulasi: Pemakaian Firestore & Cloud Run aman di bawah batas free-tier.',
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
      lifecycle: this.store.lifecycle,
    };
  }
}
