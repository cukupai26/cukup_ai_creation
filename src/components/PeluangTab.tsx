import React, { useState, useId } from 'react';
import { 
  Sparkles, 
  TrendingUp, 
  Calculator, 
  CheckCircle2, 
  Circle, 
  Loader2, 
  Edit3, 
  RefreshCw,
  PlusCircle,
  ShoppingBag,
  Smartphone,
  AlertTriangle,
  ArrowRight,
  Info,
  Coins,
  Package,
  Clock,
  Wrench,
  Truck,
  Check,
  Trash2,
  DollarSign,
  Layers,
  ShieldCheck,
  Briefcase,
  ChevronRight,
  X
} from 'lucide-react';
import { 
  IncomeOpportunity, 
  UserProfile, 
  Language,
  BusinessSaleRecord,
  SalesTargetCalculationInput
} from '../types';
import { 
  CashflowMetrics, 
  formatIDR, 
  calculateSalesTargetPlan,
  calculateDeficitClosureProgress,
  calculateSaleRecordBreakdown
} from '../utils/calculations';
import { getTranslation, formatI18n } from '../utils/i18n';
import { safeFetchJson } from '../utils/api';
import { 
  PartnerOpportunityModal, 
  PartnerOpportunityType 
} from './PartnerOpportunityModal';

interface PeluangTabProps {
  profile: UserProfile;
  metrics: CashflowMetrics;
  opportunities: IncomeOpportunity[];
  salesRecords: BusinessSaleRecord[];
  onUpdateProfile: (updated: UserProfile) => void;
  onUpdateOpportunities: (opps: IncomeOpportunity[]) => void;
  onUpdateSalesRecords: (records: BusinessSaleRecord[]) => void;
  onRecordQuickIncome: (amount: number, description: string) => void;
  onOpenProModal?: () => void;
  onOpportunityActivity?: () => void;
  lang: Language;
}

type SectionView = 'all' | 'cari' | 'usaha' | 'kemitraan' | 'pantau';

export const PeluangTab: React.FC<PeluangTabProps> = ({
  profile,
  metrics,
  opportunities,
  salesRecords,
  onUpdateProfile,
  onUpdateOpportunities,
  onUpdateSalesRecords,
  onRecordQuickIncome,
  onOpenProModal,
  onOpportunityActivity,
  lang,
}) => {
  const t = getTranslation(lang);
  const resourceDrawerTitleId = useId();

  // Active section filter ('all' or specific section)
  const [activeSection, setActiveSection] = useState<SectionView>('all');

  // --- SECTION A: SUMBER DAYA KELUARGA STATE ---
  const [isEditingResources, setIsEditingResources] = useState(false);
  const [tempResources, setTempResources] = useState({
    availableSmallCapital: profile.availableResources.availableSmallCapital || 0,
    hasNoCapital: profile.availableResources.hasNoCapital ?? (profile.availableResources.availableSmallCapital === 0),
    freeTimeHoursPerDay: profile.availableResources.freeTimeHoursPerDay || 2,
    freeTimeHoursPerWeek: profile.availableResources.freeTimeHoursPerWeek || (profile.availableResources.freeTimeHoursPerDay || 2) * 7,
    hasVehicle: profile.availableResources.hasVehicle ?? true,
    vehicleType: profile.availableResources.vehicleType || '',
    householdAssetsText: (profile.availableResources.householdAssets || ['Kompor Gas & Wajan', 'Kulkas 2 Pintu', 'Blender']).join(', '),
    workToolsText: (profile.availableResources.workTools || profile.availableResources.existingEquipment || ['Smartphone', 'Motor']).join(', '),
    familySkillsText: (profile.skills || ['Penjualan WhatsApp', 'Membuat Kue Kering', 'Menjahit Sederhana']).join(', '),
    operationalConstraintsText: (profile.availableResources.operationalConstraints || ['Maksimal 3 jam per hari agar tidak mengganggu waktu mengasuh balita']).join(', '),
  });

  // --- SECTION B: KELOLA USAHA SAYA STATE ---
  const [businessName, setBusinessName] = useState(profile.business.name || 'Aroma Barokah Perfumery');
  const [productName, setProductName] = useState(profile.business.product || 'Parfum Spray 50ml Bibit Wangi');
  const [businessPrice, setBusinessPrice] = useState(profile.business.unitPrice || 250000);
  const [businessCost, setBusinessCost] = useState(
    profile.business.costPrice ?? (
      profile.business.unitPrice && profile.business.netProfitPerUnit 
        ? Math.max(0, profile.business.unitPrice - profile.business.netProfitPerUnit) 
        : 75000
    )
  );
  const [businessFee, setBusinessFee] = useState(profile.business.additionalCost ?? 2000);
  const [stockAvailable, setStockAvailable] = useState(profile.business.stockAvailable ?? 15);
  const [dailyCapacity, setDailyCapacity] = useState(profile.business.dailySalesCapacity ?? 5);
  const [businessSavedNotice, setBusinessSavedNotice] = useState(false);

  // Business Profile Live Derived Values
  const businessNetProfitPerUnit = Math.max(0, businessPrice - businessCost - businessFee);
  const businessMarginPercent = businessPrice > 0 
    ? Math.round((businessNetProfitPerUnit / businessPrice) * 1000) / 10 
    : 0;

  // --- SECTION D: PANTAU HASIL STATE ---
  // Default target is projected deficit if > 0, else Rp250.000 for realistic target
  const defaultTarget = metrics.projectedDeficit > 0 
    ? metrics.projectedDeficit 
    : 250000;

  const [calcTarget, setCalcTarget] = useState(defaultTarget);
  const [daysRemaining, setDaysRemaining] = useState(metrics.remainingDays || 12);
  const [calcPrice, setCalcPrice] = useState(businessPrice);
  const [calcCost, setCalcCost] = useState(businessCost);
  const [calcFee, setCalcFee] = useState(businessFee);
  const [calcProductName, setCalcProductName] = useState(productName);

  // Realization Logger Inputs
  const [logProduct, setLogProduct] = useState(productName);
  const [logUnits, setLogUnits] = useState(1);
  const [logPrice, setLogPrice] = useState(businessPrice);
  const [logCost, setLogCost] = useState(businessCost);
  const [logFee, setLogFee] = useState(businessFee);
  const [logPaymentStatus, setLogPaymentStatus] = useState<'paid' | 'pending'>('paid');
  const [logNotes, setLogNotes] = useState('');
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  // AI Generator loading state
  const [isGenerating, setIsGenerating] = useState(false);

  // Partner Opportunity Modal state
  const [activePartnerModal, setActivePartnerModal] = useState<PartnerOpportunityType | null>(null);

  // --- CALCULATION ENGINES ---
  // 1. Sales Target Plan (Pure math calculation engine)
  const calculationPlan = calculateSalesTargetPlan({
    targetAmount: calcTarget,
    daysAvailable: daysRemaining,
    sellingPrice: calcPrice,
    costPerUnit: calcCost,
    additionalCostPerTx: calcFee,
    lang,
  });

  // 2. Deficit Closure Progress
  // Estimated daily net profit based on calculator's daily target
  const estimatedDailyNetProfit = calculationPlan.dailyNetProfitTarget > 0 
    ? calculationPlan.dailyNetProfitTarget 
    : (calculationPlan.netProfitPerUnit > 0 ? calculationPlan.netProfitPerUnit * Math.max(1, dailyCapacity) : 0);

  const deficitProgress = calculateDeficitClosureProgress(
    calcTarget,
    salesRecords,
    estimatedDailyNetProfit
  );

  // --- HANDLERS ---
  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 4000);
  };

  // Save Family Resources
  const handleSaveResources = (e: React.FormEvent) => {
    e.preventDefault();
    const updatedResources = {
      ...profile.availableResources,
      availableSmallCapital: tempResources.hasNoCapital ? 0 : Math.max(0, Number(tempResources.availableSmallCapital) || 0),
      hasNoCapital: tempResources.hasNoCapital,
      freeTimeHoursPerDay: Math.max(0, Number(tempResources.freeTimeHoursPerDay) || 0),
      freeTimeHoursPerWeek: Math.max(0, Number(tempResources.freeTimeHoursPerWeek) || 0),
      hasVehicle: tempResources.hasVehicle,
      vehicleType: tempResources.vehicleType.trim(),
      householdAssets: tempResources.householdAssetsText.split(',').map((s) => s.trim()).filter(Boolean),
      workTools: tempResources.workToolsText.split(',').map((s) => s.trim()).filter(Boolean),
      operationalConstraints: tempResources.operationalConstraintsText.split(',').map((s) => s.trim()).filter(Boolean),
    };

    const updatedSkills = tempResources.familySkillsText.split(',').map((s) => s.trim()).filter(Boolean);

    const updatedProfile: UserProfile = {
      ...profile,
      skills: updatedSkills,
      availableResources: updatedResources,
    };

    onUpdateProfile(updatedProfile);
    setIsEditingResources(false);
    showToast(lang === 'en' ? 'Family resources saved successfully!' : 'Sumber daya keluarga berhasil disimpan!');
  };

  // Save Business Profile
  const handleSaveBusinessProfile = (e: React.FormEvent) => {
    e.preventDefault();
    const netProfit = Math.max(0, businessPrice - businessCost - businessFee);
    const updatedProfile: UserProfile = {
      ...profile,
      business: {
        ...profile.business,
        name: businessName.trim(),
        product: productName.trim(),
        unitPrice: Math.max(0, businessPrice),
        costPrice: Math.max(0, businessCost),
        additionalCost: Math.max(0, businessFee),
        netProfitPerUnit: netProfit,
        stockAvailable: Math.max(0, stockAvailable),
        dailySalesCapacity: Math.max(1, dailyCapacity),
      },
    };

    onUpdateProfile(updatedProfile);
    onOpportunityActivity?.();
    setBusinessSavedNotice(true);
    setTimeout(() => setBusinessSavedNotice(false), 3000);
    showToast(t.businessSavedSuccess);
  };

  // Send Business Profile values to Calculator
  const handleSendToCalculator = () => {
    setCalcProductName(productName);
    setCalcPrice(businessPrice);
    setCalcCost(businessCost);
    setCalcFee(businessFee);
    setLogProduct(productName);
    setLogPrice(businessPrice);
    setLogCost(businessCost);
    setLogFee(businessFee);
    setActiveSection('pantau');
    showToast(lang === 'en' ? 'Loaded values into sales target calculator!' : 'Nilai usaha berhasil dimuat ke kalkulator target penjualan!');
  };

  // Save Calculator values back to Business Profile
  const handleApplyCalculatorToProfile = () => {
    const netProfit = Math.max(0, calcPrice - calcCost - calcFee);
    setBusinessPrice(calcPrice);
    setBusinessCost(calcCost);
    setBusinessFee(calcFee);
    setProductName(calcProductName);

    const updatedProfile: UserProfile = {
      ...profile,
      business: {
        ...profile.business,
        product: calcProductName.trim(),
        unitPrice: Math.max(0, calcPrice),
        costPrice: Math.max(0, calcCost),
        additionalCost: Math.max(0, calcFee),
        netProfitPerUnit: netProfit,
      },
    };
    onUpdateProfile(updatedProfile);
    showToast(lang === 'en' ? 'Calculator settings saved to business profile!' : 'Simulasi kalkulator berhasil disimpan ke profil usaha!');
  };

  // Toggle Action Plan Checkbox
  const handleToggleTask = (oppId: string, taskIndex: number) => {
    const updated = opportunities.map((opp) => {
      if (opp.id === oppId) {
        const newPlan = opp.actionPlan.map((item, idx) => {
          if (idx === taskIndex) {
            return { ...item, completed: !item.completed };
          }
          return item;
        });
        return { ...opp, actionPlan: newPlan };
      }
      return opp;
    });
    onUpdateOpportunities(updated);
    onOpportunityActivity?.();
  };

  // Record a Sale
  const handleRecordSale = (e: React.FormEvent) => {
    e.preventDefault();
    if (logUnits <= 0) return;

    const breakdown = calculateSaleRecordBreakdown(logUnits, logPrice, logCost, logFee);

    const newSale: BusinessSaleRecord = {
      id: `sale-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
      date: new Date().toISOString().split('T')[0],
      productName: logProduct.trim() || productName,
      unitsSold: logUnits,
      unitPrice: logPrice,
      costPrice: logCost,
      additionalCost: logFee,
      grossRevenue: breakdown.grossRevenue,
      capitalCost: breakdown.capitalCost,
      totalAdditionalCost: breakdown.totalAdditionalCost,
      netProfit: breakdown.netProfit,
      paymentStatus: logPaymentStatus,
      transferredToFamilyCash: false,
      notes: logNotes.trim() || undefined,
    };

    onUpdateSalesRecords([newSale, ...salesRecords]);
    onOpportunityActivity?.();
    setLogNotes('');
    showToast(t.saleLoggedSuccess);
  };

  // Mark pending sale as paid
  const handleMarkAsPaid = (saleId: string) => {
    const updated = salesRecords.map((s) => {
      if (s.id === saleId) {
        return { ...s, paymentStatus: 'paid' as const };
      }
      return s;
    });
    onUpdateSalesRecords(updated);
    showToast(lang === 'en' ? 'Sale marked as paid in cash!' : 'Penjualan berhasil ditandai lunas!');
  };

  // Transfer Net Profit to Family Cashflow
  const handleTransferToFamilyCash = (sale: BusinessSaleRecord) => {
    if (sale.paymentStatus !== 'paid' || sale.transferredToFamilyCash) return;

    // Record as Income in Cashflow
    const description = lang === 'en'
      ? `Business Net Profit: ${sale.productName} (${sale.unitsSold} units)`
      : `Laba Bersih Usaha: ${sale.productName} (${sale.unitsSold} unit)`;

    onRecordQuickIncome(sale.netProfit, description);

    // Update sale record
    const updated = salesRecords.map((s) => {
      if (s.id === sale.id) {
        return { ...s, transferredToFamilyCash: true };
      }
      return s;
    });
    onUpdateSalesRecords(updated);

    showToast(formatI18n(t.depositToFamilyCashSuccess, { amount: formatIDR(sale.netProfit) }));
  };

  // Delete sale record
  const handleDeleteSale = (saleId: string) => {
    const updated = salesRecords.filter((s) => s.id !== saleId);
    onUpdateSalesRecords(updated);
    showToast(lang === 'en' ? 'Sale record removed.' : 'Catatan penjualan dihapus.');
  };

  // Generate Fresh AI Opportunities
  const handleGenerateFreshOpportunities = async () => {
    setIsGenerating(true);
    try {
      const data = await safeFetchJson<{ opportunities?: IncomeOpportunity[] }>(
        '/api/ai/generate-opportunities',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            profile,
            deficitTarget: calcTarget,
            remainingDays: daysRemaining,
            language: lang,
          }),
        },
        lang === 'en' ? 'Failed to fetch AI opportunities' : 'Gagal memuat peluang'
      );
      if (data.opportunities && Array.isArray(data.opportunities)) {
        onUpdateOpportunities(data.opportunities);
        showToast(lang === 'en' ? 'AI generated new tailored opportunities!' : 'Peluang baru berbasis sumber daya berhasil diperbarui!');
      }
    } catch (err) {
      console.error(err);
      showToast(lang === 'en' ? 'Failed to fetch AI opportunities' : 'Gagal memperbarui peluang AI');
    } finally {
      setIsGenerating(false);
    }
  };

  return (
    <div className="space-y-5 pb-24 animate-in fade-in duration-300">
      {/* Toast Notification */}
      {toastMessage && (
        <div className="fixed top-16 left-1/2 -translate-x-1/2 z-50 bg-[#0F382A] text-[#F9F3DC] px-4 py-2 rounded-2xl shadow-lg border border-[#C59B27]/40 text-xs font-semibold flex items-center gap-2 animate-in fade-in slide-in-from-top-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          <span>{toastMessage}</span>
        </div>
      )}

      {/* Main Header & Subtitle */}
      <div>
        <h2 className="text-lg font-bold text-[#0F382A] tracking-tight">{t.opportunityTitle}</h2>
        <p className="text-xs text-[#6B7D74] mt-0.5">
          {t.opportunitySub}
        </p>
      </div>

      {/* Section Switcher Navigation Bar */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1 text-xs no-scrollbar">
        <button
          onClick={() => setActiveSection('all')}
          className={`px-3 py-1.5 rounded-xl font-bold whitespace-nowrap transition-colors ${
            activeSection === 'all'
              ? 'bg-[#0F382A] text-[#F9F3DC] shadow-xs'
              : 'bg-white border border-[#DDD6C5] text-[#4A5D54] hover:bg-[#F0EDE4]'
          }`}
        >
          {t.sectionAll}
        </button>
        <button
          onClick={() => setActiveSection('cari')}
          className={`px-3 py-1.5 rounded-xl font-bold whitespace-nowrap transition-colors ${
            activeSection === 'cari'
              ? 'bg-[#0F382A] text-[#F9F3DC] shadow-xs'
              : 'bg-white border border-[#DDD6C5] text-[#4A5D54] hover:bg-[#F0EDE4]'
          }`}
        >
          {t.sectionACariPeluang}
        </button>
        <button
          onClick={() => setActiveSection('usaha')}
          className={`px-3 py-1.5 rounded-xl font-bold whitespace-nowrap transition-colors ${
            activeSection === 'usaha'
              ? 'bg-[#0F382A] text-[#F9F3DC] shadow-xs'
              : 'bg-white border border-[#DDD6C5] text-[#4A5D54] hover:bg-[#F0EDE4]'
          }`}
        >
          {t.sectionBKelolaUsaha}
        </button>
        <button
          onClick={() => setActiveSection('kemitraan')}
          className={`px-3 py-1.5 rounded-xl font-bold whitespace-nowrap transition-colors ${
            activeSection === 'kemitraan'
              ? 'bg-[#0F382A] text-[#F9F3DC] shadow-xs'
              : 'bg-white border border-[#DDD6C5] text-[#4A5D54] hover:bg-[#F0EDE4]'
          }`}
        >
          {t.sectionCKemitraan}
        </button>
        <button
          onClick={() => setActiveSection('pantau')}
          className={`px-3 py-1.5 rounded-xl font-bold whitespace-nowrap transition-colors ${
            activeSection === 'pantau'
              ? 'bg-[#0F382A] text-[#F9F3DC] shadow-xs'
              : 'bg-white border border-[#DDD6C5] text-[#4A5D54] hover:bg-[#F0EDE4]'
          }`}
        >
          {t.sectionDPantauHasil}
        </button>
      </div>

      {/* ======================================================== */}
      {/* SECTION A: CARI PELUANG USAHA (SUMBER DAYA KELUARGA)     */}
      {/* ======================================================== */}
      {(activeSection === 'all' || activeSection === 'cari') && (
        <section className="space-y-3.5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <span className="w-6 h-6 rounded-lg bg-[#EBF3ED] text-[#0F382A] font-bold text-xs flex items-center justify-center border border-[#D5E8DD]">
                A
              </span>
              <div>
                <h3 className="text-xs sm:text-sm font-bold text-[#0F382A] uppercase tracking-wider">
                  {lang === 'en' ? 'Find Business Opportunities' : 'Cari Peluang Usaha'}
                </h3>
                <p className="text-[10px] text-[#6B7D74]">
                  {lang === 'en' 
                    ? 'Based on available family resources, spare time, and productive equipment.' 
                    : 'Berdasarkan sumber daya keluarga, waktu luang, dan peralatan produktif nyata.'}
                </p>
              </div>
            </div>

            <button
              onClick={() => setIsEditingResources(true)}
              className="text-xs font-semibold px-2.5 py-1.5 rounded-lg bg-[#EBF3ED] text-[#0F382A] hover:bg-[#DEECE1] flex items-center gap-1.5 transition-colors shrink-0"
            >
              <Edit3 className="w-3.5 h-3.5 text-[#C59B27]" />
              <span>{t.resourceProfileBtn}</span>
            </button>
          </div>

          {/* SUMBER DAYA KELUARGA Summary Card */}
          <div className="bg-white rounded-2xl border border-[#DDD6C5] p-4 shadow-xs space-y-3">
            <div className="flex items-start justify-between pb-2 border-b border-[#F0EDE4]">
              <div>
                <h4 className="font-extrabold text-xs text-[#0F382A] tracking-wider uppercase flex items-center gap-1.5">
                  <ShieldCheck className="w-4 h-4 text-[#1C5E43]" />
                  <span>{t.familyResourcesTitle}</span>
                </h4>
                <p className="text-[11px] text-[#55695F] mt-0.5 leading-relaxed">
                  {t.familyResourcesSub}
                </p>
              </div>
            </div>

            {/* Structured Resource Breakdown Grid */}
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 text-xs">
              {/* 1. Modal Siap Pakai */}
              <div className="p-2.5 rounded-xl bg-[#FAF9F5] border border-[#EAE5D8]">
                <div className="flex items-center gap-1.5 text-[10px] text-[#65786D] font-medium mb-1">
                  <Coins className="w-3.5 h-3.5 text-[#C59B27]" />
                  <span>{lang === 'en' ? 'Ready Capital' : 'Modal Siap Pakai'}</span>
                </div>
                <span className="font-bold text-[#0F382A] text-xs block">
                  {profile.availableResources.hasNoCapital || profile.availableResources.availableSmallCapital === 0
                    ? (lang === 'en' ? 'Rp0 (Zero Capital)' : 'Rp0 (Tanpa Modal)')
                    : formatIDR(profile.availableResources.availableSmallCapital)}
                </span>
                <span className="text-[9px] text-[#7A8E83] block mt-0.5">
                  {lang === 'en' ? 'Isolated from living costs' : 'Terpisah dari uang belanja'}
                </span>
              </div>

              {/* 2. Waktu Luang */}
              <div className="p-2.5 rounded-xl bg-[#FAF9F5] border border-[#EAE5D8]">
                <div className="flex items-center gap-1.5 text-[10px] text-[#65786D] font-medium mb-1">
                  <Clock className="w-3.5 h-3.5 text-blue-600" />
                  <span>{lang === 'en' ? 'Spare Time' : 'Waktu Luang'}</span>
                </div>
                <span className="font-bold text-[#0F382A] text-xs block">
                  {profile.availableResources.freeTimeHoursPerDay || 2} {lang === 'en' ? 'hrs/day' : 'jam/hari'}
                </span>
                <span className="text-[9px] text-[#7A8E83] block mt-0.5">
                  ~{profile.availableResources.freeTimeHoursPerWeek || (profile.availableResources.freeTimeHoursPerDay || 2) * 7} {lang === 'en' ? 'hrs/week' : 'jam/minggu'}
                </span>
              </div>

              {/* 3. Kendaraan */}
              <div className="p-2.5 rounded-xl bg-[#FAF9F5] border border-[#EAE5D8]">
                <div className="flex items-center gap-1.5 text-[10px] text-[#65786D] font-medium mb-1">
                  <Truck className="w-3.5 h-3.5 text-emerald-700" />
                  <span>{lang === 'en' ? 'Vehicle' : 'Kendaraan'}</span>
                </div>
                <span className="font-bold text-[#0F382A] text-xs block truncate">
                  {profile.availableResources.hasVehicle
                    ? profile.availableResources.vehicleType || (lang === 'en' ? 'Motorcycle' : 'Sepeda Motor')
                    : (lang === 'en' ? 'None' : 'Tidak Ada')}
                </span>
                <span className="text-[9px] text-[#7A8E83] block mt-0.5">
                  {profile.availableResources.hasVehicle ? (lang === 'en' ? 'Available' : 'Siap pakai') : (lang === 'en' ? 'Home-based only' : 'Hanya dalam rumah')}
                </span>
              </div>

              {/* 4. Alat Rumah Tangga & Dapur */}
              <div className="p-2.5 rounded-xl bg-[#FAF9F5] border border-[#EAE5D8] col-span-2 sm:col-span-1">
                <div className="flex items-center gap-1.5 text-[10px] text-[#65786D] font-medium mb-1">
                  <Package className="w-3.5 h-3.5 text-amber-700" />
                  <span>{lang === 'en' ? 'Kitchen & Household Assets' : 'Alat Rumah Tangga & Dapur'}</span>
                </div>
                <p className="text-[11px] font-semibold text-[#0F382A] line-clamp-2">
                  {(profile.availableResources.householdAssets && profile.availableResources.householdAssets.length > 0)
                    ? profile.availableResources.householdAssets.join(', ')
                    : 'Kompor gas, wajan, kulkas'}
                </p>
              </div>

              {/* 5. Alat Kerja & Produktif */}
              <div className="p-2.5 rounded-xl bg-[#FAF9F5] border border-[#EAE5D8]">
                <div className="flex items-center gap-1.5 text-[10px] text-[#65786D] font-medium mb-1">
                  <Wrench className="w-3.5 h-3.5 text-teal-700" />
                  <span>{lang === 'en' ? 'Work & Productive Tools' : 'Alat Kerja & Produktif'}</span>
                </div>
                <p className="text-[11px] font-semibold text-[#0F382A] line-clamp-2">
                  {(profile.availableResources.workTools && profile.availableResources.workTools.length > 0)
                    ? profile.availableResources.workTools.join(', ')
                    : (profile.availableResources.existingEquipment || ['Smartphone', 'Motor']).join(', ')}
                </p>
              </div>

              {/* 6. Keahlian Anggota Keluarga */}
              <div className="p-2.5 rounded-xl bg-[#FAF9F5] border border-[#EAE5D8]">
                <div className="flex items-center gap-1.5 text-[10px] text-[#65786D] font-medium mb-1">
                  <Sparkles className="w-3.5 h-3.5 text-[#C59B27]" />
                  <span>{lang === 'en' ? 'Family Skills' : 'Keahlian Keluarga'}</span>
                </div>
                <p className="text-[11px] font-semibold text-[#0F382A] line-clamp-2">
                  {profile.skills.length > 0 ? profile.skills.join(', ') : 'Penjualan WA, Membuat Kue'}
                </p>
              </div>
            </div>

            {/* 7. Batasan Operasional */}
            {profile.availableResources.operationalConstraints && profile.availableResources.operationalConstraints.length > 0 && (
              <div className="p-2.5 rounded-xl bg-[#FFF8EB] border border-[#F2DCA5] text-[11px] text-amber-950 flex items-start gap-2">
                <AlertTriangle className="w-3.5 h-3.5 text-amber-700 shrink-0 mt-0.5" />
                <div className="leading-relaxed">
                  <strong>{lang === 'en' ? 'Household Constraints: ' : 'Batasan Operasional: '}</strong>
                  <span>{profile.availableResources.operationalConstraints.join('; ')}</span>
                </div>
              </div>
            )}
          </div>

          {/* AI Grounded Action Plan & Recommendations */}
          <div className="space-y-3 pt-1">
            <div className="flex items-center justify-between">
              <h4 className="text-xs font-bold text-[#0F382A] flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-[#C59B27]" />
                <span>{t.aiActionPlanHeading}</span>
              </h4>
              <button
                onClick={handleGenerateFreshOpportunities}
                disabled={isGenerating}
                className="text-xs text-[#0F382A] font-semibold hover:underline flex items-center gap-1"
              >
                {isGenerating ? (
                  <Loader2 className="w-3 h-3 animate-spin" />
                ) : (
                  <RefreshCw className="w-3 h-3" />
                )}
                <span>{t.refreshStrategyBtn}</span>
              </button>
            </div>

            {opportunities.map((opp) => (
              <div
                key={opp.id}
                className="bg-white rounded-2xl border border-[#E7E2D6] p-4 shadow-xs space-y-3"
              >
                <div className="flex items-start justify-between">
                  <div>
                    <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded bg-[#EBF3ED] text-[#0F382A]">
                      {opp.category === 'existing_business'
                        ? (lang === 'en' ? 'Optimize Existing Business' : 'Optimalisasi Usaha yang Ada')
                        : opp.category === 'service'
                        ? (lang === 'en' ? 'Zero-Capital Service' : 'Jasa Tanpa Modal')
                        : (lang === 'en' ? 'Side Opportunity' : 'Peluang Tambahan')}
                    </span>
                    <h5 className="font-bold text-sm text-[#0F382A] mt-1.5">
                      {opp.title}
                    </h5>
                  </div>
                  <span className="text-xs font-bold text-emerald-700 font-mono-num shrink-0">
                    {lang === 'en' ? 'Potential' : 'Potensi'} ~{formatIDR(opp.estimatedPotential)}
                  </span>
                </div>

                <p className="text-xs text-[#52645B] leading-relaxed">
                  {opp.description}
                </p>

                {/* Assumptions */}
                <div className="p-2.5 rounded-xl bg-[#FAF9F5] border border-[#EBE6DB] text-[11px] text-[#4F6258]">
                  <strong>{t.assumptionsLabel}</strong> {opp.assumptions}
                </div>

                {/* Step-by-Step Action Plan with Interactive Checkboxes */}
                <div className="space-y-2 pt-1">
                  <span className="text-[11px] font-bold text-[#0F382A] block">
                    {t.stepByStepPlan}
                  </span>
                  <div className="space-y-1.5">
                    {opp.actionPlan.map((step, idx) => (
                      <div
                        key={idx}
                        onClick={() => handleToggleTask(opp.id, idx)}
                        className={`p-2.5 rounded-xl border flex items-start gap-2.5 cursor-pointer transition-colors ${
                          step.completed
                            ? 'bg-[#F2EFE8] border-[#E0D8C8] opacity-70'
                            : 'bg-white border-[#E7E2D6] hover:bg-[#FAF9F5]'
                        }`}
                      >
                        <button
                          type="button"
                          className="mt-0.5 shrink-0 text-[#0F382A]"
                        >
                          {step.completed ? (
                            <CheckCircle2 className="w-4 h-4 text-emerald-700" />
                          ) : (
                            <Circle className="w-4 h-4 text-[#A89F8B]" />
                          )}
                        </button>
                        <div className="min-w-0 text-xs">
                          <span className={`font-semibold mr-1.5 ${
                            step.completed ? 'text-[#7A8E83]' : 'text-[#0F382A]'
                          }`}>
                            {step.day}:
                          </span>
                          <span className={`${
                            step.completed ? 'line-through text-[#7A8E83]' : 'text-[#192A24]'
                          }`}>
                            {step.task}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* ======================================================== */}
      {/* SECTION B: KELOLA USAHA SAYA (PROFIL USAHA & PRODUK)     */}
      {/* ======================================================== */}
      {(activeSection === 'all' || activeSection === 'usaha') && (
        <section className="space-y-3.5 pt-2">
          <div className="flex items-center gap-2">
            <span className="w-6 h-6 rounded-lg bg-[#EBF3ED] text-[#0F382A] font-bold text-xs flex items-center justify-center border border-[#D5E8DD]">
              B
            </span>
            <div>
              <h3 className="text-xs sm:text-sm font-bold text-[#0F382A] uppercase tracking-wider">
                {t.businessSectionTitle}
              </h3>
              <p className="text-[10px] text-[#6B7D74]">
                {t.businessSectionSub}
              </p>
            </div>
          </div>

          <form onSubmit={handleSaveBusinessProfile} className="bg-white rounded-2xl border border-[#DDD6C5] p-4 shadow-xs space-y-3.5">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div>
                <label className="font-semibold text-[#4A5D54] block mb-1">
                  {t.businessNameLabel}
                </label>
                <input
                  type="text"
                  value={businessName}
                  onChange={(e) => setBusinessName(e.target.value)}
                  placeholder={t.businessNamePlaceholder}
                  className="w-full p-2.5 rounded-xl border border-[#D5CEBD] bg-[#FAF9F5] font-semibold text-[#0F382A]"
                />
              </div>

              <div>
                <label className="font-semibold text-[#4A5D54] block mb-1">
                  {t.primaryProductLabel}
                </label>
                <input
                  type="text"
                  value={productName}
                  onChange={(e) => setProductName(e.target.value)}
                  placeholder="Parfum Spray 50ml"
                  className="w-full p-2.5 rounded-xl border border-[#D5CEBD] bg-[#FAF9F5] font-semibold text-[#0F382A]"
                />
              </div>
            </div>

            {/* Financial Parameters for Business */}
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 text-xs pt-1">
              <div>
                <label className="font-semibold text-[#4A5D54] block mb-1">
                  {t.sellingPriceLabel}
                </label>
                <input
                  type="number"
                  min="0"
                  value={businessPrice}
                  onChange={(e) => setBusinessPrice(Math.max(0, Number(e.target.value) || 0))}
                  className="w-full p-2 rounded-xl border border-[#D5CEBD] bg-[#FAF9F5] font-bold text-[#0F382A]"
                />
              </div>

              <div>
                <label className="font-semibold text-[#4A5D54] block mb-1">
                  {t.costPriceLabel}
                </label>
                <input
                  type="number"
                  min="0"
                  value={businessCost}
                  onChange={(e) => setBusinessCost(Math.max(0, Number(e.target.value) || 0))}
                  className="w-full p-2 rounded-xl border border-[#D5CEBD] bg-[#FAF9F5] font-bold text-amber-900"
                />
              </div>

              <div>
                <label className="font-semibold text-[#4A5D54] block mb-1">
                  {t.additionalCostLabel}
                </label>
                <input
                  type="number"
                  min="0"
                  value={businessFee}
                  onChange={(e) => setBusinessFee(Math.max(0, Number(e.target.value) || 0))}
                  className="w-full p-2 rounded-xl border border-[#D5CEBD] bg-[#FAF9F5] font-bold text-rose-900"
                />
              </div>

              <div>
                <label className="font-semibold text-[#4A5D54] block mb-1">
                  {t.stockAvailableLabel}
                </label>
                <input
                  type="number"
                  min="0"
                  value={stockAvailable}
                  onChange={(e) => setStockAvailable(Math.max(0, Number(e.target.value) || 0))}
                  className="w-full p-2 rounded-xl border border-[#D5CEBD] bg-[#FAF9F5] font-bold text-[#0F382A]"
                />
              </div>

              <div>
                <label className="font-semibold text-[#4A5D54] block mb-1">
                  {t.dailyCapacityLabel}
                </label>
                <input
                  type="number"
                  min="1"
                  value={dailyCapacity}
                  onChange={(e) => setDailyCapacity(Math.max(1, Number(e.target.value) || 1))}
                  className="w-full p-2 rounded-xl border border-[#D5CEBD] bg-[#FAF9F5] font-bold text-[#0F382A]"
                />
              </div>

              <div className="flex flex-col justify-end">
                <div className="p-2 rounded-xl bg-[#F0F7F3] border border-[#D5E8DD] text-[11px]">
                  <span className="text-[#65786D] block">{t.netProfitPerUnitDisplay}</span>
                  <span className={`font-bold ${businessNetProfitPerUnit > 0 ? 'text-emerald-800' : 'text-rose-700'}`}>
                    {formatIDR(businessNetProfitPerUnit)} ({businessMarginPercent}%)
                  </span>
                </div>
              </div>
            </div>

            {/* Actions for Business Profile */}
            <div className="flex flex-col sm:flex-row items-center justify-between gap-2 pt-2 border-t border-[#F0EDE4]">
              <button
                type="button"
                onClick={handleSendToCalculator}
                className="w-full sm:w-auto py-2 px-3.5 rounded-xl border border-[#1C5E43] text-[#0F382A] hover:bg-[#EBF3ED] font-semibold text-xs flex items-center justify-center gap-1.5 transition-colors"
              >
                <Calculator className="w-3.5 h-3.5 text-[#C59B27]" />
                <span>{t.sendToCalculatorBtn}</span>
              </button>

              <button
                type="submit"
                className="w-full sm:w-auto py-2 px-4 rounded-xl bg-[#0F382A] hover:bg-[#164D3B] text-[#F9F3DC] font-bold text-xs flex items-center justify-center gap-1.5 shadow-xs transition-colors"
              >
                <Check className="w-3.5 h-3.5" />
                <span>{t.saveBusinessProfileBtn}</span>
              </button>
            </div>
          </form>
        </section>
      )}

      {/* ======================================================== */}
      {/* SECTION C: PELUANG KEMITRAAN (SEMBAKO & PPOB)            */}
      {/* ======================================================== */}
      {(activeSection === 'all' || activeSection === 'kemitraan') && (
        <section className="space-y-3.5 pt-2">
          <div className="flex items-center gap-2">
            <span className="w-6 h-6 rounded-lg bg-[#EBF3ED] text-[#0F382A] font-bold text-xs flex items-center justify-center border border-[#D5E8DD]">
              C
            </span>
            <div>
              <h3 className="text-xs sm:text-sm font-bold text-[#0F382A] uppercase tracking-wider flex items-center gap-1.5">
                <ShoppingBag className="w-4 h-4 text-[#C59B27]" />
                <span>{t.partnerRecommendationsTitle}</span>
              </h3>
              <p className="text-[10px] text-[#6B7D74]">
                {t.partnerRecommendationsSub}
              </p>
            </div>
          </div>

          {/* Empathetic Financial Caution Banner */}
          <div className="p-3.5 rounded-2xl bg-[#FFF8EB] border border-[#F2DCA5] text-amber-950 text-xs flex items-start gap-2.5 shadow-2xs">
            <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
            <div className="text-[11px] leading-relaxed">
              <span className="font-bold">{t.partnerCautionTitle}</span> {t.partnerCautionDesc}
            </div>
          </div>

          {/* 2 Partner Opportunity Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {/* PELUANG 1 — DISTRIBUTOR SEMBAKO PROMO */}
            <div className="bg-white rounded-2xl border border-[#DDD6C5] p-4 shadow-xs space-y-3 flex flex-col justify-between hover:border-[#1C5E43] transition-all">
              <div className="space-y-2">
                <div className="flex items-start justify-between gap-1.5">
                  <div className="flex items-center gap-1.5">
                    <div className="w-7 h-7 rounded-lg bg-emerald-50 text-emerald-800 border border-emerald-200 flex items-center justify-center shrink-0">
                      <ShoppingBag className="w-3.5 h-3.5 text-[#1C5E43]" />
                    </div>
                    <h4 className="font-bold text-xs sm:text-sm text-[#0F382A]">
                      {t.partnerCard1Title}
                    </h4>
                  </div>
                </div>

                <span className="inline-block text-[9px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-amber-100 text-amber-900 border border-amber-300">
                  {t.partnerCard1Badge}
                </span>

                <p className="text-xs text-[#4A5D54] leading-relaxed">
                  {t.partnerCard1Desc}
                </p>

                <div className="p-2.5 rounded-xl bg-[#FAF9F5] border border-[#EAE5D8] space-y-1 text-[11px]">
                  <div className="flex justify-between">
                    <span className="text-[#65786D]">{t.partnerCard1CommissionLabel}</span>
                    <span className="font-bold text-emerald-800">{t.partnerCard1CommissionVal}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[#65786D]">{t.partnerCard1CapitalLabel}</span>
                    <span className="font-semibold text-[#0F382A]">{t.partnerCard1CapitalVal}</span>
                  </div>
                </div>
              </div>

              <button
                onClick={() => setActivePartnerModal('reseller_sembako')}
                className="w-full py-2.5 px-3 rounded-xl bg-[#0F382A] hover:bg-[#184F3B] text-[#F9F3DC] font-bold text-xs flex items-center justify-center gap-1.5 transition-colors shadow-2xs mt-2"
              >
                <span>{t.partnerCard1Cta}</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>

            {/* PELUANG 2 — KEAGENAN PPOB/PULSA */}
            <div className="bg-white rounded-2xl border border-[#DDD6C5] p-4 shadow-xs space-y-3 flex flex-col justify-between hover:border-[#1C5E43] transition-all">
              <div className="space-y-2">
                <div className="flex items-start justify-between gap-1.5">
                  <div className="flex items-center gap-1.5">
                    <div className="w-7 h-7 rounded-lg bg-blue-50 text-blue-800 border border-blue-200 flex items-center justify-center shrink-0">
                      <Smartphone className="w-3.5 h-3.5 text-blue-700" />
                    </div>
                    <h4 className="font-bold text-xs sm:text-sm text-[#0F382A]">
                      {t.partnerCard2Title}
                    </h4>
                  </div>
                </div>

                <span className="inline-block text-[9px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-blue-100 text-blue-900 border border-blue-300">
                  {t.partnerCard2Badge}
                </span>

                <p className="text-xs text-[#4A5D54] leading-relaxed">
                  {t.partnerCard2Desc}
                </p>

                <div className="p-2.5 rounded-xl bg-[#FAF9F5] border border-[#EAE5D8] space-y-1 text-[11px]">
                  <div className="flex justify-between">
                    <span className="text-[#65786D]">{t.partnerCard2ProfitLabel}</span>
                    <span className="font-bold text-emerald-800">{t.partnerCard2ProfitVal}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[#65786D]">{t.partnerCard2ReqLabel}</span>
                    <span className="font-semibold text-amber-900">{t.partnerCard2ReqVal}</span>
                  </div>
                </div>
              </div>

              <button
                onClick={() => setActivePartnerModal('keagenan_ppob')}
                className="w-full py-2.5 px-3 rounded-xl bg-[#1C5E43] hover:bg-[#237554] text-[#F9F3DC] font-bold text-xs flex items-center justify-center gap-1.5 transition-colors shadow-2xs mt-2"
              >
                <span>{t.partnerCard2Cta}</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </section>
      )}

      {/* ======================================================== */}
      {/* SECTION D: PANTAU HASIL (DEFISIT, KALKULATOR & REALISASI) */}
      {/* ======================================================== */}
      {(activeSection === 'all' || activeSection === 'pantau') && (
        <section className="space-y-4 pt-2">
          <div className="flex items-center gap-2">
            <span className="w-6 h-6 rounded-lg bg-[#EBF3ED] text-[#0F382A] font-bold text-xs flex items-center justify-center border border-[#D5E8DD]">
              D
            </span>
            <div>
              <h3 className="text-xs sm:text-sm font-bold text-[#0F382A] uppercase tracking-wider flex items-center gap-1.5">
                <TrendingUp className="w-4 h-4 text-[#C59B27]" />
                <span>{t.trackSectionTitle}</span>
              </h3>
              <p className="text-[10px] text-[#6B7D74]">
                {t.trackSectionSub}
              </p>
            </div>
          </div>

          {/* D.1 DEFICIT TARGET CLOSURE PROGRESS CARD */}
          <div className="bg-white rounded-2xl border border-[#DDD6C5] p-4 shadow-xs space-y-3.5">
            <div className="flex items-start justify-between">
              <div>
                <span className="text-[10px] font-bold text-[#71847A] uppercase tracking-wider block">
                  {t.deficitTargetCardTitle}
                </span>
                <div className="flex items-baseline gap-2 mt-1">
                  <span className="text-xl sm:text-2xl font-black text-[#0F382A] font-display">
                    {formatIDR(deficitProgress.deficitTarget)}
                  </span>
                  {deficitProgress.isClosed && (
                    <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 font-bold text-[10px] border border-emerald-300">
                      {t.deficitClosedSuccessBadge}
                    </span>
                  )}
                </div>
              </div>

              <div className="text-right">
                <span className="text-[11px] font-bold text-emerald-800 block">
                  {deficitProgress.progressPercentage}%
                </span>
                <span className="text-[10px] text-[#71847A]">
                  {lang === 'en' ? 'Closed' : 'Tertutup'}
                </span>
              </div>
            </div>

            {/* Visual Progress Bar */}
            <div className="w-full bg-[#EAE5D8] h-3 rounded-full overflow-hidden p-0.5">
              <div 
                className="bg-gradient-to-r from-emerald-600 to-teal-500 h-full rounded-full transition-all duration-500"
                style={{ width: `${deficitProgress.progressPercentage}%` }}
              />
            </div>

            {/* 4 Essential Deficit Progress Metrics */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
              <div className="p-2.5 rounded-xl bg-emerald-50/70 border border-emerald-200">
                <span className="text-[10px] text-emerald-900 block font-medium">
                  {t.realizedPaidNetProfitLabel}
                </span>
                <span className="font-extrabold text-emerald-800 text-xs sm:text-sm block mt-0.5 truncate">
                  {formatIDR(deficitProgress.realizedNetProfitPaid)}
                </span>
                <span className="text-[9px] text-emerald-700">
                  {lang === 'en' ? 'Cash collected' : 'Tunai lunas'}
                </span>
              </div>

              <div className="p-2.5 rounded-xl bg-[#FAF9F5] border border-[#EAE5D8]">
                <span className="text-[10px] text-[#65786D] block font-medium">
                  {t.remainingDeficitLabel}
                </span>
                <span className="font-extrabold text-rose-800 text-xs sm:text-sm block mt-0.5 truncate">
                  {formatIDR(deficitProgress.remainingDeficit)}
                </span>
                <span className="text-[9px] text-[#7A8E83]">
                  {lang === 'en' ? 'Need to earn' : 'Sisa target'}
                </span>
              </div>

              <div className="p-2.5 rounded-xl bg-[#FAF9F5] border border-[#EAE5D8]">
                <span className="text-[10px] text-[#65786D] block font-medium">
                  {t.pendingNetProfitLabel}
                </span>
                <span className="font-extrabold text-amber-900 text-xs sm:text-sm block mt-0.5 truncate">
                  {formatIDR(deficitProgress.pendingNetProfit)}
                </span>
                <span className="text-[9px] text-amber-800">
                  {lang === 'en' ? 'Uncollected (Piutang)' : 'Belum cair'}
                </span>
              </div>

              <div className="p-2.5 rounded-xl bg-[#FAF9F5] border border-[#EAE5D8]">
                <span className="text-[10px] text-[#65786D] block font-medium">
                  {t.estimatedDaysToCloseLabel}
                </span>
                <span className="font-extrabold text-[#0F382A] text-xs sm:text-sm block mt-0.5">
                  {deficitProgress.estimatedDaysToClose !== null
                    ? `${deficitProgress.estimatedDaysToClose} ${lang === 'en' ? 'days' : 'hari'}`
                    : (lang === 'en' ? 'Indefinite' : 'Tidak terhingga')}
                </span>
                <span className="text-[9px] text-[#7A8E83]">
                  ~{formatIDR(estimatedDailyNetProfit)}/{lang === 'en' ? 'day' : 'hari'}
                </span>
              </div>
            </div>

            {/* Strict Cashflow Reminder */}
            <div className="p-3 rounded-xl bg-[#F0F7F3] border border-[#D5E8DD] text-[11px] text-[#224433] leading-relaxed flex items-start gap-2">
              <ShieldCheck className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
              <span>{t.strictCashflowReminder}</span>
            </div>
          </div>

          {/* D.2 ENHANCED SALES TARGET CALCULATOR (ISOLATED SIMULATION) */}
          <div className="bg-white rounded-2xl border border-[#DDD6C5] p-4 shadow-xs space-y-4">
            <div className="flex items-center justify-between pb-2 border-b border-[#F0EDE4]">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-xl bg-[#EBF3ED] text-[#0F382A] flex items-center justify-center">
                  <Calculator className="w-4 h-4 text-[#C59B27]" />
                </div>
                <div>
                  <h4 className="text-xs font-bold text-[#0F382A]">{t.salesCalcTitle}</h4>
                  <p className="text-[10px] text-[#71847A]">
                    {t.salesCalcSub}
                  </p>
                </div>
              </div>
            </div>

            {/* 5 Explicit User Inputs for Calculation Engine */}
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 text-xs">
              <div>
                <label className="font-semibold text-[#4A5D54] block mb-1">
                  {t.inputTargetAmount}
                </label>
                <input
                  type="number"
                  min="0"
                  value={calcTarget}
                  onChange={(e) => setCalcTarget(Math.max(0, Number(e.target.value) || 0))}
                  className="w-full p-2 rounded-xl border border-[#D5CEBD] font-bold text-[#0F382A] bg-[#FAF9F5]"
                />
              </div>

              <div>
                <label className="font-semibold text-[#4A5D54] block mb-1">
                  {t.inputDaysAvailable}
                </label>
                <input
                  type="number"
                  min="1"
                  value={daysRemaining}
                  onChange={(e) => setDaysRemaining(Math.max(1, Number(e.target.value) || 1))}
                  className="w-full p-2 rounded-xl border border-[#D5CEBD] font-bold text-[#0F382A] bg-[#FAF9F5]"
                />
              </div>

              <div className="col-span-2 sm:col-span-1">
                <label className="font-semibold text-[#4A5D54] block mb-1">
                  {t.inputSellingPrice}
                </label>
                <input
                  type="number"
                  min="0"
                  value={calcPrice}
                  onChange={(e) => setCalcPrice(Math.max(0, Number(e.target.value) || 0))}
                  className="w-full p-2 rounded-xl border border-[#D5CEBD] font-bold text-[#0F382A] bg-[#FAF9F5]"
                />
              </div>

              <div>
                <label className="font-semibold text-[#4A5D54] block mb-1">
                  {t.inputCostPerUnit}
                </label>
                <input
                  type="number"
                  min="0"
                  value={calcCost}
                  onChange={(e) => setCalcCost(Math.max(0, Number(e.target.value) || 0))}
                  className="w-full p-2 rounded-xl border border-[#D5CEBD] font-bold text-amber-900 bg-[#FAF9F5]"
                />
              </div>

              <div>
                <label className="font-semibold text-[#4A5D54] block mb-1">
                  {t.inputAdditionalFee}
                </label>
                <input
                  type="number"
                  min="0"
                  value={calcFee}
                  onChange={(e) => setCalcFee(Math.max(0, Number(e.target.value) || 0))}
                  placeholder={t.inputFeePlaceholder}
                  className="w-full p-2 rounded-xl border border-[#D5CEBD] font-bold text-rose-900 bg-[#FAF9F5]"
                />
              </div>

              <div className="col-span-2 sm:col-span-1 flex flex-col justify-end">
                <div className="p-2 rounded-xl bg-[#F0F7F3] border border-[#D5E8DD] text-[11px]">
                  <span className="text-[#65786D] block">{t.netProfitPerUnitDisplay}</span>
                  <span className={`font-bold ${calculationPlan.netProfitPerUnit > 0 ? 'text-emerald-800' : 'text-rose-700'}`}>
                    {formatIDR(calculationPlan.netProfitPerUnit)} ({calculationPlan.profitMarginPercent}%)
                  </span>
                </div>
              </div>
            </div>

            {/* Calculation Result Hero Card */}
            <div className="p-4 rounded-2xl bg-gradient-to-br from-[#0F382A] via-[#144734] to-[#1C5E43] text-[#F7F5EE] space-y-3.5 shadow-md">
              <div className="flex items-baseline justify-between">
                <span className="text-xs text-[#C8DBD1] font-medium">{t.dailySalesTargetTitle}</span>
                <div className="text-right">
                  <span className="text-2xl sm:text-3xl font-extrabold text-[#F9F3DC] font-display">
                    {calculationPlan.dailyTargetUnits} {t.unitsPerDay}
                  </span>
                  <span className="text-[11px] text-[#A9C1B5] block mt-0.5">
                    {formatI18n(t.totalUnitsInDays, { units: calculationPlan.totalUnitsNeeded, days: daysRemaining })}
                  </span>
                </div>
              </div>

              {/* Differentiated Metrics: Omzet vs Gross Profit vs Net Profit */}
              <div className="grid grid-cols-3 gap-2 pt-2 border-t border-[#25684C] text-xs">
                <div className="p-2 rounded-xl bg-black/25">
                  <span className="text-[10px] text-[#A9C1B5] block">{t.projectedOmzet}</span>
                  <span className="font-bold text-[#F9F3DC] block text-[11px] sm:text-xs truncate">
                    {formatIDR(calculationPlan.projectedRevenue)}
                  </span>
                  <span className="text-[9px] text-[#8EAFA0]">{t.grossValue}</span>
                </div>

                <div className="p-2 rounded-xl bg-black/25">
                  <span className="text-[10px] text-[#A9C1B5] block">{t.grossProfitLabel}</span>
                  <span className="font-bold text-[#F9F3DC] block text-[11px] sm:text-xs truncate">
                    {formatIDR(calculationPlan.projectedGrossProfit)}
                  </span>
                  <span className="text-[9px] text-[#8EAFA0]">{t.beforeTxCosts}</span>
                </div>

                <div className="p-2 rounded-xl bg-emerald-950/40 border border-emerald-500/30">
                  <span className="text-[10px] text-emerald-300 font-bold block">{t.netProfitLabel}</span>
                  <span className="font-extrabold text-emerald-200 block text-[11px] sm:text-xs truncate">
                    {formatIDR(calculationPlan.projectedNetProfit)}
                  </span>
                  <span className="text-[9px] text-emerald-400">~{formatIDR(calculationPlan.dailyNetProfitTarget)}/{lang === 'en' ? 'day' : 'hari'}</span>
                </div>
              </div>

              {/* Capital & Cost Breakdown */}
              <div className="p-2.5 rounded-xl bg-[#09251C]/60 border border-[#27644B] text-[10px] text-[#C8DBD1] space-y-1">
                <div className="flex justify-between">
                  <span>{t.stockCapitalRequired}</span>
                  <span className="font-semibold text-white">{formatIDR(calculationPlan.projectedCapitalRequired)}</span>
                </div>
                {calculationPlan.projectedTransactionCosts > 0 && (
                  <div className="flex justify-between text-rose-300">
                    <span>{t.totalTxCosts}</span>
                    <span className="font-semibold">-{formatIDR(calculationPlan.projectedTransactionCosts)}</span>
                  </div>
                )}
              </div>

              {/* Feasibility Assessment & Alternatives */}
              <div className={`p-3 rounded-xl border text-xs space-y-1.5 ${
                calculationPlan.isFeasible 
                  ? 'bg-[#184F39]/80 border-emerald-400/40 text-emerald-100'
                  : 'bg-rose-950/70 border-rose-400/50 text-rose-100'
              }`}>
                <div className="flex items-center gap-1.5 font-bold">
                  {calculationPlan.isFeasible ? (
                    <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                  ) : (
                    <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0" />
                  )}
                  <span>{calculationPlan.isFeasible ? t.feasibilityRealistic : t.feasibilityAdjust}</span>
                </div>

                <p className="text-[11px] leading-relaxed text-[#D8E6DF]">
                  {calculationPlan.feasibilityExplanation}
                </p>

                {calculationPlan.recommendedAlternatives.length > 0 && (
                  <div className="pt-2 border-t border-white/10 space-y-1 text-[10px]">
                    <strong className="block text-[#F9F3DC]">{t.alternativesHeading}</strong>
                    {calculationPlan.recommendedAlternatives.map((alt, idx) => (
                      <div key={idx} className="flex items-start gap-1.5 text-[#C8DBD1]">
                        <span className="text-[#C59B27]">•</span>
                        <span>{alt}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Apply Calculator to Business Profile Button */}
              <div className="pt-2 flex justify-end">
                <button
                  type="button"
                  onClick={handleApplyCalculatorToProfile}
                  className="py-1.5 px-3 rounded-xl bg-white/15 hover:bg-white/25 text-[#F9F3DC] text-xs font-semibold flex items-center gap-1.5 transition-colors border border-white/20"
                >
                  <Check className="w-3.5 h-3.5 text-[#C59B27]" />
                  <span>{t.applyToProfileBtn}</span>
                </button>
              </div>
            </div>
          </div>

          {/* D.3 PENCATATAN REALISASI HASIL PENJUALAN (SALES LOGGER & HISTORY) */}
          <div className="bg-white rounded-2xl border border-[#DDD6C5] p-4 shadow-xs space-y-4">
            <div className="flex items-center justify-between pb-2 border-b border-[#F0EDE4]">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-xl bg-[#EBF3ED] text-[#0F382A] flex items-center justify-center">
                  <Coins className="w-4 h-4 text-[#C59B27]" />
                </div>
                <div>
                  <h4 className="text-xs font-bold text-[#0F382A]">{t.salesLoggerTitle}</h4>
                  <p className="text-[10px] text-[#71847A]">
                    {t.salesLoggerSub}
                  </p>
                </div>
              </div>
            </div>

            {/* Sales Logger Form */}
            <form onSubmit={handleRecordSale} className="p-3.5 rounded-2xl bg-[#FAF9F5] border border-[#E7E2D6] space-y-3">
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 text-xs">
                <div className="col-span-2 sm:col-span-1">
                  <label className="font-semibold text-[#4A5D54] block mb-1">
                    {t.saleProductNameLabel}
                  </label>
                  <input
                    type="text"
                    value={logProduct}
                    onChange={(e) => setLogProduct(e.target.value)}
                    placeholder="Parfum Spray 50ml"
                    className="w-full p-2 rounded-xl border border-[#D5CEBD] bg-white font-semibold text-[#0F382A]"
                  />
                </div>

                <div>
                  <label className="font-semibold text-[#4A5D54] block mb-1">
                    {t.saleUnitsSoldLabel}
                  </label>
                  <input
                    type="number"
                    min="1"
                    value={logUnits}
                    onChange={(e) => setLogUnits(Math.max(1, Number(e.target.value) || 1))}
                    className="w-full p-2 rounded-xl border border-[#D5CEBD] bg-white font-bold text-[#0F382A]"
                  />
                </div>

                <div>
                  <label className="font-semibold text-[#4A5D54] block mb-1">
                    {t.salePaymentStatusLabel}
                  </label>
                  <select
                    value={logPaymentStatus}
                    onChange={(e) => setLogPaymentStatus(e.target.value as 'paid' | 'pending')}
                    className="w-full p-2 rounded-xl border border-[#D5CEBD] bg-white font-semibold text-[#0F382A]"
                  >
                    <option value="paid">{t.paymentPaidOption}</option>
                    <option value="pending">{t.paymentPendingOption}</option>
                  </select>
                </div>

                <div>
                  <label className="font-semibold text-[#4A5D54] block mb-1">
                    {t.sellingPriceLabel}
                  </label>
                  <input
                    type="number"
                    min="0"
                    value={logPrice}
                    onChange={(e) => setLogPrice(Math.max(0, Number(e.target.value) || 0))}
                    className="w-full p-2 rounded-xl border border-[#D5CEBD] bg-white text-[#0F382A]"
                  />
                </div>

                <div>
                  <label className="font-semibold text-[#4A5D54] block mb-1">
                    {t.costPriceLabel}
                  </label>
                  <input
                    type="number"
                    min="0"
                    value={logCost}
                    onChange={(e) => setLogCost(Math.max(0, Number(e.target.value) || 0))}
                    className="w-full p-2 rounded-xl border border-[#D5CEBD] bg-white text-amber-900"
                  />
                </div>

                <div>
                  <label className="font-semibold text-[#4A5D54] block mb-1">
                    {t.additionalCostLabel}
                  </label>
                  <input
                    type="number"
                    min="0"
                    value={logFee}
                    onChange={(e) => setLogFee(Math.max(0, Number(e.target.value) || 0))}
                    className="w-full p-2 rounded-xl border border-[#D5CEBD] bg-white text-rose-900"
                  />
                </div>
              </div>

              {/* Notes Input */}
              <div className="text-xs">
                <label className="font-semibold text-[#4A5D54] block mb-1">
                  {t.saleNotesLabel}
                </label>
                <input
                  type="text"
                  value={logNotes}
                  onChange={(e) => setLogNotes(e.target.value)}
                  placeholder={t.saleNotesPlaceholder}
                  className="w-full p-2 rounded-xl border border-[#D5CEBD] bg-white text-[#0F382A]"
                />
              </div>

              {/* Real-time Calculation Breakdown Preview */}
              {(() => {
                const preview = calculateSaleRecordBreakdown(logUnits, logPrice, logCost, logFee);
                return (
                  <div className="p-2.5 rounded-xl bg-white border border-[#DDD6C5] flex items-center justify-between text-xs">
                    <div className="space-x-2">
                      <span className="text-[#65786D]">
                        {t.omzetColumn}: <strong>{formatIDR(preview.grossRevenue)}</strong>
                      </span>
                      <span className="text-amber-800">
                        {t.hppColumn}: <strong>{formatIDR(preview.capitalCost)}</strong>
                      </span>
                      <span className="text-emerald-800 font-bold">
                        {t.netProfitColumn}: {formatIDR(preview.netProfit)}
                      </span>
                    </div>

                    <button
                      type="submit"
                      className="py-1.5 px-3.5 rounded-xl bg-[#0F382A] hover:bg-[#164D3B] text-[#F9F3DC] font-bold text-xs flex items-center gap-1.5 shadow-xs transition-colors shrink-0"
                    >
                      <PlusCircle className="w-3.5 h-3.5 text-[#C59B27]" />
                      <span>{t.recordSaleBtn}</span>
                    </button>
                  </div>
                );
              })()}
            </form>

            {/* Sales History List */}
            <div className="space-y-2.5">
              <h5 className="font-bold text-xs text-[#0F382A] uppercase tracking-wider">
                {t.salesHistoryHeading} ({salesRecords.length})
              </h5>

              {salesRecords.length === 0 ? (
                <div className="p-4 rounded-xl bg-[#FAF9F5] border border-dashed border-[#DDD6C5] text-center text-xs text-[#7A8E83]">
                  {t.emptySalesHistory}
                </div>
              ) : (
                <div className="space-y-2">
                  {salesRecords.map((sale) => (
                    <div
                      key={sale.id}
                      className="p-3 rounded-2xl border border-[#E7E2D6] bg-white hover:border-[#1C5E43] transition-all space-y-2 shadow-2xs"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="flex items-center gap-2">
                            <h6 className="font-bold text-xs text-[#0F382A]">
                              {sale.productName}
                            </h6>
                            <span className="text-[10px] text-[#71847A] font-medium">
                              ({sale.unitsSold} {lang === 'en' ? 'units' : 'unit'})
                            </span>
                          </div>
                          <span className="text-[10px] text-[#8C9E94] block mt-0.5">
                            {sale.date} {sale.notes ? `• ${sale.notes}` : ''}
                          </span>
                        </div>

                        {/* Status Badge */}
                        <div className="flex items-center gap-1.5 shrink-0">
                          {sale.paymentStatus === 'paid' ? (
                            <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 font-bold text-[10px] border border-emerald-300">
                              {t.paidBadge}
                            </span>
                          ) : (
                            <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-900 font-bold text-[10px] border border-amber-300">
                              {t.pendingBadge}
                            </span>
                          )}

                          <button
                            onClick={() => handleDeleteSale(sale.id)}
                            className="p-1 rounded-lg text-[#9BAEA4] hover:text-rose-700 hover:bg-rose-50 transition-colors"
                            title={t.deleteSaleAction}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>

                      {/* Financial Breakdown Numbers */}
                      <div className="grid grid-cols-3 gap-2 p-2 rounded-xl bg-[#FAF9F5] border border-[#EAE5D8] text-[11px]">
                        <div>
                          <span className="text-[9px] text-[#71847A] block">{t.omzetColumn}</span>
                          <span className="font-bold text-[#0F382A]">{formatIDR(sale.grossRevenue)}</span>
                        </div>
                        <div>
                          <span className="text-[9px] text-amber-800 block">{t.hppColumn}</span>
                          <span className="font-bold text-amber-900">{formatIDR(sale.capitalCost)}</span>
                        </div>
                        <div>
                          <span className="text-[9px] text-emerald-700 block font-semibold">{t.netProfitColumn}</span>
                          <span className="font-extrabold text-emerald-800">{formatIDR(sale.netProfit)}</span>
                        </div>
                      </div>

                      {/* Actions: Mark Paid / Transfer to Family Cash */}
                      <div className="flex items-center justify-end gap-2 pt-1">
                        {sale.paymentStatus === 'pending' && (
                          <button
                            onClick={() => handleMarkAsPaid(sale.id)}
                            className="py-1 px-2.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white font-bold text-[10px] flex items-center gap-1 transition-colors"
                          >
                            <Check className="w-3 h-3" />
                            <span>{t.markAsPaidAction}</span>
                          </button>
                        )}

                        {sale.paymentStatus === 'paid' && !sale.transferredToFamilyCash && (
                          <button
                            onClick={() => handleTransferToFamilyCash(sale)}
                            className="py-1 px-3 rounded-xl bg-[#0F382A] hover:bg-[#164D3B] text-[#F9F3DC] font-bold text-[10px] flex items-center gap-1.5 transition-colors shadow-2xs"
                          >
                            <DollarSign className="w-3 h-3 text-[#C59B27]" />
                            <span>{t.transferToCashAction}</span>
                          </button>
                        )}

                        {sale.transferredToFamilyCash && (
                          <span className="text-[10px] font-semibold text-emerald-700 flex items-center gap-1">
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            <span>{t.transferredToCashBadge}</span>
                          </span>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </section>
      )}

      {/* ======================================================== */}
      {/* SUMBER DAYA KELUARGA MODAL / DRAWER                      */}
      {/* ======================================================== */}
      {isEditingResources && (
        <div 
          role="dialog"
          aria-modal="true"
          aria-labelledby={resourceDrawerTitleId}
          className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/70 backdrop-blur-xs animate-in fade-in duration-200"
        >
          <div className="bg-[#FAF9F5] w-full max-w-lg rounded-3xl shadow-2xl border border-[#DCD5C4] flex flex-col overflow-hidden text-[#192A24] max-h-[90vh]">
            <div className="p-4 sm:p-5 bg-gradient-to-r from-[#0F382A] via-[#164736] to-[#0A261C] text-[#F7F5EE] border-b border-[#1E5740] flex items-center justify-between shrink-0">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-2xl bg-[#C59B27]/25 text-[#F9F3DC] border border-[#C59B27]/40 flex items-center justify-center shadow-md shrink-0">
                  <ShieldCheck className="w-5 h-5 text-[#F9F3DC]" />
                </div>
                <div>
                  <h3 id={resourceDrawerTitleId} className="text-sm sm:text-base font-bold text-[#F9F3DC]">
                    {t.profileDrawerTitle}
                  </h3>
                  <p className="text-[10px] text-[#A9C1B5]">
                    {t.profileDrawerSub}
                  </p>
                </div>
              </div>

              <button
                onClick={() => setIsEditingResources(false)}
                className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 text-[#F9F3DC] flex items-center justify-center transition-colors shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveResources} className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4 text-xs">
              {/* 1. Modal Siap Pakai */}
              <div className="p-3.5 rounded-2xl bg-white border border-[#DDD6C5] space-y-2">
                <label className="font-bold text-[#0F382A] block">
                  {t.capitalReadyLabel}
                </label>
                <input
                  type="number"
                  min="0"
                  disabled={tempResources.hasNoCapital}
                  value={tempResources.hasNoCapital ? 0 : tempResources.availableSmallCapital}
                  onChange={(e) => setTempResources({
                    ...tempResources,
                    availableSmallCapital: Math.max(0, Number(e.target.value) || 0)
                  })}
                  className={`w-full p-2.5 rounded-xl border border-[#D5CEBD] font-bold text-sm ${
                    tempResources.hasNoCapital ? 'bg-[#F0EDE4] text-gray-400' : 'bg-[#FAF9F5] text-[#0F382A]'
                  }`}
                />

                <label className="flex items-center gap-2 cursor-pointer pt-1">
                  <input
                    type="checkbox"
                    checked={tempResources.hasNoCapital}
                    onChange={(e) => setTempResources({
                      ...tempResources,
                      hasNoCapital: e.target.checked,
                      availableSmallCapital: e.target.checked ? 0 : tempResources.availableSmallCapital
                    })}
                    className="rounded border-[#D5CEBD] text-[#0F382A] focus:ring-[#0F382A]"
                  />
                  <span className="text-xs font-semibold text-[#0F382A]">
                    {t.hasNoCapitalOption}
                  </span>
                </label>

                <div className="p-2.5 rounded-xl bg-[#FFF8EB] border border-[#F2DCA5] text-[10px] text-amber-950 flex items-start gap-1.5 mt-1">
                  <Info className="w-3.5 h-3.5 text-amber-700 shrink-0 mt-0.5" />
                  <span>{t.capitalWarningNote}</span>
                </div>
              </div>

              {/* 2. Waktu Luang */}
              <div className="p-3.5 rounded-2xl bg-white border border-[#DDD6C5] space-y-2.5">
                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="font-bold text-[#0F382A] block mb-1">
                      {t.spareTimeLabel}
                    </label>
                    <input
                      type="number"
                      min="0"
                      max="24"
                      value={tempResources.freeTimeHoursPerDay}
                      onChange={(e) => {
                        const val = Math.max(0, Number(e.target.value) || 0);
                        setTempResources({
                          ...tempResources,
                          freeTimeHoursPerDay: val,
                          freeTimeHoursPerWeek: val * 7,
                        });
                      }}
                      className="w-full p-2 rounded-xl border border-[#D5CEBD] bg-[#FAF9F5] font-bold text-[#0F382A]"
                    />
                  </div>

                  <div>
                    <label className="font-bold text-[#0F382A] block mb-1">
                      {t.spareTimeWeekLabel}
                    </label>
                    <input
                      type="number"
                      min="0"
                      value={tempResources.freeTimeHoursPerWeek}
                      onChange={(e) => setTempResources({
                        ...tempResources,
                        freeTimeHoursPerWeek: Math.max(0, Number(e.target.value) || 0)
                      })}
                      className="w-full p-2 rounded-xl border border-[#D5CEBD] bg-[#FAF9F5] font-bold text-[#0F382A]"
                    />
                  </div>
                </div>
              </div>

              {/* 3. Kendaraan */}
              <div className="p-3.5 rounded-2xl bg-white border border-[#DDD6C5] space-y-2.5">
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={tempResources.hasVehicle}
                    onChange={(e) => setTempResources({
                      ...tempResources,
                      hasVehicle: e.target.checked
                    })}
                    className="rounded border-[#D5CEBD] text-[#0F382A] focus:ring-[#0F382A]"
                  />
                  <span className="font-bold text-[#0F382A]">
                    {t.hasVehicleOption}
                  </span>
                </label>

                {tempResources.hasVehicle && (
                  <div>
                    <label className="font-semibold text-[#65786D] block mb-1">
                      {t.vehicleTypeLabel}
                    </label>
                    <input
                      type="text"
                      value={tempResources.vehicleType}
                      onChange={(e) => setTempResources({
                        ...tempResources,
                        vehicleType: e.target.value
                      })}
                      placeholder="Sepeda Motor Honda Beat"
                      className="w-full p-2 rounded-xl border border-[#D5CEBD] bg-[#FAF9F5] text-[#0F382A]"
                    />
                  </div>
                )}
              </div>

              {/* 4. Alat Rumah Tangga & Dapur */}
              <div className="p-3.5 rounded-2xl bg-white border border-[#DDD6C5] space-y-1.5">
                <label className="font-bold text-[#0F382A] block">
                  {t.householdAssetsLabel}
                </label>
                <input
                  type="text"
                  value={tempResources.householdAssetsText}
                  onChange={(e) => setTempResources({
                    ...tempResources,
                    householdAssetsText: e.target.value
                  })}
                  placeholder={t.householdAssetsPlaceholder}
                  className="w-full p-2 rounded-xl border border-[#D5CEBD] bg-[#FAF9F5] text-[#0F382A]"
                />
              </div>

              {/* 5. Alat Kerja & Produktif */}
              <div className="p-3.5 rounded-2xl bg-white border border-[#DDD6C5] space-y-1.5">
                <label className="font-bold text-[#0F382A] block">
                  {t.workToolsLabel}
                </label>
                <input
                  type="text"
                  value={tempResources.workToolsText}
                  onChange={(e) => setTempResources({
                    ...tempResources,
                    workToolsText: e.target.value
                  })}
                  placeholder={t.workToolsPlaceholder}
                  className="w-full p-2 rounded-xl border border-[#D5CEBD] bg-[#FAF9F5] text-[#0F382A]"
                />
              </div>

              {/* 6. Keahlian Anggota Keluarga */}
              <div className="p-3.5 rounded-2xl bg-white border border-[#DDD6C5] space-y-1.5">
                <label className="font-bold text-[#0F382A] block">
                  {t.familySkillsLabel}
                </label>
                <input
                  type="text"
                  value={tempResources.familySkillsText}
                  onChange={(e) => setTempResources({
                    ...tempResources,
                    familySkillsText: e.target.value
                  })}
                  placeholder={t.familySkillsPlaceholder}
                  className="w-full p-2 rounded-xl border border-[#D5CEBD] bg-[#FAF9F5] text-[#0F382A]"
                />
              </div>

              {/* 7. Batasan Operasional */}
              <div className="p-3.5 rounded-2xl bg-white border border-[#DDD6C5] space-y-1.5">
                <label className="font-bold text-[#0F382A] block">
                  {t.constraintsLabel}
                </label>
                <input
                  type="text"
                  value={tempResources.operationalConstraintsText}
                  onChange={(e) => setTempResources({
                    ...tempResources,
                    operationalConstraintsText: e.target.value
                  })}
                  placeholder={t.constraintsPlaceholder}
                  className="w-full p-2 rounded-xl border border-[#D5CEBD] bg-[#FAF9F5] text-[#0F382A]"
                />
              </div>

              {/* Footer Buttons */}
              <div className="flex justify-end gap-2 pt-2 border-t border-[#EAE5D8]">
                <button
                  type="button"
                  onClick={() => setIsEditingResources(false)}
                  className="py-2 px-3.5 rounded-xl border border-[#D5CEBD] text-xs font-semibold text-[#65786D] hover:bg-white"
                >
                  {t.cancelBtn}
                </button>
                <button
                  type="submit"
                  className="py-2 px-4 rounded-xl bg-[#0F382A] hover:bg-[#164D3B] text-[#F9F3DC] text-xs font-bold shadow-xs"
                >
                  {t.saveResourcesBtn}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Partner Opportunity Modal */}
      {activePartnerModal && (
        <PartnerOpportunityModal
          isOpen={true}
          onClose={() => setActivePartnerModal(null)}
          opportunityType={activePartnerModal}
          lang={lang}
        />
      )}
    </div>
  );
};
