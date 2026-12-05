import {
  SocialHubOrganization,
  SocialHubProgram,
  SocialHubVerificationRecord,
  SocialHubOrgCategory,
  SocialHubAssistanceForm,
  SocialHubAvailabilityStatus,
  SocialHubRecordStatus,
  FamilyAssistanceProfile,
  FamilyNeedFocus,
  FamilyUrgencyLevel,
  SocialHubMatchCandidate,
  SocialHubMatchExplanationResponse,
  MatchingScoreBreakdown,
  UpcomingMandatoryExpense,
  Language,
} from '../types';
import {
  FAMILY_NEED_OPTIONS,
  FAMILY_SPECIAL_CONDITION_OPTIONS,
  getStatusUiLabel,
} from '../data/smartSocialHubMaster';
import { CashflowMetrics } from './calculations';

export function isPlaceholderProgram(program: SocialHubProgram): boolean {
  return (
    program.isPlaceholder === true ||
    (program.program_name.trim() === 'Program bantuan perlu diidentifikasi dan diverifikasi' &&
      program.availability_status === 'needs_verification' &&
      !program.source_url)
  );
}

/**
 * Displayable programs exclude initial placeholder rows (PRG001-PRG020)
 * until replaced/verified with real program details.
 */
export function getDisplayablePrograms(programs: SocialHubProgram[]): SocialHubProgram[] {
  return programs.filter((p) => !isPlaceholderProgram(p));
}

export function isValidHttpUrl(url: string): boolean {
  const trimmed = (url || '').trim();
  if (!trimmed) return false;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function isValidIsoDate(dateStr: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test((dateStr || '').trim());
}

/**
 * Admin Verification Rule:
 * Status CANNOT be upgraded to `active_verified` without both a valid source URL and verification date.
 */
export function validateStatusTransition(params: {
  targetStatus: SocialHubAvailabilityStatus | SocialHubRecordStatus;
  sourceUrl: string;
  verifiedDate: string;
  lang?: Language;
}): { valid: boolean; error?: string } {
  const isEn = params.lang === 'en';
  if (params.targetStatus !== 'active_verified') {
    return { valid: true };
  }

  if (!isValidHttpUrl(params.sourceUrl)) {
    return {
      valid: false,
      error: isEn
        ? 'Status "Verified" (active_verified) requires a valid evidence Source URL (https://...).'
        : 'Status "Terverifikasi" (active_verified) wajib menyertakan Source URL bukti resmi yang valid (https://...).',
    };
  }

  if (!isValidIsoDate(params.verifiedDate)) {
    return {
      valid: false,
      error: isEn
        ? 'Status "Verified" (active_verified) requires a valid verification date (YYYY-MM-DD).'
        : 'Status "Terverifikasi" (active_verified) wajib menyertakan tanggal verifikasi yang valid (YYYY-MM-DD).',
    };
  }

  return { valid: true };
}

/**
 * Privacy guard: detects 16-digit Indonesian NIK or risky identity/banking keywords.
 */
export function containsSensitiveIdentityInput(text: string): boolean {
  if (!text) return false;
  if (/\b\d{16}\b/.test(text)) return true;
  if (/\b(nik|no\.?\s*ktp|nomor\s*kk|no\.?\s*rekening|pin\s*atm|otp)\s*[:=]?\s*\d{6,}/i.test(text)) {
    return true;
  }
  return false;
}

export interface DirectoryFilterCriteria {
  search: string;
  category: SocialHubOrgCategory | 'all';
  locationQuery: string;
  assistanceForm: SocialHubAssistanceForm | 'all';
  status: SocialHubAvailabilityStatus | 'all';
  needFocus: FamilyNeedFocus | 'all';
}

export interface DirectoryOrganizationEntry {
  organization: SocialHubOrganization;
  displayablePrograms: SocialHubProgram[];
  verifications: SocialHubVerificationRecord[];
  effectiveStatus: SocialHubAvailabilityStatus;
}

export function filterDirectoryOrganizations(
  organizations: SocialHubOrganization[],
  programs: SocialHubProgram[],
  verifications: SocialHubVerificationRecord[],
  criteria: DirectoryFilterCriteria
): DirectoryOrganizationEntry[] {
  const displayableAll = getDisplayablePrograms(programs);
  const q = criteria.search.trim().toLowerCase();
  const locQ = criteria.locationQuery.trim().toLowerCase();
  const selectedNeedMeta =
    criteria.needFocus !== 'all'
      ? FAMILY_NEED_OPTIONS.find((n) => n.id === criteria.needFocus)
      : undefined;

  return organizations
    .map((org): DirectoryOrganizationEntry => {
      const orgPrograms = displayableAll.filter((p) => p.organization_id === org.organization_id);
      const orgVerifications = verifications.filter(
        (v) => v.organization_id === org.organization_id
      );

      let effectiveStatus: SocialHubAvailabilityStatus = org.record_status;
      if (orgPrograms.some((p) => p.availability_status === 'active_verified')) {
        effectiveStatus = 'active_verified';
      } else if (orgPrograms.some((p) => p.availability_status === 'periodic')) {
        effectiveStatus = 'periodic';
      }

      return {
        organization: org,
        displayablePrograms: orgPrograms,
        verifications: orgVerifications,
        effectiveStatus,
      };
    })
    .filter((entry) => {
      const { organization: org, displayablePrograms, effectiveStatus } = entry;

      if (criteria.category !== 'all' && org.category !== criteria.category) {
        return false;
      }

      if (criteria.status !== 'all') {
        const normalizedTarget = criteria.status === 'closed' ? 'inactive' : criteria.status;
        const normalizedActual = effectiveStatus === 'closed' ? 'inactive' : effectiveStatus;
        const hasProgramMatch = displayablePrograms.some((p) => {
          const progStat = p.availability_status === 'closed' ? 'inactive' : p.availability_status;
          return progStat === normalizedTarget;
        });
        if (normalizedActual !== normalizedTarget && !hasProgramMatch) {
          return false;
        }
      }

      if (criteria.assistanceForm !== 'all') {
        if (displayablePrograms.length === 0) {
          return false;
        }
        if (!displayablePrograms.some((p) => p.assistance_form === criteria.assistanceForm)) {
          return false;
        }
      }

      if (selectedNeedMeta) {
        const textBlob = `${org.assistance_focus_from_user_input} ${org.organization_type} ${displayablePrograms
          .map((p) => `${p.program_name} ${p.assistance_category} ${p.target_beneficiary}`)
          .join(' ')}`.toLowerCase();

        const catMatch = displayablePrograms.some((p) =>
          selectedNeedMeta.programCategories.includes(p.assistance_category)
        );
        const keywordMatch = selectedNeedMeta.keywords.some((kw) => textBlob.includes(kw));
        if (!catMatch && !keywordMatch) return false;
      }

      if (locQ) {
        const covBlob = `${org.coverage_summary} ${displayablePrograms
          .map((p) => `${p.coverage_regions} ${p.coverage_scope}`)
          .join(' ')}`.toLowerCase();

        const isNational = covBlob.includes('nasional') || covBlob.includes('national');
        if (!covBlob.includes(locQ) && !isNational) {
          return false;
        }
      }

      if (q) {
        const fullBlob = [
          org.organization_id,
          org.organization_name,
          org.organization_type,
          org.coverage_summary,
          org.assistance_focus_from_user_input,
          org.official_website_candidate,
          ...displayablePrograms.map(
            (p) => `${p.program_name} ${p.target_beneficiary} ${p.eligibility_requirements} ${p.coverage_regions}`
          ),
        ]
          .join(' ')
          .toLowerCase();

        if (!fullBlob.includes(q)) return false;
      }

      return true;
    });
}

// ==========================================
// 3-STAGE SMART ASSISTANCE MATCHING ENGINE
// ==========================================

function calculateLocationScore(
  profile: FamilyAssistanceProfile,
  coverageText: string,
  coverageScope?: string
): { score: number; reason?: string; unconfirmed?: string } {
  const lower = (coverageText || '').toLowerCase();
  const city = profile.city.trim().toLowerCase();
  const province = profile.province.trim().toLowerCase();
  const district = profile.district.trim().toLowerCase();

  if (district && lower.includes(district)) {
    return {
      score: 25,
      reason: `Menyebutkan cakupan wilayah langsung (${profile.district})`,
    };
  }
  if (city && lower.includes(city)) {
    return {
      score: 25,
      reason: `Cakupan menyebut kota/kabupaten Anda (${profile.city})`,
    };
  }
  if (province && lower.includes(province)) {
    return {
      score: 21,
      reason: `Mencakup wilayah provinsi ${profile.province}`,
    };
  }
  if (
    lower.includes('nasional') &&
    !lower.includes('perlu verifikasi') &&
    !lower.includes('konfirmasi') &&
    !lower.includes('perwakilan') &&
    !lower.includes('cabang')
  ) {
    return {
      score: 20,
      reason: 'Cakupan nasional (perlu konfirmasi unit layanan terdekat)',
    };
  }
  if (lower.includes('nasional') || coverageScope === 'national') {
    return {
      score: 16,
      reason: 'Jaringan nasional melalui cabang/perwakilan daerah',
      unconfirmed: `Ketersediaan unit aktif di ${profile.city || profile.province} perlu dikonfirmasi`,
    };
  }
  if (lower.includes('kabupaten/kota/desa') || coverageScope === 'district') {
    return {
      score: 18,
      reason: 'Unit layanan pemerintah daerah tersedia di tingkat kabupaten/kota/desa',
      unconfirmed: `Alamat & jam layanan unit di ${profile.city || profile.province} perlu dicek`,
    };
  }
  if (lower.includes('belum diketahui') || coverageScope === 'unknown') {
    return {
      score: 4,
      unconfirmed: 'Wilayah jangkauan dan lokasi distribusi belum diketahui',
    };
  }

  return {
    score: 10,
    unconfirmed: `Cakupan per cabang untuk ${profile.city || profile.province} belum terkonfirmasi`,
  };
}

function calculateEvidenceFreshnessScore(
  status: SocialHubAvailabilityStatus,
  verifiedDate: string,
  sourceUrl: string
): number {
  if (status === 'active_verified' && isValidHttpUrl(sourceUrl) && isValidIsoDate(verifiedDate)) {
    const verifiedMs = Date.parse(verifiedDate);
    if (!Number.isNaN(verifiedMs)) {
      const ageDays = Math.max(0, (Date.now() - verifiedMs) / (1000 * 60 * 60 * 24));
      if (ageDays <= 90) return 10;
      if (ageDays <= 180) return 8;
      return 6;
    }
    return 7;
  }
  if (status === 'periodic') {
    return isValidHttpUrl(sourceUrl) ? 5 : 3;
  }
  return 1; // needs_verification candidate lead
}

/**
 * Runs Stage 1 (Deterministic Filter) and Stage 2 (Transparent Weighted Scoring:
 * Need 35%, Location 25%, Requirements 20%, Urgency & Ease 10%, Evidence Freshness 10%).
 * Works safely even if user cashflow balance/transactions are empty.
 */
export function evaluateFamilyAssistanceMatches(
  profile: FamilyAssistanceProfile,
  organizations: SocialHubOrganization[],
  programs: SocialHubProgram[],
  verifications: SocialHubVerificationRecord[] = [],
  lang: Language = 'id'
): {
  verifiedMatches: SocialHubMatchCandidate[];
  candidateLeads: SocialHubMatchCandidate[];
  excludedCount: number;
} {
  const isEn = lang === 'en';
  const displayablePrograms = getDisplayablePrograms(programs);
  const selectedNeeds =
    profile.primaryNeeds.length > 0 ? profile.primaryNeeds : (['pangan'] as FamilyNeedFocus[]);

  const verifiedMatches: SocialHubMatchCandidate[] = [];
  const candidateLeads: SocialHubMatchCandidate[] = [];
  let excludedCount = 0;

  const orgById = new Map(organizations.map((o) => [o.organization_id, o]));
  const orgIdsWithVerifiedPrograms = new Set<string>();

  // 1. Evaluate Displayable Programs (NEVER placeholder rows!)
  for (const program of displayablePrograms) {
    if (program.availability_status === 'inactive' || program.availability_status === 'closed') {
      excludedCount += 1;
      continue;
    }

    const org = orgById.get(program.organization_id);
    if (!org || org.record_status === 'inactive') {
      excludedCount += 1;
      continue;
    }

    // Check explicit region mismatch if program specifies city/province restrictions without national scope
    const regionBlob = `${program.coverage_regions} ${org.coverage_summary}`.toLowerCase();
    const userCity = profile.city.trim().toLowerCase();
    const userProv = profile.province.trim().toLowerCase();
    const isRestrictedCity =
      program.coverage_scope === 'city' &&
      program.coverage_regions.trim().length > 0 &&
      !regionBlob.includes('nasional') &&
      Boolean(userCity || userProv) &&
      !(userCity && regionBlob.includes(userCity)) &&
      !(userProv && regionBlob.includes(userProv));

    if (isRestrictedCity) {
      excludedCount += 1;
      continue;
    }

    // Need compatibility (35%)
    const progText = `${program.program_name} ${program.assistance_category} ${program.target_beneficiary} ${program.evidence_summary}`.toLowerCase();
    let matchedNeedCount = 0;
    const matchedReasons: string[] = [];

    for (const needId of selectedNeeds) {
      const needMeta = FAMILY_NEED_OPTIONS.find((n) => n.id === needId);
      if (!needMeta) continue;
      const catHit = needMeta.programCategories.includes(program.assistance_category);
      const kwHit = needMeta.keywords.some((kw) => progText.includes(kw));
      if (catHit || kwHit) {
        matchedNeedCount += 1;
        matchedReasons.push(
          isEn
            ? `Matches need: ${needMeta.labelEn}`
            : `Sesuai kebutuhan: ${needMeta.labelId}`
        );
      }
    }

    if (matchedNeedCount === 0) {
      excludedCount += 1;
      continue;
    }

    orgIdsWithVerifiedPrograms.add(org.organization_id);
    const needScore = Math.min(35, Math.round((matchedNeedCount / selectedNeeds.length) * 35));

    // Location compatibility (25%)
    const locRes = calculateLocationScore(
      profile,
      `${program.coverage_regions} ${org.coverage_summary}`,
      program.coverage_scope
    );
    if (locRes.reason) matchedReasons.push(locRes.reason);

    // Requirements compatibility (20%)
    const reqBlob = `${program.eligibility_requirements} ${program.target_beneficiary}`.toLowerCase();
    let reqScore = program.eligibility_requirements.trim() ? 14 : 10;
    for (const cond of profile.specialConditions) {
      const meta = FAMILY_SPECIAL_CONDITION_OPTIONS.find((c) => c.id === cond);
      if (meta && meta.keywords.some((kw) => reqBlob.includes(kw))) {
        reqScore = Math.min(20, reqScore + 3);
      }
    }

    // Urgency & access clarity (10%)
    const hasAccessChannel = Boolean(program.application_url || program.contact_channel || org.official_contact);
    let urgencyAccessScore = hasAccessChannel ? 7 : 4;
    if (profile.urgency === 'critical_now' && (program.application_method === 'walk_in' || program.application_method === 'online')) {
      urgencyAccessScore = Math.min(10, urgencyAccessScore + 3);
    }

    // Evidence freshness (10%)
    const evidenceFreshnessScore = calculateEvidenceFreshnessScore(
      program.availability_status,
      program.last_verified_date,
      program.source_url
    );

    const totalScore = needScore + locRes.score + reqScore + urgencyAccessScore + evidenceFreshnessScore;

    const unconfirmedPoints: string[] = [];
    if (locRes.unconfirmed) unconfirmedPoints.push(locRes.unconfirmed);
    if (!program.required_documents) {
      unconfirmedPoints.push(
        isEn ? 'Confirm exact supporting documents via official contact.' : 'Konfirmasi dokumen pendukung resmi sebelum datang.'
      );
    }
    if (program.availability_status === 'periodic') {
      unconfirmedPoints.push(
        isEn ? 'Periodic program: confirm whether current intake window is open.' : 'Program berkala: pastikan periode pendaftaran sedang dibuka.'
      );
    }

    const nextSteps: string[] = [];
    if (program.application_url || program.contact_channel) {
      nextSteps.push(
        isEn
          ? `Access channel: ${program.application_url || program.contact_channel}`
          : `Hubungi / akses kanal resmi: ${program.application_url || program.contact_channel}`
      );
    }
    if (program.required_documents) {
      nextSteps.push(
        isEn
          ? `Prepare requirements: ${program.required_documents}`
          : `Siapkan berkas umum jika diminta saat konfirmasi: ${program.required_documents}`
      );
    }

    const item: SocialHubMatchCandidate = {
      id: program.program_id,
      matchKind: 'verified_program',
      organization: org,
      program,
      statusLabel: getStatusUiLabel(program.availability_status, lang),
      availabilityStatus: program.availability_status,
      score: {
        needScore,
        locationScore: locRes.score,
        requirementsScore: reqScore,
        urgencyAccessScore,
        evidenceFreshnessScore,
        totalScore,
      },
      matchedReasons,
      unconfirmedPoints,
      recommendedNextSteps: nextSteps,
    };

    if (program.availability_status === 'active_verified' || program.availability_status === 'periodic') {
      verifiedMatches.push(item);
    } else {
      candidateLeads.push(item);
    }
  }

  // 2. Evaluate Candidate Organizations (ORG001-ORG020 leads awaiting program verification)
  for (const org of organizations) {
    if (org.record_status === 'inactive') {
      excludedCount += 1;
      continue;
    }
    // Skip orgs that already produced verified displayable programs to prevent duplicate clutter
    if (orgIdsWithVerifiedPrograms.has(org.organization_id)) {
      continue;
    }

    const focusBlob = `${org.assistance_focus_from_user_input} ${org.organization_type}`.toLowerCase();
    const matchedReasons: string[] = [];
    let matchedNeedCount = 0;

    for (const needId of selectedNeeds) {
      const needMeta = FAMILY_NEED_OPTIONS.find((n) => n.id === needId);
      if (!needMeta) continue;
      if (needMeta.keywords.some((kw) => focusBlob.includes(kw))) {
        matchedNeedCount += 1;
        matchedReasons.push(
          isEn
            ? `Stated focus covers ${needMeta.labelEn}`
            : `Fokus lembaga mencakup ${needMeta.labelId}`
        );
      }
    }

    // Require at least 1 need alignment (or government/local referral when urgent)
    const isGovReferralFallback =
      org.category === 'government' &&
      (profile.urgency === 'critical_now' || selectedNeeds.includes('biaya_hidup') || selectedNeeds.includes('lainnya'));

    if (matchedNeedCount === 0 && !isGovReferralFallback) {
      excludedCount += 1;
      continue;
    }

    // Stage 1 requirement check: orphan-focused orgs fit better if orphan/school condition selected;
    // do not rank high if mismatched, or exclude if solely specialized & zero condition alignment
    if (
      org.organization_id === 'ORG009' && // Yatim Mandiri (berfokus yatim)
      !profile.specialConditions.includes('keluarga_yatim') &&
      !profile.specialConditions.includes('anak_sekolah') &&
      !selectedNeeds.includes('pendidikan')
    ) {
      excludedCount += 1;
      continue;
    }

    const needScore =
      matchedNeedCount > 0
        ? Math.min(35, Math.round((matchedNeedCount / selectedNeeds.length) * 32))
        : 14;

    const locRes = calculateLocationScore(profile, org.coverage_summary);
    if (locRes.reason) matchedReasons.push(locRes.reason);

    // Requirements score (20%) — limited because specific program criteria are not verified yet
    let reqScore = 8;
    for (const cond of profile.specialConditions) {
      const meta = FAMILY_SPECIAL_CONDITION_OPTIONS.find((c) => c.id === cond);
      if (meta && meta.keywords.some((kw) => focusBlob.includes(kw))) {
        reqScore = Math.min(14, reqScore + 3);
      }
    }

    // Urgency & access clarity (10%)
    const hasWebsite = isValidHttpUrl(org.official_website_candidate);
    const hasContact = Boolean(org.official_contact);
    const urgencyAccessScore = hasWebsite && hasContact ? 7 : hasWebsite ? 5 : 2;

    // Evidence freshness (10%) — capped low (1-3) for needs_verification so verified programs always outrank!
    const orgVerifCount = verifications.filter((v) => v.organization_id === org.organization_id).length;
    const evidenceFreshnessScore =
      org.record_status === 'active_verified'
        ? calculateEvidenceFreshnessScore('active_verified', org.last_reviewed_date, org.legal_evidence_url)
        : orgVerifCount > 0
        ? 3
        : 1;

    const totalScore = needScore + locRes.score + reqScore + urgencyAccessScore + evidenceFreshnessScore;

    const unconfirmedPoints: string[] = [
      isEn
        ? 'Confirm active program availability, quota, requirements, and registration schedule directly via the official channel.'
        : 'Ketersediaan program aktif, kuota, persyaratan, dan jadwal pendaftaran terbaru dikonfirmasi langsung melalui kanal resmi lembaga.',
    ];
    if (!org.official_contact) {
      unconfirmedPoints.push(
        isEn
          ? 'Ask for the nearest local branch contact through the central official website or channel.'
          : 'Tanyakan kontak unit atau cabang terdekat melalui situs atau kanal pusat resmi lembaga.'
      );
    }
    if (locRes.unconfirmed) {
      unconfirmedPoints.push(locRes.unconfirmed);
    }

    const nextSteps: string[] = [];
    if (hasWebsite) {
      nextSteps.push(
        isEn
          ? `Check official portal: ${org.official_website_candidate}`
          : `Periksa situs resmi lembaga (${org.official_website_candidate}) untuk program yang sedang berjalan.`
      );
    } else {
      nextSteps.push(
        isEn
          ? 'Confirm official channel and community desk before submitting any inquiry.'
          : 'Konfirmasi kanal resmi atau melalui layanan kelurahan/PUSKESOS setempat sebelum menghubungi.'
      );
    }
    if (org.category === 'government') {
      nextSteps.push(
        isEn
          ? 'Visit your local Kelurahan/Desa (PUSKESOS/SLRT) or check cekbansos.kemensos.go.id directly.'
          : 'Datangi Kelurahan/Desa (PUSKESOS/SLRT) setempat atau cek mandiri di cekbansos.kemensos.go.id.'
      );
    }

    candidateLeads.push({
      id: org.organization_id,
      matchKind: 'candidate_organization',
      organization: org,
      statusLabel: getStatusUiLabel(org.record_status, lang),
      availabilityStatus: org.record_status,
      score: {
        needScore,
        locationScore: locRes.score,
        requirementsScore: reqScore,
        urgencyAccessScore,
        evidenceFreshnessScore,
        totalScore,
      },
      matchedReasons:
        matchedReasons.length > 0
          ? matchedReasons
          : [
              isEn
                ? 'Public social referral channel for household needs'
                : 'Lembaga rujukan layanan sosial masyarakat',
            ],
      unconfirmedPoints,
      recommendedNextSteps: nextSteps,
    });
  }

  verifiedMatches.sort((a, b) => b.score.totalScore - a.score.totalScore);
  candidateLeads.sort((a, b) => b.score.totalScore - a.score.totalScore);

  return {
    verifiedMatches,
    candidateLeads,
    excludedCount,
  };
}

/**
 * UI-only presentation helper separating:
 * A. Referral Channel Status (whether an official national/central channel exists for direct user confirmation)
 * B. Program Availability Status (whether a specific program is verified active, periodic, inactive, or requires direct confirmation)
 * NOTE: Never mutates internal database record_status/availability_status.
 */
export interface ReferralStatusDisplayMeta {
  hasOfficialChannel: boolean;
  channelBadge: string;
  shortChannelBadge: string;
  programStatusLabel: string;
  subtitle: string;
  ctaLabel: string;
  visitChannelLabel: string;
}

export function getOrganizationReferralStatusMeta(
  org: SocialHubOrganization,
  effectiveStatus: SocialHubAvailabilityStatus,
  lang: Language = 'id'
): ReferralStatusDisplayMeta {
  const isEn = lang === 'en';
  const hasOfficialChannel =
    isValidHttpUrl(org.official_website_candidate) ||
    isValidHttpUrl(org.contact_source_url) ||
    Boolean(org.official_contact?.trim());

  const channelBadge = isEn ? 'National Referral' : 'Rujukan Nasional';

  const shortChannelBadge = hasOfficialChannel
    ? isEn
      ? 'Central Official Channel'
      : 'Kanal Resmi Pusat'
    : isEn
    ? 'Community Referral'
    : 'Jaringan Rujukan Sosial';

  let programStatusLabel: string;
  if (effectiveStatus === 'active_verified') {
    programStatusLabel = getStatusUiLabel('active_verified', lang);
  } else if (effectiveStatus === 'periodic') {
    programStatusLabel = getStatusUiLabel('periodic', lang);
  } else if (effectiveStatus === 'inactive' || effectiveStatus === 'closed') {
    programStatusLabel = getStatusUiLabel('inactive', lang);
  } else {
    programStatusLabel = isEn
      ? 'National Referral — Confirm Directly via Official Channel'
      : 'Rujukan Nasional — Konfirmasi Langsung ke Kanal Resmi';
  }

  return {
    hasOfficialChannel,
    channelBadge,
    shortChannelBadge,
    programStatusLabel,
    subtitle: isEn
      ? 'Confirm Directly via Official Channel'
      : 'Konfirmasi Langsung ke Kanal Resmi',
    ctaLabel: isEn ? 'Check Active Programs' : 'Cek Program Aktif',
    visitChannelLabel: isEn ? 'Visit Official Channel' : 'Kunjungi Kanal Resmi',
  };
}

export function getSuggestedContactQuestions(
  profile: FamilyAssistanceProfile,
  org: SocialHubOrganization,
  lang: Language = 'id'
): string[] {
  const isEn = lang === 'en';
  const needLabels = profile.primaryNeeds
    .map((id) => {
      const meta = FAMILY_NEED_OPTIONS.find((n) => n.id === id);
      return isEn ? meta?.labelEn : meta?.labelId;
    })
    .filter(Boolean)
    .join(', ');
  const locationLabel = [profile.district, profile.city, profile.province].filter(Boolean).join(', ') || 'wilayah kami';

  if (isEn) {
    return [
      `Is there currently an active assistance program for ${needLabels || 'household needs'} open in ${locationLabel}?`,
      `What are the current eligibility requirements, quota availability, and application window at ${org.organization_name}?`,
      'What is the official, free registration channel so we avoid unofficial intermediaries?',
    ];
  }

  return [
    `Apakah saat ini tersedia program aktif untuk kebutuhan ${needLabels || 'dasar keluarga'} di wilayah ${locationLabel}?`,
    `Apa saja persyaratan, kuota yang tersedia, dan jadwal pendaftaran terbaru di ${org.organization_name}?`,
    'Bagaimana alur pengajuan resmi yang gratis tanpa perantara agar keluarga kami dapat mendaftar langsung?',
  ];
}

/**
 * Deterministic Stage 3 fallback explanation builder (used when offline / Gemini unavailable).
 * Strictly non-hallucinatory: separates confirmed facts vs unconfirmed details.
 */
export function buildOfflineMatchExplanation(
  profile: FamilyAssistanceProfile,
  candidates: SocialHubMatchCandidate[],
  lang: Language = 'id'
): SocialHubMatchExplanationResponse {
  const isEn = lang === 'en';
  const top = candidates.slice(0, 4);
  const needLabels = profile.primaryNeeds
    .map((id) => {
      const meta = FAMILY_NEED_OPTIONS.find((n) => n.id === id);
      return isEn ? meta?.labelEn : meta?.labelId;
    })
    .filter(Boolean)
    .join(', ');

  const summary =
    top.length === 0
      ? isEn
        ? 'No matching organizations were found for the current filters. Try broadening the region or checking official local government SLRT/Kelurahan channels.'
        : 'Belum ditemukan lembaga rujukan yang cocok untuk kombinasi wilayah dan kebutuhan tersebut. Anda dapat memperluas pilihan wilayah atau mengecek layanan SLRT/Kelurahan setempat.'
      : isEn
      ? `CUKUP helps you discover relevant national referral organizations for your family's needs (${needLabels || 'basic needs'}) in ${profile.city || profile.province}. To confirm active programs, quotas, requirements, and latest schedules, please verify directly through each organization's official channel.`
      : 'CUKUP membantu Anda menemukan lembaga rujukan nasional yang relevan dengan kebutuhan keluarga. Untuk memastikan ketersediaan program, kuota, persyaratan, dan jadwal pendaftaran terbaru, silakan konfirmasi langsung melalui kanal resmi lembaga.';

  return {
    summary,
    candidateExplanations: top.map((c) => {
      const isVerified = c.availabilityStatus === 'active_verified';
      return {
        id: c.id,
        organizationName: c.organization.organization_name,
        whyRelevant: isEn
          ? `${c.matchedReasons.join('; ')} (Score ${c.score.totalScore}/100).`
          : `${c.matchedReasons.join('; ')} (Skor kecocokan ${c.score.totalScore}/100).`,
        confirmedFacts: isVerified && c.program
          ? [
              isEn
                ? `Active official program: ${c.program.program_name} (updated ${c.program.last_verified_date})`
                : `Program aktif resmi: ${c.program.program_name} (diperbarui ${c.program.last_verified_date})`,
            ]
          : [
              isEn
                ? `Organization type: ${c.organization.organization_type}; stated focus: ${c.organization.assistance_focus_from_user_input}.`
                : `Jenis lembaga: ${c.organization.organization_type}; fokus bantuan tercatat: ${c.organization.assistance_focus_from_user_input}.`,
            ],
        needsConfirmation: c.unconfirmedPoints,
        suggestedQuestions: isEn
          ? [
              'Is there an active assistance program currently open in my city/district?',
              'What minimum requirements and official registration channel should our family follow?',
            ]
          : [
              `Apakah saat ini ada program bantuan untuk kebutuhan ${needLabels || 'keluarga'} yang sedang dibuka di wilayah ${profile.city || profile.province}?`,
              'Apa saja syarat dokumen dan kanal pendaftaran resmi yang gratis tanpa perantara?',
            ],
      };
    }),
    alternatives: isEn
      ? [
          'Check national social aid registration independently at cekbansos.kemensos.go.id or call Kemensos Command Center 171 (toll-free).',
          'Visit your local Kelurahan/Desa PUSKESOS/SLRT office to inquire about regional assistance proposals.',
          'Explore CUKUP Income Recovery & Opportunity Calculator for short-term household cashflow relief.',
        ]
      : [
          'Cek kepesertaan bantuan pemerintah secara mandiri di https://cekbansos.kemensos.go.id atau hubungi Command Center Kemensos 171 (bebas pulsa).',
          'Konsultasi langsung ke petugas PUSKESOS / SLRT di Kantor Kelurahan atau Desa setempat.',
          'Gunakan modul Pemulihan Pendapatan & Tab Peluang CUKUP untuk mencari langkah pemasukan cepat tanpa utang.',
        ],
    privacyNotice: isEn
      ? 'No financial balances, transaction histories, NIK, or personal identity documents were transmitted.'
      : 'Tidak ada saldo kas, riwayat transaksi, NIK, maupun dokumen pribadi yang dikirim keluar.',
    disclaimer: isEn
      ? 'CUKUP is an informational matching platform, not an aid provider. Final eligibility and quotas belong solely to each institution.'
      : 'CUKUP adalah platform informasi dan pencocokan, bukan pemberi bantuan. Keputusan kelayakan dan kuota sepenuhnya wewenang masing-masing lembaga.',
    generatedAt: new Date().toISOString(),
    isOfflineFallback: true,
  };
}

/**
 * Derives optional privacy-safe matching hints from CUKUP local cashflow metrics.
 * Never blocks search if cashflow data is empty.
 */
export function deriveContextualMatchingHints(
  metrics: CashflowMetrics,
  upcomingExpenses: UpcomingMandatoryExpense[],
  lang: Language = 'id'
): {
  hasFinancialStrain: boolean;
  suggestedUrgency: FamilyUrgencyLevel;
  suggestedNeeds: FamilyNeedFocus[];
  daysRemaining: number;
  bannerText: string;
} {
  const isEn = lang === 'en';
  const unpaid = upcomingExpenses.filter((e) => !e.isPaid);
  const needs = new Set<FamilyNeedFocus>();

  for (const bill of unpaid) {
    if (bill.category === 'Pendidikan') needs.add('pendidikan');
    else if (bill.category === 'Kesehatan') needs.add('kesehatan');
    else if (bill.category === 'Makanan') needs.add('pangan');
    else needs.add('biaya_hidup');
  }

  if (needs.size === 0) {
    needs.add('pangan');
  }

  const isDeficit = metrics.status === 'DEFISIT' || metrics.status === 'KRITIS';
  const isWarning = metrics.status === 'PERLU_WASPADA';
  const hasFinancialStrain = isDeficit || isWarning;

  const suggestedUrgency: FamilyUrgencyLevel = isDeficit
    ? metrics.remainingDays <= 5
      ? 'critical_now'
      : 'urgent_week'
    : isWarning
    ? 'urgent_week'
    : 'planned_month';

  let bannerText = '';
  if (metrics.hasInsufficientData) {
    bannerText = isEn
      ? 'You can search & match assistance anytime even before recording transactions.'
      : 'Anda dapat langsung mencari dan mencocokkan bantuan meskipun belum mencatat transaksi keuangan.';
  } else if (isDeficit) {
    bannerText = isEn
      ? `CUKUP detects cashflow pressure with ${metrics.remainingDays} days remaining. You can pre-fill urgent family needs locally without sharing your financial data.`
      : `Arus kas menunjukkan tekanan menjelang akhir periode (${metrics.remainingDays} hari tersisa). Anda bisa mengisi profil pencocokan secara cepat di perangkat ini—data keuangan Anda tetap privat.`;
  } else if (isWarning) {
    bannerText = isEn
      ? 'Daily spending needs extra caution. Explore social safety nets & recovery steps proactively.'
      : 'Belanja harian perlu dijaga agar tetap aman. Anda dapat meninjau opsi jaring pengaman sosial dan pemulihan pendapatan secara proaktif.';
  } else {
    bannerText = isEn
      ? 'Your cashflow is currently safe. You can still use Smart Social Hub to help family or prepare community referrals.'
      : 'Kondisi keuangan Anda saat ini aman. Smart Social Hub tetap terbuka untuk mencari informasi bantuan atau rujukan bagi keluarga sekitar.';
  }

  return {
    hasFinancialStrain,
    suggestedUrgency,
    suggestedNeeds: Array.from(needs),
    daysRemaining: metrics.remainingDays,
    bannerText,
  };
}

// ==========================================
// CSV EXPORT HELPERS (MATCHING MASTER SHEETS)
// ==========================================

function escapeCsvCell(value: string | undefined | null): string {
  const s = String(value ?? '');
  if (s.includes(',') || s.includes('"') || s.includes('\n')) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

export function exportOrganizationsCsv(organizations: SocialHubOrganization[]): string {
  const headers = [
    'organization_id',
    'organization_name',
    'category',
    'organization_type',
    'official_website_candidate',
    'coverage_summary',
    'assistance_focus_from_user_input',
    'legal_status',
    'legal_evidence_url',
    'legal_verified_date',
    'official_contact',
    'contact_source_url',
    'record_status',
    'last_reviewed_date',
    'reviewed_by',
    'internal_notes',
  ];
  const rows = organizations.map((o) =>
    headers.map((h) => escapeCsvCell((o as any)[h])).join(',')
  );
  return [headers.join(','), ...rows].join('\n');
}

export function exportProgramsCsv(programs: SocialHubProgram[]): string {
  const headers = [
    'program_id',
    'organization_id',
    'organization_name',
    'program_name',
    'assistance_category',
    'assistance_form',
    'target_beneficiary',
    'eligibility_requirements',
    'coverage_scope',
    'coverage_regions',
    'application_method',
    'application_url',
    'contact_channel',
    'required_documents',
    'availability_status',
    'last_verified_date',
    'source_url',
    'source_type',
    'evidence_summary',
    'confidence',
    'limitations_notes',
  ];
  const rows = programs.map((p) =>
    headers.map((h) => escapeCsvCell((p as any)[h])).join(',')
  );
  return [headers.join(','), ...rows].join('\n');
}

export function exportVerificationsCsv(verifications: SocialHubVerificationRecord[]): string {
  const headers = [
    'verification_id',
    'organization_id',
    'program_id',
    'claim_to_check',
    'source_url',
    'source_title_or_document',
    'source_type',
    'publication_or_update_date',
    'checked_date',
    'checked_by',
    'evidence_excerpt_or_summary',
    'verification_result',
    'follow_up_needed',
    'notes',
  ];
  const rows = verifications.map((v) =>
    headers.map((h) => escapeCsvCell((v as any)[h])).join(',')
  );
  return [headers.join(','), ...rows].join('\n');
}
