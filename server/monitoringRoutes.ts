import express from 'express';
import { containsForbiddenPiiPayload, FounderMonitoringEngine } from './monitoringEngine.ts';
import type { CleanupCategory, PilotImpactInput, SystemHealthSignalInput } from '../src/monitoring/types.ts';

export function createMonitoringRouter(engine: FounderMonitoringEngine): express.Router {
  const router = express.Router();

  const assertNoPiiBody = (body: unknown) => {
    const hit = containsForbiddenPiiPayload(body);
    if (hit) {
      throw Object.assign(new Error(`Rejected PII/financial field in telemetry: ${hit}`), {
        status: 400,
      });
    }
  };

  // Public minimal status (never returns participant counts or telemetry)
  router.get('/monitoring/status', (_req, res) => {
    return res.json({
      collectionEnabled: engine.isCollectionEnabled(),
      securityReady: engine.isSecurityReady(),
      consentVersion: 'v1.0',
    });
  });

  // Upsert consent tied strictly to verified Firebase ID Token UID or validated local random UUID
  router.post('/monitoring/consent', async (req, res) => {
    try {
      const decoded = await engine.verifyParticipantOrAnonymousRequest(
        req.headers.authorization,
        req.headers['x-cukup-anonymous-id']
      );
      assertNoPiiBody(req.body);
      const { consentAccepted, consentVersion, appLanguage } = req.body || {};
      const accountType =
        decoded.sign_in_provider &&
        decoded.sign_in_provider !== 'anonymous' &&
        decoded.sign_in_provider !== 'local_uuid'
          ? 'linked_permanent'
          : 'anonymous';

      const result = engine.upsertConsent(decoded.uid, {
        consentAccepted: Boolean(consentAccepted),
        consentVersion: typeof consentVersion === 'string' ? consentVersion : 'v1.0',
        appLanguage: appLanguage === 'en' ? 'en' : 'id',
        accountType,
      });
      return res.json(result);
    } catch (err: any) {
      return res.status(err?.status || 500).json({ error: err?.message || 'Consent update failed' });
    }
  });

  // Revoke consent & delete participant monitoring data (financial localStorage unaffected)
  router.delete('/monitoring/consent', async (req, res) => {
    try {
      const decoded = await engine.verifyParticipantOrAnonymousRequest(
        req.headers.authorization,
        req.headers['x-cukup-anonymous-id']
      );
      const result = engine.revokeAndDeleteParticipant(decoded.uid);
      return res.json({ ok: true, ...result });
    } catch (err: any) {
      return res.status(err?.status || 500).json({ error: err?.message || 'Revoke failed' });
    }
  });

  // Record one non-PII feature usage event
  router.post('/monitoring/events', async (req, res) => {
    try {
      const decoded = await engine.verifyParticipantOrAnonymousRequest(
        req.headers.authorization,
        req.headers['x-cukup-anonymous-id']
      );
      assertNoPiiBody(req.body);
      const { featureKey, actionType, appMode, appLanguage, subTab } = req.body || {};
      const result = engine.recordFeatureEvent(decoded.uid, {
        featureKey,
        actionType,
        appMode,
        appLanguage,
        subTab,
      });
      return res.json(result);
    } catch (err: any) {
      return res.status(err?.status || 500).json({ error: err?.message || 'Event recording failed' });
    }
  });

  // Submit D0 / D7 / D30 / D90 / D180 Pilot Impact Survey (non-financial)
  router.post('/monitoring/impact', async (req, res) => {
    try {
      const decoded = await engine.verifyParticipantOrAnonymousRequest(
        req.headers.authorization,
        req.headers['x-cukup-anonymous-id']
      );
      assertNoPiiBody(req.body);
      const body = (req.body || {}) as PilotImpactInput;
      const result = engine.recordPilotImpact(decoded.uid, body);
      return res.json(result);
    } catch (err: any) {
      return res.status(err?.status || 500).json({ error: err?.message || 'Impact submission failed' });
    }
  });

  // Register safe anonymous-to-permanent account migration
  router.post('/monitoring/migration', async (req, res) => {
    try {
      const decoded = await engine.verifyParticipantToken(req.headers.authorization);
      const { previousUid, method } = req.body || {};
      const result = engine.recordIdentityMigration(decoded.uid, {
        previousUid,
        method: method === 'firebase_link' ? 'firebase_link' : 'verified_mapping',
        emailVerified: Boolean(decoded.email_verified),
      });
      return res.json(result);
    } catch (err: any) {
      return res.status(err?.status || 500).json({ error: err?.message || 'Migration failed' });
    }
  });

  // Record sanitized client system health signal (requires valid participant UUID or Firebase token)
  router.post('/monitoring/health-signal', async (req, res) => {
    try {
      await engine.verifyParticipantOrAnonymousRequest(
        req.headers.authorization,
        req.headers['x-cukup-anonymous-id']
      );
      const body = (req.body || {}) as SystemHealthSignalInput;
      if (!['app_error', 'auth_failure', 'storage_failure'].includes(body.category)) {
        return res.status(400).json({ error: 'Invalid health signal category' });
      }
      engine.recordHealthSignal(body);
      return res.json({ recorded: true });
    } catch (err: any) {
      return res.status(err?.status || 500).json({ error: err?.message || 'Health signal failed' });
    }
  });

  // --- FOUNDER ADMIN ENDPOINTS (DENY BY DEFAULT) ---

  router.get('/founder/status', async (req, res) => {
    const securityReady = engine.isSecurityReady();
    const collectionEnabled = engine.isCollectionEnabled();
    if (!securityReady) {
      return res.json({
        securityReady: false,
        collectionEnabled,
        authorized: false,
        reason: 'FOUNDER_ADMIN_EMAILS belum dikonfigurasi pada backend.',
      });
    }
    try {
      const admin = await engine.verifyAdminToken(req.headers.authorization);
      return res.json({
        securityReady: true,
        collectionEnabled,
        authorized: true,
        adminEmail: admin.email,
      });
    } catch (err: any) {
      return res.status(err?.status || 403).json({
        securityReady: true,
        collectionEnabled,
        authorized: false,
        reason: err?.message || 'Admin login required',
      });
    }
  });

  router.get('/founder/dashboard', async (req, res) => {
    try {
      await engine.verifyAdminToken(req.headers.authorization);
      return res.json(engine.getDashboardReport());
    } catch (err: any) {
      return res.status(err?.status || 403).json({
        error: err?.message || 'Forbidden',
        code: err?.code || 'FORBIDDEN',
        securityReady: engine.isSecurityReady(),
      });
    }
  });

  router.post('/founder/kill-switch', async (req, res) => {
    try {
      const admin = await engine.verifyAdminToken(req.headers.authorization);
      const { enabled, reason } = req.body || {};
      const lifecycle = engine.setKillSwitch(Boolean(enabled), String(reason || ''), admin.uid);
      return res.json({ ok: true, lifecycle });
    } catch (err: any) {
      return res.status(err?.status || 403).json({
        error: err?.message || 'Forbidden',
        securityReady: engine.isSecurityReady(),
      });
    }
  });

  router.get('/founder/export', async (req, res) => {
    try {
      await engine.verifyAdminToken(req.headers.authorization);
      const report = engine.getDashboardReport();
      const format = req.query.format === 'csv' ? 'csv' : 'json';
      if (format === 'csv') {
        const lines: string[] = [
          'section,key,value_1,value_2,value_3',
          `summary,consentedParticipants,${report.summary.consentedParticipants},,`,
          `summary,registeredAnonymousIds,${report.summary.registeredAnonymousIds},,`,
          `summary,dau_wau_mau,${report.summary.dau},${report.summary.wau},${report.summary.mau}`,
          `summary,retention_d7_d30_d90_d180,${report.summary.retentionD7Percent}%,${report.summary.retentionD30Percent}%,${report.summary.retentionD90Percent}%|${report.summary.retentionD180Percent}%`,
          ...report.featureUsage.map(
            (f) => `feature,${f.featureKey},${f.totalEvents},${f.uniqueUsers},${f.trendPercent}%`
          ),
          `ai,requests_success_fail,${report.aiUsage.totalRequests},${report.aiUsage.successfulRequests},${report.aiUsage.failedRequests}`,
          `ai,tokens_in_out_total,${report.aiUsage.totalInputTokens},${report.aiUsage.totalOutputTokens},${report.aiUsage.totalTokens}`,
          ...report.pilotImpact.map(
            (p) =>
              `impact,${p.checkpoint},${p.respondents},confidence=${p.avgFinancialConfidence},stress=${p.avgStressLevel}|help=${p.avgPerceivedHelpfulness}`
          ),
        ];
        res.setHeader('Content-Type', 'text/csv; charset=utf-8');
        return res.send(lines.join('\n'));
      }
      return res.json({
        exportedAt: new Date().toISOString(),
        privacyGuarantee: 'Zero PII and zero personal financial transactions included.',
        report,
      });
    } catch (err: any) {
      return res.status(err?.status || 403).json({
        error: err?.message || 'Forbidden',
        securityReady: engine.isSecurityReady(),
      });
    }
  });

  router.post('/founder/cleanup', async (req, res) => {
    try {
      const admin = await engine.verifyAdminToken(req.headers.authorization);
      const { category, confirmationText, overrideLegalHold } = req.body || {};
      const entry = engine.executeCleanupCategory(
        category as CleanupCategory,
        admin.uid,
        String(confirmationText || ''),
        Boolean(overrideLegalHold)
      );
      return res.json({ ok: true, entry, report: engine.getDashboardReport() });
    } catch (err: any) {
      return res.status(err?.status || 403).json({
        error: err?.message || 'Cleanup failed',
        securityReady: engine.isSecurityReady(),
      });
    }
  });

  return router;
}
