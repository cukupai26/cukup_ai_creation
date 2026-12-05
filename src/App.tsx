import React, { useState, useEffect, useRef } from 'react';
import { 
  UserProfile, 
  Transaction, 
  UpcomingMandatoryExpense, 
  IncomeOpportunity, 
  TransactionType,
  Language,
  CukupAiExportData,
  OpeningBalanceConfig,
  ConfirmedUpcomingIncome,
  BusinessSaleRecord,
  NotificationEngineState,
  AdaptiveNotificationItem,
  NotificationActionType,
  SocialHubWorkspaceState,
  AppDataMode,
  ModeWorkspaceData
} from './types';
import { 
  STORAGE_KEYS, 
  loadFromStorage, 
  saveToStorage,
  loadAndMigrateWorkspaces,
  saveModeWorkspaceData,
  createDefaultIsiWorkspaceData,
  createDefaultDemoWorkspaceData,
  extractWorkspaceFromBackup
} from './utils/storage';
import { calculateCashflowMetrics } from './utils/calculations';
import {
  evaluateNotificationSchedule,
  getLocalDateString,
  isNotificationSnoozed,
} from './utils/notifications';
import { Header } from './components/Header';
import { BottomNav, TabType } from './components/BottomNav';
import { BerandaTab } from './components/BerandaTab';
import { TransaksiTab } from './components/TransaksiTab';
import { RencanaTab } from './components/RencanaTab';
import { PeluangTab } from './components/PeluangTab';
import { SmartSocialHubTab } from './components/SmartSocialHubTab';
import { AiAgentTab } from './components/AiAgentTab';
import { RecordTransactionModal } from './components/RecordTransactionModal';
import { ReceiptScannerModal } from './components/ReceiptScannerModal';
import { BackupModal } from './components/BackupModal';
import { SetOpeningBalanceModal } from './components/SetOpeningBalanceModal';
import { BansosModal } from './components/BansosModal';
import { CukupAiProModal } from './components/CukupAiProModal';
import { NotificationModal } from './components/NotificationModal';
import { MonitoringConsentModal } from './components/MonitoringConsentModal';
import { FounderDashboardModal } from './components/FounderDashboardModal';
import { OfflineIndicator } from './components/OfflineIndicator';
import {
  acceptMonitoringConsent,
  declineMonitoringConsent,
  initializeMonitoringStartup,
  loadLocalConsent,
  trackFeatureUsage,
  type LocalConsentRecord,
} from './monitoring/monitoringClient';

export default function App() {
  // 1. Language State with localStorage persistence
  const [lang, setLang] = useState<Language>(() => {
    return loadFromStorage(STORAGE_KEYS.LANGUAGE, 'id');
  });

  // 2. Mode-isolated workspace bootstrap & legacy v1 safe migration
  const [bootstrap] = useState(() => loadAndMigrateWorkspaces());
  const [activeMode, setActiveMode] = useState<AppDataMode>(bootstrap.activeMode);
  const [isiData, setIsiData] = useState<ModeWorkspaceData>(bootstrap.isiData);
  const [demoData, setDemoData] = useState<ModeWorkspaceData>(bootstrap.demoData);

  const activeModeRef = useRef<AppDataMode>(activeMode);
  activeModeRef.current = activeMode;

  const isDemoActive = activeMode === 'demo';
  const activeWorkspace = isDemoActive ? demoData : isiData;
  const {
    profile,
    transactions,
    upcomingExpenses,
    opportunities,
    openingBalance,
    confirmedIncomes,
    salesRecords,
    notificationState,
    socialHubState,
  } = activeWorkspace;

  const updateActiveWorkspace = (
    updater: (prev: ModeWorkspaceData) => ModeWorkspaceData
  ) => {
    if (activeModeRef.current === 'demo') {
      setDemoData(updater);
    } else {
      setIsiData(updater);
    }
  };

  const resolveNext = <T,>(action: React.SetStateAction<T>, prev: T): T =>
    typeof action === 'function' ? (action as (p: T) => T)(prev) : action;

  const setProfile: React.Dispatch<React.SetStateAction<UserProfile>> = (action) => {
    void trackFeatureUsage({
      featureKey: 'pemetaan_sumber_daya',
      actionType: 'profile_updated',
      appMode: activeModeRef.current,
      appLanguage: lang,
    });
    updateActiveWorkspace((prev) => ({
      ...prev,
      profile: resolveNext(action, prev.profile),
    }));
  };

  const setTransactions: React.Dispatch<React.SetStateAction<Transaction[]>> = (action) =>
    updateActiveWorkspace((prev) => ({
      ...prev,
      transactions: resolveNext(action, prev.transactions),
    }));

  const setUpcomingExpenses: React.Dispatch<React.SetStateAction<UpcomingMandatoryExpense[]>> = (
    action
  ) =>
    updateActiveWorkspace((prev) => ({
      ...prev,
      upcomingExpenses: resolveNext(action, prev.upcomingExpenses),
    }));

  const setOpportunities: React.Dispatch<React.SetStateAction<IncomeOpportunity[]>> = (action) =>
    updateActiveWorkspace((prev) => ({
      ...prev,
      opportunities: resolveNext(action, prev.opportunities),
    }));

  const setOpeningBalance: React.Dispatch<React.SetStateAction<OpeningBalanceConfig>> = (action) =>
    updateActiveWorkspace((prev) => ({
      ...prev,
      openingBalance: resolveNext(action, prev.openingBalance),
    }));

  const setSalesRecords: React.Dispatch<React.SetStateAction<BusinessSaleRecord[]>> = (action) => {
    void trackFeatureUsage({
      featureKey: 'realisasi_penjualan',
      actionType: 'sale_updated',
      appMode: activeModeRef.current,
      appLanguage: lang,
    });
    updateActiveWorkspace((prev) => ({
      ...prev,
      salesRecords: resolveNext(action, prev.salesRecords),
    }));
  };

  const setNotificationState: React.Dispatch<React.SetStateAction<NotificationEngineState>> = (
    action
  ) =>
    updateActiveWorkspace((prev) => ({
      ...prev,
      notificationState: resolveNext(action, prev.notificationState),
    }));

  const setSocialHubState: React.Dispatch<React.SetStateAction<SocialHubWorkspaceState>> = (
    action
  ) =>
    updateActiveWorkspace((prev) => ({
      ...prev,
      socialHubState: resolveNext(action, prev.socialHubState),
    }));

  // Navigation state
  const [currentTab, setCurrentTab] = useState<TabType>('beranda');

  // Modals state
  const [isRecordModalOpen, setIsRecordModalOpen] = useState(false);
  const [isReceiptScannerOpen, setIsReceiptScannerOpen] = useState(false);
  const [isBackupModalOpen, setIsBackupModalOpen] = useState(false);
  const [isOpeningBalanceModalOpen, setIsOpeningBalanceModalOpen] = useState(false);
  const [isBansosModalOpen, setIsBansosModalOpen] = useState(false);
  const [isProModalOpen, setIsProModalOpen] = useState(false);
  const [isNotificationModalOpen, setIsNotificationModalOpen] = useState(false);
  const [notificationModalTab, setNotificationModalTab] = useState<'inbox' | 'settings'>('inbox');
  const [recordInitialType, setRecordInitialType] = useState<TransactionType>('expense');

  // Monitoring & Founder states (strictly non-intrusive)
  const [consentRecord, setConsentRecord] = useState<LocalConsentRecord>(() => loadLocalConsent());
  const [isMonitoringModalOpen, setIsMonitoringModalOpen] = useState(false);
  const [monitoringModalSection, setMonitoringModalSection] = useState<'consent' | 'impact' | 'privacy'>('consent');
  const [isFounderModalOpen, setIsFounderModalOpen] = useState<boolean>(() =>
    typeof window !== 'undefined' && window.location.hash === '#/founder'
  );

  const customDays = isDemoActive ? 12 : undefined;

  // Startup Firebase/monitoring health check & hash route listener
  useEffect(() => {
    void initializeMonitoringStartup();
    const onHashChange = () => {
      if (window.location.hash === '#/founder') {
        setIsFounderModalOpen(true);
      }
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  // Track primary tab visits (non-PII feature metadata only, strictly consent-gated inside trackFeatureUsage)
  useEffect(() => {
    const mode = activeModeRef.current;
    if (currentTab === 'beranda') {
      void trackFeatureUsage({ featureKey: 'uang_aman_hari_ini', actionType: 'open', appMode: mode, appLanguage: lang });
      void trackFeatureUsage({ featureKey: 'analisis_kondisi_keuangan', actionType: 'open', appMode: mode, appLanguage: lang });
    } else if (currentTab === 'transaksi') {
      void trackFeatureUsage({ featureKey: 'pencatatan_transaksi', actionType: 'open', appMode: mode, appLanguage: lang });
    } else if (currentTab === 'rencana') {
      void trackFeatureUsage({ featureKey: 'deficit_closer', actionType: 'open', appMode: mode, appLanguage: lang });
    } else if (currentTab === 'peluang') {
      void trackFeatureUsage({ featureKey: 'pengelolaan_usaha_mikro', actionType: 'open', appMode: mode, appLanguage: lang });
    } else if (currentTab === 'ai_agent') {
      void trackFeatureUsage({ featureKey: 'tanya_cukup', actionType: 'open', appMode: mode, appLanguage: lang });
    }
  }, [currentTab, lang, consentRecord.status]);

  // Persist language updates
  useEffect(() => {
    saveToStorage(STORAGE_KEYS.LANGUAGE, lang);
  }, [lang]);

  // Persist active mode flag
  useEffect(() => {
    saveToStorage(STORAGE_KEYS.IS_DEMO_ACTIVE, isDemoActive);
  }, [isDemoActive]);

  // Persist Mode Isi and Mode Demo strictly in separate localStorage spaces
  useEffect(() => {
    saveModeWorkspaceData('isi', isiData);
  }, [isiData]);

  useEffect(() => {
    saveModeWorkspaceData('demo', demoData);
  }, [demoData]);

  // Derived financial metrics using robust calculation engine
  const metrics = calculateCashflowMetrics(
    transactions,
    upcomingExpenses,
    openingBalance,
    {
      confirmedIncomes,
      customDaysRemaining: customDays,
      lang,
    }
  );

  // Evaluate CUKUP Adaptive Notification Engine deterministically
  useEffect(() => {
    const activeDeficitTarget =
      metrics.projectedDeficit > 0
        ? metrics.projectedDeficit
        : metrics.flexibleFunds < 0
        ? Math.abs(metrics.flexibleFunds)
        : 0;

    const result = evaluateNotificationSchedule({
      metrics,
      transactions,
      upcomingExpenses,
      salesRecords,
      opportunities,
      state: notificationState,
      lang,
      activeDeficitTarget,
      dispatchBrowser: true,
    });

    const changed =
      result.deliveredNotification !== null ||
      result.nextState.lastKnownFinancialStatus !== notificationState.lastKnownFinancialStatus ||
      result.nextState.consecutiveDeficitDays !== notificationState.consecutiveDeficitDays ||
      result.nextState.deficitStartedAt !== notificationState.deficitStartedAt ||
      result.nextState.recoveryDetectedAt !== notificationState.recoveryDetectedAt ||
      result.nextState.lastDeficitCheckDate !== notificationState.lastDeficitCheckDate ||
      result.nextState.history.length !== notificationState.history.length ||
      result.nextState.history.some(
        (item, idx) => item.isRead !== notificationState.history[idx]?.isRead
      );

    if (changed) {
      setNotificationState(result.nextState);
    }
  }, [
    metrics.status,
    metrics.projectedEndOfMonthBalance,
    metrics.flexibleFunds,
    metrics.projectedDeficit,
    metrics.hasInsufficientData,
    transactions,
    upcomingExpenses,
    salesRecords,
    opportunities,
    lang,
    notificationState,
  ]);

  // Toggle Language Handler (ID <-> EN)
  const handleToggleLang = () => {
    setLang((prev) => (prev === 'id' ? 'en' : 'id'));
  };

  // Switch between Mode Demo and Mode Isi without overwriting either mode's stored data
  const handleToggleDemo = () => {
    setActiveMode((prev) => (prev === 'demo' ? 'isi' : 'demo'));
  };

  // Add new transaction
  const handleSaveTransaction = (tx: Omit<Transaction, 'id'>) => {
    const newTx: Transaction = {
      ...tx,
      id: `tx-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
      isDemo: isDemoActive,
    };
    setTransactions((prev) => [...prev, newTx]);
    setNotificationState((prev) => ({
      ...prev,
      lastTransactionLoggedAt: new Date().toISOString(),
    }));
    void trackFeatureUsage({
      featureKey: 'pencatatan_transaksi',
      actionType: 'record_saved',
      appMode: activeModeRef.current,
      appLanguage: lang,
    });
  };

  // Delete transaction
  const handleDeleteTransaction = (id: string) => {
    setTransactions((prev) => prev.filter((t) => t.id !== id));
  };

  // Add upcoming mandatory expense
  const handleAddUpcomingExpense = (expense: Omit<UpcomingMandatoryExpense, 'id'>) => {
    const newExp: UpcomingMandatoryExpense = {
      ...expense,
      id: `up-${Date.now()}`,
    };
    setUpcomingExpenses((prev) => [...prev, newExp]);
  };

  // Toggle paid state
  const handleTogglePaidUpcoming = (id: string) => {
    setUpcomingExpenses((prev) =>
      prev.map((e) => (e.id === id ? { ...e, isPaid: !e.isPaid } : e))
    );
  };

  // Delete upcoming expense
  const handleDeleteUpcoming = (id: string) => {
    setUpcomingExpenses((prev) => prev.filter((e) => e.id !== id));
  };

  // Adaptive Notification Engine Handlers
  const handleMarkNotificationRead = (id: string) => {
    const nowIso = new Date().toISOString();
    setNotificationState((prev) => ({
      ...prev,
      history: prev.history.map((item) =>
        item.id === id ? { ...item, isRead: true, readAt: item.readAt || nowIso } : item
      ),
    }));
  };

  const handleMarkAllNotificationsRead = () => {
    const nowIso = new Date().toISOString();
    setNotificationState((prev) => ({
      ...prev,
      history: prev.history.map((item) =>
        item.isRead ? item : { ...item, isRead: true, readAt: nowIso }
      ),
    }));
  };

  const handleUpdateNotificationSettings = (patch: Partial<NotificationEngineState>) => {
    setNotificationState((prev) => ({
      ...prev,
      ...patch,
    }));
  };

  const handleSnoozeNotifications = (days: number) => {
    const target = new Date();
    target.setDate(target.getDate() + days);
    const snoozeUntil = getLocalDateString(target);
    const nowIso = new Date().toISOString();
    setNotificationState((prev) => ({
      ...prev,
      notificationSnoozeUntil: snoozeUntil,
      history: prev.history.map((item) =>
        item.isRead ? item : { ...item, isRead: true, readAt: nowIso }
      ),
    }));
  };

  const handleClearSnooze = () => {
    setNotificationState((prev) => ({
      ...prev,
      notificationSnoozeUntil: null,
    }));
  };

  const handleNotificationAction = (
    item: AdaptiveNotificationItem,
    actionOverride?: NotificationActionType
  ) => {
    const action = actionOverride || item.actionType;
    const nowIso = new Date().toISOString();

    setNotificationState((prev) => ({
      ...prev,
      lastNotificationAction: action,
      lastRecoveryActivityAt:
        action === 'open_deficit_mode' || action === 'open_rencana'
          ? nowIso
          : prev.lastRecoveryActivityAt,
      lastOpportunityActivityAt:
        action === 'open_opportunities' ? nowIso : prev.lastOpportunityActivityAt,
      history: prev.history.map((h) =>
        h.id === item.id ? { ...h, isRead: true, readAt: h.readAt || nowIso } : h
      ),
    }));

    switch (action) {
      case 'open_deficit_mode':
      case 'open_rencana':
        setCurrentTab('rencana');
        break;
      case 'open_opportunities':
        setCurrentTab('peluang');
        break;
      case 'open_transactions':
        setCurrentTab('transaksi');
        break;
      case 'open_bansos':
        setIsBansosModalOpen(true);
        break;
      case 'open_dashboard':
      default:
        setCurrentTab('beranda');
        break;
    }
  };

  // Open transaction modal specifically for income or expense
  const handleOpenRecord = (type: TransactionType = 'expense') => {
    setRecordInitialType(type);
    setIsRecordModalOpen(true);
  };

  // Restore imported JSON backup strictly into its matching mode storage
  const handleImportBackup = (backup: CukupAiExportData, targetMode: AppDataMode) => {
    const restored = extractWorkspaceFromBackup(backup, targetMode);
    if (targetMode === 'demo') {
      setDemoData(restored);
    } else {
      setIsiData(restored);
    }
    setActiveMode(targetMode);
    if (backup.language) setLang(backup.language);
  };

  // Reset ONLY the specified mode cleanly without touching the other mode
  const handleResetClean = (targetMode: AppDataMode = activeMode) => {
    if (targetMode === 'demo') {
      setDemoData(createDefaultDemoWorkspaceData());
    } else {
      setIsiData(createDefaultIsiWorkspaceData());
    }
  };

  const unreadNotifications = notificationState.history.filter((item) => !item.isRead);
  const activeBannerNotification =
    notificationState.notificationEnabled &&
    !isNotificationSnoozed(notificationState.notificationSnoozeUntil, new Date()) &&
    unreadNotifications.length > 0
      ? unreadNotifications[0]
      : null;

  return (
    <div className="min-h-screen bg-[#F7F5EE] text-[#192A24] flex flex-col font-sans">
      {/* Offline Connectivity Status Notification */}
      <OfflineIndicator lang={lang} />

      {/* Top Header with Notifications, Language Switcher and Backup */}
      <Header
        metrics={metrics}
        isDemoActive={isDemoActive}
        onToggleDemo={handleToggleDemo}
        lang={lang}
        onToggleLang={handleToggleLang}
        onOpenBackup={() => setIsBackupModalOpen(true)}
        onOpenBansos={() => setIsBansosModalOpen(true)}
        onOpenProModal={() => setIsProModalOpen(true)}
        unreadNotifCount={unreadNotifications.length}
        onOpenNotifications={() => {
          setNotificationModalTab('inbox');
          setIsNotificationModalOpen(true);
        }}
      />

      {/* Main Content Viewport */}
      <main className="flex-1 max-w-lg w-full mx-auto px-4 pt-4">
        {currentTab === 'beranda' && (
          <BerandaTab
            metrics={metrics}
            transactions={transactions}
            upcomingExpenses={upcomingExpenses}
            isDemoActive={isDemoActive}
            onOpenRecordTx={() => handleOpenRecord('expense')}
            onOpenScanReceipt={() => {
              void trackFeatureUsage({
                featureKey: 'pemindaian_struk',
                actionType: 'open_scanner',
                appMode: activeModeRef.current,
                appLanguage: lang,
              });
              setIsReceiptScannerOpen(true);
            }}
            onOpenAiAgent={() => setCurrentTab('ai_agent')}
            onGoToRencana={() => setCurrentTab('rencana')}
            onGoToPeluang={() => setCurrentTab('peluang')}
            onGoToTransaksi={() => setCurrentTab('transaksi')}
            onRecordIncome={() => handleOpenRecord('income')}
            onRecordExpense={() => handleOpenRecord('expense')}
            onOpenSetOpeningBalance={() => setIsOpeningBalanceModalOpen(true)}
            onOpenBansos={() => setIsBansosModalOpen(true)}
            onOpenSocialHub={() => setCurrentTab('social_hub')}
            onOpenProModal={() => setIsProModalOpen(true)}
            activeNotification={activeBannerNotification}
            onNotificationAction={handleNotificationAction}
            onMarkNotificationRead={handleMarkNotificationRead}
            onSnoozeNotification={() => handleSnoozeNotifications(1)}
            onOpenNotificationSettings={() => {
              setNotificationModalTab('settings');
              setIsNotificationModalOpen(true);
            }}
            lang={lang}
          />
        )}

        {currentTab === 'transaksi' && (
          <TransaksiTab
            transactions={transactions}
            onOpenRecordTx={() => handleOpenRecord('expense')}
            onOpenScanReceipt={() => {
              void trackFeatureUsage({
                featureKey: 'pemindaian_struk',
                actionType: 'open_scanner',
                appMode: activeModeRef.current,
                appLanguage: lang,
              });
              setIsReceiptScannerOpen(true);
            }}
            onDeleteTransaction={handleDeleteTransaction}
            lang={lang}
          />
        )}

        {currentTab === 'rencana' && (
          <RencanaTab
            metrics={metrics}
            upcomingExpenses={upcomingExpenses}
            profile={profile}
            transactions={transactions}
            onAddUpcomingExpense={handleAddUpcomingExpense}
            onTogglePaidUpcomingExpense={handleTogglePaidUpcoming}
            onDeleteUpcomingExpense={handleDeleteUpcoming}
            onGoToPeluang={() => setCurrentTab('peluang')}
            onOpenBansos={() => setIsBansosModalOpen(true)}
            onOpenSocialHub={() => setCurrentTab('social_hub')}
            onRecoveryActivity={() =>
              setNotificationState((prev) => ({
                ...prev,
                lastRecoveryActivityAt: new Date().toISOString(),
              }))
            }
            lang={lang}
          />
        )}

        {currentTab === 'peluang' && (
          <PeluangTab
            profile={profile}
            metrics={metrics}
            opportunities={opportunities}
            salesRecords={salesRecords}
            onUpdateProfile={setProfile}
            onUpdateOpportunities={setOpportunities}
            onUpdateSalesRecords={setSalesRecords}
            onRecordQuickIncome={(amount, desc) => {
              handleSaveTransaction({
                type: 'income',
                amount,
                category: 'Usaha',
                description: desc,
                date: new Date().toISOString().split('T')[0],
              });
            }}
            onOpenProModal={() => setIsProModalOpen(true)}
            onOpportunityActivity={() =>
              setNotificationState((prev) => ({
                ...prev,
                lastOpportunityActivityAt: new Date().toISOString(),
              }))
            }
            lang={lang}
          />
        )}

        {currentTab === 'social_hub' && (
          <SmartSocialHubTab
            state={socialHubState}
            onUpdateState={setSocialHubState}
            metrics={metrics}
            upcomingExpenses={upcomingExpenses}
            onGoToPeluang={() => setCurrentTab('peluang')}
            onGoToRencana={() => setCurrentTab('rencana')}
            onOpenBansos={() => setIsBansosModalOpen(true)}
            isDemoActive={isDemoActive}
            lang={lang}
          />
        )}

        {currentTab === 'ai_agent' && (
          <AiAgentTab
            metrics={metrics}
            profile={profile}
            transactions={transactions}
            upcomingExpenses={upcomingExpenses}
            lang={lang}
          />
        )}
      </main>

      {/* Record Transaction Modal */}
      <RecordTransactionModal
        isOpen={isRecordModalOpen}
        onClose={() => setIsRecordModalOpen(false)}
        onSaveTransaction={handleSaveTransaction}
        initialType={recordInitialType}
        lang={lang}
      />

      {/* Receipt & E-Wallet Multimodal OCR Scanner Modal */}
      <ReceiptScannerModal
        isOpen={isReceiptScannerOpen}
        onClose={() => setIsReceiptScannerOpen(false)}
        onSaveTransaction={handleSaveTransaction}
        lang={lang}
      />

      {/* Data Backup & Restore Modal */}
      <BackupModal
        isOpen={isBackupModalOpen}
        onClose={() => setIsBackupModalOpen(false)}
        activeMode={activeMode}
        isiData={isiData}
        demoData={demoData}
        onImportSuccess={handleImportBackup}
        onResetData={handleResetClean}
        lang={lang}
      />

      {/* Set Opening Balance Modal */}
      <SetOpeningBalanceModal
        isOpen={isOpeningBalanceModalOpen}
        onClose={() => setIsOpeningBalanceModalOpen(false)}
        currentOpeningBalance={openingBalance}
        onSaveOpeningBalance={(newConfig) => setOpeningBalance(newConfig)}
        lang={lang}
      />

      {/* Pusat Bantuan Sosial Guidance & Referral Modal */}
      <BansosModal
        isOpen={isBansosModalOpen}
        onClose={() => setIsBansosModalOpen(false)}
        lang={lang}
      />

      {/* CUKUP Pro Prototype Subscription Modal */}
      <CukupAiProModal
        isOpen={isProModalOpen}
        onClose={() => setIsProModalOpen(false)}
        lang={lang}
      />

      {/* Adaptive Notification Inbox & Settings Modal */}
      <NotificationModal
        isOpen={isNotificationModalOpen}
        onClose={() => setIsNotificationModalOpen(false)}
        initialTab={notificationModalTab}
        state={notificationState}
        lang={lang}
        onUpdateSettings={handleUpdateNotificationSettings}
        onMarkRead={handleMarkNotificationRead}
        onMarkAllRead={handleMarkAllNotificationsRead}
        onTriggerAction={handleNotificationAction}
        onSnoozeDays={handleSnoozeNotifications}
        onClearSnooze={handleClearSnooze}
      />

      {/* Subtle Privacy Control & Internal Founder Entry (non-public utility links) */}
      <footer className="max-w-lg w-full mx-auto px-4 pt-2 pb-24 flex flex-col gap-2 text-[11px] text-[#5B7065]">
        {consentRecord.status === 'pending' && !consentRecord.promptDismissed && (
          <div className="bg-white rounded-xl border border-[#1B5E43]/20 p-3 shadow-xs space-y-2">
            <div className="flex items-start justify-between gap-2">
              <p className="text-[#0F382A] font-semibold leading-snug">
                {lang === 'en'
                  ? 'Help improve CUKUP anonymously? Zero financial amounts or personal identities are ever sent.'
                  : 'Bantu riset pilot CUKUP secara anonim? Data saldo, nominal transaksi, dan identitas pribadi tidak pernah dikirim.'}
              </p>
            </div>
            <div className="flex flex-wrap gap-1.5">
              <button
                onClick={async () => {
                  await acceptMonitoringConsent(lang);
                  setConsentRecord(loadLocalConsent());
                }}
                className="px-2.5 py-1 rounded-lg bg-[#0F382A] text-[#F9F3DC] font-bold"
              >
                {lang === 'en' ? 'Accept' : 'Setuju'}
              </button>
              <button
                onClick={() => setConsentRecord(declineMonitoringConsent())}
                className="px-2.5 py-1 rounded-lg bg-[#F7F5EE] text-[#192A24] border border-[#1B5E43]/20 font-semibold"
              >
                {lang === 'en' ? 'Decline' : 'Tolak'}
              </button>
              <button
                onClick={() => {
                  setMonitoringModalSection('consent');
                  setIsMonitoringModalOpen(true);
                }}
                className="px-2.5 py-1 rounded-lg text-[#0F382A] underline font-medium"
              >
                {lang === 'en' ? 'Privacy Details' : 'Detail Privasi'}
              </button>
            </div>
          </div>
        )}

        <div className="flex items-center justify-between px-1">
          <button
            onClick={() => {
              setMonitoringModalSection('privacy');
              setIsMonitoringModalOpen(true);
            }}
            className="hover:underline text-[#4A6156]"
          >
            {lang === 'en' ? 'Privacy & Pilot Check-In' : 'Privasi & Evaluasi Pilot'}
          </button>
          <button
            onClick={() => setIsFounderModalOpen(true)}
            className="hover:underline text-[#7A8F84]"
          >
            Founder Portal
          </button>
        </div>
      </footer>

      {/* Monitoring Consent, Impact Survey & Revoke Modal */}
      <MonitoringConsentModal
        isOpen={isMonitoringModalOpen}
        onClose={() => setIsMonitoringModalOpen(false)}
        consentRecord={consentRecord}
        onConsentUpdated={setConsentRecord}
        lang={lang}
        initialSection={monitoringModalSection}
      />

      {/* Internal Founder Monitoring Dashboard Modal (Backend Auth Enforced) */}
      <FounderDashboardModal
        isOpen={isFounderModalOpen}
        onClose={() => setIsFounderModalOpen(false)}
      />

      {/* Bottom Navigation */}
      <BottomNav
        currentTab={currentTab}
        onChangeTab={setCurrentTab}
        hasDeficitAlert={metrics.status === 'KRITIS' || metrics.status === 'DEFISIT'}
        lang={lang}
      />
    </div>
  );
}
