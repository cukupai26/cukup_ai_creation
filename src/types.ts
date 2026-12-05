export type TransactionType = 'income' | 'expense';

export type IncomeCategory = 
  | 'Gaji' 
  | 'Usaha' 
  | 'Freelance' 
  | 'Bonus' 
  | 'Komisi' 
  | 'Lainnya';

export type ExpenseCategory = 
  | 'Makanan' 
  | 'Rumah tangga' 
  | 'Listrik' 
  | 'Air' 
  | 'Pendidikan' 
  | 'Transportasi' 
  | 'Kesehatan' 
  | 'Tagihan' 
  | 'Belanja' 
  | 'Hiburan' 
  | 'Lainnya';

export interface Transaction {
  id: string;
  type: TransactionType;
  amount: number;
  category: string;
  description: string;
  date: string;
  isDemo?: boolean;
}

export interface OpeningBalanceConfig {
  amount: number;
  effectiveDate: string; // YYYY-MM-DD
  note?: string;
}

export interface ConfirmedUpcomingIncome {
  id: string;
  title: string;
  amount: number;
  expectedDate: string; // YYYY-MM-DD
  category: IncomeCategory | string;
  isReceived?: boolean;
}

export interface UpcomingMandatoryExpense {
  id: string;
  title: string;
  amount: number;
  dueDate: string;
  category: ExpenseCategory;
  isPaid?: boolean;
}

export interface UserBusiness {
  name: string;
  product: string;
  unitPrice: number;
  costPrice?: number;
  additionalCost?: number;
  netProfitPerUnit: number;
  stockAvailable?: number;
  dailySalesCapacity?: number;
  currentMonthlySales: number;
}

export interface AvailableResources {
  hasVehicle: boolean;
  vehicleType: string;
  hasSmartphoneInternet: boolean;
  freeTimeHoursPerDay: number;
  freeTimeHoursPerWeek?: number;
  socialMediaAudience: string;
  hasCustomerNetwork: boolean;
  hasNoCapital?: boolean;
  availableSmallCapital: number;
  existingEquipment: string[];
  householdAssets?: string[];
  workTools?: string[];
  operationalConstraints?: string[];
}

export interface BusinessSaleRecord {
  id: string;
  date: string;
  productName: string;
  unitsSold: number;
  unitPrice: number;
  costPrice: number;
  additionalCost: number;
  grossRevenue: number;
  capitalCost: number;
  totalAdditionalCost: number;
  netProfit: number;
  paymentStatus: 'paid' | 'pending';
  transferredToFamilyCash?: boolean;
  notes?: string;
}

export interface DeficitClosureProgress {
  deficitTarget: number;
  realizedNetProfitPaid: number;
  realizedGrossRevenuePaid: number;
  pendingRevenue: number;
  pendingNetProfit: number;
  remainingDeficit: number;
  estimatedDailyNetProfit: number;
  estimatedDaysToClose: number | null;
  progressPercentage: number;
  isClosed: boolean;
}

export interface UserProfile {
  name: string;
  householdSize: number;
  incomeSources: string[];
  skills: string[];
  business: UserBusiness;
  availableResources: AvailableResources;
}

export interface MonthlyPlan {
  month: string;
  startingBalance: number;
  expectedIncome: number;
  mandatoryExpenses: number;
  flexibleBudget: number;
  savingsTarget: number;
  deficitTarget: number;
}

export interface OpportunityActionItem {
  day: string;
  task: string;
  completed?: boolean;
}

export interface IncomeOpportunity {
  id: string;
  title: string;
  category: 'existing_business' | 'service' | 'commission_affiliate' | 'product_sales';
  description: string;
  requiredResources: string[];
  estimatedPotential: number;
  assumptions: string;
  salesCalculation?: {
    productOrService: string;
    price: number;
    netProfitPerUnit: number;
    unitsNeeded: number;
    dailyTargetUnits: number;
  };
  actionPlan: OpportunityActionItem[];
  status: 'active' | 'saved' | 'completed';
}

export interface DeficitPlan {
  targetAmount: number;
  planA_additionalIncome: {
    title: string;
    amount: number;
    assumptions: string;
    concreteSteps: string[];
  };
  planB_expenseReduction: {
    title: string;
    amount: number;
    targetCategories: string[];
    concreteSteps: string[];
  };
  planC_businessOptimization: {
    title: string;
    amount: number;
    assumptions: string;
    concreteSteps: string[];
  };
  totalImprovement: number;
  summary: string;
  assumptionsDisclaimer: string;
}

export interface CashflowAnalysis {
  status: 'AMAN' | 'PERLU_WASPADA' | 'KRITIS' | 'DEFISIT';
  summary: string;
  keyObservations: string[];
  topSpendingCategories: {
    category: string;
    amount: number;
    percentage: number;
    note: string;
  }[];
  immediateActions: string[];
  safeDailyExplanation: string;
}

export type Language = 'id' | 'en';

export interface ChatMessage {
  id: string;
  role: 'user' | 'model';
  content: string;
  timestamp: string;
}

export interface ReceiptScanResult {
  type: TransactionType;
  amount: number;
  merchantOrItem: string;
  description: string;
  date: string;
  category: string;
  detectedType: 'receipt' | 'ewallet_screenshot' | 'invoice' | 'other';
  confidence: number;
  note?: string;
  items?: { name: string; price: number }[];
}

export type AppDataMode = 'isi' | 'demo';

export interface ModeWorkspaceData {
  profile: UserProfile;
  transactions: Transaction[];
  upcomingExpenses: UpcomingMandatoryExpense[];
  opportunities: IncomeOpportunity[];
  openingBalance: OpeningBalanceConfig;
  confirmedIncomes: ConfirmedUpcomingIncome[];
  salesRecords: BusinessSaleRecord[];
  notificationState: NotificationEngineState;
  socialHubState: SocialHubWorkspaceState;
}

export interface CukupAiExportData {
  version: number;
  schemaVersion?: number;
  mode?: AppDataMode;
  exportedAt: string;
  profile: UserProfile;
  transactions: Transaction[];
  upcomingExpenses: UpcomingMandatoryExpense[];
  opportunities: IncomeOpportunity[];
  openingBalance?: OpeningBalanceConfig;
  confirmedIncomes?: ConfirmedUpcomingIncome[];
  salesRecords?: BusinessSaleRecord[];
  notificationState?: NotificationEngineState;
  socialHubState?: SocialHubWorkspaceState;
  isDemoActive: boolean;
  language?: Language;
}

export interface BansosVerifiedOffice {
  id: string;
  province: string;
  cityOrRegency: string;
  officeName: string;
  address: string;
  phone: string;
  email?: string;
  websiteUrl: string;
  sourceUrl: string;
  lastVerifiedDate: string;
  isVerified: boolean;
  notes?: string;
}

export interface BansosSourceReference {
  title: string;
  url: string;
  domain: string;
}

export interface BansosProgram {
  id: string;
  code: string;
  name: string;
  agency: string;
  purpose: string;
  targetGroup: string;
  officialProcedure: string;
  sourceUrl: string;
  lastCheckedDate: string;
  category: 'keluarga' | 'pangan' | 'kesehatan' | 'desa' | 'khusus';
}

export interface BansosSearchResponse {
  answer: string;
  sources: BansosSourceReference[];
  disclaimer: string;
  warning: string;
  timestamp: string;
}

export interface SalesTargetCalculationInput {
  targetAmount: number;
  daysAvailable: number;
  sellingPrice: number;
  costPerUnit: number;
  additionalCostPerTx: number;
  lang?: Language;
}

export interface SalesTargetCalculationResult {
  targetAmount: number;
  daysAvailable: number;
  sellingPrice: number;
  costPerUnit: number;
  additionalCostPerTx: number;
  grossProfitPerUnit: number;
  netProfitPerUnit: number;
  profitMarginPercent: number;
  totalUnitsNeeded: number;
  dailyTargetUnits: number;
  dailyNetProfitTarget: number;
  projectedRevenue: number;
  projectedGrossProfit: number;
  projectedNetProfit: number;
  projectedCapitalRequired: number;
  projectedTransactionCosts: number;
  isFeasible: boolean;
  feasibilityIssue?: 'margin_deficit' | 'high_daily_volume' | 'zero_target';
  feasibilityExplanation: string;
  recommendedAlternatives: string[];
  assumptions: string[];
}

export interface PartnerOpportunityLead {
  opportunityId: 'reseller_sembako' | 'keagenan_ppob';
  opportunityTitle: string;
  userName: string;
  whatsappContact: string;
  notes?: string;
  registeredAt: string;
}

export type MotivationPreference = 'islamic' | 'universal' | 'none';

export type NotificationCategory =
  | 'critical_initial'
  | 'deficit_continuing'
  | 'deficit_prolonged'
  | 'caution'
  | 'recovery_improving'
  | 'target_achieved'
  | 'stable';

export type NotificationActionType =
  | 'open_deficit_mode'
  | 'open_opportunities'
  | 'open_bansos'
  | 'open_dashboard'
  | 'open_transactions'
  | 'open_rencana';

export type FinancialConditionStatus = 'AMAN' | 'PERLU_WASPADA' | 'KRITIS' | 'DEFISIT';

export interface AdaptiveNotificationItem {
  id: string;
  templateId: string;
  category: NotificationCategory;
  motivationPreference: MotivationPreference;
  title: string;
  message: string;
  quote?: string;
  quoteSource?: string;
  actionType: NotificationActionType;
  actionLabel: string;
  secondaryActionType?: NotificationActionType;
  secondaryActionLabel?: string;
  createdAt: string;
  localDate: string;
  isRead: boolean;
  readAt?: string;
  privacySafeSummary: string;
}

export interface NotificationEngineState {
  notificationEnabled: boolean;
  motivationPreference: MotivationPreference;
  preferredNotificationTime: string; // HH:mm (default '08:00')
  browserNotificationEnabled: boolean;
  lastNotificationDate: string | null;
  lastNotificationType: NotificationCategory | null;
  lastNotificationContent: string | null;
  deficitStartedAt: string | null;
  consecutiveDeficitDays: number;
  lastKnownFinancialStatus: FinancialConditionStatus | null;
  lastNotificationAction: NotificationActionType | null;
  notificationSnoozeUntil: string | null; // YYYY-MM-DD or ISO timestamp
  recoveryDetectedAt: string | null;
  lastDeficitCheckDate: string | null;
  lastRecoveryActivityAt: string | null;
  lastOpportunityActivityAt: string | null;
  lastTransactionLoggedAt: string | null;
  lastAcknowledgedTargetKey: string | null;
  history: AdaptiveNotificationItem[];
}

// ==========================================
// SMART SOCIAL HUB — CUKUP TYPES
// ==========================================

export type SocialHubOrgCategory = 'zakat' | 'food_bank' | 'humanitarian' | 'government' | 'other';

export type SocialHubLegalStatus =
  | 'verified'
  | 'unverified'
  | 'belum diverifikasi'
  | 'expired'
  | 'not_applicable';

export type SocialHubRecordStatus = 'active_verified' | 'needs_verification' | 'inactive';

export type SocialHubAssistanceCategory =
  | 'food'
  | 'cash'
  | 'medical'
  | 'education'
  | 'housing'
  | 'employment'
  | 'other';

export type SocialHubAssistanceForm =
  | 'cash'
  | 'in_kind'
  | 'service'
  | 'opportunity'
  | 'referral';

export type SocialHubAvailabilityStatus =
  | 'active_verified'
  | 'periodic'
  | 'needs_verification'
  | 'inactive'
  | 'closed';

export type SocialHubCoverageScope =
  | 'national'
  | 'provincial'
  | 'city'
  | 'district'
  | 'community'
  | 'unknown';

export type SocialHubApplicationMethod =
  | 'online'
  | 'walk_in'
  | 'referral'
  | 'community_based'
  | 'unknown';

export type SocialHubConfidence = 'high' | 'medium' | 'low';

export type SocialHubVerificationResult =
  | 'verified'
  | 'partially_verified'
  | 'not_verified'
  | 'contradicted';

export interface SocialHubOrganization {
  organization_id: string;
  organization_name: string;
  category: SocialHubOrgCategory;
  organization_type: string;
  official_website_candidate: string;
  coverage_summary: string;
  assistance_focus_from_user_input: string;
  legal_status: SocialHubLegalStatus;
  legal_evidence_url: string;
  legal_verified_date: string;
  official_contact: string;
  contact_source_url: string;
  record_status: SocialHubRecordStatus;
  last_reviewed_date: string;
  reviewed_by: string;
  internal_notes: string;
}

export interface SocialHubProgram {
  program_id: string;
  organization_id: string;
  organization_name: string;
  program_name: string;
  assistance_category: SocialHubAssistanceCategory | '';
  assistance_form: SocialHubAssistanceForm | '';
  target_beneficiary: string;
  eligibility_requirements: string;
  coverage_scope: SocialHubCoverageScope;
  coverage_regions: string;
  application_method: SocialHubApplicationMethod | '';
  application_url: string;
  contact_channel: string;
  required_documents: string;
  availability_status: SocialHubAvailabilityStatus;
  last_verified_date: string;
  source_url: string;
  source_type: string;
  evidence_summary: string;
  confidence: SocialHubConfidence;
  limitations_notes: string;
  isPlaceholder?: boolean;
}

export interface SocialHubVerificationRecord {
  verification_id: string;
  organization_id: string;
  program_id: string;
  claim_to_check: string;
  source_url: string;
  source_title_or_document: string;
  source_type: string;
  publication_or_update_date: string;
  checked_date: string;
  checked_by: string;
  evidence_excerpt_or_summary: string;
  verification_result: SocialHubVerificationResult;
  follow_up_needed: string;
  next_review_date?: string;
  notes: string;
}

export type FamilyNeedFocus =
  | 'pangan'
  | 'kesehatan'
  | 'pendidikan'
  | 'biaya_hidup'
  | 'darurat_bencana'
  | 'kelompok_rentan'
  | 'pemulihan_kerja'
  | 'lainnya';

export type FamilyUrgencyLevel = 'critical_now' | 'urgent_week' | 'planned_month';

export type FamilySpecialCondition =
  | 'ibu_hamil_balita'
  | 'anak_sekolah'
  | 'lansia_disabilitas'
  | 'keluarga_yatim'
  | 'kehilangan_pekerjaan'
  | 'bencana_darurat';

export interface FamilyAssistanceProfile {
  province: string;
  city: string;
  district: string;
  primaryNeeds: FamilyNeedFocus[];
  urgency: FamilyUrgencyLevel;
  householdSize: number;
  daysUntilNextIncome: number | null;
  specialConditions: FamilySpecialCondition[];
  optionalContextNote?: string;
}

export interface MatchingScoreBreakdown {
  needScore: number; // 0-35
  locationScore: number; // 0-25
  requirementsScore: number; // 0-20
  urgencyAccessScore: number; // 0-10
  evidenceFreshnessScore: number; // 0-10
  totalScore: number; // 0-100
}

export interface SocialHubMatchCandidate {
  id: string;
  matchKind: 'verified_program' | 'candidate_organization';
  organization: SocialHubOrganization;
  program?: SocialHubProgram;
  statusLabel: string;
  availabilityStatus: SocialHubAvailabilityStatus;
  score: MatchingScoreBreakdown;
  matchedReasons: string[];
  unconfirmedPoints: string[];
  recommendedNextSteps: string[];
}

export interface SocialHubMatchExplanationResponse {
  summary: string;
  candidateExplanations: {
    id: string;
    organizationName: string;
    whyRelevant: string;
    confirmedFacts: string[];
    needsConfirmation: string[];
    suggestedQuestions: string[];
  }[];
  alternatives: string[];
  privacyNotice: string;
  disclaimer: string;
  generatedAt: string;
  isOfflineFallback?: boolean;
}

export type IncomeRecoveryCategory =
  | 'daily_part_time'
  | 'local_work'
  | 'skill_training'
  | 'micro_business'
  | 'skill_based'
  | 'side_income';

export interface IncomeRecoveryOpportunity {
  id: string;
  title: string;
  category: IncomeRecoveryCategory;
  description?: string;
  accessType?: 'external_portal' | 'internal_guide';
  isInternalGuide?: boolean;
  locationScope: string;
  requirements: string;
  howToAccess: string;
  sourceName: string;
  sourceUrl: string;
  checkedDate: string;
  verificationStatus: SocialHubAvailabilityStatus;
  notes?: string;
}

export interface SocialHubWorkspaceState {
  organizations: SocialHubOrganization[];
  programs: SocialHubProgram[];
  verifications: SocialHubVerificationRecord[];
  incomeRecoveryOpportunities: IncomeRecoveryOpportunity[];
  familyProfile: FamilyAssistanceProfile;
}

