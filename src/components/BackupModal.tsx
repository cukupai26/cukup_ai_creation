import React, { useState, useRef, useEffect } from 'react';
import {
  X,
  Download,
  Upload,
  CheckCircle2,
  AlertCircle,
  FileJson,
  RotateCcw,
  AlertTriangle,
} from 'lucide-react';
import {
  Language,
  CukupAiExportData,
  AppDataMode,
  ModeWorkspaceData,
} from '../types';
import { getTranslation } from '../utils/i18n';
import {
  buildExportBackupData,
  exportDataAsJson,
  parseImportedJson,
  resolveBackupMode,
} from '../utils/storage';
import { formatIDR } from '../utils/calculations';

interface BackupModalProps {
  isOpen: boolean;
  onClose: () => void;
  activeMode: AppDataMode;
  isiData: ModeWorkspaceData;
  demoData: ModeWorkspaceData;
  onImportSuccess: (data: CukupAiExportData, targetMode: AppDataMode) => void;
  onResetData: (targetMode: AppDataMode) => void;
  lang: Language;
}

export const BackupModal: React.FC<BackupModalProps> = ({
  isOpen,
  onClose,
  activeMode,
  isiData,
  demoData,
  onImportSuccess,
  onResetData,
  lang,
}) => {
  const t = getTranslation(lang);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [exportTargetMode, setExportTargetMode] = useState<AppDataMode>(activeMode);
  const [importStatus, setImportStatus] = useState<{
    success?: boolean;
    message?: string;
  } | null>(null);
  const [pendingImport, setPendingImport] = useState<{
    backup: CukupAiExportData;
    targetMode: AppDataMode;
  } | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setExportTargetMode(activeMode);
      setImportStatus(null);
      setPendingImport(null);
      setConfirmReset(false);
    }
  }, [isOpen, activeMode]);

  if (!isOpen) return null;

  const isEn = lang === 'en';
  const selectedWorkspace = exportTargetMode === 'demo' ? demoData : isiData;
  const getModeLabel = (mode: AppDataMode) =>
    mode === 'demo'
      ? isEn
        ? 'Demo Mode (Simulation)'
        : 'Mode Demo (Simulasi)'
      : isEn
      ? 'Fill Mode (User Data)'
      : 'Mode Isi (Data Pengguna)';

  const handleExport = () => {
    const payload = buildExportBackupData(exportTargetMode, selectedWorkspace, lang);
    exportDataAsJson(payload);
    setImportStatus({
      success: true,
      message: isEn
        ? `${getModeLabel(exportTargetMode)} backup file downloaded successfully!`
        : `File cadangan ${getModeLabel(exportTargetMode)} berhasil diunduh!`,
    });
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      const content = event.target?.result as string;
      const parsed = parseImportedJson(content);
      if (!parsed) {
        setPendingImport(null);
        setImportStatus({
          success: false,
          message: t.importErrorMsg,
        });
        return;
      }

      const targetMode = resolveBackupMode(parsed);
      setImportStatus(null);
      setConfirmReset(false);
      setPendingImport({ backup: parsed, targetMode });
    };
    reader.readAsText(file);
  };

  const handleConfirmImport = () => {
    if (!pendingImport) return;
    const { backup, targetMode } = pendingImport;
    onImportSuccess(backup, targetMode);
    setExportTargetMode(targetMode);
    setPendingImport(null);
    setImportStatus({
      success: true,
      message: isEn
        ? `Restored ${backup.transactions.length} transactions into ${getModeLabel(targetMode)}.`
        : `Berhasil memulihkan ${backup.transactions.length} transaksi ke ${getModeLabel(targetMode)}!`,
    });
  };

  const targetExistingData = pendingImport
    ? pendingImport.targetMode === 'demo'
      ? demoData
      : isiData
    : null;
  const targetHasExisting =
    !!targetExistingData &&
    (targetExistingData.transactions.length > 0 ||
      targetExistingData.upcomingExpenses.length > 0 ||
      targetExistingData.openingBalance.amount > 0);
  const modeMismatch = !!pendingImport && pendingImport.targetMode !== activeMode;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs animate-in fade-in duration-200">
      <div className="w-full max-w-md bg-[#FAF9F5] rounded-2xl border border-[#E7E2D6] shadow-2xl p-5 space-y-4 max-h-[90vh] overflow-y-auto">
        {/* Header */}
        <div className="flex items-center justify-between pb-2 border-b border-[#E7E2D6]">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-xl bg-[#0F382A] text-[#F9F3DC] flex items-center justify-center">
              <FileJson className="w-4 h-4 text-[#C59B27]" />
            </div>
            <div>
              <h3 className="font-bold text-sm text-[#0F382A]">{t.backupModalTitle}</h3>
              <span className="text-[10px] text-[#71847A] block">
                {isEn ? 'Protect your daily records' : 'Lindungi catatan kas Anda'}
              </span>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-7 h-7 rounded-full flex items-center justify-center text-[#6B7D74] hover:bg-[#EAE5D8]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <p className="text-xs text-[#52645B] leading-relaxed">{t.backupModalSub}</p>

        {importStatus && (
          <div
            className={`p-3 rounded-xl border text-xs flex items-center gap-2 animate-in fade-in ${
              importStatus.success
                ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                : 'bg-rose-50 border-rose-200 text-rose-800'
            }`}
          >
            {importStatus.success ? (
              <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600" />
            ) : (
              <AlertCircle className="w-4 h-4 shrink-0 text-rose-600" />
            )}
            <span>{importStatus.message}</span>
          </div>
        )}

        {/* Mode selector for backup export + isolated stats */}
        <div className="p-3 rounded-xl bg-white border border-[#DDD6C5] text-xs space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-bold text-[#0F382A]">
              {isEn ? 'Select Backup Mode:' : 'Pilih Mode Cadangan:'}
            </span>
            <div className="flex p-0.5 bg-[#ECE7DC] rounded-lg">
              <button
                type="button"
                onClick={() => setExportTargetMode('isi')}
                className={`px-2 py-1 text-[10px] font-bold rounded-md transition-colors ${
                  exportTargetMode === 'isi'
                    ? 'bg-[#0F382A] text-[#F9F3DC]'
                    : 'text-[#556960] hover:text-[#0F382A]'
                }`}
              >
                {isEn ? 'Fill Mode' : 'Mode Isi'}
              </button>
              <button
                type="button"
                onClick={() => setExportTargetMode('demo')}
                className={`px-2 py-1 text-[10px] font-bold rounded-md transition-colors ${
                  exportTargetMode === 'demo'
                    ? 'bg-[#0F382A] text-[#F9F3DC]'
                    : 'text-[#556960] hover:text-[#0F382A]'
                }`}
              >
                {isEn ? 'Demo Mode' : 'Mode Demo'}
              </button>
            </div>
          </div>

          <div className="space-y-1 pt-1 border-t border-[#F0EDE4]">
            <div className="flex justify-between text-[#65786D]">
              <span>{isEn ? 'Opening Balance:' : 'Saldo Awal:'}</span>
              <span className="font-bold text-[#0F382A]">
                {formatIDR(selectedWorkspace.openingBalance.amount)}
              </span>
            </div>
            <div className="flex justify-between text-[#65786D]">
              <span>{isEn ? 'Stored Transactions:' : 'Transaksi Tersimpan:'}</span>
              <span className="font-bold text-[#0F382A]">
                {selectedWorkspace.transactions.length}
              </span>
            </div>
            <div className="flex justify-between text-[#65786D]">
              <span>{isEn ? 'Mandatory Bills:' : 'Pos Wajib Terdaftar:'}</span>
              <span className="font-bold text-[#0F382A]">
                {selectedWorkspace.upcomingExpenses.length}
              </span>
            </div>
          </div>
        </div>

        {/* Pending Restore Confirmation Box */}
        {pendingImport && (
          <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-950 text-xs space-y-2.5 animate-in fade-in">
            <div className="flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
              <div className="space-y-1">
                <div className="font-bold">
                  {isEn ? 'Confirm Backup Restore' : 'Konfirmasi Pemulihan Cadangan'}
                </div>
                <p className="text-[11px] leading-relaxed text-amber-900">
                  {isEn ? 'Detected backup:' : 'File terdeteksi:'}{' '}
                  <strong>{getModeLabel(pendingImport.targetMode)}</strong> (v
                  {pendingImport.backup.version || 1}) · {pendingImport.backup.transactions.length}{' '}
                  {isEn ? 'transactions' : 'transaksi'}.
                </p>
                {modeMismatch && (
                  <p className="text-[11px] leading-relaxed text-amber-900 font-medium">
                    {isEn
                      ? `You are currently in ${getModeLabel(activeMode)}. This file will restore strictly into ${getModeLabel(pendingImport.targetMode)} so your ${getModeLabel(activeMode)} data stays safe.`
                      : `Anda sedang di ${getModeLabel(activeMode)}. Cadangan ini akan dipulihkan khusus ke ${getModeLabel(pendingImport.targetMode)} sehingga data ${getModeLabel(activeMode)} Anda tidak tertimpa.`}
                  </p>
                )}
                {targetHasExisting && (
                  <p className="text-[11px] leading-relaxed text-amber-900">
                    {isEn
                      ? `Existing records in ${getModeLabel(pendingImport.targetMode)} will be replaced by this backup.`
                      : `Data yang ada di ${getModeLabel(pendingImport.targetMode)} akan digantikan dengan isi cadangan ini.`}
                  </p>
                )}
              </div>
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setPendingImport(null)}
                className="flex-1 py-2 px-3 rounded-lg border border-amber-300 bg-white text-amber-950 font-semibold text-[11px]"
              >
                {isEn ? 'Cancel' : 'Batal'}
              </button>
              <button
                type="button"
                onClick={handleConfirmImport}
                className="flex-1 py-2 px-3 rounded-lg bg-[#0F382A] text-[#F9F3DC] font-bold text-[11px]"
              >
                {isEn ? 'Confirm Restore' : 'Pulihkan Data'}
              </button>
            </div>
          </div>
        )}

        {/* Action Buttons */}
        <div className="space-y-2 pt-1">
          {/* Export Button */}
          <button
            type="button"
            onClick={handleExport}
            className="w-full py-2.5 px-3.5 rounded-xl bg-[#0F382A] hover:bg-[#164D3B] text-[#F9F3DC] font-bold text-xs flex items-center justify-center gap-2 transition-colors shadow-xs"
          >
            <Download className="w-4 h-4 text-[#C59B27]" />
            {t.exportJsonBtn}
          </button>

          {/* Import Button */}
          <input
            type="file"
            ref={fileInputRef}
            onChange={handleFileChange}
            accept=".json,application/json"
            className="hidden"
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="w-full py-2.5 px-3.5 rounded-xl bg-white hover:bg-[#FAF9F5] border border-[#DDD6C5] text-[#0F382A] font-bold text-xs flex items-center justify-center gap-2 transition-colors shadow-2xs"
          >
            <Upload className="w-4 h-4 text-[#1B5E43]" />
            {t.importJsonBtn}
          </button>

          {/* Reset Active Mode Confirmation */}
          {confirmReset ? (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-900 text-[11px] space-y-2">
              <p className="leading-relaxed">
                {isEn
                  ? `Reset ${getModeLabel(activeMode)}? The other mode's stored data will stay untouched.`
                  : `Reset ${getModeLabel(activeMode)}? Data pada mode lainnya tetap aman dan tidak berubah.`}
              </p>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setConfirmReset(false)}
                  className="flex-1 py-1.5 px-2.5 rounded-lg bg-white border border-rose-200 text-rose-800 font-semibold"
                >
                  {isEn ? 'Cancel' : 'Batal'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onResetData(activeMode);
                    setConfirmReset(false);
                    onClose();
                  }}
                  className="flex-1 py-1.5 px-2.5 rounded-lg bg-rose-700 text-white font-bold"
                >
                  {isEn ? 'Confirm Reset' : 'Ya, Reset'}
                </button>
              </div>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setConfirmReset(true)}
              className="w-full py-2 px-3 text-[11px] text-rose-700 hover:text-rose-800 hover:bg-rose-50 rounded-lg flex items-center justify-center gap-1.5 transition-colors"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              {isEn ? 'Reset Active Mode Data' : 'Kosongkan Data Mode Aktif'}
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
