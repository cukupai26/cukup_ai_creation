import React, { useEffect, useState } from 'react';
import {
  ShieldCheck,
  X,
  Lock,
  Trash2,
  CheckCircle2,
  ClipboardCheck,
  UserCheck,
  AlertTriangle,
} from 'lucide-react';
import { Language } from '../types';
import {
  acceptMonitoringConsent,
  declineMonitoringConsent,
  linkAnonymousToGoogleAccount,
  loadLocalAnonymousUuid,
  loadLocalConsent,
  revokeAndDeleteMonitoringData,
  submitPilotImpactSurvey,
  subscribeAuthState,
  type LocalConsentRecord,
} from '../monitoring/monitoringClient';
import { PilotCheckpoint } from '../monitoring/types';
import { participantAuth } from '../monitoring/firebaseClient';

interface MonitoringConsentModalProps {
  isOpen: boolean;
  onClose: () => void;
  consentRecord: LocalConsentRecord;
  onConsentUpdated: (next: LocalConsentRecord) => void;
  lang: Language;
  initialSection?: 'consent' | 'impact' | 'privacy';
}

export const MonitoringConsentModal: React.FC<MonitoringConsentModalProps> = ({
  isOpen,
  onClose,
  consentRecord,
  onConsentUpdated,
  lang,
  initialSection = 'consent',
}) => {
  const isEn = lang === 'en';
  const [section, setSection] = useState<'consent' | 'impact' | 'privacy'>(initialSection);
  const [isBusy, setIsBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Pilot Impact Check-in state (D0 / D7 / D30 / D90 / D180)
  const [checkpoint, setCheckpoint] = useState<PilotCheckpoint>('D0');
  const [confidenceScore, setConfidenceScore] = useState<number>(4);
  const [stressScore, setStressScore] = useState<number>(3);
  const [helpfulnessScore, setHelpfulnessScore] = useState<number>(4);
  const [participantUser, setParticipantUser] = useState(() => participantAuth?.currentUser ?? null);

  useEffect(() => {
    if (!isOpen) return;
    setParticipantUser(participantAuth?.currentUser ?? null);
    return subscribeAuthState((user) => {
      setParticipantUser(user);
    });
  }, [isOpen]);

  if (!isOpen) return null;

  const isAccepted = consentRecord.status === 'accepted';
  const localAnonUuid = consentRecord.anonymousParticipantId || loadLocalAnonymousUuid();
  const isLinkedPermanent = Boolean(consentRecord.linkedPermanently && participantUser?.uid);
  const currentUid = isLinkedPermanent ? participantUser?.uid : localAnonUuid || undefined;
  const isAnonymousUser = !isLinkedPermanent;

  const handleAccept = async () => {
    setIsBusy(true);
    setFeedback(null);
    const res = await acceptMonitoringConsent(lang);
    onConsentUpdated(loadLocalConsent());
    setIsBusy(false);
    if (res.ok) {
      setFeedback({
        type: 'ok',
        text: isEn
          ? 'Anonymous participation activated. No personal financial data is ever collected.'
          : 'Partisipasi riset anonim aktif. Data keuangan pribadi Anda tetap aman di perangkat.',
      });
    } else {
      setFeedback({
        type: 'err',
        text:
          res.errorMessage ||
          (isEn
            ? 'Could not reach monitoring service right now. CUKUP core app continues working normally.'
            : 'Gagal menyimpan persetujuan ke server monitoring. Aplikasi CUKUP tetap berjalan normal.'),
      });
    }
  };

  const handleDecline = () => {
    const next = declineMonitoringConsent();
    onConsentUpdated(next);
    onClose();
  };

  const handleRevoke = async () => {
    setIsBusy(true);
    setFeedback(null);
    await revokeAndDeleteMonitoringData();
    onConsentUpdated(loadLocalConsent());
    setIsBusy(false);
    setFeedback({
      type: 'ok',
      text: isEn
        ? 'Consent revoked & anonymous monitoring logs deleted. Financial records on your device remain untouched.'
        : 'Persetujuan dicabut & data monitoring anonim dihapus. Data keuangan di perangkat Anda tidak tersentuh.',
    });
  };

  const handleSubmitImpact = async () => {
    setIsBusy(true);
    setFeedback(null);
    const res = await submitPilotImpactSurvey({
      checkpoint,
      financialConfidenceScore: confidenceScore,
      stressLevelScore: stressScore,
      perceivedHelpfulnessScore: helpfulnessScore,
    });
    setIsBusy(false);
    if (res.ok) {
      setFeedback({
        type: 'ok',
        text: isEn
          ? `Pilot evaluation (${checkpoint}) submitted anonymously. Thank you!`
          : `Evaluasi dampak pilot (${checkpoint}) berhasil dikirim secara anonim. Terima kasih!`,
      });
    } else {
      setFeedback({ type: 'err', text: res.error || 'Gagal mengirim evaluasi.' });
    }
  };

  const handleLinkPermanent = async () => {
    setIsBusy(true);
    setFeedback(null);
    const res = await linkAnonymousToGoogleAccount();
    setIsBusy(false);
    if (res.ok) {
      onConsentUpdated(loadLocalConsent());
      setFeedback({
        type: 'ok',
        text: isEn
          ? `Account successfully upgraded (${res.method}). Previous monitoring continuity preserved safely.`
          : `Akun berhasil ditautkan secara permanen (${res.method}). Riwayat sesi tetap terjaga aman.`,
      });
    } else {
      setFeedback({
        type: 'err',
        text: res.error || 'Gagal menautkan akun Google.',
      });
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 backdrop-blur-xs p-4">
      <div className="w-full max-w-md bg-[#F7F5EE] text-[#192A24] rounded-2xl border border-[#1B5E43]/25 shadow-2xl overflow-hidden max-h-[90vh] flex flex-col">
        {/* Header */}
        <div className="bg-[#0F382A] text-[#F7F5EE] px-4 py-3.5 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-5 h-5 text-[#C59B27]" />
            <div>
              <h3 className="text-sm font-bold text-[#F9F3DC]">
                {isEn ? 'Privacy & Pilot Research Control' : 'Privasi & Kontrol Riset CUKUP'}
              </h3>
              <p className="text-[11px] text-[#A3B8AD]">
                {isEn ? 'Zero-PII Anonymous Monitoring' : 'Pemantauan Anonim Tanpa Data Pribadi'}
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            aria-label="Close"
            className="w-8 h-8 rounded-lg bg-[#144734] hover:bg-[#1A573F] flex items-center justify-center text-[#F9F3DC]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Sub-tabs */}
        <div className="flex border-b border-[#1B5E43]/15 bg-white px-3 pt-2 gap-2 text-xs font-semibold">
          <button
            onClick={() => setSection('consent')}
            className={`pb-2 px-2 border-b-2 transition-colors ${
              section === 'consent'
                ? 'border-[#0F382A] text-[#0F382A]'
                : 'border-transparent text-[#6A7F75]'
            }`}
          >
            {isEn ? 'Consent' : 'Persetujuan'}
          </button>
          <button
            onClick={() => setSection('impact')}
            className={`pb-2 px-2 border-b-2 transition-colors ${
              section === 'impact'
                ? 'border-[#0F382A] text-[#0F382A]'
                : 'border-transparent text-[#6A7F75]'
            }`}
          >
            {isEn ? 'Pilot Check-In' : 'Evaluasi D0–D180'}
          </button>
          <button
            onClick={() => setSection('privacy')}
            className={`pb-2 px-2 border-b-2 transition-colors ${
              section === 'privacy'
                ? 'border-[#0F382A] text-[#0F382A]'
                : 'border-transparent text-[#6A7F75]'
            }`}
          >
            {isEn ? 'Data & Account' : 'Kontrol & Akun'}
          </button>
        </div>

        {/* Body */}
        <div className="p-4 overflow-y-auto space-y-3 text-xs">
          {feedback && (
            <div
              className={`p-3 rounded-xl border flex items-start gap-2 ${
                feedback.type === 'ok'
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                  : 'bg-amber-50 border-amber-300 text-amber-900'
              }`}
            >
              {feedback.type === 'ok' ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
              ) : (
                <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
              )}
              <span>{feedback.text}</span>
            </div>
          )}

          {section === 'consent' && (
            <>
              <div className="bg-white rounded-xl border border-[#1B5E43]/15 p-3.5 space-y-2">
                <p className="font-bold text-[#0F382A] text-sm">
                  {isEn
                    ? 'Help us improve CUKUP during the 6-month pilot'
                    : 'Bantu pengembangan CUKUP selama program pilot 6 bulan'}
                </p>
                <p className="text-[#4A6156] leading-relaxed">
                  {isEn
                    ? 'If you agree, CUKUP creates a random local anonymous ID in your browser to count which features help families most and monitor system reliability.'
                    : 'Jika Anda setuju, CUKUP membuat ID acak anonim lokal di browser Anda untuk menghitung frekuensi penggunaan fitur dan kesehatan sistem.'}
                </p>
                <div className="bg-[#F7F5EE] rounded-lg p-2.5 space-y-1 text-[11px] text-[#192A24]">
                  <p className="font-semibold text-[#0F382A] flex items-center gap-1.5">
                    <Lock className="w-3.5 h-3.5 text-[#C59B27]" />
                    {isEn ? 'Strictly NEVER collected:' : 'Yang TIDAK PERNAH dikumpulkan:'}
                  </p>
                  <p>• Saldo kas, nominal transaksi, utang, pendapatan, atau data usaha.</p>
                  <p>• Isi chat Tanya Cukup, prompt AI, foto struk, nama, no HP, atau NIK.</p>
                  <p>• Penolakan tidak membatasi fitur CUKUP sedikit pun (100% tetap berfungsi).</p>
                </div>
                <p className="text-[11px] text-[#5B7065]">
                  Catatan teknis: ID acak anonim tersimpan secara lokal di browser perangkat ini selama data situs tidak dihapus, tanpa mencatat identitas pribadi Anda.
                </p>
              </div>

              <div className="flex flex-col gap-2">
                <button
                  onClick={handleAccept}
                  disabled={isBusy}
                  className="w-full py-2.5 px-4 rounded-xl bg-[#0F382A] hover:bg-[#144734] text-[#F9F3DC] font-bold transition-colors disabled:opacity-60"
                >
                  {isAccepted
                    ? isEn
                      ? 'Already Active — Refresh Session'
                      : 'Sudah Aktif — Perbarui Sesi Anonim'
                    : isEn
                    ? 'Accept & Participate Anonymously'
                    : 'Setuju & Aktifkan Partisipasi Anonim'}
                </button>
                <button
                  onClick={handleDecline}
                  disabled={isBusy}
                  className="w-full py-2 px-4 rounded-xl bg-white hover:bg-[#EFECE1] text-[#192A24] border border-[#1B5E43]/25 font-semibold transition-colors"
                >
                  {isEn
                    ? 'Decline — Use CUKUP Without Telemetry'
                    : 'Tolak — Tetap Gunakan CUKUP Tanpa Monitoring'}
                </button>
              </div>
            </>
          )}

          {section === 'impact' && (
            <div className="bg-white rounded-xl border border-[#1B5E43]/15 p-3.5 space-y-3">
              <div className="flex items-center gap-2">
                <ClipboardCheck className="w-4 h-4 text-[#C59B27]" />
                <p className="font-bold text-[#0F382A] text-sm">
                  {isEn ? 'Pilot Impact Evaluation (Non-Financial)' : 'Evaluasi Dampak Pilot (Tanpa Data Uang)'}
                </p>
              </div>
              <p className="text-[11px] text-[#4A6156]">
                Skor kualitatif 1–5 ini disimpan terpisah dari saldo dan transaksi Anda untuk mengukur manfaat CUKUP di hari ke-0, 7, 30, 90, dan 180.
              </p>

              <div>
                <label className="block font-semibold text-[#0F382A] mb-1">Tahap Evaluasi</label>
                <div className="grid grid-cols-5 gap-1.5">
                  {(['D0', 'D7', 'D30', 'D90', 'D180'] as PilotCheckpoint[]).map((cp) => (
                    <button
                      key={cp}
                      type="button"
                      onClick={() => setCheckpoint(cp)}
                      className={`py-1.5 rounded-lg font-bold border text-[11px] ${
                        checkpoint === cp
                          ? 'bg-[#0F382A] text-[#F9F3DC] border-[#0F382A]'
                          : 'bg-[#F7F5EE] text-[#192A24] border-[#1B5E43]/20'
                      }`}
                    >
                      {cp}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="flex justify-between font-semibold text-[#0F382A] mb-1">
                  <span>Keyakinan mengatur kas keluarga</span>
                  <span className="text-[#C59B27]">{confidenceScore}/5</span>
                </label>
                <input
                  type="range"
                  min={1}
                  max={5}
                  value={confidenceScore}
                  onChange={(e) => setConfidenceScore(Number(e.target.value))}
                  className="w-full accent-[#0F382A]"
                />
              </div>

              <div>
                <label className="flex justify-between font-semibold text-[#0F382A] mb-1">
                  <span>Tingkat tekanan finansial saat ini (1=tenang, 5=berat)</span>
                  <span className="text-[#C59B27]">{stressScore}/5</span>
                </label>
                <input
                  type="range"
                  min={1}
                  max={5}
                  value={stressScore}
                  onChange={(e) => setStressScore(Number(e.target.value))}
                  className="w-full accent-[#0F382A]"
                />
              </div>

              <div>
                <label className="flex justify-between font-semibold text-[#0F382A] mb-1">
                  <span>Seberapa membantu aplikasi CUKUP</span>
                  <span className="text-[#C59B27]">{helpfulnessScore}/5</span>
                </label>
                <input
                  type="range"
                  min={1}
                  max={5}
                  value={helpfulnessScore}
                  onChange={(e) => setHelpfulnessScore(Number(e.target.value))}
                  className="w-full accent-[#0F382A]"
                />
              </div>

              <button
                onClick={handleSubmitImpact}
                disabled={isBusy || !isAccepted}
                className="w-full py-2.5 rounded-xl bg-[#0F382A] hover:bg-[#144734] text-[#F9F3DC] font-bold disabled:opacity-50"
              >
                {isAccepted
                  ? `Kirim Evaluasi ${checkpoint}`
                  : 'Aktifkan Persetujuan di Tab Sebelumnya Dahulu'}
              </button>
            </div>
          )}

          {section === 'privacy' && (
            <div className="space-y-3">
              <div className="bg-white rounded-xl border border-[#1B5E43]/15 p-3.5 space-y-2">
                <p className="font-bold text-[#0F382A]">Status Identitas & Persetujuan Saat Ini</p>
                <div className="flex items-center justify-between bg-[#F7F5EE] p-2.5 rounded-lg">
                  <span className="text-[#4A6156]">Status Monitoring</span>
                  <span className="font-bold uppercase text-[#0F382A]">{consentRecord.status}</span>
                </div>
                <div className="flex items-center justify-between bg-[#F7F5EE] p-2.5 rounded-lg">
                  <span className="text-[#4A6156]">Tipe Identitas</span>
                  <span className="font-mono text-[11px] font-semibold">
                    {currentUid
                      ? `${isAnonymousUser ? 'Anonim' : 'Permanen'} (${currentUid.slice(0, 8)}...)`
                      : 'Belum dibuat'}
                  </span>
                </div>
                <p className="text-[11px] text-[#5B7065]">
                  Kebijakan retensi: Data log monitoring disimpan maksimal 180 hari selama masa evaluasi
                  pilot & kompetisi, terpisah total dari data keuangan lokal Anda.
                </p>
              </div>

              <div className="bg-white rounded-xl border border-[#1B5E43]/15 p-3.5 space-y-2">
                <p className="font-bold text-[#0F382A] flex items-center gap-1.5">
                  <UserCheck className="w-4 h-4 text-[#C59B27]" />
                  Migrasi ke Akun Permanen (Opsional)
                </p>
                <p className="text-[11px] text-[#4A6156]">
                  Kelak jika ingin sinkronisasi lintas perangkat atau bergabung ke FamilySpace bersama
                  pasangan/keluarga, Anda bisa menautkan sesi anonim ini ke akun Google terverifikasi.
                </p>
                <button
                  onClick={handleLinkPermanent}
                  disabled={isBusy}
                  className="w-full py-2 px-3 rounded-xl bg-[#144734] hover:bg-[#1B5E43] text-[#F9F3DC] font-semibold"
                >
                  Tautkan ke Akun Google Permanen
                </button>
              </div>

              <div className="bg-rose-50 rounded-xl border border-rose-200 p-3.5 space-y-2">
                <p className="font-bold text-rose-900 flex items-center gap-1.5">
                  <Trash2 className="w-4 h-4 text-rose-700" />
                  Cabut Persetujuan & Hapus Data Monitoring
                </p>
                <p className="text-[11px] text-rose-800">
                  Menghapus catatan aktivitas monitoring & evaluasi Anda. Catatan kas, saldo, dan transaksi
                  pribadi di perangkat tetap 100% aman.
                </p>
                <button
                  onClick={handleRevoke}
                  disabled={isBusy}
                  className="w-full py-2 px-3 rounded-xl bg-rose-700 hover:bg-rose-800 text-white font-bold"
                >
                  Cabut Persetujuan & Hapus Data Monitoring
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
