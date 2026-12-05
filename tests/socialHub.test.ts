import test from 'node:test';
import assert from 'node:assert/strict';
import {
  MASTER_ORGANIZATIONS,
  MASTER_PROGRAMS,
  MASTER_VERIFICATIONS,
  INITIAL_INCOME_RECOVERY_OPPORTUNITIES,
  DEFAULT_FAMILY_ASSISTANCE_PROFILE,
  getStatusUiLabel,
  mergeInitialRecoveryOpportunities,
} from '../src/data/smartSocialHubMaster';
import {
  getDisplayablePrograms,
  filterDirectoryOrganizations,
  evaluateFamilyAssistanceMatches,
  buildOfflineMatchExplanation,
  validateStatusTransition,
  containsSensitiveIdentityInput,
  deriveContextualMatchingHints,
  getOrganizationReferralStatusMeta,
  getSuggestedContactQuestions,
  exportOrganizationsCsv,
  exportProgramsCsv,
  exportVerificationsCsv,
} from '../src/utils/socialHubMatching';
import { calculateCashflowMetrics } from '../src/utils/calculations';
import { SocialHubProgram } from '../src/types';

test('1. Master Dataset integrity: 20 organizations ORG001-ORG020 remain unverified leads and placeholders excluded', () => {
  assert.equal(MASTER_ORGANIZATIONS.length, 20);
  assert.equal(MASTER_ORGANIZATIONS[0].organization_id, 'ORG001');
  assert.equal(MASTER_ORGANIZATIONS[19].organization_id, 'ORG020');

  for (const org of MASTER_ORGANIZATIONS) {
    assert.equal(
      org.record_status,
      'needs_verification',
      `Organization ${org.organization_id} must NOT be auto-upgraded to active_verified`
    );
  }

  assert.equal(MASTER_PROGRAMS.length, 20);
  assert.equal(
    getDisplayablePrograms(MASTER_PROGRAMS).length,
    0,
    'Initial placeholder rows PRG001-PRG020 must NEVER be displayed as active/available programs'
  );
  assert.equal(MASTER_VERIFICATIONS.length, 0);
  assert.equal(INITIAL_INCOME_RECOVERY_OPPORTUNITIES.length, 25);
});

test('2. Indonesian status UI labels match end-user Rujukan Nasional specification', () => {
  assert.equal(getStatusUiLabel('active_verified', 'id'), 'Program Aktif Resmi');
  assert.equal(getStatusUiLabel('periodic', 'id'), 'Program Berkala — Konfirmasi Kanal Resmi');
  assert.equal(getStatusUiLabel('needs_verification', 'id'), 'Rujukan Nasional');
  assert.equal(getStatusUiLabel('inactive', 'id'), 'Tidak Aktif');
  assert.equal(getStatusUiLabel('closed', 'id'), 'Tidak Aktif');
});

test('3. Directory search and filtering work accurately across categories and locations', () => {
  const foodBanks = filterDirectoryOrganizations(
    MASTER_ORGANIZATIONS,
    MASTER_PROGRAMS,
    MASTER_VERIFICATIONS,
    {
      search: '',
      category: 'food_bank',
      locationQuery: '',
      assistanceForm: 'all',
      status: 'all',
      needFocus: 'all',
    }
  );
  assert.equal(foodBanks.length, 3, 'Should find ORG011, ORG012, ORG013 under food_bank');

  const surabaya = filterDirectoryOrganizations(
    MASTER_ORGANIZATIONS,
    MASTER_PROGRAMS,
    MASTER_VERIFICATIONS,
    {
      search: 'Garda Pangan',
      category: 'all',
      locationQuery: 'Surabaya',
      assistanceForm: 'all',
      status: 'all',
      needFocus: 'all',
    }
  );
  assert.equal(surabaya.length, 1);
  assert.equal(surabaya[0].organization.organization_id, 'ORG012');
  assert.equal(surabaya[0].displayablePrograms.length, 0);
});

test('4. 3-Stage Matching Engine prioritizes verified programs over candidate leads and excludes mismatched/inactive rows', () => {
  const today = new Date().toISOString().split('T')[0];
  const verifiedFoodProgram: SocialHubProgram = {
    program_id: 'PRG901',
    organization_id: 'ORG001',
    organization_name: 'BAZNAS RI',
    program_name: 'Bantuan Pangan Keluarga Rentan Terverifikasi',
    assistance_category: 'food',
    assistance_form: 'in_kind',
    target_beneficiary: 'Keluarga rentan pangan',
    eligibility_requirements: 'Berdomisili di wilayah layanan aktif',
    coverage_scope: 'national',
    coverage_regions: 'Nasional / DKI Jakarta',
    application_method: 'online',
    application_url: 'https://baznas.go.id/layanan',
    contact_channel: 'https://baznas.go.id/',
    required_documents: 'Surat pengantar RT/RW jika diminta',
    availability_status: 'active_verified',
    last_verified_date: today,
    source_url: 'https://baznas.go.id/',
    source_type: 'official_portal',
    evidence_summary: 'Verified program entry',
    confidence: 'high',
    limitations_notes: '',
    isPlaceholder: false,
  };

  const inactiveProgram: SocialHubProgram = {
    ...verifiedFoodProgram,
    program_id: 'PRG902',
    organization_id: 'ORG002',
    organization_name: 'Dompet Dhuafa Republika',
    program_name: 'Program Tutup',
    availability_status: 'closed',
  };

  const result = evaluateFamilyAssistanceMatches(
    {
      ...DEFAULT_FAMILY_ASSISTANCE_PROFILE,
      province: 'DKI Jakarta',
      city: 'Jakarta Pusat',
      primaryNeeds: ['pangan'],
      urgency: 'critical_now',
      specialConditions: [],
    },
    MASTER_ORGANIZATIONS,
    [...MASTER_PROGRAMS, verifiedFoodProgram, inactiveProgram],
    [],
    'id'
  );

  assert.equal(result.verifiedMatches.length, 1);
  assert.equal(result.verifiedMatches[0].program?.program_id, 'PRG901');
  assert.equal(result.verifiedMatches[0].score.evidenceFreshnessScore, 10);

  // Ensure closed program is excluded and candidate leads stay needs_verification
  assert.ok(!result.verifiedMatches.some((m) => m.id === 'PRG902'));
  assert.ok(!result.candidateLeads.some((m) => m.id === 'PRG902'));
  // Ensure orphan-focused ORG009 is excluded when neither orphan nor school/education is selected
  assert.ok(!result.candidateLeads.some((m) => m.organization.organization_id === 'ORG009'));

  // Stage 3 deterministic explanation builder should clearly preserve unconfirmed notes
  const explanation = buildOfflineMatchExplanation(
    DEFAULT_FAMILY_ASSISTANCE_PROFILE,
    [...result.verifiedMatches, ...result.candidateLeads],
    'id'
  );
  assert.ok(explanation.candidateExplanations.length > 0);
  assert.match(explanation.disclaimer, /bukan pemberi bantuan/i);
});

test('5. Admin validation gate strictly blocks active_verified without source URL and date', () => {
  const missingUrl = validateStatusTransition({
    targetStatus: 'active_verified',
    sourceUrl: '',
    verifiedDate: '2026-10-15',
    lang: 'id',
  });
  assert.equal(missingUrl.valid, false);

  const missingDate = validateStatusTransition({
    targetStatus: 'active_verified',
    sourceUrl: 'https://baznas.go.id/',
    verifiedDate: '',
    lang: 'id',
  });
  assert.equal(missingDate.valid, false);

  const validVerified = validateStatusTransition({
    targetStatus: 'active_verified',
    sourceUrl: 'https://baznas.go.id/',
    verifiedDate: '2026-10-15',
    lang: 'id',
  });
  assert.equal(validVerified.valid, true);

  const validPending = validateStatusTransition({
    targetStatus: 'needs_verification',
    sourceUrl: '',
    verifiedDate: '',
    lang: 'id',
  });
  assert.equal(validPending.valid, true);
});

test('6. Privacy guard blocks 16-digit NIK and cashflow contextual hints work on empty data', () => {
  assert.equal(containsSensitiveIdentityInput('NIK saya 3171012345670001 tolong cek'), true);
  assert.equal(containsSensitiveIdentityInput('Kemayoran Jakarta Pusat butuh pangan'), false);

  const emptyMetrics = calculateCashflowMetrics([], [], 0);
  const hints = deriveContextualMatchingHints(emptyMetrics, [], 'id');
  assert.ok(hints.suggestedNeeds.length >= 1);
  assert.ok(hints.bannerText.length > 10);
});

test('7. CSV exports align with Master Workbook sheet headers', () => {
  const orgCsv = exportOrganizationsCsv(MASTER_ORGANIZATIONS);
  const progCsv = exportProgramsCsv(MASTER_PROGRAMS);
  const verCsv = exportVerificationsCsv(MASTER_VERIFICATIONS);

  assert.ok(orgCsv.startsWith('organization_id,organization_name,category'));
  assert.equal(orgCsv.split('\n').length, 21); // header + 20 orgs
  assert.ok(progCsv.startsWith('program_id,organization_id,organization_name,program_name'));
  assert.equal(progCsv.split('\n').length, 21); // header + 20 placeholders
  assert.ok(verCsv.startsWith('verification_id,organization_id,program_id'));
});

test('8. All 20 master organizations display Rujukan Nasional — Konfirmasi Langsung ke Kanal Resmi consistently', () => {
  for (const org of MASTER_ORGANIZATIONS) {
    const meta = getOrganizationReferralStatusMeta(org, 'needs_verification', 'id');
    assert.equal(meta.channelBadge, 'Rujukan Nasional', `Expected Rujukan Nasional for ${org.organization_id}`);
    assert.equal(
      meta.programStatusLabel,
      'Rujukan Nasional — Konfirmasi Langsung ke Kanal Resmi',
      `Expected unified referral phrase for ${org.organization_id}`
    );
  }

  const baznas = MASTER_ORGANIZATIONS.find((o) => o.organization_id === 'ORG001')!;
  const baznasDisplay = getOrganizationReferralStatusMeta(baznas, 'needs_verification', 'id');
  assert.equal(baznasDisplay.hasOfficialChannel, true);
  assert.equal(baznasDisplay.shortChannelBadge, 'Kanal Resmi Pusat');
  assert.equal(baznasDisplay.ctaLabel, 'Cek Program Aktif');
  assert.equal(baznasDisplay.visitChannelLabel, 'Kunjungi Kanal Resmi');

  // ORG013 still preserves truthful hasOfficialChannel=false while displaying Rujukan Nasional cleanly
  const org13 = MASTER_ORGANIZATIONS.find((o) => o.organization_id === 'ORG013')!;
  const org13Display = getOrganizationReferralStatusMeta(org13, 'needs_verification', 'id');
  assert.equal(org13Display.hasOfficialChannel, false);
  assert.equal(org13Display.channelBadge, 'Rujukan Nasional');

  // Suggested contact questions remain intact
  const questions = getSuggestedContactQuestions(DEFAULT_FAMILY_ASSISTANCE_PROFILE, baznas, 'id');
  assert.equal(questions.length, 3);
  assert.match(questions[1], /BAZNAS RI/);
});

test('9. Pemulihan seed data populates all 6 categories dynamically with Panduan Lokal safely marked internal', () => {
  const byCategory = (cat: string) =>
    INITIAL_INCOME_RECOVERY_OPPORTUNITIES.filter((item) => item.category === cat);

  assert.equal(byCategory('daily_part_time').length, 3);
  assert.equal(byCategory('local_work').length, 7);
  assert.equal(byCategory('skill_training').length, 4);
  assert.equal(byCategory('micro_business').length, 2);
  assert.equal(byCategory('skill_based').length, 5);
  assert.equal(byCategory('side_income').length, 4);

  const expectedUrls: Record<string, string> = {
    KitaLulus: 'https://www.kitalulus.com/',
    Pintarnya: 'https://pintarnya.com/',
    'Karirhub Kemnaker': 'https://karirhub.kemnaker.go.id/',
    'MagangHub Kemnaker': 'https://maganghub.kemnaker.go.id/',
    Glints: 'https://glints.com/id',
    Jobstreet: 'https://id.jobstreet.com/',
    Kalibrr: 'https://www.kalibrr.com/',
    Dealls: 'https://dealls.com/',
    HiredToday: 'https://www.hiredtoday.com/',
    'Tech in Asia Jobs': 'https://www.techinasia.com/jobs',
    'Skillhub Kemnaker': 'https://skillhub.kemnaker.go.id/',
    'Digital Talent Scholarship (DTS)': 'https://digitalent.komdigi.go.id/',
    Markoding: 'https://markoding.org/',
    'AIM ASEAN': 'https://aim-asean.org/',
    'EntrepreneurHub Kementerian UMKM': 'https://ehub.kemenkopukm.go.id/',
    SMEsta: 'https://smesta.umkm.go.id/',
    'Projects.co.id': 'https://projects.co.id/',
    Sribu: 'https://www.sribu.com/',
    Fastwork: 'https://fastwork.id/',
    Upwork: 'https://www.upwork.com/',
    Fiverr: 'https://www.fiverr.com/',
  };

  for (const [title, url] of Object.entries(expectedUrls)) {
    const found = INITIAL_INCOME_RECOVERY_OPPORTUNITIES.find((i) => i.title === title);
    assert.ok(found, `Expected seed entry for ${title}`);
    assert.equal(found!.sourceUrl, url);
    assert.equal(found!.isInternalGuide, false);
    assert.equal(found!.accessType, 'external_portal');
    assert.ok(found!.description && found!.description.length > 5);
    assert.ok(found!.howToAccess.length > 5);
    assert.ok(found!.sourceName.length > 2);
  }

  for (const guide of byCategory('side_income')) {
    assert.equal(guide.sourceUrl, '', `Panduan Lokal ${guide.title} must have NO fake URL`);
    assert.equal(guide.isInternalGuide, true);
    assert.equal(guide.accessType, 'internal_guide');
    assert.match(guide.sourceName, /Panduan Lokal CUKUP/i);
  }

  // Non-destructive merge appends missing seeds while preserving user-custom/edited records
  const mergedFromEmpty = mergeInitialRecoveryOpportunities([]);
  assert.equal(mergedFromEmpty.length, 25);

  const customAndEdited = [
    {
      ...INITIAL_INCOME_RECOVERY_OPPORTUNITIES[0],
      title: 'KitaLulus Custom',
    },
    {
      id: 'REC-USER-1',
      title: 'Peluang Komunitas Warga',
      category: 'side_income' as const,
      locationScope: 'RT 04',
      requirements: 'Warga sekitar',
      howToAccess: 'Langsung',
      sourceName: 'Catatan Pribadi',
      sourceUrl: '',
      checkedDate: '2026-11-17',
      verificationStatus: 'needs_verification' as const,
    },
  ];
  const mergedWithUser = mergeInitialRecoveryOpportunities(customAndEdited);
  assert.equal(mergedWithUser.length, 26);
  assert.equal(mergedWithUser[0].title, 'KitaLulus Custom');
  assert.ok(mergedWithUser.some((item) => item.id === 'REC-USER-1'));

  // Ensure 20 directory organizations remain untouched
  assert.equal(MASTER_ORGANIZATIONS.length, 20);
});
