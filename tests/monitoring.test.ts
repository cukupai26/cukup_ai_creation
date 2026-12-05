import test from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import http from 'node:http';
import { initializeApp, deleteApp, getApps } from 'firebase/app';
import { getAuth } from 'firebase/auth';
import { FounderMonitoringEngine, VerifiedTokenPayload } from '../server/monitoringEngine';
import { createMonitoringRouter } from '../server/monitoringRoutes';
import { MONITORING_FEATURES } from '../src/monitoring/types';
import {
  canReuseParticipantUser,
  DEFAULT_LOCAL_CONSENT,
  generateLocalAnonymousUuid,
  isValidLocalAnonymousUuid,
  shouldSyncParticipantConsentOnStartup,
  shouldTrackParticipantEvent,
  validateDualSessionIsolation,
  type LocalConsentRecord,
} from '../src/monitoring/sessionPolicy';

function createTestServer(adminEmails: string[] = ['founder@cukup.id']) {
  const tokenMap = new Map<string, VerifiedTokenPayload>([
    ['anon-u1', { uid: 'anon_uid_1', sign_in_provider: 'anonymous' }],
    ['anon-u2', { uid: 'anon_uid_2', sign_in_provider: 'anonymous' }],
    [
      'founder-verified',
      {
        uid: 'admin_uid_1',
        email: 'founder@cukup.id',
        email_verified: true,
        sign_in_provider: 'google.com',
      },
    ],
    [
      'founder-unverified',
      {
        uid: 'admin_spoof',
        email: 'founder@cukup.id',
        email_verified: false,
        sign_in_provider: 'google.com',
      },
    ],
    [
      'regular-google',
      {
        uid: 'perm_uid_1',
        email: 'keluarga@gmail.com',
        email_verified: true,
        sign_in_provider: 'google.com',
      },
    ],
  ]);

  let currentAdmins = [...adminEmails];
  const engine = new FounderMonitoringEngine({
    storePath: null,
    getAdminEmails: () => currentAdmins,
    tokenVerifier: async (token) => {
      const found = tokenMap.get(token);
      if (!found) throw new Error('Bad token');
      return found;
    },
  });

  const app = express();
  app.use(express.json());
  app.use('/api', createMonitoringRouter(engine));

  return {
    engine,
    app,
    setAdminEmails: (emails: string[]) => {
      currentAdmins = emails;
    },
  };
}

async function withHttpServer(app: express.Express, fn: (baseUrl: string) => Promise<void>) {
  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const addr = server.address() as any;
  const baseUrl = `http://127.0.0.1:${addr.port}`;
  try {
    await fn(baseUrl);
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
}

test('Participant Auth, PII Rejection, Consent Gating, and Revocation Deletion', async () => {
  const { app, engine } = createTestServer();

  await withHttpServer(app, async (baseUrl) => {
    // 1. Missing or fake token rejected with 401
    const unauthRes = await fetch(`${baseUrl}/api/monitoring/consent`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ consentAccepted: true }),
    });
    assert.equal(unauthRes.status, 401);

    // 2. PII/financial fields strictly rejected with 400
    const piiRes = await fetch(`${baseUrl}/api/monitoring/consent`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer anon-u1',
      },
      body: JSON.stringify({ consentAccepted: true, balance: 250000, email: 'leak@test.com' }),
    });
    assert.equal(piiRes.status, 400);

    // 3. Event before consent is NOT recorded
    const preConsentEvt = await fetch(`${baseUrl}/api/monitoring/events`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer anon-u1',
      },
      body: JSON.stringify({
        featureKey: 'pencatatan_transaksi',
        actionType: 'open',
        appMode: 'isi',
        appLanguage: 'id',
      }),
    });
    assert.equal(preConsentEvt.status, 200);
    const preJson = await preConsentEvt.json();
    assert.equal(preJson.recorded, false);
    assert.equal(preJson.reason, 'consent_not_accepted');

    // 4. Accept consent & record all 12 required features cleanly
    const acceptRes = await fetch(`${baseUrl}/api/monitoring/consent`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer anon-u1',
      },
      body: JSON.stringify({ consentAccepted: true, appLanguage: 'id' }),
    });
    assert.equal(acceptRes.status, 200);
    const acceptJson = await acceptRes.json();
    assert.equal(acceptJson.uid, 'anon_uid_1'); // Derived strictly from verified token, not P001

    for (const key of MONITORING_FEATURES) {
      const evtRes = await fetch(`${baseUrl}/api/monitoring/events`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: 'Bearer anon-u1',
        },
        body: JSON.stringify({
          featureKey: key,
          actionType: 'open',
          appMode: 'isi',
          appLanguage: 'id',
        }),
      });
      assert.equal(evtRes.status, 200);
      const evtJson = await evtRes.json();
      assert.equal(evtJson.recorded, true);
    }

    assert.equal(engine.getDashboardReport().summary.totalAppActivities, 12);

    // 5. Revoke consent & delete monitoring data
    const delRes = await fetch(`${baseUrl}/api/monitoring/consent`, {
      method: 'DELETE',
      headers: { Authorization: 'Bearer anon-u1' },
    });
    assert.equal(delRes.status, 200);
    const delJson = await delRes.json();
    assert.equal(delJson.deletedParticipant, true);
    assert.equal(delJson.deletedEvents, 12);
    assert.equal(engine.getDashboardReport().summary.consentedParticipants, 0);
  });
});

test('Founder Admin Authorization: Fail-Closed SECURITY NOT READY & Zero-Trust Enforcement', async () => {
  const { app, setAdminEmails } = createTestServer([]); // Empty => SECURITY NOT READY

  await withHttpServer(app, async (baseUrl) => {
    // 1. Fail-closed when FOUNDER_ADMIN_EMAILS is unset
    const statusRes = await fetch(`${baseUrl}/api/founder/status`);
    const statusData = await statusRes.json();
    assert.equal(statusData.securityReady, false);

    const lockedRes = await fetch(`${baseUrl}/api/founder/dashboard`, {
      headers: { Authorization: 'Bearer founder-verified' },
    });
    assert.equal(lockedRes.status, 503);
    const lockedJson = await lockedRes.json();
    assert.equal(lockedJson.code, 'SECURITY_NOT_READY');

    // Configure admin allowlist
    setAdminEmails(['founder@cukup.id']);

    // 2. Anonymous user denied (403)
    const anonAdminRes = await fetch(`${baseUrl}/api/founder/dashboard`, {
      headers: { Authorization: 'Bearer anon-u1' },
    });
    assert.equal(anonAdminRes.status, 403);

    // 3. Unverified email spoof denied (403)
    const spoofRes = await fetch(`${baseUrl}/api/founder/dashboard`, {
      headers: { Authorization: 'Bearer founder-unverified' },
    });
    assert.equal(spoofRes.status, 403);

    // 4. Non-admin verified Google user denied (403)
    const regularRes = await fetch(`${baseUrl}/api/founder/dashboard`, {
      headers: { Authorization: 'Bearer regular-google' },
    });
    assert.equal(regularRes.status, 403);

    // 5. Verified authorized Founder Admin succeeds (200)
    const validRes = await fetch(`${baseUrl}/api/founder/dashboard`, {
      headers: { Authorization: 'Bearer founder-verified' },
    });
    assert.equal(validRes.status, 200);
    const dash = await validRes.json();
    assert.equal(dash.securityReady, true);
    assert.equal(dash.isDemoSimulation, false);
  });
});

test('DAU/WAU/MAU, Retention D7/D30/D90/D180, AI Telemetry, Account Migration & Post-Competition Cleanup', async () => {
  const { app, engine } = createTestServer(['founder@cukup.id']);

  const now = new Date('2027-01-15T12:00:00Z');
  const daysAgoIso = (days: number) =>
    new Date(now.getTime() - days * 86400000).toISOString();

  // Cohort 1: Joined 185 days ago, active at D0, D10, D40, D100, and D185 (today!)
  engine.upsertConsent('anon_uid_1', { consentAccepted: true }, daysAgoIso(185));
  engine.recordFeatureEvent(
    'anon_uid_1',
    { featureKey: 'deficit_closer', actionType: 'open', appMode: 'isi', appLanguage: 'id' },
    daysAgoIso(10)
  );
  engine.recordFeatureEvent(
    'anon_uid_1',
    { featureKey: 'deficit_closer', actionType: 'open', appMode: 'isi', appLanguage: 'id' },
    daysAgoIso(40)
  );
  engine.recordFeatureEvent(
    'anon_uid_1',
    { featureKey: 'deficit_closer', actionType: 'open', appMode: 'isi', appLanguage: 'id' },
    daysAgoIso(100)
  );
  engine.recordFeatureEvent(
    'anon_uid_1',
    { featureKey: 'tanya_cukup', actionType: 'open', appMode: 'isi', appLanguage: 'id' },
    daysAgoIso(0)
  );

  // Cohort 2: Joined 185 days ago, never returned after D0
  engine.upsertConsent('anon_uid_2', { consentAccepted: true }, daysAgoIso(185));

  // AI Telemetry (tokens & latency, zero prompts)
  engine.recordAiRequest({
    endpoint: '/api/ai/chat',
    model: 'gemini-4-hydrogen',
    success: true,
    fallback: false,
    inputTokens: 320,
    outputTokens: 180,
    latencyMs: 900,
  });

  // Impact D0
  engine.recordPilotImpact('anon_uid_1', {
    checkpoint: 'D0',
    financialConfidenceScore: 4,
    stressLevelScore: 2,
    perceivedHelpfulnessScore: 5,
  });

  const report = engine.getDashboardReport(now);
  assert.equal(report.summary.consentedParticipants, 2);
  assert.equal(report.summary.dau, 1);
  assert.equal(report.summary.wau, 1);
  assert.equal(report.summary.mau, 1);
  assert.equal(report.summary.retentionD7Percent, 50);
  assert.equal(report.summary.retentionD30Percent, 50);
  assert.equal(report.summary.retentionD90Percent, 50);
  assert.equal(report.summary.retentionD180Percent, 50);
  assert.equal(report.aiUsage.totalTokens, 500);
  assert.equal(report.pilotImpact[0].respondents, 1);
  assert.equal(report.pilotImpact[0].avgFinancialConfidence, 4);

  // Verified Migration preserves continuity cleanly
  engine.recordIdentityMigration('perm_uid_1', {
    previousUid: 'anon_uid_1',
    method: 'verified_mapping',
    emailVerified: true,
  });
  const afterMigration = engine.getDashboardReport(now);
  assert.equal(afterMigration.summary.linkedPermanentAccounts, 1);
  assert.equal(afterMigration.migrationStatus.identityMigrationsCount, 1);

  // Demo Simulation strictly badged
  const demoReport = engine.getDemoDashboardReport(now);
  assert.equal(demoReport.isDemoSimulation, true);
  assert.ok(demoReport.demoBannerText?.includes('DATA DEMO — SIMULASI BUKAN DATA PESERTA NYATA'));

  // Kill-switch & Post-Competition Cleanup over HTTP API
  await withHttpServer(app, async (baseUrl) => {
    const ksRes = await fetch(`${baseUrl}/api/founder/kill-switch`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer founder-verified',
      },
      body: JSON.stringify({ enabled: false, reason: 'Kompetisi selesai' }),
    });
    assert.equal(ksRes.status, 200);
    assert.equal(engine.isCollectionEnabled(), false);

    // Export CSV
    const exportRes = await fetch(`${baseUrl}/api/founder/export?format=csv`, {
      headers: { Authorization: 'Bearer founder-verified' },
    });
    assert.equal(exportRes.status, 200);
    const csv = await exportRes.text();
    assert.ok(csv.includes('summary,consentedParticipants'));

    // Cleanup blocked by Legal Hold if overrideLegalHold is false
    const holdRes = await fetch(`${baseUrl}/api/founder/cleanup`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer founder-verified',
      },
      body: JSON.stringify({
        category: 'event_logs',
        confirmationText: 'HAPUS_EVENT_LOGS',
        overrideLegalHold: false,
      }),
    });
    assert.equal(holdRes.status, 409);

    // Cleanup succeeds with explicit override & typed confirmation
    const cleanRes = await fetch(`${baseUrl}/api/founder/cleanup`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer founder-verified',
      },
      body: JSON.stringify({
        category: 'event_logs',
        confirmationText: 'HAPUS_EVENT_LOGS',
        overrideLegalHold: true,
      }),
    });
    assert.equal(cleanRes.status, 200);
    const cleanJson = await cleanRes.json();
    assert.equal(cleanJson.entry.deletedCount, 4);
  });
});

test('Tahap 1: Firebase Dual-App Auth Isolation (Participant [DEFAULT] vs founder-admin)', async () => {
  const testConfig = {
    apiKey: 'AIzaSyDummyTestKey123456',
    authDomain: 'striking-sunup-nvxch.firebaseapp.com',
    projectId: 'striking-sunup-nvxch',
    appId: '1:123456:web:abcdef',
  };

  const pApp = initializeApp(testConfig);
  const fApp = initializeApp(testConfig, 'founder-admin-test');
  try {
    const pAuth = getAuth(pApp);
    const fAuth = getAuth(fApp);

    assert.notEqual(pAuth, fAuth);
    assert.equal(pAuth.app.name, '[DEFAULT]');
    assert.equal(fAuth.app.name, 'founder-admin-test');
    assert.equal(
      validateDualSessionIsolation(
        { uid: 'anon_uid_1', isAnonymous: true },
        { uid: 'admin_uid_1', isAnonymous: false }
      ).isolated,
      true
    );
    assert.equal(
      validateDualSessionIsolation(
        { uid: 'admin_uid_1', isAnonymous: false },
        { uid: 'admin_uid_1', isAnonymous: false }
      ).sameUid,
      true
    );
  } finally {
    for (const a of getApps()) {
      await deleteApp(a);
    }
  }
});

test('Tahap 1: All 10 Dual-Role Scenarios (Consent, Anon UID, Founder Dual-Role, Decline, Revoke, Reload Consistency)', async () => {
  const { app, engine } = createTestServer(['founder@cukup.id']);

  // Seed legacy pre-Tahap-1 record to verify old data is preserved untouched (zero auto-merge/deletion)
  engine.upsertConsent('legacy_linked_uid', {
    consentAccepted: true,
    accountType: 'linked_permanent',
    appLanguage: 'id',
  });
  engine.recordFeatureEvent('legacy_linked_uid', {
    featureKey: 'uang_aman_hari_ini',
    actionType: 'open',
    appMode: 'isi',
    appLanguage: 'id',
  });

  await withHttpServer(app, async (baseUrl) => {
    // Scenarios 1-4: New user accepts consent -> Anonymous UID created -> performs activity -> event recorded under Anonymous UID
    const consentRes = await fetch(`${baseUrl}/api/monitoring/consent`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer anon-u1',
      },
      body: JSON.stringify({ consentAccepted: true, consentVersion: 'v1.0', appLanguage: 'id' }),
    });
    assert.equal(consentRes.status, 200);
    const consentJson = await consentRes.json();
    assert.equal(consentJson.uid, 'anon_uid_1');
    assert.equal(consentJson.accountType, 'anonymous');

    const evt1 = await fetch(`${baseUrl}/api/monitoring/events`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer anon-u1',
      },
      body: JSON.stringify({
        featureKey: 'pencatatan_transaksi',
        actionType: 'submit',
        appMode: 'isi',
        appLanguage: 'id',
      }),
    });
    assert.equal((await evt1.json()).recorded, true);

    // Scenarios 5-6: Founder logs in via Google (separate Founder ID token) and opens dashboard without replacing anon_uid_1
    const founderDashRes = await fetch(`${baseUrl}/api/founder/dashboard`, {
      headers: { Authorization: 'Bearer founder-verified' },
    });
    assert.equal(founderDashRes.status, 200);
    const dashBeforeFounderUse = await founderDashRes.json();
    assert.equal(dashBeforeFounderUse.summary.registeredAnonymousIds, 1);
    assert.equal(dashBeforeFounderUse.summary.linkedPermanentAccounts, 1); // Legacy record intact!

    // Scenario 7: Founder uses CUKUP as a participant -> still tracks under Anonymous UID, legacy untouched
    const evtFounderAsParticipant = await fetch(`${baseUrl}/api/monitoring/events`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer anon-u1',
      },
      body: JSON.stringify({
        featureKey: 'tanya_cukup',
        actionType: 'open',
        appMode: 'isi',
        appLanguage: 'id',
      }),
    });
    assert.equal((await evtFounderAsParticipant.json()).recorded, true);

    const dashAfterFounderUse = await (
      await fetch(`${baseUrl}/api/founder/dashboard`, {
        headers: { Authorization: 'Bearer founder-verified' },
      })
    ).json();
    assert.equal(dashAfterFounderUse.summary.totalAppActivities, 3); // 1 legacy + 2 anonymous participant events
    assert.equal(dashAfterFounderUse.summary.registeredAnonymousIds, 1);
    assert.equal(dashAfterFounderUse.summary.linkedPermanentAccounts, 1);

    // Scenario 8: Declined consent user sends 0 optional events
    assert.equal(shouldTrackParticipantEvent('declined', 'pencatatan_transaksi'), false);
    const declinedEvt = await fetch(`${baseUrl}/api/monitoring/events`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer anon-u2',
      },
      body: JSON.stringify({
        featureKey: 'pencatatan_transaksi',
        actionType: 'open',
        appMode: 'isi',
        appLanguage: 'id',
      }),
    });
    assert.equal((await declinedEvt.json()).recorded, false);

    // Scenario 9: Revoke consent stops subsequent events & deletes ONLY anon_uid_1 without touching legacy_linked_uid
    assert.equal(shouldTrackParticipantEvent('revoked', 'pencatatan_transaksi'), false);
    const revokeRes = await fetch(`${baseUrl}/api/monitoring/consent`, {
      method: 'DELETE',
      headers: { Authorization: 'Bearer anon-u1' },
    });
    assert.equal((await revokeRes.json()).deletedEvents, 2);

    const postRevokeEvt = await fetch(`${baseUrl}/api/monitoring/events`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer anon-u1',
      },
      body: JSON.stringify({
        featureKey: 'deficit_closer',
        actionType: 'open',
        appMode: 'isi',
        appLanguage: 'id',
      }),
    });
    assert.equal((await postRevokeEvt.json()).recorded, false);

    const dashAfterRevoke = await (
      await fetch(`${baseUrl}/api/founder/dashboard`, {
        headers: { Authorization: 'Bearer founder-verified' },
      })
    ).json();
    assert.equal(dashAfterRevoke.summary.consentedParticipants, 1); // legacy_linked_uid untouched!
    assert.equal(dashAfterRevoke.summary.totalAppActivities, 1);
  });

  // Scenario 10: Reload consistency & pre-split Google leftover separation policy
  const localAnonUuid = generateLocalAnonymousUuid();
  assert.equal(isValidLocalAnonymousUuid(localAnonUuid), true);

  const acceptedAnonConsent: LocalConsentRecord = {
    ...DEFAULT_LOCAL_CONSENT,
    status: 'accepted',
    anonymousParticipantId: localAnonUuid,
    linkedPermanently: false,
    lastParticipantUid: localAnonUuid,
  };
  // Firebase Auth in [DEFAULT] is NOT reused for unlinked anonymous participants (local UUID is used instead)
  assert.equal(
    canReuseParticipantUser({ uid: 'anon_uid_1', isAnonymous: true }, acceptedAnonConsent),
    false
  );
  assert.equal(shouldSyncParticipantConsentOnStartup(localAnonUuid, acceptedAnonConsent), false);

  // Leftover pre-split Founder Google session inside [DEFAULT] must NOT be reused as participant
  const preSplitLeftoverConsent: LocalConsentRecord = {
    ...DEFAULT_LOCAL_CONSENT,
    status: 'accepted',
    linkedPermanently: false,
    lastParticipantUid: undefined,
  };
  assert.equal(
    canReuseParticipantUser({ uid: 'admin_uid_1', isAnonymous: false }, preSplitLeftoverConsent),
    false
  );
  // Once replaced by fresh local Anonymous UUID on startup, consent must sync for that UUID
  assert.equal(shouldSyncParticipantConsentOnStartup(localAnonUuid, preSplitLeftoverConsent), true);

  // Explicit participant upgrade to permanent Google account IS preserved across reloads
  const explicitlyLinkedConsent: LocalConsentRecord = {
    ...DEFAULT_LOCAL_CONSENT,
    status: 'accepted',
    linkedPermanently: true,
    lastParticipantUid: 'perm_uid_1',
  };
  assert.equal(
    canReuseParticipantUser({ uid: 'perm_uid_1', isAnonymous: false }, explicitlyLinkedConsent),
    true
  );
});

test('Local Random Anonymous UUID: Generation, Consent, Event Tracking, Admin Isolation, Revocation & Migration', async () => {
  const { app, engine } = createTestServer(['founder@cukup.id']);

  const uuid1 = generateLocalAnonymousUuid();
  const uuid2 = generateLocalAnonymousUuid();
  assert.notEqual(uuid1, uuid2);
  assert.equal(isValidLocalAnonymousUuid(uuid1), true);
  assert.equal(isValidLocalAnonymousUuid('not-a-uuid'), false);
  assert.equal(isValidLocalAnonymousUuid('user@email.com'), false);

  await withHttpServer(app, async (baseUrl) => {
    // 1. Invalid anonymous header rejected with 401
    const badHeaderRes = await fetch(`${baseUrl}/api/monitoring/consent`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-CUKUP-Anonymous-Id': 'bad-id-leak@test.com',
      },
      body: JSON.stringify({ consentAccepted: true }),
    });
    assert.equal(badHeaderRes.status, 401);

    // 2. Local UUID cannot access founder admin endpoints (strictly blocked 401/403)
    const adminBypassRes = await fetch(`${baseUrl}/api/founder/dashboard`, {
      headers: { 'X-CUKUP-Anonymous-Id': uuid1 },
    });
    assert.equal(adminBypassRes.status, 401);

    // 3. Accept consent with local UUID registers accountType: 'anonymous'
    const consentRes = await fetch(`${baseUrl}/api/monitoring/consent`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-CUKUP-Anonymous-Id': uuid1,
      },
      body: JSON.stringify({ consentAccepted: true, consentVersion: 'v1.0', appLanguage: 'id' }),
    });
    assert.equal(consentRes.status, 200);
    const consentJson = await consentRes.json();
    assert.equal(consentJson.uid, uuid1);
    assert.equal(consentJson.accountType, 'anonymous');

    // 4. Feature usage events record cleanly under local UUID & reflect in Founder Dashboard
    const evtRes = await fetch(`${baseUrl}/api/monitoring/events`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-CUKUP-Anonymous-Id': uuid1,
      },
      body: JSON.stringify({
        featureKey: 'uang_aman_hari_ini',
        actionType: 'open',
        appMode: 'isi',
        appLanguage: 'id',
      }),
    });
    assert.equal(evtRes.status, 200);
    assert.equal((await evtRes.json()).recorded, true);

    const dash = engine.getDashboardReport();
    assert.equal(dash.summary.registeredAnonymousIds, 1);
    assert.equal(dash.summary.totalAppActivities, 1);

    // 5. Optional migration from local UUID to permanent Google account preserves continuity
    const migRes = await fetch(`${baseUrl}/api/monitoring/migration`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer regular-google',
      },
      body: JSON.stringify({ previousUid: uuid1, method: 'verified_mapping' }),
    });
    assert.equal(migRes.status, 200);
    assert.equal((await migRes.json()).migrated, true);

    const dashAfterMig = engine.getDashboardReport();
    assert.equal(dashAfterMig.summary.linkedPermanentAccounts, 1);
    assert.equal(dashAfterMig.summary.totalAppActivities, 1);

    // 6. Revocation with local UUID cleans up unmigrated UUID data completely
    await fetch(`${baseUrl}/api/monitoring/consent`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-CUKUP-Anonymous-Id': uuid2,
      },
      body: JSON.stringify({ consentAccepted: true, consentVersion: 'v1.0', appLanguage: 'id' }),
    });
    await fetch(`${baseUrl}/api/monitoring/events`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-CUKUP-Anonymous-Id': uuid2,
      },
      body: JSON.stringify({
        featureKey: 'tanya_cukup',
        actionType: 'open',
        appMode: 'isi',
        appLanguage: 'id',
      }),
    });
    const revRes = await fetch(`${baseUrl}/api/monitoring/consent`, {
      method: 'DELETE',
      headers: { 'X-CUKUP-Anonymous-Id': uuid2 },
    });
    assert.equal(revRes.status, 200);
    const revJson = await revRes.json();
    assert.equal(revJson.deletedParticipant, true);
    assert.equal(revJson.deletedEvents, 1);
  });
});
