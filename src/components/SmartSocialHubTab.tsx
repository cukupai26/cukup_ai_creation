import React, { useState, useMemo, useEffect } from 'react';
import {
  Search,
  HeartHandshake,
  ShieldCheck,
  ExternalLink,
  Clock,
  Sparkles,
  Loader2,
  MapPin,
  Briefcase,
  ChevronDown,
  ChevronUp,
  Lock,
  Building2,
  ArrowRight,
  Info,
} from 'lucide-react';
import {
  Language,
  SocialHubWorkspaceState,
  SocialHubOrgCategory,
  SocialHubAssistanceForm,
  SocialHubAvailabilityStatus,
  SocialHubRecordStatus,
  FamilyAssistanceProfile,
  FamilyNeedFocus,
  FamilyUrgencyLevel,
  FamilySpecialCondition,
  SocialHubMatchExplanationResponse,
  IncomeRecoveryCategory,
  UpcomingMandatoryExpense,
} from '../types';
import { CashflowMetrics } from '../utils/calculations';
import {
  FAMILY_NEED_OPTIONS,
  FAMILY_URGENCY_OPTIONS,
  FAMILY_SPECIAL_CONDITION_OPTIONS,
  INCOME_RECOVERY_CATEGORIES,
  getStatusUiLabel,
  getOrgCategoryLabel,
  getAssistanceFormLabel,
} from '../data/smartSocialHubMaster';
import { PROVINCE_OPTIONS, SAMPLE_REGENCIES_BY_PROVINCE } from '../data/verifiedBansosDirectory';
import {
  filterDirectoryOrganizations,
  evaluateFamilyAssistanceMatches,
  buildOfflineMatchExplanation,
  deriveContextualMatchingHints,
  containsSensitiveIdentityInput,
  getOrganizationReferralStatusMeta,
  getSuggestedContactQuestions,
} from '../utils/socialHubMatching';
import { safeFetchJson } from '../utils/api';

import { trackFeatureUsage } from '../monitoring/monitoringClient';

type HubSection = 'direktori' | 'matching' | 'pemulihan';

interface SmartSocialHubTabProps {
  state: SocialHubWorkspaceState;
  onUpdateState: React.Dispatch<React.SetStateAction<SocialHubWorkspaceState>>;
  metrics: CashflowMetrics;
  upcomingExpenses: UpcomingMandatoryExpense[];
  onGoToPeluang: () => void;
  onGoToRencana: () => void;
  onOpenBansos: () => void;
  isDemoActive?: boolean;
  lang: Language;
}

function getStatusBadgeClasses(status: SocialHubAvailabilityStatus | SocialHubRecordStatus): string {
  switch (status) {
    case 'active_verified':
      return 'bg-emerald-100 text-emerald-900 border-emerald-300';
    case 'periodic':
      return 'bg-sky-100 text-sky-900 border-sky-300';
    case 'needs_verification':
      return 'bg-[#EBF3ED] text-[#0F382A] border-[#B6D4C2]';
    case 'inactive':
    case 'closed':
    default:
      return 'bg-stone-100 text-stone-700 border-stone-300';
  }
}

export const SmartSocialHubTab: React.FC<SmartSocialHubTabProps> = ({
  state,
  onUpdateState,
  metrics,
  upcomingExpenses,
  onGoToPeluang,
  onGoToRencana,
  onOpenBansos,
  isDemoActive = false,
  lang,
}) => {
  const isEn = lang === 'en';
  const [activeSection, setActiveSection] = useState<HubSection>('direktori');

  useEffect(() => {
    const featureKey =
      activeSection === 'matching'
        ? 'social_hub_pencocokan'
        : activeSection === 'pemulihan'
        ? 'social_hub_pemulihan'
        : 'social_hub_direktori';
    void trackFeatureUsage({
      featureKey,
      actionType: 'open',
      appMode: isDemoActive ? 'demo' : 'isi',
      appLanguage: lang,
      subTab: activeSection,
    });
  }, [activeSection, isDemoActive, lang]);

  // --- SECTION 1: DIRECTORY FILTERS ---
  const [dirSearch, setDirSearch] = useState('');
  const [dirCategory, setDirCategory] = useState<SocialHubOrgCategory | 'all'>('all');
  const [dirLocation, setDirLocation] = useState('');
  const [dirForm, setDirForm] = useState<SocialHubAssistanceForm | 'all'>('all');
  const [dirStatus, setDirStatus] = useState<SocialHubAvailabilityStatus | 'all'>('all');
  const [dirNeed, setDirNeed] = useState<FamilyNeedFocus | 'all'>('all');
  const [expandedOrgId, setExpandedOrgId] = useState<string | null>(null);

  // --- SECTION 2: SMART MATCHING ---
  const [hasRunMatch, setHasRunMatch] = useState(false);
  const [matchError, setMatchError] = useState<string | null>(null);
  const [isLoadingAiExplain, setIsLoadingAiExplain] = useState(false);
  const [aiExplanation, setAiExplanation] = useState<SocialHubMatchExplanationResponse | null>(null);

  // --- SECTION 3: INCOME RECOVERY HUB ---
  const [recoveryCatFilter, setRecoveryCatFilter] = useState<IncomeRecoveryCategory | 'all'>('all');
  const [recoveryLocFilter, setRecoveryLocFilter] = useState('');

  const directoryEntries = useMemo(
    () =>
      filterDirectoryOrganizations(
        state.organizations,
        state.programs,
        state.verifications,
        {
          search: dirSearch,
          category: dirCategory,
          locationQuery: dirLocation,
          assistanceForm: dirForm,
          status: dirStatus,
          needFocus: dirNeed,
        }
      ),
    [state.organizations, state.programs, state.verifications, dirSearch, dirCategory, dirLocation, dirForm, dirStatus, dirNeed]
  );

  const contextualHints = useMemo(
    () => deriveContextualMatchingHints(metrics, upcomingExpenses, lang),
    [metrics, upcomingExpenses, lang]
  );

  const matchResults = useMemo(
    () =>
      evaluateFamilyAssistanceMatches(
        state.familyProfile,
        state.organizations,
        state.programs,
        state.verifications,
        lang
      ),
    [state.familyProfile, state.organizations, state.programs, state.verifications, lang]
  );

  const filteredRecoveryOpportunities = useMemo(() => {
    const q = recoveryLocFilter.trim().toLowerCase();
    return state.incomeRecoveryOpportunities.filter((item) => {
      if (recoveryCatFilter !== 'all' && item.category !== recoveryCatFilter) return false;
      if (
        q &&
        !`${item.locationScope} ${item.title} ${item.description || ''} ${item.howToAccess} ${item.sourceName}`
          .toLowerCase()
          .includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [state.incomeRecoveryOpportunities, recoveryCatFilter, recoveryLocFilter]);

  const updateFamilyProfile = (patch: Partial<FamilyAssistanceProfile>) => {
    onUpdateState((prev) => ({
      ...prev,
      familyProfile: {
        ...prev.familyProfile,
        ...patch,
      },
    }));
  };

  const toggleFamilyNeed = (need: FamilyNeedFocus) => {
    const current = state.familyProfile.primaryNeeds;
    const next = current.includes(need)
      ? current.filter((n) => n !== need)
      : [...current, need];
    updateFamilyProfile({ primaryNeeds: next.length > 0 ? next : [need] });
  };

  const toggleFamilyCondition = (cond: FamilySpecialCondition) => {
    const current = state.familyProfile.specialConditions;
    const next = current.includes(cond)
      ? current.filter((c) => c !== cond)
      : [...current, cond];
    updateFamilyProfile({ specialConditions: next });
  };

  const handleApplyFinancialHints = () => {
    updateFamilyProfile({
      urgency: contextualHints.suggestedUrgency,
      primaryNeeds: contextualHints.suggestedNeeds,
      daysUntilNextIncome: contextualHints.daysRemaining,
    });
  };

  const handleRunMatching = () => {
    setMatchError(null);
    const noteText = `${state.familyProfile.city} ${state.familyProfile.district} ${state.familyProfile.optionalContextNote || ''}`;
    if (containsSensitiveIdentityInput(noteText)) {
      setMatchError(
        isEn
          ? 'Privacy Warning: Never enter 16-digit NIK, KTP/KK numbers, or bank account numbers.'
          : 'Peringatan Privasi: Jangan masukkan 16 digit NIK, nomor KTP/KK, atau nomor rekening.'
      );
      return;
    }
    setHasRunMatch(true);
    setAiExplanation(null);
  };

  const handleGenerateAiMatchExplanation = async () => {
    const combined = [...matchResults.verifiedMatches, ...matchResults.candidateLeads].slice(0, 4);
    if (combined.length === 0) {
      setAiExplanation(buildOfflineMatchExplanation(state.familyProfile, [], lang));
      return;
    }

    setIsLoadingAiExplain(true);
    setMatchError(null);

    try {
      const sanitizedCandidates = combined.map((c) => ({
        id: c.id,
        organizationName: c.organization.organization_name,
        programName: c.program?.program_name || null,
        availabilityStatus: c.availabilityStatus,
        statusLabel: c.statusLabel,
        focusSummary: c.organization.assistance_focus_from_user_input,
        coverageSummary: c.organization.coverage_summary,
        officialUrl: c.program?.application_url || c.organization.official_website_candidate,
        totalScore: c.score.totalScore,
        matchedReasons: c.matchedReasons,
        unconfirmedPoints: c.unconfirmedPoints,
      }));

      // Note: NEVER send cashflow balances, transaction history, or NIK
      const sanitizedProfile = {
        province: state.familyProfile.province,
        city: state.familyProfile.city,
        district: state.familyProfile.district,
        primaryNeeds: state.familyProfile.primaryNeeds,
        urgency: state.familyProfile.urgency,
        householdSize: state.familyProfile.householdSize,
        daysUntilNextIncome: state.familyProfile.daysUntilNextIncome,
        specialConditions: state.familyProfile.specialConditions,
      };

      const data = await safeFetchJson<SocialHubMatchExplanationResponse>(
        '/api/ai/explain-social-matches',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            profile: sanitizedProfile,
            candidates: sanitizedCandidates,
            language: lang,
          }),
        },
        isEn ? 'AI explanation unavailable' : 'Penjelasan AI tidak tersedia saat ini'
      );
      setAiExplanation(data);
    } catch {
      setAiExplanation(buildOfflineMatchExplanation(state.familyProfile, combined, lang));
    } finally {
      setIsLoadingAiExplain(false);
    }
  };

  const regencies = SAMPLE_REGENCIES_BY_PROVINCE[state.familyProfile.province] || [];
  const allMatchCount = matchResults.verifiedMatches.length + matchResults.candidateLeads.length;

  return (
    <div className="space-y-4 pb-24 animate-in fade-in duration-300">
      {/* HERO HEADER */}
      <div className="bg-gradient-to-br from-[#0F382A] to-[#174B38] text-[#F7F5EE] rounded-3xl p-5 shadow-md border border-[#1E5740] space-y-3">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <span className="text-[10px] uppercase tracking-wider font-bold text-[#C59B27] block mb-1">
              SMART SOCIAL HUB — CUKUP
            </span>
            <h1 className="text-lg font-extrabold text-[#F9F3DC] tracking-tight leading-snug">
              {isEn
                ? 'Find the Right Support for Your Family'
                : 'Temukan Dukungan yang Tepat untuk Keluarga Anda'}
            </h1>
            <p className="text-xs text-[#C8DBD1] mt-1 leading-relaxed">
              {isEn
                ? 'Explore social organizations, match urgent household needs privately, and build practical income recovery steps.'
                : 'Jelajahi direktori lembaga sosial, cocokkan kebutuhan mendesak secara privat, dan susun langkah pemulihan pendapatan tanpa tekanan.'}
            </p>
          </div>
          <div className="w-10 h-10 rounded-2xl bg-[#C59B27]/20 border border-[#C59B27]/40 flex items-center justify-center shrink-0">
            <HeartHandshake className="w-5 h-5 text-[#C59B27]" />
          </div>
        </div>

        {/* Role & Privacy Notice */}
        <div className="p-2.5 rounded-xl bg-[#09251C]/65 border border-[#27644B] text-[11px] text-[#D8E6DF] flex items-start gap-2">
          <Lock className="w-3.5 h-3.5 text-[#C59B27] shrink-0 mt-0.5" />
          <span className="leading-snug">
            {isEn
              ? 'CUKUP is an information & matching platform, not an aid provider. Never submit KTP, KK, NIK, bank accounts, or medical documents.'
              : 'CUKUP adalah platform informasi & pencocokan, bukan pemberi bantuan. CUKUP tidak meminta KTP, KK, NIK, rekening bank, atau dokumen medis, dan tidak membagikan data keuangan Anda.'}
          </span>
        </div>

        {/* Direct Bridge to Verified Official Government Portal (Existing BansosModal) */}
        <button
          onClick={onOpenBansos}
          className="w-full min-h-[44px] py-2.5 px-3 rounded-xl bg-white/10 hover:bg-white/15 border border-white/20 text-[#F9F3DC] text-xs font-bold flex items-center justify-between transition-colors"
        >
          <span className="flex items-center gap-2 min-w-0">
            <Building2 className="w-4 h-4 text-[#C59B27] shrink-0" />
            <span className="truncate">
              {isEn
                ? 'Open Official Kemensos Guide & Dinsos Offices'
                : 'Buka Panduan Resmi Kemensos & Kantor Dinsos Resmi'}
            </span>
          </span>
          <ArrowRight className="w-4 h-4 text-[#C59B27] shrink-0" />
        </button>
      </div>

      {/* SEGMENTED NAVIGATION (3 End-User Tabs) */}
      <div className="grid grid-cols-3 gap-1.5 bg-white p-1.5 rounded-2xl border border-[#E7E2D6] shadow-2xs">
        {(
          [
            { id: 'direktori', label: isEn ? 'Directory' : 'Direktori', icon: Search },
            { id: 'matching', label: isEn ? 'Matching' : 'Pencocokan', icon: Sparkles },
            { id: 'pemulihan', label: isEn ? 'Recovery' : 'Pemulihan', icon: Briefcase },
          ] as { id: HubSection; label: string; icon: React.FC<{ className?: string }> }[]
        ).map((tab) => {
          const Icon = tab.icon;
          const active = activeSection === tab.id;
          return (
            <button
              key={tab.id}
              onClick={() => setActiveSection(tab.id)}
              className={`min-h-[44px] py-2 px-2 rounded-xl text-xs font-bold flex flex-col sm:flex-row items-center justify-center gap-1.5 transition-all whitespace-nowrap ${
                active
                  ? 'bg-[#0F382A] text-[#F9F3DC] shadow-xs'
                  : 'text-[#65786D] hover:bg-[#FAF9F5] hover:text-[#0F382A]'
              }`}
            >
              <Icon className={`w-3.5 h-3.5 ${active ? 'text-[#C59B27]' : ''}`} />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* ============================================================
          SECTION 1: DIREKTORI BANTUAN SOSIAL
      ============================================================ */}
      {activeSection === 'direktori' && (
        <div className="space-y-3.5 animate-in fade-in duration-200">
          {/* Transparent Referral & Direct Confirmation Guidance */}
          <div className="p-3.5 rounded-2xl bg-[#FFF9EC] border border-[#E8D59C] text-xs text-[#6B5416] space-y-1.5">
            <div className="flex items-center justify-between gap-2 font-bold text-[#0F382A]">
              <span className="flex items-center gap-1.5">
                <Info className="w-4 h-4 text-[#C59B27] shrink-0" />
                <span>
                  {isEn
                    ? 'National Referral — Confirm Directly via Official Channel'
                    : 'Rujukan Nasional — Konfirmasi Langsung ke Kanal Resmi'}
                </span>
              </span>
              <span className="text-[11px] font-mono-num text-[#6B5416] shrink-0">
                {state.organizations.length} {isEn ? 'Orgs' : 'Lembaga'}
              </span>
            </div>
            <p className="text-[11px] leading-relaxed">
              {isEn
                ? "CUKUP helps you find relevant national referral organizations for your family's needs. To ensure current program availability, quotas, requirements, and registration schedules, please confirm directly through each organization's official channel."
                : 'CUKUP membantu Anda menemukan lembaga rujukan nasional yang relevan dengan kebutuhan keluarga. Untuk memastikan ketersediaan program, kuota, persyaratan, dan jadwal pendaftaran terbaru, silakan konfirmasi langsung melalui kanal resmi lembaga.'}
            </p>
          </div>

          {/* Search & Filters */}
          <div className="bg-white rounded-2xl border border-[#E7E2D6] p-3.5 shadow-2xs space-y-2.5">
            <div className="relative">
              <Search className="w-4 h-4 text-[#71847A] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={dirSearch}
                onChange={(e) => setDirSearch(e.target.value)}
                placeholder={
                  isEn
                    ? 'Search organization, focus (food, health, education)...'
                    : 'Cari nama lembaga, fokus (pangan, kesehatan, pendidikan)...'
                }
                className="w-full pl-9 pr-3 py-2.5 text-xs rounded-xl border border-[#D5CEBD] bg-[#FAF9F5] text-[#192A24] focus:outline-hidden focus:ring-2 focus:ring-[#0F382A]/30"
              />
            </div>

            <div className="grid grid-cols-2 gap-2 text-xs">
              <select
                aria-label={isEn ? 'Category filter' : 'Filter Kategori'}
                value={dirCategory}
                onChange={(e) => setDirCategory(e.target.value as any)}
                className="p-2 rounded-xl border border-[#D5CEBD] bg-[#FAF9F5] text-xs text-[#192A24]"
              >
                <option value="all">{isEn ? 'All Categories' : 'Semua Kategori Lembaga'}</option>
                <option value="zakat">{getOrgCategoryLabel('zakat', lang)}</option>
                <option value="food_bank">{getOrgCategoryLabel('food_bank', lang)}</option>
                <option value="humanitarian">{getOrgCategoryLabel('humanitarian', lang)}</option>
                <option value="government">{getOrgCategoryLabel('government', lang)}</option>
                <option value="other">{getOrgCategoryLabel('other', lang)}</option>
              </select>

              <select
                aria-label={isEn ? 'Status filter' : 'Filter Status Rujukan'}
                value={dirStatus}
                onChange={(e) => setDirStatus(e.target.value as any)}
                className="p-2 rounded-xl border border-[#D5CEBD] bg-[#FAF9F5] text-xs text-[#192A24]"
              >
                <option value="all">{isEn ? 'All Statuses' : 'Semua Status'}</option>
                <option value="needs_verification">
                  {isEn
                    ? 'National Referral — Confirm Directly via Official Channel'
                    : 'Rujukan Nasional — Konfirmasi Langsung ke Kanal Resmi'}
                </option>
                <option value="active_verified">{getStatusUiLabel('active_verified', lang)}</option>
                <option value="periodic">{getStatusUiLabel('periodic', lang)}</option>
                <option value="inactive">{getStatusUiLabel('inactive', lang)}</option>
              </select>

              <select
                aria-label={isEn ? 'Need focus filter' : 'Filter Kebutuhan'}
                value={dirNeed}
                onChange={(e) => setDirNeed(e.target.value as any)}
                className="p-2 rounded-xl border border-[#D5CEBD] bg-[#FAF9F5] text-xs text-[#192A24]"
              >
                <option value="all">{isEn ? 'All Family Needs' : 'Semua Kebutuhan'}</option>
                {FAMILY_NEED_OPTIONS.map((opt) => (
                  <option key={opt.id} value={opt.id}>
                    {isEn ? opt.labelEn : opt.labelId}
                  </option>
                ))}
              </select>

              <select
                aria-label={isEn ? 'Assistance form filter' : 'Filter Bentuk Bantuan'}
                value={dirForm}
                onChange={(e) => setDirForm(e.target.value as any)}
                className="p-2 rounded-xl border border-[#D5CEBD] bg-[#FAF9F5] text-xs text-[#192A24]"
              >
                <option value="all">{isEn ? 'All Aid Forms' : 'Semua Bentuk Bantuan'}</option>
                <option value="in_kind">{getAssistanceFormLabel('in_kind', lang)}</option>
                <option value="cash">{getAssistanceFormLabel('cash', lang)}</option>
                <option value="service">{getAssistanceFormLabel('service', lang)}</option>
                <option value="opportunity">{getAssistanceFormLabel('opportunity', lang)}</option>
                <option value="referral">{getAssistanceFormLabel('referral', lang)}</option>
              </select>
            </div>

            <div className="flex items-center gap-2">
              <div className="relative flex-1">
                <MapPin className="w-3.5 h-3.5 text-[#71847A] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={dirLocation}
                  onChange={(e) => setDirLocation(e.target.value)}
                  placeholder={isEn ? 'Filter location (e.g. Surabaya, Nasional)...' : 'Filter lokasi (misal: Surabaya, Nasional)...'}
                  className="w-full pl-8 pr-3 py-2 text-xs rounded-xl border border-[#D5CEBD] bg-[#FAF9F5] text-[#192A24]"
                />
              </div>
              {(dirSearch || dirCategory !== 'all' || dirLocation || dirForm !== 'all' || dirStatus !== 'all' || dirNeed !== 'all') && (
                <button
                  onClick={() => {
                    setDirSearch('');
                    setDirCategory('all');
                    setDirLocation('');
                    setDirForm('all');
                    setDirStatus('all');
                    setDirNeed('all');
                  }}
                  className="px-3 py-2 rounded-xl bg-[#FAF9F5] border border-[#D5CEBD] text-xs font-semibold text-[#0F382A] whitespace-nowrap"
                >
                  {isEn ? 'Reset' : 'Reset'}
                </button>
              )}
            </div>
          </div>

          {/* Organization List */}
          <div className="text-[11px] font-semibold text-[#65786D] px-1">
            {isEn
              ? `Showing ${directoryEntries.length} of ${state.organizations.length} organizations`
              : `Menampilkan ${directoryEntries.length} dari ${state.organizations.length} lembaga`}
          </div>

          {directoryEntries.length === 0 ? (
            <div className="bg-white rounded-2xl border border-[#E7E2D6] p-6 text-center space-y-2">
              <p className="text-xs font-bold text-[#0F382A]">
                {isEn ? 'No matching entries found.' : 'Belum ada lembaga yang cocok dengan filter tersebut.'}
              </p>
              <p className="text-[11px] text-[#6B7D74]">
                {isEn
                  ? 'Try clearing or adjusting your filters to view all 20 national referral organizations.'
                  : 'Coba ubah atau reset filter pencarian untuk melihat kembali seluruh daftar lembaga rujukan nasional.'}
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {directoryEntries.map(({ organization: org, displayablePrograms: orgProgs, effectiveStatus }) => {
                const isExpanded = expandedOrgId === org.organization_id;
                const referralMeta = getOrganizationReferralStatusMeta(org, effectiveStatus, lang);
                const guidanceQuestions = getSuggestedContactQuestions(state.familyProfile, org, lang);
                const badgeText =
                  effectiveStatus === 'needs_verification'
                    ? referralMeta.channelBadge
                    : getStatusUiLabel(effectiveStatus, lang);
                const badgeClass =
                  effectiveStatus === 'needs_verification'
                    ? 'bg-[#EBF3ED] text-[#0F382A] border-[#B6D4C2]'
                    : getStatusBadgeClasses(effectiveStatus);
                return (
                  <div
                    key={org.organization_id}
                    className="bg-white rounded-2xl border border-[#E7E2D6] p-4 shadow-2xs space-y-2.5"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="text-[11px] text-[#65786D] font-medium flex flex-wrap items-center gap-1.5">
                          <span>
                            {org.organization_id} · {getOrgCategoryLabel(org.category, lang)}
                          </span>
                          {effectiveStatus === 'needs_verification' && (
                            <span className="text-[10px] font-semibold text-[#1C5E43]">
                              · {referralMeta.shortChannelBadge}
                            </span>
                          )}
                        </div>
                        <h3 className="text-sm font-bold text-[#0F382A] leading-snug">
                          {org.organization_name}
                        </h3>
                        <p className="text-[11px] text-[#52655C]">{org.organization_type}</p>
                      </div>
                      <span
                        className={`shrink-0 text-[10px] font-bold px-2.5 py-0.5 rounded-full border whitespace-nowrap ${badgeClass}`}
                      >
                        {badgeText}
                      </span>
                    </div>

                    <div className="p-2.5 rounded-xl bg-[#FAF9F5] border border-[#EBE6DB] text-xs space-y-1">
                      <div>
                        <span className="font-semibold text-[#0F382A]">
                          {isEn ? 'Assistance Focus: ' : 'Fokus Bantuan: '}
                        </span>
                        <span className="text-[#2F4439]">{org.assistance_focus_from_user_input || '-'}</span>
                      </div>
                      <div className="text-[11px] text-[#63766D] flex items-center gap-1.5">
                        <MapPin className="w-3 h-3 text-[#C59B27] shrink-0" />
                        <span>
                          {isEn ? 'Coverage:' : 'Cakupan Layanan:'} {org.coverage_summary}
                        </span>
                      </div>
                      <div className="text-[11px] text-[#1C5E43] font-semibold pt-0.5">
                        {referralMeta.programStatusLabel}
                      </div>
                    </div>

                    {/* Linked Active Programs */}
                    {orgProgs.length > 0 && (
                      <div className="space-y-1.5">
                        <div className="text-[11px] font-bold text-[#0F382A]">
                          {isEn ? 'Recorded Specific Programs:' : 'Program Spesifik Tercatat:'}
                        </div>
                        {orgProgs.map((prog) => (
                          <div
                            key={prog.program_id}
                            className="p-2.5 rounded-xl bg-[#F0F7F3] border border-[#CFE4D6] text-xs space-y-1"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-bold text-[#0F382A]">{prog.program_name}</span>
                              <span
                                className={`text-[10px] px-2 py-0.5 rounded-full border font-bold whitespace-nowrap ${getStatusBadgeClasses(
                                  prog.availability_status
                                )}`}
                              >
                                {getStatusUiLabel(prog.availability_status, lang)}
                              </span>
                            </div>
                            {prog.eligibility_requirements && (
                              <p className="text-[11px] text-[#2F4439]">
                                <strong>{isEn ? 'Requirements:' : 'Syarat:'}</strong> {prog.eligibility_requirements}
                              </p>
                            )}
                            <div className="text-[10px] text-[#557567] flex flex-wrap gap-x-3 gap-y-0.5">
                              <span>{getAssistanceFormLabel(prog.assistance_form, lang)}</span>
                              {prog.coverage_regions && <span>· {prog.coverage_regions}</span>}
                              {prog.last_verified_date && (
                                <span>
                                  · {isEn ? 'Updated:' : 'Diperbarui:'} {prog.last_verified_date}
                                </span>
                              )}
                            </div>
                            {(prog.application_url || prog.source_url) && (
                              <a
                                href={prog.application_url || prog.source_url}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 text-[11px] font-bold text-[#0F382A] hover:underline pt-0.5"
                              >
                                <span>{isEn ? 'Visit Official Channel' : 'Kunjungi Kanal Resmi'}</span>
                                <ExternalLink className="w-3 h-3" />
                              </a>
                            )}
                          </div>
                        ))}
                      </div>
                    )}

                    {/* Action & Detail Toggle Row */}
                    <div className="flex items-center justify-between gap-2 pt-1 text-xs">
                      {org.official_website_candidate ? (
                        <a
                          href={org.official_website_candidate}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-[11px] font-bold px-2.5 py-1.5 rounded-lg bg-[#EBF3ED] hover:bg-[#DCECE1] text-[#0F382A] transition-colors truncate"
                        >
                          <ExternalLink className="w-3.5 h-3.5 text-[#1C5E43] shrink-0" />
                          <span className="truncate">
                            {referralMeta.ctaLabel} ({org.official_website_candidate.replace(/^https?:\/\//, '').replace(/\/$/, '')})
                          </span>
                        </a>
                      ) : (
                        <span className="text-[11px] text-[#52655C] font-medium">
                          {isEn
                            ? 'Confirm via local community desk or Kelurahan PUSKESOS'
                            : 'Konfirmasi melalui komunitas lokal atau PUSKESOS kelurahan'}
                        </span>
                      )}

                      <button
                        onClick={() => setExpandedOrgId(isExpanded ? null : org.organization_id)}
                        className="shrink-0 inline-flex items-center gap-1 text-[11px] font-bold text-[#0F382A] px-2.5 py-1.5 rounded-lg bg-[#F7F5EE] hover:bg-[#ECE8DC] whitespace-nowrap"
                      >
                        <span>{isExpanded ? (isEn ? 'Hide Details' : 'Tutup Detail') : isEn ? 'Referral Guide' : 'Panduan & Tanya'}</span>
                        {isExpanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                      </button>
                    </div>

                    {isExpanded && (
                      <div className="pt-2.5 border-t border-[#F0EDE4] text-[11px] text-[#455A4F] space-y-2">
                        <div>
                          <strong className="text-[#0F382A]">{isEn ? 'Status:' : 'Status:'}</strong>{' '}
                          {referralMeta.programStatusLabel}
                        </div>
                        <div>
                          <strong className="text-[#0F382A]">
                            {isEn ? 'Official Channel / Contact:' : 'Kanal / Kontak Resmi:'}
                          </strong>{' '}
                          {org.official_website_candidate ||
                            org.official_contact ||
                            (isEn
                              ? 'Confirm via local Kelurahan PUSKESOS / SLRT'
                              : 'Konsultasikan ke layanan PUSKESOS / SLRT Kelurahan setempat')}
                        </div>
                        <div className="p-2.5 rounded-xl bg-[#F0F7F3] border border-[#D5E8DD] text-[11px] text-[#1D4635] space-y-1">
                          <strong className="text-[#0F382A] block">
                            {isEn ? 'Suggested questions when contacting:' : 'Pertanyaan panduan saat menghubungi lembaga:'}
                          </strong>
                          <ul className="list-disc pl-4 space-y-0.5">
                            {guidanceQuestions.map((q, idx) => (
                              <li key={idx}>{q}</li>
                            ))}
                          </ul>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ============================================================
          SECTION 2: SMART ASSISTANCE MATCHING
      ============================================================ */}
      {activeSection === 'matching' && (
        <div className="space-y-4 animate-in fade-in duration-200">
          {/* Optional CUKUP Cashflow Context Bridge (100% Local, Never Required) */}
          <div className="p-3.5 rounded-2xl bg-white border border-[#E7E2D6] shadow-2xs space-y-2">
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-start gap-2 min-w-0">
                <Clock className="w-4 h-4 text-[#C59B27] shrink-0 mt-0.5" />
                <div className="text-xs text-[#2F4439] leading-relaxed">
                  <strong className="text-[#0F382A] block">
                    {isEn ? 'CUKUP Cashflow Context (Optional & Private)' : 'Konteks Keuangan CUKUP (Opsional & Lokal)'}
                  </strong>
                  <span className="text-[11px] text-[#556960]">{contextualHints.bannerText}</span>
                </div>
              </div>
              {contextualHints.hasFinancialStrain && (
                <button
                  onClick={handleApplyFinancialHints}
                  className="shrink-0 px-2.5 py-1.5 rounded-lg bg-[#EBF3ED] hover:bg-[#DCECE1] text-[#0F382A] font-bold text-[11px] whitespace-nowrap"
                >
                  {isEn ? 'Auto-Fill Urgency' : 'Isi Otomatis'}
                </button>
              )}
            </div>
          </div>

          {/* Family Matching Form (Zero Sensitive Docs) */}
          <div className="bg-white rounded-2xl border border-[#E7E2D6] p-4 shadow-2xs space-y-3.5">
            <div>
              <h2 className="text-sm font-bold text-[#0F382A]">
                {isEn ? '1. Family Support Profile (Non-Sensitive)' : '1. Profil Kebutuhan Keluarga (Tanpa Data Sensitif)'}
              </h2>
              <p className="text-[11px] text-[#65786D]">
                {isEn
                  ? 'Works anytime, even with zero recorded transactions.'
                  : 'Dapat digunakan kapan saja, bahkan sebelum Anda mencatat transaksi atau saldo.'}
              </p>
            </div>

            {/* Domicile */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
              <div>
                <label className="block text-[11px] font-bold text-[#2A3F35] mb-1">
                  {isEn ? 'Province' : 'Provinsi'}
                </label>
                <select
                  value={state.familyProfile.province}
                  onChange={(e) => {
                    const prov = e.target.value;
                    const cities = SAMPLE_REGENCIES_BY_PROVINCE[prov] || [];
                    updateFamilyProfile({ province: prov, city: cities[0] || '' });
                  }}
                  className="w-full p-2.5 rounded-xl border border-[#D5CEBD] bg-[#FAF9F5]"
                >
                  {PROVINCE_OPTIONS.map((p) => (
                    <option key={p} value={p}>
                      {p}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-[#2A3F35] mb-1">
                  {isEn ? 'City / Regency' : 'Kota / Kabupaten'}
                </label>
                {regencies.length > 0 ? (
                  <select
                    value={state.familyProfile.city}
                    onChange={(e) => updateFamilyProfile({ city: e.target.value })}
                    className="w-full p-2.5 rounded-xl border border-[#D5CEBD] bg-[#FAF9F5]"
                  >
                    <option value="">{isEn ? '-- Select / Any --' : '-- Semua di Provinsi --'}</option>
                    {regencies.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                ) : (
                  <input
                    type="text"
                    value={state.familyProfile.city}
                    onChange={(e) => updateFamilyProfile({ city: e.target.value })}
                    placeholder={isEn ? 'e.g. Kota Medan' : 'Misal: Kota Medan'}
                    className="w-full p-2.5 rounded-xl border border-[#D5CEBD] bg-[#FAF9F5]"
                  />
                )}
              </div>

              <div>
                <label className="block text-[11px] font-bold text-[#2A3F35] mb-1">
                  {isEn ? 'District (Optional)' : 'Kecamatan (Opsional)'}
                </label>
                <input
                  type="text"
                  value={state.familyProfile.district}
                  onChange={(e) => updateFamilyProfile({ district: e.target.value })}
                  placeholder={isEn ? 'e.g. Coblong' : 'Misal: Kemayoran'}
                  className="w-full p-2.5 rounded-xl border border-[#D5CEBD] bg-[#FAF9F5]"
                />
              </div>
            </div>

            {/* Needs Multi-Select */}
            <div>
              <label className="block text-[11px] font-bold text-[#2A3F35] mb-1.5">
                {isEn ? 'Urgent Needs (select one or more)' : 'Kebutuhan Mendesak (pilih satu atau lebih)'}
              </label>
              <div className="grid grid-cols-2 gap-1.5">
                {FAMILY_NEED_OPTIONS.map((opt) => {
                  const selected = state.familyProfile.primaryNeeds.includes(opt.id);
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => toggleFamilyNeed(opt.id)}
                      className={`p-2 rounded-xl border text-left text-[11px] font-semibold transition-colors ${
                        selected
                          ? 'bg-[#EBF5EE] border-[#1C5E43] text-[#0F382A]'
                          : 'bg-[#FAF9F5] border-[#E5E0D3] text-[#556960] hover:bg-[#F2EFE8]'
                      }`}
                    >
                      {isEn ? opt.labelEn : opt.labelId}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Urgency, Household Size, Days until next income */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
              <div>
                <label className="block text-[11px] font-bold text-[#2A3F35] mb-1">
                  {isEn ? 'Urgency Level' : 'Tingkat Urgensi'}
                </label>
                <select
                  value={state.familyProfile.urgency}
                  onChange={(e) => updateFamilyProfile({ urgency: e.target.value as FamilyUrgencyLevel })}
                  className="w-full p-2.5 rounded-xl border border-[#D5CEBD] bg-[#FAF9F5]"
                >
                  {FAMILY_URGENCY_OPTIONS.map((u) => (
                    <option key={u.id} value={u.id}>
                      {isEn ? u.labelEn : u.labelId}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-[#2A3F35] mb-1">
                  {isEn ? 'Household Size' : 'Jumlah Anggota Keluarga'}
                </label>
                <input
                  type="number"
                  min={1}
                  max={20}
                  value={state.familyProfile.householdSize}
                  onChange={(e) =>
                    updateFamilyProfile({ householdSize: Math.max(1, Number(e.target.value) || 1) })
                  }
                  className="w-full p-2.5 rounded-xl border border-[#D5CEBD] bg-[#FAF9F5]"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-[#2A3F35] mb-1">
                  {isEn ? 'Days to Next Income' : 'Hari ke Pemasukan Berikutnya'}
                </label>
                <input
                  type="number"
                  min={0}
                  max={90}
                  value={state.familyProfile.daysUntilNextIncome ?? ''}
                  placeholder={isEn ? 'Optional' : 'Opsional'}
                  onChange={(e) =>
                    updateFamilyProfile({
                      daysUntilNextIncome: e.target.value === '' ? null : Math.max(0, Number(e.target.value)),
                    })
                  }
                  className="w-full p-2.5 rounded-xl border border-[#D5CEBD] bg-[#FAF9F5]"
                />
              </div>
            </div>

            {/* Special Conditions */}
            <div>
              <label className="block text-[11px] font-bold text-[#2A3F35] mb-1.5">
                {isEn ? 'Special Household Conditions (Optional)' : 'Kondisi Khusus Rumah Tangga (Opsional)'}
              </label>
              <div className="flex flex-wrap gap-1.5">
                {FAMILY_SPECIAL_CONDITION_OPTIONS.map((cond) => {
                  const active = state.familyProfile.specialConditions.includes(cond.id);
                  return (
                    <button
                      key={cond.id}
                      type="button"
                      onClick={() => toggleFamilyCondition(cond.id)}
                      className={`px-2.5 py-1.5 rounded-xl border text-[11px] font-semibold transition-colors ${
                        active
                          ? 'bg-[#0F382A] text-[#F9F3DC] border-[#0F382A]'
                          : 'bg-[#FAF9F5] text-[#556960] border-[#E5E0D3]'
                      }`}
                    >
                      {isEn ? cond.labelEn : cond.labelId}
                    </button>
                  );
                })}
              </div>
            </div>

            {matchError && (
              <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-800">
                {matchError}
              </div>
            )}

            <button
              onClick={handleRunMatching}
              className="w-full min-h-[44px] py-3 px-4 rounded-xl bg-[#C59B27] hover:bg-[#D4A933] text-[#0F382A] font-extrabold text-xs flex items-center justify-center gap-2 shadow-sm transition-all active:scale-98"
            >
              <Sparkles className="w-4 h-4" />
              <span>{isEn ? 'Run Smart Assistance Matching' : 'Cocokkan Dukungan & Rujukan Sekarang'}</span>
            </button>
          </div>

          {/* MATCH RESULTS */}
          {hasRunMatch && (
            <div className="space-y-3.5 animate-in fade-in duration-200">
              {/* Summary Bar & Stage 3 AI Explanation Trigger */}
              <div className="bg-white rounded-2xl border border-[#E7E2D6] p-4 shadow-2xs space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-bold text-[#0F382A]">
                      {isEn ? '2. Prioritized Matching Results' : '2. Hasil Pencocokan Berbasis Bobot'}
                    </h3>
                    <p className="text-[11px] text-[#65786D]">
                      {isEn
                        ? `Weights: Need 35% · Location 25% · Requirements 20% · Urgency 10% · Channel 10% (${matchResults.excludedCount} filtered out)`
                        : `Bobot: Kebutuhan 35% · Lokasi 25% · Syarat 20% · Urgensi 10% · Kanal 10% (${matchResults.excludedCount} tersaring keluar)`}
                    </p>
                  </div>
                  <span className="text-xs font-extrabold font-mono-num text-[#0F382A] shrink-0">
                    {allMatchCount} {isEn ? 'Matches' : 'Hasil'}
                  </span>
                </div>

                <button
                  onClick={handleGenerateAiMatchExplanation}
                  disabled={isLoadingAiExplain}
                  className="w-full min-h-[44px] py-2.5 px-3 rounded-xl bg-[#0F382A] hover:bg-[#184F3B] disabled:opacity-60 text-[#F9F3DC] font-bold text-xs flex items-center justify-center gap-2 transition-colors"
                >
                  {isLoadingAiExplain ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin text-[#C59B27]" />
                      <span>{isEn ? 'Preparing transparent explanation...' : 'Menyusun penjelasan pencocokan...'}</span>
                    </>
                  ) : (
                    <>
                      <Sparkles className="w-4 h-4 text-[#C59B27]" />
                      <span>
                        {isEn
                          ? 'Explain Fit, Confirmation Steps & Alternatives (AI)'
                          : 'Jelaskan Alasan Kecocokan & Langkah Konfirmasi (AI)'}
                      </span>
                    </>
                  )}
                </button>
              </div>

              {/* Stage 3 AI Explanation Output */}
              {aiExplanation && (
                <div className="bg-[#FAF9F5] rounded-2xl border border-[#D8D1BF] p-4 space-y-3 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-[#0F382A] flex items-center gap-1.5">
                      <Sparkles className="w-4 h-4 text-[#C59B27]" />
                      {isEn ? 'Guidance & Confirmation Checklist' : 'Penjelasan & Panduan Konfirmasi'}
                    </span>
                    <span className="text-[10px] text-[#65786D]">
                      {aiExplanation.isOfflineFallback
                        ? isEn
                          ? 'Deterministic Summary'
                          : 'Ringkasan Terstruktur'
                        : 'CUKUP AI'}
                    </span>
                  </div>

                  <p className="text-[#2A4035] leading-relaxed">{aiExplanation.summary}</p>

                  {aiExplanation.candidateExplanations.map((ce) => (
                    <div
                      key={ce.id}
                      className="p-3 rounded-xl bg-white border border-[#E7E2D6] space-y-1.5"
                    >
                      <div className="font-bold text-[#0F382A]">{ce.organizationName}</div>
                      <p className="text-[11px] text-[#33463E]">{ce.whyRelevant}</p>
                      <div className="text-[11px] text-emerald-900">
                        <strong>{isEn ? 'Known info:' : 'Informasi tercatat:'}</strong>{' '}
                        {ce.confirmedFacts.join(' · ')}
                      </div>
                      <div className="text-[11px] text-amber-900">
                        <strong>{isEn ? 'Must confirm directly:' : 'Wajib dikonfirmasi:'}</strong>{' '}
                        {ce.needsConfirmation.join(' · ')}
                      </div>
                      {ce.suggestedQuestions.length > 0 && (
                        <div className="text-[11px] text-[#52655C] pt-1 border-t border-[#F0EDE4]">
                          <strong className="text-[#0F382A]">
                            {isEn ? 'Questions to ask:' : 'Pertanyaan saat menghubungi:'}
                          </strong>
                          <ul className="list-disc pl-4 mt-0.5 space-y-0.5">
                            {ce.suggestedQuestions.map((q, idx) => (
                              <li key={idx}>{q}</li>
                            ))}
                          </ul>
                        </div>
                      )}
                    </div>
                  ))}

                  <div className="p-3 rounded-xl bg-[#F0F7F3] border border-[#CFE4D6] space-y-1">
                    <div className="font-bold text-[#0F382A]">
                      {isEn ? 'Safe Alternatives:' : 'Alternatif Resmi & Praktis:'}
                    </div>
                    <ul className="list-disc pl-4 text-[11px] text-[#2F4439] space-y-0.5">
                      {aiExplanation.alternatives.map((alt, i) => (
                        <li key={i}>{alt}</li>
                      ))}
                    </ul>
                  </div>

                  <div className="text-[10px] text-[#65786D] space-y-0.5">
                    <div>{aiExplanation.privacyNotice}</div>
                    <div className="italic">{aiExplanation.disclaimer}</div>
                  </div>
                </div>
              )}

              {/* Active Programs Section */}
              {matchResults.verifiedMatches.length > 0 && (
                <div className="space-y-2.5">
                  <h4 className="text-xs font-bold text-[#0F382A] uppercase tracking-wider px-1">
                    {isEn ? 'Active Official Programs' : 'Program Aktif Resmi'} ({matchResults.verifiedMatches.length})
                  </h4>
                  {matchResults.verifiedMatches.map((cand) => (
                    <div
                      key={cand.id}
                      className="bg-white rounded-2xl border border-emerald-200 p-4 shadow-2xs space-y-2"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="text-[11px] text-[#557567] font-semibold">
                            {cand.organization.organization_name}
                          </div>
                          <h5 className="text-sm font-bold text-[#0F382A]">
                            {cand.program?.program_name}
                          </h5>
                        </div>
                        <div className="text-right shrink-0">
                          <span className="text-sm font-extrabold font-mono-num text-[#0F382A] block">
                            {cand.score.totalScore}/100
                          </span>
                          <span
                            className={`text-[10px] px-2 py-0.5 rounded-full border font-bold ${getStatusBadgeClasses(
                              cand.availabilityStatus
                            )}`}
                          >
                            {cand.statusLabel}
                          </span>
                        </div>
                      </div>
                      <div className="text-[11px] text-[#2F4439]">
                        {cand.matchedReasons.join(' · ')}
                      </div>
                      {cand.recommendedNextSteps.length > 0 && (
                        <div className="text-[11px] text-[#0F382A] bg-[#F0F7F3] p-2.5 rounded-xl">
                          {cand.recommendedNextSteps[0]}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}

              {/* Candidate & National Referral Organizations */}
              <div className="space-y-2.5">
                <div className="space-y-1 px-1">
                  <h4 className="text-xs font-bold text-[#0F382A] uppercase tracking-wider">
                    {isEn
                      ? 'National Referral — Confirm Directly via Official Channel'
                      : 'Rujukan Nasional — Konfirmasi Langsung ke Kanal Resmi'}{' '}
                    ({matchResults.candidateLeads.length})
                  </h4>
                  <p className="text-[11px] text-[#556960] leading-relaxed">
                    {isEn
                      ? "CUKUP helps you find relevant national referral organizations for your family's needs. To ensure current program availability, quotas, requirements, and registration schedules, please confirm directly through each organization's official channel."
                      : 'CUKUP membantu Anda menemukan lembaga rujukan nasional yang relevan dengan kebutuhan keluarga. Untuk memastikan ketersediaan program, kuota, persyaratan, dan jadwal pendaftaran terbaru, silakan konfirmasi langsung melalui kanal resmi lembaga.'}
                  </p>
                </div>

                {matchResults.candidateLeads.length === 0 ? (
                  <div className="bg-white rounded-2xl border border-[#E7E2D6] p-4 text-xs text-[#65786D]">
                    {isEn
                      ? 'No referral organizations matched this exact selection. Try broadening your needs or check official Kelurahan SLRT directly.'
                      : 'Tidak ada lembaga rujukan yang cocok untuk kombinasi tersebut. Anda dapat menambah pilihan kebutuhan atau langsung berkonsultasi ke PUSKESOS/SLRT kelurahan setempat.'}
                  </div>
                ) : (
                  matchResults.candidateLeads.slice(0, 8).map((cand) => {
                    const referralMeta = getOrganizationReferralStatusMeta(
                      cand.organization,
                      cand.availabilityStatus,
                      lang
                    );
                    const guidanceQuestions = getSuggestedContactQuestions(
                      state.familyProfile,
                      cand.organization,
                      lang
                    );
                    const officialLink = cand.organization.official_website_candidate;

                    return (
                      <div
                        key={cand.id}
                        className="bg-white rounded-2xl border border-[#E7E2D6] p-4 shadow-2xs space-y-2.5"
                      >
                        {/* Header: Name, Category, Coverage, Referral Label */}
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="text-[11px] text-[#65786D] font-medium">
                              {getOrgCategoryLabel(cand.organization.category, lang)} · {cand.organization.organization_type}
                            </div>
                            <h5 className="text-sm font-bold text-[#0F382A] leading-snug">
                              {cand.organization.organization_name}
                            </h5>
                            <div className="text-[11px] text-[#556960] flex items-center gap-1 mt-0.5">
                              <MapPin className="w-3 h-3 text-[#C59B27] shrink-0" />
                              <span>
                                {isEn ? 'Coverage:' : 'Cakupan layanan:'} {cand.organization.coverage_summary}
                              </span>
                            </div>
                          </div>
                          <div className="text-right shrink-0 space-y-1">
                            <span className="text-sm font-extrabold font-mono-num text-[#0F382A] block">
                              {cand.score.totalScore}/100
                            </span>
                            <span className="inline-block text-[10px] px-2.5 py-0.5 rounded-full border font-bold whitespace-nowrap bg-[#EBF3ED] text-[#0F382A] border-[#B6D4C2]">
                              {referralMeta.channelBadge}
                            </span>
                          </div>
                        </div>

                        {/* Consistent Status & Official Channel Line */}
                        <div className="p-2.5 rounded-xl bg-[#FAF9F5] border border-[#ECE7DC] text-[11px] space-y-1">
                          <div className="font-bold text-[#1C5E43]">
                            {referralMeta.programStatusLabel}
                          </div>
                          {(officialLink || cand.organization.official_contact) && (
                            <div className="text-[#2F4439] break-all">
                              <strong>{isEn ? 'Available Official Channel:' : 'Kanal resmi tersedia:'}</strong>{' '}
                              {officialLink || cand.organization.official_contact}
                              {officialLink && cand.organization.official_contact
                                ? ` (${cand.organization.official_contact})`
                                : ''}
                            </div>
                          )}
                        </div>

                        {/* Score Breakdown */}
                        <div className="text-[10px] text-[#556960] font-mono-num bg-[#FAF9F5] px-2.5 py-1.5 rounded-lg border border-[#ECE7DC]">
                          {isEn ? 'Score:' : 'Rincian:'} {isEn ? 'Need' : 'Kebutuhan'} {cand.score.needScore}/35 ·{' '}
                          {isEn ? 'Location' : 'Lokasi'} {cand.score.locationScore}/25 ·{' '}
                          {isEn ? 'Req' : 'Syarat'} {cand.score.requirementsScore}/20 ·{' '}
                          {isEn ? 'Access' : 'Akses'} {cand.score.urgencyAccessScore}/10 ·{' '}
                          {isEn ? 'Channel' : 'Kanal'} {cand.score.evidenceFreshnessScore}/10
                        </div>

                        {/* Relevance + Info to Confirm */}
                        <div className="text-[11px] text-[#2F4439] space-y-1">
                          <div>
                            <strong className="text-[#0F382A]">{isEn ? 'Why relevant:' : 'Alasan relevan:'}</strong>{' '}
                            {cand.matchedReasons.join(' · ')}
                          </div>
                          <div className="text-[#6B5416]">
                            <strong className="text-[#0F382A]">
                              {isEn ? 'Information to confirm directly:' : 'Informasi yang perlu dikonfirmasi:'}
                            </strong>{' '}
                            {cand.unconfirmedPoints.join(' · ')}
                          </div>
                        </div>

                        {/* Guidance Questions Checklist */}
                        <div className="p-2.5 rounded-xl bg-[#F0F7F3] border border-[#D5E8DD] text-[11px] text-[#1D4635] space-y-1">
                          <strong className="text-[#0F382A] block">
                            {isEn ? 'Questions to ask when contacting:' : 'Pertanyaan panduan saat menghubungi lembaga:'}
                          </strong>
                          <ul className="list-disc pl-4 space-y-0.5">
                            {guidanceQuestions.map((q, idx) => (
                              <li key={idx}>{q}</li>
                            ))}
                          </ul>
                        </div>

                        {/* CTA Button when official link exists */}
                        {officialLink ? (
                          <div className="flex flex-wrap items-center gap-2 pt-0.5">
                            <a
                              href={officialLink}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center justify-center gap-1.5 min-h-[40px] py-2 px-3.5 rounded-xl bg-[#0F382A] hover:bg-[#174D3A] text-[#F9F3DC] font-bold text-xs transition-colors"
                            >
                              <span>{referralMeta.visitChannelLabel}</span>
                              <ExternalLink className="w-3.5 h-3.5 text-[#C59B27]" />
                            </a>
                            <span className="text-[11px] font-semibold text-[#1C5E43]">
                              {referralMeta.ctaLabel}
                            </span>
                          </div>
                        ) : (
                          <div className="text-[11px] text-[#52655C] font-medium">
                            {isEn
                              ? 'Confirm via local community network or Kelurahan PUSKESOS.'
                              : 'Konfirmasi melalui jaringan komunitas lokal atau layanan PUSKESOS kelurahan setempat.'}
                          </div>
                        )}
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {/* ============================================================
          SECTION 3: INCOME RECOVERY HUB
      ============================================================ */}
      {activeSection === 'pemulihan' && (
        <div className="space-y-4 animate-in fade-in duration-200">
          <div className="bg-white rounded-2xl border border-[#E7E2D6] p-4 shadow-2xs space-y-3">
            <div>
              <h2 className="text-sm font-bold text-[#0F382A]">
                {isEn ? 'Income Recovery Hub' : 'Pusat Pemulihan Pendapatan Keluarga'}
              </h2>
              <p className="text-xs text-[#556960] mt-0.5 leading-relaxed">
                {isEn
                  ? 'Structured pathways for daily work, local jobs, verified skill training, micro-business, and side income—zero speculative debt or fake listings.'
                  : 'Ruang terstruktur untuk peluang kerja harian, kerja lokal, pelatihan keterampilan resmi, usaha mikro, jasa keahlian, dan penghasilan tambahan—bebas pinjaman berbunga maupun lowongan fiktif.'}
              </p>
            </div>

            {/* 6 Category Pills/Cards (dynamic counts derived strictly from state) */}
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {INCOME_RECOVERY_CATEGORIES.map((cat) => {
                const selected = recoveryCatFilter === cat.id;
                const count = state.incomeRecoveryOpportunities.filter(
                  (i) => i.category === cat.id
                ).length;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setRecoveryCatFilter(selected ? 'all' : cat.id)}
                    className={`p-2.5 rounded-xl border text-left transition-colors ${
                      selected
                        ? 'bg-[#0F382A] border-[#0F382A] text-[#F9F3DC]'
                        : 'bg-[#FAF9F5] border-[#E5E0D3] text-[#192A24] hover:bg-[#F2EFE8]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1.5 mb-0.5">
                      <span className="text-[11px] font-bold leading-tight">
                        {isEn ? cat.labelEn : cat.labelId}
                      </span>
                      <span
                        className={`text-[10px] font-mono-num font-bold px-1.5 py-0.5 rounded-md shrink-0 ${
                          selected
                            ? 'bg-[#F9F3DC]/15 text-[#F9F3DC]'
                            : 'bg-[#EBF3ED] text-[#0F382A]'
                        }`}
                      >
                        {count}
                      </span>
                    </div>
                    <p
                      className={`text-[10px] leading-snug line-clamp-2 ${
                        selected ? 'text-[#C8DBD1]' : 'text-[#65786D]'
                      }`}
                    >
                      {isEn ? cat.descEn : cat.descId}
                    </p>
                  </button>
                );
              })}
            </div>

            <div className="flex flex-col sm:flex-row gap-2">
              <input
                type="text"
                value={recoveryLocFilter}
                onChange={(e) => setRecoveryLocFilter(e.target.value)}
                placeholder={isEn ? 'Filter by location or keyword...' : 'Cari wilayah, platform, atau kata kunci peluang...'}
                className="flex-1 p-2.5 text-xs rounded-xl border border-[#D5CEBD] bg-[#FAF9F5]"
              />
              {recoveryCatFilter !== 'all' && (
                <button
                  type="button"
                  onClick={() => setRecoveryCatFilter('all')}
                  className="px-3 py-2 text-[11px] font-bold rounded-xl border border-[#D5CEBD] bg-[#FAF9F5] hover:bg-[#F0ECE0] text-[#0F382A] whitespace-nowrap"
                >
                  {isEn ? 'Show All Categories' : 'Tampilkan Semua Kategori'}
                </button>
              )}
            </div>

            <div className="flex items-center justify-between text-[11px] text-[#65786D]">
              <span>
                {isEn
                  ? `Showing ${filteredRecoveryOpportunities.length} of ${state.incomeRecoveryOpportunities.length} recovery pathways`
                  : `Menampilkan ${filteredRecoveryOpportunities.length} dari ${state.incomeRecoveryOpportunities.length} rujukan pemulihan`}
              </span>
              {recoveryCatFilter !== 'all' && (
                <span className="font-semibold text-[#0F382A]">
                  {isEn
                    ? INCOME_RECOVERY_CATEGORIES.find((c) => c.id === recoveryCatFilter)?.labelEn
                    : INCOME_RECOVERY_CATEGORIES.find((c) => c.id === recoveryCatFilter)?.labelId}
                </span>
              )}
            </div>
          </div>

          {/* Curated External Portals & Internal CUKUP Guides */}
          {filteredRecoveryOpportunities.length === 0 ? (
            <div className="bg-white rounded-2xl border border-[#E7E2D6] p-5 space-y-3">
              <div className="flex items-start gap-2.5">
                <ShieldCheck className="w-5 h-5 text-[#C59B27] shrink-0 mt-0.5" />
                <div className="space-y-1">
                  <h3 className="text-xs font-bold text-[#0F382A]">
                    {isEn
                      ? 'No matching recovery items found'
                      : 'Tidak ada rujukan yang cocok dengan pencarian Anda'}
                  </h3>
                  <p className="text-[11px] text-[#556960] leading-relaxed">
                    {isEn
                      ? 'Try clearing the keyword filter, or use CUKUP Peluang to calculate your daily income target and turn household skills into practical cashflow today.'
                      : 'Coba reset kata kunci pencarian atau pilih kategori lain. Anda juga dapat langsung menghitung target pemasukan di tab Peluang CUKUP atau menyusun strategi arus kas di tab Rencana.'}
                  </p>
                </div>
              </div>

              {(recoveryCatFilter !== 'all' || recoveryLocFilter.trim() !== '') && (
                <button
                  type="button"
                  onClick={() => {
                    setRecoveryCatFilter('all');
                    setRecoveryLocFilter('');
                  }}
                  className="px-3 py-2 rounded-xl border border-[#D5CEBD] bg-[#FAF9F5] hover:bg-[#F0ECE0] text-xs font-bold text-[#0F382A]"
                >
                  {isEn ? 'Reset Filter' : 'Reset Pencarian & Filter'}
                </button>
              )}
            </div>
          ) : (
            <div className="space-y-2.5">
              {filteredRecoveryOpportunities.map((item) => {
                const catMeta = INCOME_RECOVERY_CATEGORIES.find((c) => c.id === item.category);
                const isInternal =
                  Boolean(item.isInternalGuide) ||
                  item.accessType === 'internal_guide' ||
                  !item.sourceUrl;
                const isOfficialGov = !isInternal && item.sourceUrl.includes('.go.id');
                const badgeLabel = isInternal
                  ? isEn
                    ? 'CUKUP Internal Guide'
                    : 'Panduan Internal CUKUP'
                  : isOfficialGov
                  ? isEn
                    ? 'Official Government Portal'
                    : 'Portal Resmi Pemerintah'
                  : isEn
                  ? 'External Platform'
                  : 'Platform Eksternal';
                const badgeClass = isInternal
                  ? 'bg-[#FDF6DF] text-[#7D5E08] border-[#E8D289]'
                  : isOfficialGov
                  ? 'bg-[#EBF3ED] text-[#0F382A] border-[#B6D4C2]'
                  : 'bg-[#FAF9F5] text-[#45594F] border-[#D5CEBD]';
                const accessTypeLabel = isInternal
                  ? isEn
                    ? 'Internal Practical Guide (No Third-Party Website)'
                    : 'Panduan Lokal Internal CUKUP (Tanpa Situs Pihak Ketiga)'
                  : isOfficialGov
                  ? isEn
                    ? 'Official Public Portal (No Broker Fees)'
                    : 'Portal Resmi Pemerintah / Publik (Akses Langsung)'
                  : isEn
                  ? 'Direct External Platform'
                  : 'Portal / Aplikasi Eksternal';

                return (
                  <div
                    key={item.id}
                    className="bg-white rounded-2xl border border-[#E7E2D6] p-4 shadow-2xs space-y-2.5 text-xs"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="space-y-0.5">
                        <span className="text-[10px] font-bold text-[#65786D] uppercase tracking-wide">
                          {isEn ? catMeta?.labelEn : catMeta?.labelId}
                        </span>
                        <h3 className="text-sm font-bold text-[#0F382A]">{item.title}</h3>
                      </div>
                      <span
                        className={`text-[10px] px-2 py-0.5 rounded-full border font-bold whitespace-nowrap shrink-0 ${badgeClass}`}
                      >
                        {badgeLabel}
                      </span>
                    </div>

                    {item.description && (
                      <p className="text-xs text-[#2B3E35] leading-relaxed">{item.description}</p>
                    )}

                    <div className="text-[11px] text-[#556960] space-y-1 bg-[#FAF9F5] rounded-xl p-2.5 border border-[#EFECE2]">
                      <div>
                        <strong>{isEn ? 'Access Type:' : 'Jenis Akses:'}</strong> {accessTypeLabel}
                      </div>
                      <div>
                        <strong>{isEn ? 'How to Access:' : 'Cara Mengakses:'}</strong> {item.howToAccess}
                      </div>
                      <div>
                        <strong>{isEn ? 'Scope:' : 'Cakupan:'}</strong> {item.locationScope}
                      </div>
                      <div>
                        <strong>{isEn ? 'Requirements:' : 'Persyaratan Dasar:'}</strong> {item.requirements}
                      </div>
                      <div className="text-[10px] text-[#65786D] pt-0.5">
                        <strong>{isEn ? 'Information Source:' : 'Sumber Informasi:'}</strong>{' '}
                        {item.sourceName}
                      </div>
                    </div>

                    {isInternal ? (
                      <div className="flex items-start gap-1.5 text-[11px] text-[#6A5212] bg-[#FDF9EC] border border-[#EFE2B8] rounded-xl px-3 py-2">
                        <Info className="w-3.5 h-3.5 shrink-0 mt-0.5 text-[#B48A1E]" />
                        <span>
                          {isEn
                            ? 'CUKUP practical household guide — not a third-party job listing or external website.'
                            : 'Panduan praktis internal CUKUP untuk dijalankan langsung di lingkungan sekitar — bukan lowongan atau situs pihak ketiga.'}
                        </span>
                      </div>
                    ) : (
                      item.sourceUrl && (
                        <a
                          href={item.sourceUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#0F382A] hover:bg-[#174D3A] text-[#F9F3DC] text-xs font-bold transition-colors"
                        >
                          <span>{isEn ? 'Open Official Platform' : 'Kunjungi Situs / Platform'}</span>
                          <ExternalLink className="w-3.5 h-3.5 text-[#C59B27]" />
                        </a>
                      )
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {/* Direct CUKUP Action Shortcuts */}
          <div className="bg-white rounded-2xl border border-[#E7E2D6] p-4 space-y-2.5">
            <div className="flex items-start gap-2">
              <ShieldCheck className="w-4 h-4 text-[#C59B27] shrink-0 mt-0.5" />
              <p className="text-[11px] text-[#556960] leading-relaxed">
                {isEn
                  ? 'Need a concrete daily income target or cashflow recovery plan? Calculate it directly in CUKUP.'
                  : 'Butuh menghitung target pemasukan harian atau menyusun strategi penyelamatan arus kas? Gunakan alat bantu CUKUP di bawah ini.'}
              </p>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <button
                type="button"
                onClick={onGoToPeluang}
                className="min-h-[44px] py-2.5 px-3 rounded-xl bg-[#0F382A] hover:bg-[#174D3A] text-[#F9F3DC] font-bold text-xs flex items-center justify-center gap-1.5"
              >
                <Briefcase className="w-4 h-4 text-[#C59B27]" />
                <span>{isEn ? 'Open CUKUP Peluang & Calculator' : 'Buka Tab Peluang & Kalkulator'}</span>
              </button>
              <button
                type="button"
                onClick={onGoToRencana}
                className="min-h-[44px] py-2.5 px-3 rounded-xl bg-[#FAF9F5] hover:bg-[#F0ECE0] border border-[#D5CEBD] text-[#0F382A] font-bold text-xs flex items-center justify-center gap-1.5"
              >
                <span>{isEn ? 'Open Cashflow Recovery Mode' : 'Buka Mode Pulihkan Keuangan'}</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
