import React, { useEffect, useState } from 'react';
import {
  Activity,
  AlertOctagon,
  BarChart3,
  Cpu,
  Download,
  Lock,
  LogIn,
  LogOut,
  Power,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import {
  buildClientDemoFounderReport,
  signInFounderAdmin,
  signOutFounderAdmin,
  subscribeFounderAuthState,
} from '../monitoring/monitoringClient';
import { founderAuth } from '../monitoring/firebaseClient';
import { CleanupCategory, FounderDashboardReport } from '../monitoring/types';

interface FounderDashboardModalProps {
  isOpen: boolean;
  onClose: () => void;
}

type FounderSubTab = 'overview' | 'features' | 'ai_health' | 'impact_migration' | 'cleanup';

export const FounderDashboardModal: React.FC<FounderDashboardModalProps> = ({ isOpen, onClose }) => {
  const [subTab, setSubTab] = useState<FounderSubTab>('overview');
  const [securityReady, setSecurityReady] = useState<boolean>(false);
  const [authorized, setAuthorized] = useState<boolean>(false);
  const [adminEmail, setAdminEmail] = useState<string>('');
  const [statusReason, setStatusReason] = useState<string>('');
  const [useDemoSimulation, setUseDemoSimulation] = useState<boolean>(false);
  const [report, setReport] = useState<FounderDashboardReport | null>(null);
  const [loading, setLoading] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string>('');

  // Lifecycle & Cleanup states
  const [killReason, setKillReason] = useState<string>('Pilot kompetisi selesai');
  const [cleanupCategory, setCleanupCategory] = useState<CleanupCategory>('event_logs');
  const [cleanupConfirmText, setCleanupConfirmText] = useState<string>('');
  const [overrideLegalHold, setOverrideLegalHold] = useState<boolean>(false);
  const [actionNotice, setActionNotice] = useState<string>('');

  const loadFounderStatusAndData = async () => {
    setLoading(true);
    setErrorMsg('');
    try {
      const headers: Record<string, string> = {};
      if (founderAuth) {
        await founderAuth.authStateReady();
        if (founderAuth.currentUser) {
          const token = await founderAuth.currentUser.getIdToken();
          headers.Authorization = `Bearer ${token}`;
        }
      }

      const statusRes = await fetch('/api/founder/status', { headers });
      const statusData = await statusRes.json().catch(() => ({}));
      setSecurityReady(Boolean(statusData.securityReady));
      setAuthorized(Boolean(statusData.authorized));
      setAdminEmail(statusData.adminEmail || '');
      setStatusReason(statusData.reason || '');

      if (useDemoSimulation) {
        setReport(buildClientDemoFounderReport(Boolean(statusData.securityReady)));
        setLoading(false);
        return;
      }

      if (statusData.securityReady && statusData.authorized) {
        const dashRes = await fetch('/api/founder/dashboard', { headers });
        if (dashRes.ok) {
          const dashData = await dashRes.json();
          setReport(dashData);
        } else {
          const err = await dashRes.json().catch(() => ({}));
          setErrorMsg(err.error || 'Akses dashboard ditolak oleh backend.');
          setReport(null);
        }
      } else {
        setReport(null);
      }
    } catch {
      setErrorMsg('Gagal memeriksa status keamanan Founder Monitoring.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!isOpen) return;
    void loadFounderStatusAndData();
    const unsub = subscribeFounderAuthState(() => {
      if (isOpen) {
        void loadFounderStatusAndData();
      }
    });
    return () => unsub();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, useDemoSimulation]);

  if (!isOpen) return null;

  const handleLogin = async () => {
    setErrorMsg('');
    const res = await signInFounderAdmin();
    if (!res.ok) {
      setErrorMsg(res.error || 'Login Founder gagal.');
      return;
    }
    await loadFounderStatusAndData();
  };

  const handleLogout = async () => {
    await signOutFounderAdmin();
    setAuthorized(false);
    setAdminEmail('');
    setReport(null);
  };

  const handleToggleKillSwitch = async (nextEnabled: boolean) => {
    if (!founderAuth?.currentUser || useDemoSimulation) return;
    setActionNotice('');
    setErrorMsg('');
    try {
      const token = await founderAuth.currentUser.getIdToken();
      const res = await fetch('/api/founder/kill-switch', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          enabled: nextEnabled,
          reason: nextEnabled ? 'Diaktifkan kembali oleh Founder' : killReason,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || 'Gagal mengubah kill-switch.');
        return;
      }
      setActionNotice(
        nextEnabled
          ? 'Pengumpulan analytics monitoring diaktifkan kembali.'
          : 'Kill-switch aktif: pengumpulan analytics dihentikan tanpa mengganggu aplikasi CUKUP.'
      );
      await loadFounderStatusAndData();
    } catch {
      setErrorMsg('Gagal memperbarui kill-switch.');
    }
  };

  const handleExportReport = async (format: 'json' | 'csv') => {
    setErrorMsg('');
    if (useDemoSimulation && report) {
      const blob = new Blob([JSON.stringify(report, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `cukup-founder-demo-report.${format === 'csv' ? 'json' : 'json'}`;
      a.click();
      URL.revokeObjectURL(url);
      return;
    }
    if (!founderAuth?.currentUser) return;
    const token = await founderAuth.currentUser.getIdToken();
    const res = await fetch(`/api/founder/export?format=${format}`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!res.ok) {
      setErrorMsg('Gagal mengunduh laporan final pilot.');
      return;
    }
    const content = await res.text();
    const blob = new Blob([content], {
      type: format === 'csv' ? 'text/csv;charset=utf-8' : 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `cukup-pilot-report-${new Date().toISOString().slice(0, 10)}.${format}`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleCleanup = async () => {
    if (!founderAuth?.currentUser || useDemoSimulation) return;
    setActionNotice('');
    setErrorMsg('');
    const token = await founderAuth.currentUser.getIdToken();
    const res = await fetch('/api/founder/cleanup', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        category: cleanupCategory,
        confirmationText: cleanupConfirmText,
        overrideLegalHold,
      }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      setErrorMsg(data.error || 'Pembersihan gagal.');
      return;
    }
    setCleanupConfirmText('');
    setActionNotice(
      `Pembersihan kategori "${cleanupCategory}" selesai (${data.entry?.deletedCount ?? 0} catatan dihapus). Saldo & transaksi pengguna tidak tersentuh.`
    );
    await loadFounderStatusAndData();
  };

  const maxActivity = Math.max(1, ...(report?.sixMonthSeries.map((m) => m.totalActivities) || [1]));
  const maxCumulative = Math.max(1, ...(report?.sixMonthSeries.map((m) => m.cumulativeUsers) || [1]));

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 backdrop-blur-xs p-2 sm:p-4">
      <div className="w-full max-w-4xl bg-[#F7F5EE] text-[#192A24] rounded-2xl border border-[#1B5E43]/30 shadow-2xl overflow-hidden max-h-[94vh] flex flex-col">
        {/* Top Bar */}
        <div className="bg-[#0F382A] text-[#F7F5EE] px-4 py-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-[#144734] border border-[#C59B27]/50 flex items-center justify-center">
              <BarChart3 className="w-4 h-4 text-[#C59B27]" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-sm sm:text-base font-bold text-[#F9F3DC]">
                  CUKUP Founder Monitoring System
                </h2>
                {!securityReady && (
                  <span className="text-[10px] font-extrabold px-2 py-0.5 rounded bg-rose-600 text-white uppercase tracking-wider">
                    SECURITY NOT READY
                  </span>
                )}
                {useDemoSimulation && (
                  <span className="text-[10px] font-extrabold px-2 py-0.5 rounded bg-[#C59B27] text-[#0F382A] uppercase tracking-wider">
                    DATA DEMO
                  </span>
                )}
              </div>
              <p className="text-[11px] text-[#A3B8AD]">
                Pilot Evaluation &amp; System Telemetry (Dubai AI Agent 2027) — Internal Admin Only
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={() => setUseDemoSimulation((v) => !v)}
              className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold border transition-colors ${
                useDemoSimulation
                  ? 'bg-[#C59B27] text-[#0F382A] border-[#C59B27]'
                  : 'bg-[#144734] text-[#F9F3DC] border-[#2B7A58] hover:bg-[#1B5E43]'
              }`}
            >
              {useDemoSimulation ? 'Keluar Mode DATA DEMO' : 'Pratinjau DATA DEMO'}
            </button>
            {authorized ? (
              <button
                onClick={handleLogout}
                className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-semibold bg-[#144734] border border-[#2B7A58] text-[#F9F3DC]"
              >
                <LogOut className="w-3.5 h-3.5 text-[#C59B27]" />
                <span className="hidden sm:inline">{adminEmail}</span>
              </button>
            ) : (
              <button
                onClick={handleLogin}
                className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-bold bg-[#C59B27] text-[#0F382A]"
              >
                <LogIn className="w-3.5 h-3.5" />
                <span>Login Google Founder</span>
              </button>
            )}
            <button
              onClick={onClose}
              aria-label="Close"
              className="w-8 h-8 rounded-lg bg-[#144734] hover:bg-[#1A573F] flex items-center justify-center text-[#F9F3DC]"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Unmistakable Banners */}
        {!securityReady && (
          <div className="bg-rose-700 text-white px-4 py-2 text-xs font-semibold flex items-center gap-2">
            <ShieldAlert className="w-4 h-4 shrink-0" />
            <span>
              SECURITY NOT READY — Variabel lingkungan server <code>FOUNDER_ADMIN_EMAILS</code> belum dikonfigurasi. Endpoint data nyata <code>/api/founder/*</code> berada dalam kondisi fail-closed (menolak semua akses).
            </span>
          </div>
        )}
        {useDemoSimulation && (
          <div className="bg-amber-400 text-[#0F382A] px-4 py-2 text-xs font-extrabold flex items-center gap-2">
            <AlertOctagon className="w-4 h-4 shrink-0" />
            <span>
              DATA DEMO — SIMULASI BUKAN DATA PESERTA NYATA. Angka di bawah hanya untuk pratinjau visual dan pengujian tampilan.
            </span>
          </div>
        )}

        {/* Navigation Tabs (only when report is visible) */}
        {report && (
          <div className="flex overflow-x-auto bg-white border-b border-[#1B5E43]/15 px-3 pt-2 gap-3 text-xs font-bold shrink-0">
            {[
              { id: 'overview', label: 'Ringkasan & 6 Bulan' },
              { id: 'features', label: '12 Fitur CUKUP' },
              { id: 'ai_health', label: 'AI & System Health' },
              { id: 'impact_migration', label: 'Dampak D0–D180 & Migrasi' },
              { id: 'cleanup', label: 'Pasca-Kompetisi' },
            ].map((t) => (
              <button
                key={t.id}
                onClick={() => setSubTab(t.id as FounderSubTab)}
                className={`pb-2 whitespace-nowrap border-b-2 transition-colors ${
                  subTab === t.id
                    ? 'border-[#0F382A] text-[#0F382A]'
                    : 'border-transparent text-[#6A7F75] hover:text-[#192A24]'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
        )}

        {/* Content Body */}
        <div className="p-4 overflow-y-auto space-y-4 flex-1 text-xs">
          {loading && (
            <div className="flex items-center justify-center py-8 gap-2 text-[#4A6156]">
              <RefreshCw className="w-4 h-4 animate-spin" />
              <span>Memeriksa verifikasi &amp; memuat metrik...</span>
            </div>
          )}

          {errorMsg && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-900 font-medium">
              {errorMsg}
            </div>
          )}

          {actionNotice && (
            <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900 font-medium">
              {actionNotice}
            </div>
          )}

          {!loading && !report && (
            <div className="bg-white rounded-2xl border border-[#1B5E43]/20 p-6 text-center space-y-3">
              <Lock className="w-8 h-8 text-[#C59B27] mx-auto" />
              <h3 className="text-base font-bold text-[#0F382A]">
                Dashboard Terkunci (Otorisasi Admin Terpisah)
              </h3>
              <p className="text-[#4A6156] max-w-lg mx-auto leading-relaxed">
                {statusReason ||
                  'Masuk menggunakan akun Google terverifikasi yang terdaftar di FOUNDER_ADMIN_EMAILS pada backend, atau aktifkan pratinjau DATA DEMO untuk melihat simulasi dashboard.'}
              </p>
              <div className="flex flex-wrap justify-center gap-2 pt-2">
                <button
                  onClick={handleLogin}
                  className="px-4 py-2 rounded-xl bg-[#0F382A] text-[#F9F3DC] font-bold"
                >
                  Masuk Google Founder Admin
                </button>
                <button
                  onClick={() => setUseDemoSimulation(true)}
                  className="px-4 py-2 rounded-xl bg-[#EFECE1] text-[#0F382A] border border-[#1B5E43]/20 font-bold"
                >
                  Buka Simulasi DATA DEMO
                </button>
              </div>
            </div>
          )}

          {!loading && report && subTab === 'overview' && (
            <div className="space-y-4">
              {/* Top KPI Cards */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                <div className="bg-white p-3 rounded-xl border border-[#1B5E43]/15">
                  <p className="text-[11px] text-[#5B7065]">Peserta Pilot (Consent)</p>
                  <p className="text-xl font-extrabold text-[#0F382A]">
                    {report.summary.consentedParticipants}
                  </p>
                  <p className="text-[10px] text-[#6A7F75]">
                    {report.summary.registeredAnonymousIds} Anonim · {report.summary.linkedPermanentAccounts} Permanen
                  </p>
                </div>
                <div className="bg-white p-3 rounded-xl border border-[#1B5E43]/15">
                  <p className="text-[11px] text-[#5B7065]">DAU / WAU / MAU</p>
                  <p className="text-xl font-extrabold text-[#0F382A]">
                    {report.summary.dau} / {report.summary.wau} / {report.summary.mau}
                  </p>
                  <p className="text-[10px] text-[#6A7F75]">
                    Aktif 7h: {report.summary.activeUsersLast7d} · Pasif: {report.summary.inactiveConsentedUsers}
                  </p>
                </div>
                <div className="bg-white p-3 rounded-xl border border-[#1B5E43]/15">
                  <p className="text-[11px] text-[#5B7065]">Retensi D7 / D30</p>
                  <p className="text-xl font-extrabold text-[#0F382A]">
                    {report.summary.retentionD7Percent}% / {report.summary.retentionD30Percent}%
                  </p>
                  <p className="text-[10px] text-[#6A7F75]">
                    D90: {report.summary.retentionD90Percent}% · D180: {report.summary.retentionD180Percent}%
                  </p>
                </div>
                <div className="bg-white p-3 rounded-xl border border-[#1B5E43]/15">
                  <p className="text-[11px] text-[#5B7065]">Total Aktivitas Fitur</p>
                  <p className="text-xl font-extrabold text-[#0F382A]">
                    {report.summary.totalAppActivities.toLocaleString('id-ID')}
                  </p>
                  <p className="text-[10px] text-[#6A7F75]">Zero PII &amp; Zero Data Finansial</p>
                </div>
              </div>

              {/* Charts Row */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {/* 6-Month Activity Bar Chart */}
                <div className="bg-white p-3.5 rounded-xl border border-[#1B5E43]/15 space-y-2">
                  <p className="font-bold text-[#0F382A]">Grafik Aktivitas 6 Bulan Terakhir</p>
                  <div className="flex items-end gap-2 h-36 pt-4">
                    {report.sixMonthSeries.map((pt) => {
                      const heightPct = Math.max(8, Math.round((pt.totalActivities / maxActivity) * 100));
                      return (
                        <div key={pt.month} className="flex-1 flex flex-col items-center gap-1 h-full justify-end">
                          <span className="text-[10px] font-bold text-[#0F382A]">{pt.totalActivities}</span>
                          <div
                            className="w-full rounded-t-md bg-[#0F382A] transition-all"
                            style={{ height: `${heightPct}%` }}
                          />
                          <span className="text-[10px] text-[#5B7065]">{pt.label}</span>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* 6-Month User Growth Chart */}
                <div className="bg-white p-3.5 rounded-xl border border-[#1B5E43]/15 space-y-2">
                  <p className="font-bold text-[#0F382A]">Pertumbuhan Peserta Terdaftar &amp; Aktif (6 Bulan)</p>
                  <div className="flex items-end gap-2 h-36 pt-4">
                    {report.sixMonthSeries.map((pt) => {
                      const cumPct = Math.max(8, Math.round((pt.cumulativeUsers / maxCumulative) * 100));
                      const actPct = Math.max(6, Math.round((pt.activeUsers / maxCumulative) * 100));
                      return (
                        <div key={pt.month} className="flex-1 flex flex-col items-center gap-1 h-full justify-end">
                          <span className="text-[10px] font-bold text-[#1B5E43]">
                            {pt.activeUsers}/{pt.cumulativeUsers}
                          </span>
                          <div className="w-full flex items-end gap-0.5 h-full">
                            <div
                              className="flex-1 rounded-t-sm bg-[#C59B27]"
                              style={{ height: `${cumPct}%` }}
                              title="Kumulatif peserta"
                            />
                            <div
                              className="flex-1 rounded-t-sm bg-[#1B5E43]"
                              style={{ height: `${actPct}%` }}
                              title="Pengguna aktif bulanan"
                            />
                          </div>
                          <span className="text-[10px] text-[#5B7065]">{pt.label}</span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>
          )}

          {!loading && report && subTab === 'features' && (
            <div className="bg-white rounded-xl border border-[#1B5E43]/15 overflow-hidden">
              <div className="p-3.5 border-b border-[#1B5E43]/10 flex items-center justify-between">
                <p className="font-bold text-[#0F382A]">Pemakaian 12 Fitur Utama CUKUP</p>
                <span className="text-[11px] text-[#5B7065]">Metadata Non-PII</span>
              </div>
              <div className="divide-y divide-[#1B5E43]/10">
                {report.featureUsage.map((f) => (
                  <div key={f.featureKey} className="px-3.5 py-2.5 flex items-center justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <p className="font-bold text-[#0F382A] truncate">{f.label}</p>
                      <p className="text-[10px] font-mono text-[#6A7F75]">{f.featureKey}</p>
                    </div>
                    <div className="text-right">
                      <p className="font-extrabold text-[#0F382A]">{f.totalEvents}x</p>
                      <p className="text-[10px] text-[#5B7065]">{f.uniqueUsers} pengguna unik</p>
                    </div>
                    <span
                      className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                        f.trendPercent >= 0
                          ? 'bg-emerald-100 text-emerald-800'
                          : 'bg-rose-100 text-rose-800'
                      }`}
                    >
                      {f.trendPercent >= 0 ? `+${f.trendPercent}%` : `${f.trendPercent}%`} (7h)
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {!loading && report && subTab === 'ai_health' && (
            <div className="space-y-4">
              {/* AI Usage Telemetry */}
              <div className="bg-white rounded-xl border border-[#1B5E43]/15 p-3.5 space-y-3">
                <div className="flex items-center justify-between">
                  <p className="font-bold text-[#0F382A] flex items-center gap-1.5">
                    <Cpu className="w-4 h-4 text-[#C59B27]" />
                    AI Usage Monitoring (Agregat Server — Zero Prompts)
                  </p>
                  <span className="text-[11px] font-bold text-[#1B5E43]">
                    Kuota Harian ~{report.aiUsage.estimatedDailyQuotaUsedPercent}%
                  </span>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  <div className="bg-[#F7F5EE] p-2.5 rounded-lg">
                    <p className="text-[10px] text-[#5B7065]">Total Request AI</p>
                    <p className="font-extrabold text-sm text-[#0F382A]">{report.aiUsage.totalRequests}</p>
                    <p className="text-[10px] text-[#6A7F75]">
                      Sukses {report.aiUsage.successfulRequests} · Gagal {report.aiUsage.failedRequests}
                    </p>
                  </div>
                  <div className="bg-[#F7F5EE] p-2.5 rounded-lg">
                    <p className="text-[10px] text-[#5B7065]">Token Input / Output</p>
                    <p className="font-extrabold text-sm text-[#0F382A]">
                      {report.aiUsage.totalTokens.toLocaleString('id-ID')}
                    </p>
                    <p className="text-[10px] text-[#6A7F75]">
                      In {report.aiUsage.totalInputTokens.toLocaleString('id-ID')} · Out{' '}
                      {report.aiUsage.totalOutputTokens.toLocaleString('id-ID')}
                    </p>
                  </div>
                  <div className="bg-[#F7F5EE] p-2.5 rounded-lg">
                    <p className="text-[10px] text-[#5B7065]">Latensi Rata-rata AI</p>
                    <p className="font-extrabold text-sm text-[#0F382A]">{report.aiUsage.avgLatencyMs} ms</p>
                    <p className="text-[10px] text-[#6A7F75]">Fallback: {report.aiUsage.fallbackResponses}x</p>
                  </div>
                  <div className="bg-[#F7F5EE] p-2.5 rounded-lg">
                    <p className="text-[10px] text-[#5B7065]">Latensi Backend (Avg / P95)</p>
                    <p className="font-extrabold text-sm text-[#0F382A]">
                      {report.systemHealth.avgBackendLatencyMs} / {report.systemHealth.p95BackendLatencyMs} ms
                    </p>
                    <p className="text-[10px] text-[#6A7F75]">
                      Req Cloud Run ~{report.systemHealth.estimatedCloudRunRequests}
                    </p>
                  </div>
                </div>

                {report.aiUsage.modelBreakdown.length > 0 && (
                  <div className="space-y-1">
                    <p className="font-semibold text-[#0F382A]">Pemakaian per Model</p>
                    {report.aiUsage.modelBreakdown.map((m) => (
                      <div
                        key={m.model}
                        className="flex justify-between items-center bg-[#F7F5EE] px-2.5 py-1.5 rounded-lg text-[11px]"
                      >
                        <span className="font-mono font-bold">{m.model}</span>
                        <span>
                          {m.requests} req · {(m.inputTokens + m.outputTokens).toLocaleString('id-ID')} tok ·{' '}
                          {m.avgLatencyMs}ms
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* System Health & Free-Tier Alerts */}
              <div className="bg-white rounded-xl border border-[#1B5E43]/15 p-3.5 space-y-2.5">
                <p className="font-bold text-[#0F382A] flex items-center gap-1.5">
                  <Activity className="w-4 h-4 text-[#C59B27]" />
                  System Health &amp; Peringatan Free-Tier
                </p>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px]">
                  <div className="p-2 rounded-lg bg-[#F7F5EE]">
                    App Error: <strong>{report.systemHealth.appErrorsCount}</strong>
                  </div>
                  <div className="p-2 rounded-lg bg-[#F7F5EE]">
                    Auth Failure: <strong>{report.systemHealth.authFailuresCount}</strong>
                  </div>
                  <div className="p-2 rounded-lg bg-[#F7F5EE]">
                    Firestore Reads ~<strong>{report.systemHealth.estimatedFirestoreReads}</strong>
                  </div>
                  <div className="p-2 rounded-lg bg-[#F7F5EE]">
                    Firestore Writes ~<strong>{report.systemHealth.estimatedFirestoreWrites}</strong>
                  </div>
                </div>
                {report.systemHealth.freeTierWarnings.map((w, idx) => (
                  <div
                    key={idx}
                    className={`p-2.5 rounded-lg text-[11px] font-medium border ${
                      w.level === 'critical'
                        ? 'bg-rose-50 border-rose-200 text-rose-900'
                        : w.level === 'warning'
                        ? 'bg-amber-50 border-amber-200 text-amber-900'
                        : 'bg-emerald-50 border-emerald-200 text-emerald-900'
                    }`}
                  >
                    {w.message}
                  </div>
                ))}
              </div>
            </div>
          )}

          {!loading && report && subTab === 'impact_migration' && (
            <div className="space-y-4">
              <div className="bg-white rounded-xl border border-[#1B5E43]/15 p-3.5 space-y-2">
                <p className="font-bold text-[#0F382A]">
                  Evaluasi Dampak Pilot (D0, D7, D30, D90, D180) — Agregat Terpisah dari Finansial
                </p>
                <div className="divide-y divide-[#1B5E43]/10">
                  {report.pilotImpact.map((p) => (
                    <div key={p.checkpoint} className="py-2 flex items-center justify-between text-[11px]">
                      <span className="font-bold text-[#0F382A] w-12">{p.checkpoint}</span>
                      <span>Responden: {p.respondents}</span>
                      <span>Percaya Diri: {p.avgFinancialConfidence}/5</span>
                      <span>Stres: {p.avgStressLevel}/5</span>
                      <span>Manfaat: {p.avgPerceivedHelpfulness}/5</span>
                    </div>
                  ))}
                </div>
              </div>

              <div className="bg-white rounded-xl border border-[#1B5E43]/15 p-3.5 space-y-2">
                <p className="font-bold text-[#0F382A] flex items-center gap-1.5">
                  <Users className="w-4 h-4 text-[#C59B27]" />
                  Arsitektur Migrasi Akun Permanen &amp; FamilySpace
                </p>
                <p className="text-[11px] text-[#4A6156] leading-relaxed">
                  Identitas individu (<code>participantUid</code>) dipisahkan tegas dari{' '}
                  <code>FamilySpace</code> (`family_spaces/{'{spaceId}'}/members/{'{uid}'}` dengan peran{' '}
                  <code>owner | editor | viewer</code>). Migrasi memakai Firebase Account Linking atau{' '}
                  <code>identity_migrations</code> terverifikasi—tanpa penggabungan otomatis tidak terverifikasi.
                </p>
                <div className="grid grid-cols-3 gap-2 text-[11px]">
                  <div className="p-2 rounded-lg bg-[#F7F5EE]">
                    Anonim: <strong>{report.migrationStatus.anonymousIdentitiesCount}</strong>
                  </div>
                  <div className="p-2 rounded-lg bg-[#F7F5EE]">
                    Akun Tertaut: <strong>{report.migrationStatus.linkedPermanentCount}</strong>
                  </div>
                  <div className="p-2 rounded-lg bg-[#F7F5EE]">
                    Log Migrasi: <strong>{report.migrationStatus.identityMigrationsCount}</strong>
                  </div>
                </div>
              </div>
            </div>
          )}

          {!loading && report && subTab === 'cleanup' && (
            <div className="space-y-4">
              {/* Kill-switch */}
              <div className="bg-white rounded-xl border border-[#1B5E43]/15 p-3.5 space-y-2.5">
                <div className="flex items-center justify-between">
                  <p className="font-bold text-[#0F382A] flex items-center gap-1.5">
                    <Power className="w-4 h-4 text-[#C59B27]" />
                    Kill-Switch Pengumpulan Analytics
                  </p>
                  <span
                    className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                      report.lifecycle.collectionEnabled
                        ? 'bg-emerald-100 text-emerald-800'
                        : 'bg-rose-100 text-rose-800'
                    }`}
                  >
                    {report.lifecycle.collectionEnabled ? 'AKTIF' : 'DIHENTIKAN'}
                  </span>
                </div>
                <p className="text-[11px] text-[#4A6156]">
                  Mematikan pengumpulan telemetry pasca-pilot/kompetisi tanpa memengaruhi fitur keuangan utama CUKUP pengguna.
                </p>
                {!useDemoSimulation && (
                  <div className="flex flex-wrap gap-2">
                    <input
                      type="text"
                      value={killReason}
                      onChange={(e) => setKillReason(e.target.value)}
                      placeholder="Alasan jeda monitoring..."
                      className="flex-1 min-w-[180px] px-2.5 py-1.5 rounded-lg border border-[#1B5E43]/25 bg-[#F7F5EE]"
                    />
                    <button
                      onClick={() => handleToggleKillSwitch(!report.lifecycle.collectionEnabled)}
                      className={`px-3 py-1.5 rounded-lg font-bold text-white ${
                        report.lifecycle.collectionEnabled ? 'bg-rose-700' : 'bg-[#0F382A]'
                      }`}
                    >
                      {report.lifecycle.collectionEnabled ? 'Hentikan Monitoring' : 'Aktifkan Kembali'}
                    </button>
                  </div>
                )}
              </div>

              {/* Export Final Pilot Report */}
              <div className="bg-white rounded-xl border border-[#1B5E43]/15 p-3.5 space-y-2">
                <p className="font-bold text-[#0F382A] flex items-center gap-1.5">
                  <Download className="w-4 h-4 text-[#C59B27]" />
                  Ekspor Laporan Akhir Pilot &amp; Kompetisi (Sebelum Penghapusan)
                </p>
                <div className="flex gap-2">
                  <button
                    onClick={() => handleExportReport('json')}
                    className="px-3 py-2 rounded-lg bg-[#0F382A] text-[#F9F3DC] font-bold"
                  >
                    Unduh Laporan JSON
                  </button>
                  <button
                    onClick={() => handleExportReport('csv')}
                    className="px-3 py-2 rounded-lg bg-[#144734] text-[#F9F3DC] font-bold"
                  >
                    Unduh Ringkasan CSV
                  </button>
                </div>
              </div>

              {/* Category-Based Cleanup with Retention Guard */}
              <div className="bg-rose-50 rounded-xl border border-rose-200 p-3.5 space-y-2.5">
                <p className="font-bold text-rose-900 flex items-center gap-1.5">
                  <Trash2 className="w-4 h-4 text-rose-700" />
                  Penghapusan Terkontrol Per Kategori (Pasca-Kompetisi)
                </p>
                <p className="text-[11px] text-rose-800">
                  Penghapusan otomatis hanya berdasarkan tanggal Grand Final ({report.lifecycle.grandFinalTargetDate}) DINONAKTIFKAN (`autoDeleteEnabled: false`). Penghapusan data keuangan lokal pengguna, saldo, atau FamilySpace tidak pernah dilakukan di sini.
                </p>
                {!useDemoSimulation && (
                  <>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <select
                        value={cleanupCategory}
                        onChange={(e) => setCleanupCategory(e.target.value as CleanupCategory)}
                        className="px-2.5 py-1.5 rounded-lg border border-rose-300 bg-white"
                      >
                        <option value="event_logs">Log Aktivitas (event_logs)</option>
                        <option value="anonymous_identities">Identitas Anonim Pilot (anonymous_identities)</option>
                        <option value="impact_surveys">Survei Dampak D0-D180 (impact_surveys)</option>
                        <option value="ai_health_aggregates">Agregat AI &amp; Health (ai_health_aggregates)</option>
                      </select>
                      <input
                        type="text"
                        value={cleanupConfirmText}
                        onChange={(e) => setCleanupConfirmText(e.target.value)}
                        placeholder={`Ketik HAPUS_${cleanupCategory.toUpperCase()}`}
                        className="px-2.5 py-1.5 rounded-lg border border-rose-300 bg-white font-mono"
                      />
                    </div>
                    <label className="flex items-center gap-2 text-[11px] text-rose-900">
                      <input
                        type="checkbox"
                        checked={overrideLegalHold}
                        onChange={(e) => setOverrideLegalHold(e.target.checked)}
                      />
                      <span>
                        Saya mengonfirmasi masa verifikasi kompetisi/audit sudah selesai dan laporan final telah diekspor.
                      </span>
                    </label>
                    <button
                      onClick={handleCleanup}
                      className="px-3.5 py-2 rounded-lg bg-rose-700 hover:bg-rose-800 text-white font-bold"
                    >
                      Jalankan Pembersihan Kategori Terpilih
                    </button>
                  </>
                )}
              </div>

              {report.lifecycle.lastCleanupAudit.length > 0 && (
                <div className="bg-white rounded-xl border border-[#1B5E43]/15 p-3.5 space-y-1.5">
                  <p className="font-bold text-[#0F382A] flex items-center gap-1.5">
                    <ShieldCheck className="w-4 h-4 text-[#C59B27]" />
                    Audit Trail Pembersihan &amp; Siklus Hidup
                  </p>
                  {report.lifecycle.lastCleanupAudit.map((a) => (
                    <div key={a.id} className="text-[11px] text-[#4A6156] flex justify-between border-b border-[#1B5E43]/10 py-1">
                      <span>{a.note} ({a.deletedCount} item)</span>
                      <span className="font-mono text-[10px]">{a.executedAt.slice(0, 16)}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
