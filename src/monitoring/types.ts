export const MONITORING_FEATURES = [
  'pencatatan_transaksi',
  'pemindaian_struk',
  'uang_aman_hari_ini',
  'analisis_kondisi_keuangan',
  'deficit_closer',
  'pemetaan_sumber_daya',
  'pengelolaan_usaha_mikro',
  'realisasi_penjualan',
  'social_hub_direktori',
  'social_hub_pencocokan',
  'social_hub_pemulihan',
  'tanya_cukup',
] as const;

export type MonitoringFeatureKey = (typeof MONITORING_FEATURES)[number];

export const FEATURE_LABELS_ID: Record<MonitoringFeatureKey, string> = {
  pencatatan_transaksi: 'Pencatatan Transaksi',
  pemindaian_struk: 'Pemindaian Struk (OCR)',
  uang_aman_hari_ini: 'Uang Aman Hari Ini',
  analisis_kondisi_keuangan: 'Analisis Kondisi Keuangan',
  deficit_closer: 'Mode Tutup Defisit (Deficit-Closer)',
  pemetaan_sumber_daya: 'Pemetaan Sumber Daya',
  pengelolaan_usaha_mikro: 'Pengelolaan Usaha Mikro',
  realisasi_penjualan: 'Realisasi Penjualan',
  social_hub_direktori: 'Social Hub: Direktori',
  social_hub_pencocokan: 'Social Hub: Pencocokan',
  social_hub_pemulihan: 'Social Hub: Pemulihan',
  tanya_cukup: 'Tanya Cukup AI',
};

export type ConsentStatus = 'pending' | 'accepted' | 'declined' | 'revoked';
export type AccountIdentityType = 'anonymous' | 'linked_permanent';
export type PilotCheckpoint = 'D0' | 'D7' | 'D30' | 'D90' | 'D180';
export type FamilySpaceRole = 'owner' | 'editor' | 'viewer';

export type CleanupCategory =
  | 'event_logs'
  | 'anonymous_identities'
  | 'impact_surveys'
  | 'ai_health_aggregates';

export interface FeatureEventInput {
  featureKey: MonitoringFeatureKey;
  actionType: string;
  appMode: 'isi' | 'demo';
  appLanguage: 'id' | 'en';
  subTab?: string;
}

export interface PilotImpactInput {
  checkpoint: PilotCheckpoint;
  financialConfidenceScore: number; // 1-5
  stressLevelScore: number; // 1-5
  perceivedHelpfulnessScore: number; // 1-5
}

export interface SystemHealthSignalInput {
  category: 'app_error' | 'auth_failure' | 'storage_failure';
  code: string;
  component: string;
}

export interface FeatureUsageSummary {
  featureKey: MonitoringFeatureKey;
  label: string;
  totalEvents: number;
  uniqueUsers: number;
  last7DaysEvents: number;
  previous7DaysEvents: number;
  trendPercent: number;
}

export interface MonthlyTimePoint {
  month: string; // YYYY-MM
  label: string; // e.g. Nov 26
  totalActivities: number;
  activeUsers: number;
  newConsentedUsers: number;
  cumulativeUsers: number;
}

export interface AiModelBreakdown {
  model: string;
  requests: number;
  successes: number;
  failures: number;
  fallbacks: number;
  inputTokens: number;
  outputTokens: number;
  avgLatencyMs: number;
}

export interface AiUsageSummary {
  totalRequests: number;
  successfulRequests: number;
  failedRequests: number;
  fallbackResponses: number;
  totalInputTokens: number;
  totalOutputTokens: number;
  totalTokens: number;
  avgLatencyMs: number;
  estimatedDailyQuotaUsedPercent: number;
  modelBreakdown: AiModelBreakdown[];
  recentEndpoints: Array<{
    endpoint: string;
    requests: number;
    failures: number;
    avgLatencyMs: number;
  }>;
}

export interface SystemHealthSummary {
  totalBackendRequests: number;
  avgBackendLatencyMs: number;
  p95BackendLatencyMs: number;
  appErrorsCount: number;
  authFailuresCount: number;
  storageFailuresCount: number;
  geminiApiFailuresCount: number;
  estimatedFirestoreReads: number;
  estimatedFirestoreWrites: number;
  estimatedCloudRunRequests: number;
  freeTierWarnings: Array<{
    level: 'ok' | 'warning' | 'critical';
    area: 'firestore_reads' | 'firestore_writes' | 'gemini_quota' | 'auth_config' | 'backend_latency';
    message: string;
  }>;
  recentSanitizedErrors: Array<{
    id: string;
    category: string;
    code: string;
    component: string;
    timestamp: string;
  }>;
}

export interface ImpactCheckpointAggregate {
  checkpoint: PilotCheckpoint;
  respondents: number;
  avgFinancialConfidence: number; // 1-5
  avgStressLevel: number; // 1-5
  avgPerceivedHelpfulness: number; // 1-5
}

export interface CleanupAuditEntry {
  id: string;
  category: CleanupCategory;
  deletedCount: number;
  executedAt: string;
  actorHash: string;
  note: string;
}

export interface LifecyclePolicyStatus {
  collectionEnabled: boolean;
  killSwitchReason: string;
  retentionDays: number;
  legalHoldActive: boolean;
  autoDeleteEnabled: false; // Strictly never auto-delete by date alone
  pilotStartDate: string;
  grandFinalTargetDate: string;
  lastCleanupAudit: CleanupAuditEntry[];
}

export interface MigrationArchitectureStatus {
  anonymousIdentitiesCount: number;
  linkedPermanentCount: number;
  identityMigrationsCount: number;
  familySpaceReady: true;
  rolesSupported: FamilySpaceRole[];
  migrationModes: ['firebase_account_linking', 'verified_backend_mapping'];
}

export interface FounderDashboardReport {
  isDemoSimulation: boolean;
  demoBannerText?: string;
  generatedAt: string;
  securityReady: boolean;
  summary: {
    consentedParticipants: number;
    registeredAnonymousIds: number;
    linkedPermanentAccounts: number;
    dau: number;
    wau: number;
    mau: number;
    activeUsersLast7d: number;
    inactiveConsentedUsers: number;
    retentionD7Percent: number;
    retentionD30Percent: number;
    retentionD90Percent: number;
    retentionD180Percent: number;
    totalAppActivities: number;
  };
  sixMonthSeries: MonthlyTimePoint[];
  featureUsage: FeatureUsageSummary[];
  aiUsage: AiUsageSummary;
  systemHealth: SystemHealthSummary;
  pilotImpact: ImpactCheckpointAggregate[];
  migrationStatus: MigrationArchitectureStatus;
  lifecycle: LifecyclePolicyStatus;
}
