import {
  UserProfile,
  Transaction,
  MonthlyPlan,
  UpcomingMandatoryExpense,
  IncomeOpportunity,
  OpeningBalanceConfig,
  ConfirmedUpcomingIncome,
  BusinessSaleRecord,
  NotificationEngineState,
  SocialHubWorkspaceState,
  AppDataMode,
  ModeWorkspaceData,
  CukupAiExportData,
  Language,
} from '../types';
import {
  createInitialSocialHubState,
  mergeInitialRecoveryOpportunities,
} from '../data/smartSocialHubMaster';

export const EXPORT_SCHEMA_VERSION = 2;

export const STORAGE_KEYS = {
  PROFILE: 'cukupai_profile_v1',
  TRANSACTIONS: 'cukupai_transactions_v1',
  UPCOMING: 'cukupai_upcoming_v1',
  PLAN: 'cukupai_plan_v1',
  OPPORTUNITIES: 'cukupai_opportunities_v1',
  IS_DEMO_ACTIVE: 'cukupai_is_demo_active_v1',
  CUSTOM_DAYS_REMAINING: 'cukupai_custom_days_v1',
  LANGUAGE: 'cukupai_language_v1',
  INITIALIZED: 'cukupai_initialized_v1',
  OPENING_BALANCE: 'cukupai_opening_balance_v1',
  CONFIRMED_INCOMES: 'cukupai_confirmed_incomes_v1',
  PRO_BANNER_DISMISSED: 'cukupai_pro_banner_dismissed_v1',
  PRO_WAITLIST: 'cukupai_pro_waitlist_v1',
  PARTNER_LEADS: 'cukupai_partner_leads_v1',
  SALES_RECORDS: 'cukupai_sales_records_v1',
  NOTIFICATION_STATE: 'cukupai_notification_state_v1',
  SOCIAL_HUB_DATA: 'cukup_smart_social_hub_v1',
  MODE_ISI_DATA: 'cukup_mode_isi_v2',
  MODE_DEMO_DATA: 'cukup_mode_demo_v2',
};

export const DEFAULT_NOTIFICATION_STATE: NotificationEngineState = {
  notificationEnabled: true,
  motivationPreference: 'universal',
  preferredNotificationTime: '08:00',
  browserNotificationEnabled: false,
  lastNotificationDate: null,
  lastNotificationType: null,
  lastNotificationContent: null,
  deficitStartedAt: null,
  consecutiveDeficitDays: 0,
  lastKnownFinancialStatus: null,
  lastNotificationAction: null,
  notificationSnoozeUntil: null,
  recoveryDetectedAt: null,
  lastDeficitCheckDate: null,
  lastRecoveryActivityAt: null,
  lastOpportunityActivityAt: null,
  lastTransactionLoggedAt: null,
  lastAcknowledgedTargetKey: null,
  history: [],
};

export const DEMO_OPENING_BALANCE: OpeningBalanceConfig = {
  amount: 800000,
  effectiveDate: '2026-10-01',
  note: 'Saldo kas awal demo Oktober',
};

export const DEFAULT_OPENING_BALANCE: OpeningBalanceConfig = {
  amount: 0,
  effectiveDate: new Date().toISOString().split('T')[0],
};

export const DEMO_PROFILE: UserProfile = {
  name: 'Budi & Siti (Keluarga Mandiri)',
  householdSize: 4,
  incomeSources: ['Gaji Pokok', 'Usaha Parfum Rumahan'],
  skills: ['Penjualan WhatsApp', 'Membuat Kue Kering', 'Menjahit Sederhana', 'Komunikasi Ramah'],
  business: {
    name: 'Aroma Barokah Perfumery',
    product: 'Parfum Spray 50ml Bibit Wangi',
    unitPrice: 250000,
    costPrice: 75000,
    additionalCost: 2000,
    netProfitPerUnit: 173000,
    stockAvailable: 15,
    dailySalesCapacity: 5,
    currentMonthlySales: 6,
  },
  availableResources: {
    hasVehicle: true,
    vehicleType: 'Sepeda Motor Honda Beat',
    hasSmartphoneInternet: true,
    freeTimeHoursPerDay: 2,
    freeTimeHoursPerWeek: 14,
    socialMediaAudience: 'Status WA 250 kontak aktif, Facebook 800 teman',
    hasCustomerNetwork: true,
    hasNoCapital: false,
    availableSmallCapital: 200000,
    existingEquipment: ['Smartphone Android', 'Motor', 'Kemasan Tester Parfum', 'Timbangan Dapur'],
    householdAssets: ['Kompor Gas & Wajan', 'Kulkas 2 Pintu', 'Blender'],
    workTools: ['Smartphone', 'Sepeda Motor Beat', 'Timbangan Digital 5kg', 'Kemasan Botol Tester'],
    operationalConstraints: ['Maksimal 3 jam per hari agar tidak mengganggu waktu mengasuh balita'],
  },
};

export const DEFAULT_PROFILE: UserProfile = {
  name: 'Keluarga Baru',
  householdSize: 3,
  incomeSources: ['Gaji Pokok'],
  skills: ['Komunikasi', 'Media Sosial'],
  business: {
    name: '',
    product: '',
    unitPrice: 0,
    costPrice: 0,
    additionalCost: 0,
    netProfitPerUnit: 0,
    stockAvailable: 0,
    dailySalesCapacity: 10,
    currentMonthlySales: 0,
  },
  availableResources: {
    hasVehicle: true,
    vehicleType: 'Sepeda Motor',
    hasSmartphoneInternet: true,
    freeTimeHoursPerDay: 2,
    freeTimeHoursPerWeek: 14,
    socialMediaAudience: 'Grup WhatsApp',
    hasCustomerNetwork: false,
    hasNoCapital: false,
    availableSmallCapital: 100000,
    existingEquipment: ['Smartphone'],
    householdAssets: [],
    workTools: ['Smartphone'],
    operationalConstraints: [],
  },
};

export const DEMO_SALES_RECORDS: BusinessSaleRecord[] = [
  {
    id: 'demo-sale-1',
    date: '2026-10-06',
    productName: 'Parfum Spray 50ml Bibit Wangi',
    unitsSold: 3,
    unitPrice: 250000,
    costPrice: 75000,
    additionalCost: 2000,
    grossRevenue: 750000,
    capitalCost: 225000,
    totalAdditionalCost: 6000,
    netProfit: 519000,
    paymentStatus: 'paid',
    transferredToFamilyCash: true,
    notes: 'Penjualan ke tetangga kompleks (lunas tunai)',
  },
  {
    id: 'demo-sale-2',
    date: '2026-10-09',
    productName: 'Parfum Spray 50ml Bibit Wangi',
    unitsSold: 1,
    unitPrice: 250000,
    costPrice: 75000,
    additionalCost: 2000,
    grossRevenue: 250000,
    capitalCost: 75000,
    totalAdditionalCost: 2000,
    netProfit: 173000,
    paymentStatus: 'paid',
    transferredToFamilyCash: true,
    notes: 'Penjualan ke rekan kantor via WA (transfer BCA)',
  },
  {
    id: 'demo-sale-3',
    date: '2026-10-12',
    productName: 'Parfum Spray 50ml Bibit Wangi',
    unitsSold: 2,
    unitPrice: 250000,
    costPrice: 75000,
    additionalCost: 2000,
    grossRevenue: 500000,
    capitalCost: 150000,
    totalAdditionalCost: 4000,
    netProfit: 346000,
    paymentStatus: 'pending',
    transferredToFamilyCash: false,
    notes: 'Pesanan arisan RT (janji bayar akhir pekan)',
  },
];

// Demo scenario requirements from prompt:
// Total Income: Rp4.500.000
// Total Expenses: Rp4.100.000
// Current Available Balance: Rp1.200.000 (starting balance Rp800.000 + Rp4.500.000 - Rp4.100.000 = Rp1.200.000)
// Remaining Days: 12
// Upcoming Mandatory Expenses: Rp500.000
export const DEMO_TRANSACTIONS: Transaction[] = [
  // Incomes (Total: 4.500.000)
  {
    id: 'demo-tx-in-1',
    type: 'income',
    amount: 3800000,
    category: 'Gaji',
    description: 'Gaji bulanan masuk rekening',
    date: '2026-10-01',
    isDemo: true,
  },
  {
    id: 'demo-tx-in-2',
    type: 'income',
    amount: 525000,
    category: 'Usaha',
    description: 'Keuntungan jual 3 botol parfum',
    date: '2026-10-06',
    isDemo: true,
  },
  {
    id: 'demo-tx-in-3',
    type: 'income',
    amount: 175000,
    category: 'Usaha',
    description: 'Keuntungan jual 1 botol parfum rekan kerja',
    date: '2026-10-09',
    isDemo: true,
  },

  // Expenses (Total: 4.100.000)
  {
    id: 'demo-tx-ex-1',
    type: 'expense',
    amount: 1200000,
    category: 'Rumah tangga',
    description: 'Sewa kontrakan bulanan',
    date: '2026-10-02',
    isDemo: true,
  },
  {
    id: 'demo-tx-ex-2',
    type: 'expense',
    amount: 850000,
    category: 'Makanan',
    description: 'Belanja sembako bulanan (beras, minyak, telur, bumbu)',
    date: '2026-10-03',
    isDemo: true,
  },
  {
    id: 'demo-tx-ex-3',
    type: 'expense',
    amount: 450000,
    category: 'Pendidikan',
    description: 'Buku pelajaran & perlengkapan sekolah anak',
    date: '2026-10-04',
    isDemo: true,
  },
  {
    id: 'demo-tx-ex-4',
    type: 'expense',
    amount: 300000,
    category: 'Transportasi',
    description: 'Bensin motor & servis ganti oli',
    date: '2026-10-05',
    isDemo: true,
  },
  {
    id: 'demo-tx-ex-5',
    type: 'expense',
    amount: 550000,
    category: 'Makanan',
    description: 'Sayur harian dan lauk pasar minggu ke-1 & ke-2',
    date: '2026-10-07',
    isDemo: true,
  },
  {
    id: 'demo-tx-ex-6',
    type: 'expense',
    amount: 250000,
    category: 'Tagihan',
    description: 'Paket data internet keluarga & pulsa',
    date: '2026-10-08',
    isDemo: true,
  },
  {
    id: 'demo-tx-ex-7',
    type: 'expense',
    amount: 350000,
    category: 'Belanja',
    description: 'Kebutuhan sabun mandi, deterjen, pampers',
    date: '2026-10-10',
    isDemo: true,
  },
  {
    id: 'demo-tx-ex-8',
    type: 'expense',
    amount: 150000,
    category: 'Makanan',
    description: 'Makan di luar saat akhir pekan keluarga',
    date: '2026-10-11',
    isDemo: true,
  },
];

export const DEMO_UPCOMING_EXPENSES: UpcomingMandatoryExpense[] = [
  {
    id: 'demo-up-1',
    title: 'Listrik PLN Pasca/Token Akhir Bulan',
    amount: 250000,
    dueDate: '2026-10-20',
    category: 'Listrik',
    isPaid: false,
  },
  {
    id: 'demo-up-2',
    title: 'SPP Sekolah Anak & Iuran Komite',
    amount: 250000,
    dueDate: '2026-10-25',
    category: 'Pendidikan',
    isPaid: false,
  },
];

export const DEMO_MONTHLY_PLAN: MonthlyPlan = {
  month: '2026-10',
  startingBalance: 800000,
  expectedIncome: 4500000,
  mandatoryExpenses: 500000,
  flexibleBudget: 700000,
  savingsTarget: 200000,
  deficitTarget: 700000,
};

export const DEMO_OPPORTUNITIES: IncomeOpportunity[] = [
  {
    id: 'demo-opp-1',
    title: 'Optimalisasi Repeat Order Parfum Aroma Barokah',
    category: 'existing_business',
    description: 'Sapa 10 pelanggan lama yang membeli bulan lalu dan tawarkan bundling 2 botol gratis ongkir lokal.',
    requiredResources: ['Smartphone / WhatsApp', 'Kontak pembeli lama', 'Stok tester'],
    estimatedPotential: 700000,
    assumptions: 'Laba bersih Rp175.000 per botol. Cukup jual 4 botol dalam 12 hari ke depan.',
    salesCalculation: {
      productOrService: 'Parfum Spray 50ml Aroma Barokah',
      price: 250000,
      netProfitPerUnit: 175000,
      unitsNeeded: 4,
      dailyTargetUnits: 1,
    },
    actionPlan: [
      { day: 'Hari 1', task: 'Siapkan pesan ramah & hubungi 5 pembeli bulan lalu yang botolnya mulai menipis', completed: true },
      { day: 'Hari 2', task: 'Posting video unboxing / testimoni wangi tahan lama di Status WhatsApp', completed: false },
      { day: 'Hari 3', task: 'Tawarkan promo gajian dini beli 2 dapat tester varian baru', completed: false },
      { day: 'Hari 4', task: 'Follow up rekan kantor/lingkungan yang sempat mencoba tester', completed: false },
    ],
    status: 'active',
  },
  {
    id: 'demo-opp-2',
    title: 'Pre-Order Cemilan / Kering Tempe Rumahan',
    category: 'product_sales',
    description: 'Buka pesanan kering tempe kacang toples untuk teman kantor tanpa modal stok (sistem PO DP 50%).',
    requiredResources: ['Peralatan dapur yang ada', 'Bahan lokal pasar', 'Waktu luang sore hari'],
    estimatedPotential: 350000,
    assumptions: 'Laba bersih Rp25.000 per toples. Target 14 toples terpesan.',
    salesCalculation: {
      productOrService: 'Toples Kering Tempe Gurih',
      price: 45000,
      netProfitPerUnit: 25000,
      unitsNeeded: 14,
      dailyTargetUnits: 2,
    },
    actionPlan: [
      { day: 'Hari 1', task: 'Buat 1 tester kecil dan bawa ke teman kantor/tetangga untuk dicicipi', completed: false },
      { day: 'Hari 2', task: 'Kumpulkan pesanan pre-order dengan batas transfer H-1 masak', completed: false },
      { day: 'Hari 3', task: 'Masak di akhir pekan dan serahkan pesanan hangat', completed: false },
    ],
    status: 'saved',
  },
];

// LocalStorage helpers
export function loadFromStorage<T>(key: string, defaultValue: T): T {
  if (typeof window === 'undefined') return defaultValue;
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return defaultValue;
    return JSON.parse(raw) as T;
  } catch (err) {
    console.error(`Error loading ${key} from storage:`, err);
    return defaultValue;
  }
}

export function saveToStorage<T>(key: string, value: T): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch (err) {
    console.error(`Error saving ${key} to storage:`, err);
  }
}

export function normalizeNotificationState(
  stored: Partial<NotificationEngineState> | null | undefined
): NotificationEngineState {
  if (!stored || typeof stored !== 'object') {
    return { ...DEFAULT_NOTIFICATION_STATE };
  }
  const validMotivation =
    stored.motivationPreference === 'islamic' ||
    stored.motivationPreference === 'universal' ||
    stored.motivationPreference === 'none'
      ? stored.motivationPreference
      : 'universal';

  return {
    ...DEFAULT_NOTIFICATION_STATE,
    ...stored,
    motivationPreference: validMotivation,
    preferredNotificationTime:
      typeof stored.preferredNotificationTime === 'string' &&
      /^\d{2}:\d{2}$/.test(stored.preferredNotificationTime)
        ? stored.preferredNotificationTime
        : '08:00',
    history: Array.isArray(stored.history) ? stored.history.slice(0, 50) : [],
  };
}

export function loadNotificationState(): NotificationEngineState {
  const stored = loadFromStorage<Partial<NotificationEngineState> | null>(
    STORAGE_KEYS.NOTIFICATION_STATE,
    null
  );
  return normalizeNotificationState(stored);
}

export function normalizeSocialHubState(
  stored: Partial<SocialHubWorkspaceState> | null | undefined
): SocialHubWorkspaceState {
  const fallback = createInitialSocialHubState();
  if (!stored || typeof stored !== 'object') {
    return fallback;
  }

  return {
    organizations:
      Array.isArray(stored.organizations) && stored.organizations.length > 0
        ? stored.organizations
        : fallback.organizations,
    programs:
      Array.isArray(stored.programs) && stored.programs.length > 0
        ? stored.programs.map((p) => ({
            ...p,
            isPlaceholder:
              typeof p.isPlaceholder === 'boolean'
                ? p.isPlaceholder
                : p.program_name === 'Program bantuan perlu diidentifikasi dan diverifikasi' &&
                  p.availability_status === 'needs_verification',
          }))
        : fallback.programs,
    verifications: Array.isArray(stored.verifications) ? stored.verifications : [],
    incomeRecoveryOpportunities: mergeInitialRecoveryOpportunities(
      stored.incomeRecoveryOpportunities
    ),
    familyProfile:
      stored.familyProfile && typeof stored.familyProfile === 'object'
        ? {
            ...fallback.familyProfile,
            ...stored.familyProfile,
            primaryNeeds: Array.isArray(stored.familyProfile.primaryNeeds)
              ? stored.familyProfile.primaryNeeds
              : fallback.familyProfile.primaryNeeds,
            specialConditions: Array.isArray(stored.familyProfile.specialConditions)
              ? stored.familyProfile.specialConditions
              : [],
          }
        : fallback.familyProfile,
  };
}

export function loadSocialHubState(): SocialHubWorkspaceState {
  const stored = loadFromStorage<Partial<SocialHubWorkspaceState> | null>(
    STORAGE_KEYS.SOCIAL_HUB_DATA,
    null
  );
  return normalizeSocialHubState(stored);
}

export function getModeStorageKey(mode: AppDataMode): string {
  return mode === 'demo' ? STORAGE_KEYS.MODE_DEMO_DATA : STORAGE_KEYS.MODE_ISI_DATA;
}

export function createDefaultIsiWorkspaceData(): ModeWorkspaceData {
  return {
    profile: { ...DEFAULT_PROFILE },
    transactions: [],
    upcomingExpenses: [],
    opportunities: [],
    openingBalance: {
      ...DEFAULT_OPENING_BALANCE,
      effectiveDate: new Date().toISOString().split('T')[0],
    },
    confirmedIncomes: [],
    salesRecords: [],
    notificationState: { ...DEFAULT_NOTIFICATION_STATE },
    socialHubState: createInitialSocialHubState(),
  };
}

export function createDefaultDemoWorkspaceData(): ModeWorkspaceData {
  return {
    profile: { ...DEMO_PROFILE },
    transactions: DEMO_TRANSACTIONS.map((tx) => ({ ...tx, isDemo: true })),
    upcomingExpenses: DEMO_UPCOMING_EXPENSES.map((exp) => ({ ...exp })),
    opportunities: DEMO_OPPORTUNITIES.map((opp) => ({
      ...opp,
      actionPlan: opp.actionPlan.map((step) => ({ ...step })),
    })),
    openingBalance: { ...DEMO_OPENING_BALANCE },
    confirmedIncomes: [],
    salesRecords: DEMO_SALES_RECORDS.map((sale) => ({ ...sale })),
    notificationState: { ...DEFAULT_NOTIFICATION_STATE },
    socialHubState: createInitialSocialHubState(),
  };
}

export function normalizeWorkspaceData(
  raw: Partial<ModeWorkspaceData> | null | undefined,
  mode: AppDataMode
): ModeWorkspaceData {
  const base =
    mode === 'demo' ? createDefaultDemoWorkspaceData() : createDefaultIsiWorkspaceData();
  if (!raw || typeof raw !== 'object') {
    return base;
  }

  return {
    profile:
      raw.profile && typeof raw.profile === 'object'
        ? {
            ...base.profile,
            ...raw.profile,
            business: {
              ...base.profile.business,
              ...(raw.profile.business || {}),
            },
            availableResources: {
              ...base.profile.availableResources,
              ...(raw.profile.availableResources || {}),
            },
          }
        : base.profile,
    transactions: Array.isArray(raw.transactions) ? raw.transactions : base.transactions,
    upcomingExpenses: Array.isArray(raw.upcomingExpenses)
      ? raw.upcomingExpenses
      : base.upcomingExpenses,
    opportunities: Array.isArray(raw.opportunities) ? raw.opportunities : base.opportunities,
    openingBalance:
      raw.openingBalance && typeof raw.openingBalance === 'object'
        ? {
            amount: Number(raw.openingBalance.amount) || 0,
            effectiveDate:
              typeof raw.openingBalance.effectiveDate === 'string' &&
              raw.openingBalance.effectiveDate
                ? raw.openingBalance.effectiveDate
                : base.openingBalance.effectiveDate,
            note: raw.openingBalance.note,
          }
        : base.openingBalance,
    confirmedIncomes: Array.isArray(raw.confirmedIncomes)
      ? raw.confirmedIncomes
      : base.confirmedIncomes,
    salesRecords: Array.isArray(raw.salesRecords) ? raw.salesRecords : base.salesRecords,
    notificationState: normalizeNotificationState(raw.notificationState),
    socialHubState: normalizeSocialHubState(raw.socialHubState),
  };
}

export function saveModeWorkspaceData(mode: AppDataMode, data: ModeWorkspaceData): void {
  saveToStorage(getModeStorageKey(mode), data);
}

/**
 * Loads isolated Mode Isi and Mode Demo workspaces, safely migrating any
 * pre-existing legacy v1 keys (`cukupai_*_v1`) once without erasing user data.
 */
export function loadAndMigrateWorkspaces(): {
  activeMode: AppDataMode;
  isiData: ModeWorkspaceData;
  demoData: ModeWorkspaceData;
} {
  const existingIsi = loadFromStorage<Partial<ModeWorkspaceData> | null>(
    STORAGE_KEYS.MODE_ISI_DATA,
    null
  );
  const existingDemo = loadFromStorage<Partial<ModeWorkspaceData> | null>(
    STORAGE_KEYS.MODE_DEMO_DATA,
    null
  );
  const isInitialized = loadFromStorage<boolean>(STORAGE_KEYS.INITIALIZED, false);
  const legacyIsDemo = loadFromStorage<boolean>(STORAGE_KEYS.IS_DEMO_ACTIVE, !isInitialized);

  if (existingIsi && existingDemo) {
    return {
      activeMode: legacyIsDemo ? 'demo' : 'isi',
      isiData: normalizeWorkspaceData(existingIsi, 'isi'),
      demoData: normalizeWorkspaceData(existingDemo, 'demo'),
    };
  }

  let isiData: ModeWorkspaceData;
  let demoData: ModeWorkspaceData;
  let activeMode: AppDataMode;

  if (!isInitialized) {
    // First-time launch: start in Demo mode while keeping Mode Isi clean
    activeMode = 'demo';
    demoData = existingDemo
      ? normalizeWorkspaceData(existingDemo, 'demo')
      : createDefaultDemoWorkspaceData();
    isiData = existingIsi
      ? normalizeWorkspaceData(existingIsi, 'isi')
      : createDefaultIsiWorkspaceData();
  } else {
    // Legacy v1 data exists: preserve all existing user entries safely
    const legacySnapshot: Partial<ModeWorkspaceData> = {
      profile: loadFromStorage<UserProfile>(
        STORAGE_KEYS.PROFILE,
        legacyIsDemo ? DEMO_PROFILE : DEFAULT_PROFILE
      ),
      transactions: loadFromStorage<Transaction[]>(
        STORAGE_KEYS.TRANSACTIONS,
        legacyIsDemo ? DEMO_TRANSACTIONS : []
      ),
      upcomingExpenses: loadFromStorage<UpcomingMandatoryExpense[]>(
        STORAGE_KEYS.UPCOMING,
        legacyIsDemo ? DEMO_UPCOMING_EXPENSES : []
      ),
      opportunities: loadFromStorage<IncomeOpportunity[]>(
        STORAGE_KEYS.OPPORTUNITIES,
        legacyIsDemo ? DEMO_OPPORTUNITIES : []
      ),
      openingBalance: loadFromStorage<OpeningBalanceConfig>(
        STORAGE_KEYS.OPENING_BALANCE,
        legacyIsDemo ? DEMO_OPENING_BALANCE : DEFAULT_OPENING_BALANCE
      ),
      confirmedIncomes: loadFromStorage<ConfirmedUpcomingIncome[]>(
        STORAGE_KEYS.CONFIRMED_INCOMES,
        []
      ),
      salesRecords: loadFromStorage<BusinessSaleRecord[]>(
        STORAGE_KEYS.SALES_RECORDS,
        legacyIsDemo ? DEMO_SALES_RECORDS : []
      ),
      notificationState: loadNotificationState(),
      socialHubState: loadSocialHubState(),
    };

    if (!legacyIsDemo) {
      // User was actively in Mode Isi: migrate all legacy data into Mode Isi
      activeMode = 'isi';
      isiData = existingIsi
        ? normalizeWorkspaceData(existingIsi, 'isi')
        : normalizeWorkspaceData(legacySnapshot, 'isi');
      demoData = existingDemo
        ? normalizeWorkspaceData(existingDemo, 'demo')
        : createDefaultDemoWorkspaceData();
    } else {
      // User was in Mode Demo: preserve Demo data AND rescue any non-demo transactions into Mode Isi
      activeMode = 'demo';
      demoData = existingDemo
        ? normalizeWorkspaceData(existingDemo, 'demo')
        : normalizeWorkspaceData(legacySnapshot, 'demo');
      if (existingIsi) {
        isiData = normalizeWorkspaceData(existingIsi, 'isi');
      } else {
        const salvagedUserTxs = Array.isArray(legacySnapshot.transactions)
          ? legacySnapshot.transactions.filter((tx) => tx && tx.isDemo === false)
          : [];
        isiData = createDefaultIsiWorkspaceData();
        if (salvagedUserTxs.length > 0) {
          isiData.transactions = salvagedUserTxs;
        }
      }
    }
  }

  saveModeWorkspaceData('isi', isiData);
  saveModeWorkspaceData('demo', demoData);
  if (!isInitialized) {
    saveToStorage(STORAGE_KEYS.INITIALIZED, true);
  }

  return { activeMode, isiData, demoData };
}

export function buildExportBackupData(
  mode: AppDataMode,
  workspace: ModeWorkspaceData,
  language: Language
): CukupAiExportData {
  return {
    version: EXPORT_SCHEMA_VERSION,
    schemaVersion: EXPORT_SCHEMA_VERSION,
    mode,
    exportedAt: new Date().toISOString(),
    profile: workspace.profile,
    transactions: workspace.transactions,
    upcomingExpenses: workspace.upcomingExpenses,
    opportunities: workspace.opportunities,
    openingBalance: workspace.openingBalance,
    confirmedIncomes: workspace.confirmedIncomes,
    salesRecords: workspace.salesRecords,
    notificationState: workspace.notificationState,
    socialHubState: workspace.socialHubState,
    isDemoActive: mode === 'demo',
    language,
  };
}

// Export backup to JSON file
export function exportDataAsJson(data: CukupAiExportData): void {
  try {
    const mode = resolveBackupMode(data);
    const jsonString = `data:text/json;charset=utf-8,${encodeURIComponent(
      JSON.stringify(data, null, 2)
    )}`;
    const downloadAnchor = document.createElement('a');
    const today = new Date().toISOString().split('T')[0];
    downloadAnchor.setAttribute('href', jsonString);
    downloadAnchor.setAttribute('download', `cukup_backup_${mode}_${today}.json`);
    document.body.appendChild(downloadAnchor);
    downloadAnchor.click();
    downloadAnchor.remove();
  } catch (err) {
    console.error('Failed to export JSON:', err);
  }
}

export function resolveBackupMode(backup: Partial<CukupAiExportData>): AppDataMode {
  if (backup.mode === 'isi' || backup.mode === 'demo') {
    return backup.mode;
  }
  if (typeof backup.isDemoActive === 'boolean') {
    return backup.isDemoActive ? 'demo' : 'isi';
  }
  if (
    Array.isArray(backup.transactions) &&
    backup.transactions.length > 0 &&
    backup.transactions.every((tx) => tx && tx.isDemo === true)
  ) {
    return 'demo';
  }
  return 'isi';
}

export function extractWorkspaceFromBackup(
  backup: CukupAiExportData,
  targetMode: AppDataMode
): ModeWorkspaceData {
  const normalized = normalizeWorkspaceData(
    {
      profile: backup.profile,
      transactions: backup.transactions,
      upcomingExpenses: backup.upcomingExpenses,
      opportunities: Array.isArray(backup.opportunities) ? backup.opportunities : [],
      openingBalance: backup.openingBalance,
      confirmedIncomes: Array.isArray(backup.confirmedIncomes)
        ? backup.confirmedIncomes
        : [],
      salesRecords: Array.isArray(backup.salesRecords) ? backup.salesRecords : [],
      notificationState: backup.notificationState,
      socialHubState: backup.socialHubState,
    },
    targetMode
  );

  return {
    ...normalized,
    transactions: normalized.transactions.map((tx) => ({
      ...tx,
      isDemo: targetMode === 'demo',
    })),
  };
}

// Validate & parse imported JSON backup (supports v1 legacy and v2 mode-scoped format)
export function parseImportedJson(jsonString: string): CukupAiExportData | null {
  try {
    const parsed = JSON.parse(jsonString);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return null;
    if (
      !Array.isArray(parsed.transactions) ||
      !Array.isArray(parsed.upcomingExpenses) ||
      !parsed.profile ||
      typeof parsed.profile !== 'object'
    ) {
      return null;
    }
    return parsed as CukupAiExportData;
  } catch (err) {
    console.error('Invalid JSON file:', err);
    return null;
  }
}

