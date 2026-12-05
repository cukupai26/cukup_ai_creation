import {
  AdaptiveNotificationItem,
  Language,
  MotivationPreference,
  NotificationActionType,
  NotificationCategory,
  NotificationEngineState,
} from '../../types';
import { DetectedFinancialCondition } from './detector';

interface MessageTemplate {
  templateId: string;
  category: NotificationCategory;
  motivation: MotivationPreference;
  title: { id: string; en: string };
  message: { id: string; en: string };
  quote?: { id: string; en: string };
  quoteSource?: { id: string; en: string };
  actionType: NotificationActionType;
  actionLabel: { id: string; en: string };
  secondaryActionType?: NotificationActionType;
  secondaryActionLabel?: { id: string; en: string };
  privacySafeSummary: { id: string; en: string };
}

/**
 * Curated, verified message library following strict rules:
 * - Islamic mode: verified Quranic verses & Sahih hadiths only, separated from reflection.
 * - Universal mode: secular human resilience values, zero religious terms.
 * - None mode: concise, factual, non-judgmental financial guidance only.
 * - Lock-screen privacySafeSummary never reveals nominal balances or deficit figures.
 */
const MESSAGE_TEMPLATES: MessageTemplate[] = [
  // ================= A. CRITICAL INITIAL =================
  {
    templateId: 'crit_univ_1',
    category: 'critical_initial',
    motivation: 'universal',
    title: {
      id: 'Tenang dulu ya, kita cari jalannya bersama 💚',
      en: "Take a calm breath, we'll find a way together 💚",
    },
    message: {
      id: 'Angka minus bukan akhir dari segalanya. Mari kita periksa kembali pengeluaran dan susun langkah untuk memperbaiki kondisi keuanganmu. CUKUP siap membantu.',
      en: 'A negative projection is not the end of the road. Let us review expenses together and build practical steps to steady your household cashflow. CUKUP is here to help.',
    },
    actionType: 'open_deficit_mode',
    actionLabel: { id: 'Buka Mode Pulihkan Keuangan', en: 'Open Mode Pulihkan Keuangan' },
    privacySafeSummary: {
      id: 'Ada catatan penting terkait perencanaan arus kas keluargamu hari ini di CUKUP.',
      en: 'You have an important household cashflow planning update in CUKUP today.',
    },
  },
  {
    templateId: 'crit_univ_2',
    category: 'critical_initial',
    motivation: 'universal',
    title: {
      id: 'Kita perbaiki satu langkah demi satu langkah 🌱',
      en: 'Let us steady things one step at a time 🌱',
    },
    message: {
      id: 'Kondisi keuangan yang sulit bukan berarti tidak ada jalan keluar. Jangan terburu-buru mengambil keputusan. Mari evaluasi pengeluaran dan susun prioritas hari ini.',
      en: 'A tight financial stretch does not mean there is no way forward. Avoid rushed financial decisions. Let us review expenses and set clear priorities today.',
    },
    actionType: 'open_deficit_mode',
    actionLabel: { id: 'Buka Mode Pulihkan Keuangan', en: 'Open Mode Pulihkan Keuangan' },
    privacySafeSummary: {
      id: 'Waktunya meninjau prioritas pengeluaran harian keluargamu bersama CUKUP.',
      en: 'Time to review your daily family spending priorities in CUKUP.',
    },
  },
  {
    templateId: 'crit_islam_1',
    category: 'critical_initial',
    motivation: 'islamic',
    title: {
      id: 'Jangan kehilangan harapan 💚',
      en: 'Do not lose hope 💚',
    },
    quote: {
      id: 'Dan barang siapa bertawakal kepada Allah, niscaya Allah akan mencukupkan (keperluan)nya.',
      en: 'And whoever relies upon Allah — then He is sufficient for him.',
    },
    quoteSource: {
      id: 'QS. At-Talaq (65): 3',
      en: 'Quran, Surah At-Talaq (65): 3',
    },
    message: {
      id: 'Tetaplah berikhtiar. Mari periksa kembali pengeluaran dan susun langkah kecil yang bisa kamu lakukan hari ini.',
      en: 'Keep striving with patience and wisdom. Let us review expenses and organize small, steady steps you can take today.',
    },
    actionType: 'open_deficit_mode',
    actionLabel: { id: 'Buka Mode Pulihkan Keuangan', en: 'Open Mode Pulihkan Keuangan' },
    privacySafeSummary: {
      id: 'Pengingat ikhtiar dan penataan prioritas keuangan keluargamu tersedia di CUKUP.',
      en: 'A gentle planning reminder and reflection is ready in CUKUP.',
    },
  },
  {
    templateId: 'crit_islam_2',
    category: 'critical_initial',
    motivation: 'islamic',
    title: {
      id: 'Di balik ujian selalu ada jalan kemudahan 🌿',
      en: 'Ease accompanies every hardship 🌿',
    },
    quote: {
      id: 'Maka sesungguhnya bersama kesulitan ada kemudahan. Sesungguhnya bersama kesulitan ada kemudahan.',
      en: 'For indeed, with hardship will be ease. Indeed, with hardship will be ease.',
    },
    quoteSource: {
      id: 'QS. Al-Insyirah (94): 5–6',
      en: 'Quran, Surah Ash-Sharh (94): 5–6',
    },
    message: {
      id: 'Hadapi situasi ini dengan hati tenang. Mari pisahkan kebutuhan pokok keluarga dan kendalikan pengeluaran fleksibel hari ini.',
      en: 'Face today with a calm heart. Let us protect essential household needs first and tighten flexible spending.',
    },
    actionType: 'open_deficit_mode',
    actionLabel: { id: 'Buka Mode Pulihkan Keuangan', en: 'Open Mode Pulihkan Keuangan' },
    privacySafeSummary: {
      id: 'CUKUP menyiapkan panduan menata prioritas keuangan keluargamu hari ini.',
      en: 'CUKUP has prepared today’s family financial priority guide.',
    },
  },
  {
    templateId: 'crit_none_1',
    category: 'critical_initial',
    motivation: 'none',
    title: {
      id: 'Peringatan Proyeksi Defisit Kas',
      en: 'Projected Cashflow Deficit Alert',
    },
    message: {
      id: 'Proyeksi arus kas periode ini menunjukkan kekurangan dana untuk menutup seluruh kewajiban wajib. Tinjau ulang pengeluaran fleksibel dan susun rencana pemulihan segera.',
      en: 'Current cashflow projections show a shortfall against upcoming mandatory obligations. Review flexible expenses and build a recovery plan promptly.',
    },
    actionType: 'open_deficit_mode',
    actionLabel: { id: 'Buka Mode Pulihkan Keuangan', en: 'Open Mode Pulihkan Keuangan' },
    privacySafeSummary: {
      id: 'Terdapat pembaruan status perencanaan kas yang perlu ditinjau di CUKUP.',
      en: 'A cashflow planning status update requires your review in CUKUP.',
    },
  },

  // ================= B. DEFICIT CONTINUING =================
  {
    templateId: 'cont_univ_1',
    category: 'deficit_continuing',
    motivation: 'universal',
    title: {
      id: 'Ada peluang kecil yang bisa kamu coba hari ini 🚀',
      en: 'Small practical opportunities you can explore today 🚀',
    },
    message: {
      id: 'Jangan merasa harus menyelesaikan semuanya sekaligus. Mari lihat apakah ada peluang pemasukan tambahan yang sesuai dengan kemampuan dan sumber daya yang kamu miliki.',
      en: 'You do not have to solve everything at once. Let us check if there are realistic side-income ideas matching your family skills and current resources.',
    },
    actionType: 'open_opportunities',
    actionLabel: { id: 'Buka Temukan Peluang', en: 'Open Temukan Peluang' },
    privacySafeSummary: {
      id: 'Ada ide langkah kecil berbasis aset keluargamu yang bisa ditinjau di CUKUP.',
      en: 'Practical ideas tailored to your household resources are ready in CUKUP.',
    },
  },
  {
    templateId: 'cont_univ_2',
    category: 'deficit_continuing',
    motivation: 'universal',
    title: {
      id: 'Fokus pada hal yang paling bisa dikendalikan hari ini 🧭',
      en: 'Focus on what you can control today 🧭',
    },
    message: {
      id: 'Langkah konsisten jauh lebih efektif daripada panik. Periksa pos belanja harian dan manfaatkan aset atau keahlian yang sudah tersedia tanpa menambah risiko utang baru.',
      en: 'Steady steps work better than worry. Review daily spending and use skills or tools you already have without taking on new debt risk.',
    },
    actionType: 'open_opportunities',
    actionLabel: { id: 'Buka Temukan Peluang', en: 'Open Temukan Peluang' },
    privacySafeSummary: {
      id: 'Saran langkah lanjutan pengelolaan keuangan keluarga tersedia di CUKUP.',
      en: 'Next-step household financial guidance is available in CUKUP.',
    },
  },
  {
    templateId: 'cont_islam_1',
    category: 'deficit_continuing',
    motivation: 'islamic',
    title: {
      id: 'Ikhtiar halal dari apa yang ada di tangan 🚀',
      en: 'Earn with dignity from what is in your hands 🚀',
    },
    quote: {
      id: 'Tidaklah seseorang memakan suatu makanan yang lebih baik daripada memakan hasil usaha tangannya sendiri.',
      en: 'Nobody has ever eaten a better meal than that which one has earned by working with their own hands.',
    },
    quoteSource: {
      id: 'HR. Bukhari no. 2072 (Sahih)',
      en: 'Sahih al-Bukhari 2072 (Authentic)',
    },
    message: {
      id: 'Tidak perlu memaksakan langkah besar sekaligus. Mari cek peluang usaha atau jasa ringan yang sesuai dengan aset dan waktu luang keluarga tanpa risiko pinjaman.',
      en: 'You need not force huge leaps at once. Explore realistic, debt-free service or product ideas using your existing skills and spare time.',
    },
    actionType: 'open_opportunities',
    actionLabel: { id: 'Buka Temukan Peluang', en: 'Open Temukan Peluang' },
    privacySafeSummary: {
      id: 'Panduan ikhtiar peluang usaha realistis tersedia di CUKUP hari ini.',
      en: 'Realistic income-opportunity guidance is ready in CUKUP today.',
    },
  },
  {
    templateId: 'cont_none_1',
    category: 'deficit_continuing',
    motivation: 'none',
    title: {
      id: 'Tindak Lanjut Penutupan Defisit',
      en: 'Deficit Mitigation Follow-Up',
    },
    message: {
      id: 'Kondisi defisit masih berlangsung. Evaluasi opsi penambahan pemasukan berbasis aset yang tersedia atau sesuaikan target pengeluaran harian pada modul rencana.',
      en: 'Cashflow deficit continues. Evaluate realistic extra-income options from available assets or tighten daily flexible spending targets.',
    },
    actionType: 'open_opportunities',
    actionLabel: { id: 'Buka Temukan Peluang', en: 'Open Temukan Peluang' },
    privacySafeSummary: {
      id: 'Pengingat tindak lanjut rencana keuangan tersedia di CUKUP.',
      en: 'Financial plan follow-up reminder is available in CUKUP.',
    },
  },

  // ================= C. DEFICIT PROLONGED (Several days) =================
  {
    templateId: 'prol_univ_1',
    category: 'deficit_prolonged',
    motivation: 'universal',
    title: {
      id: 'Pelan-pelan saja, yang penting tetap ada langkah 🛡️',
      en: 'Take it gently — steady steps matter most 🛡️',
    },
    message: {
      id: 'Hari ini, prioritaskan kebutuhan pokok dan kewajiban yang paling mendesak. Jika diperlukan, mari evaluasi kembali rencana pemulihan keuanganmu.',
      en: 'Today, prioritize staple family needs and urgent obligations first. If needed, let us revisit and adjust your financial recovery plan.',
    },
    actionType: 'open_deficit_mode',
    actionLabel: { id: 'Evaluasi Rencana Aksi', en: 'Review Recovery Plan' },
    secondaryActionType: 'open_bansos',
    secondaryActionLabel: { id: 'Cek Info Bansos Resmi', en: 'Official Social Aid Info' },
    privacySafeSummary: {
      id: 'CUKUP mengingatkan untuk menjaga prioritas kebutuhan pokok keluarga hari ini.',
      en: 'CUKUP reminds you to prioritize essential family needs today.',
    },
  },
  {
    templateId: 'prol_islam_1',
    category: 'deficit_prolonged',
    motivation: 'islamic',
    title: {
      id: 'Pelan-pelan saja, jaga amanah dan kebutuhan pokok 🛡️',
      en: 'Pace yourself gently and protect essentials 🛡️',
    },
    quote: {
      id: 'Allah tidak membebani seseorang melainkan sesuai dengan kesanggupannya.',
      en: 'Allah does not burden a soul beyond that it can bear.',
    },
    quoteSource: {
      id: 'QS. Al-Baqarah (2): 286',
      en: 'Quran, Surah Al-Baqarah (2): 286',
    },
    message: {
      id: 'Lindungi terlebih dahulu pangan pokok dan kewajiban mendesak keluarga. Jangan memaksakan diri mengambil pinjaman berisiko; evaluasi kembali rencana pemulihanmu secara bertahap.',
      en: 'Protect staple food and urgent household obligations first. Avoid risky high-interest loans and adjust your recovery plan step by step.',
    },
    actionType: 'open_deficit_mode',
    actionLabel: { id: 'Evaluasi Rencana Aksi', en: 'Review Recovery Plan' },
    secondaryActionType: 'open_bansos',
    secondaryActionLabel: { id: 'Cek Info Bansos Resmi', en: 'Official Social Aid Info' },
    privacySafeSummary: {
      id: 'Pengingat perlindungan kebutuhan pokok keluarga tersedia di CUKUP.',
      en: 'A family essentials protection reminder is ready in CUKUP.',
    },
  },
  {
    templateId: 'prol_none_1',
    category: 'deficit_prolonged',
    motivation: 'none',
    title: {
      id: 'Prioritaskan Kebutuhan Pokok & Kewajiban Mendesak',
      en: 'Prioritize Essential Needs & Urgent Bills',
    },
    message: {
      id: 'Defisit berlangsung beberapa hari. Utamakan kebutuhan pangan pokok dan tagihan mendesak, hentikan sementara pengeluaran non-esensial, dan cek rujukan resmi bantuan sosial bila diperlukan.',
      en: 'Deficit has persisted across multiple days. Prioritize essential food and urgent bills, pause non-essential spending, and check verified official assistance directories if needed.',
    },
    actionType: 'open_deficit_mode',
    actionLabel: { id: 'Buka Mode Pulihkan Keuangan', en: 'Open Mode Pulihkan Keuangan' },
    secondaryActionType: 'open_bansos',
    secondaryActionLabel: { id: 'Info Bansos Resmi', en: 'Official Social Aid' },
    privacySafeSummary: {
      id: 'Pembaruan prioritas kebutuhan pokok dan tagihan tersedia di CUKUP.',
      en: 'An essentials and bill priority update is ready in CUKUP.',
    },
  },

  // ================= D. CAUTION (PERLU WASPADA) =================
  {
    templateId: 'caut_univ_1',
    category: 'caution',
    motivation: 'universal',
    title: {
      id: 'Rem tipis belanja harian hari ini ya ⚖️',
      en: 'Keep a gentle brake on daily spending today ⚖️',
    },
    message: {
      id: 'Laju pengeluaran harian saat ini sedikit melampaui batas aman agar kas cukup hingga akhir bulan. Dengan mengendalikan belanja non-pokok hari ini, kondisi kas tetap terjaga.',
      en: 'Your daily spending pace is slightly above your safe daily guide. Keeping non-essential spending light today will protect your month-end balance.',
    },
    actionType: 'open_dashboard',
    actionLabel: { id: 'Cek Uang Aman Hari Ini', en: 'Check Safe Money Today' },
    privacySafeSummary: {
      id: 'Pengingat menjaga ritme belanja harian tersedia di CUKUP.',
      en: 'A daily spending pace reminder is ready in CUKUP.',
    },
  },
  {
    templateId: 'caut_islam_1',
    category: 'caution',
    motivation: 'islamic',
    title: {
      id: 'Menjaga keseimbangan belanja keluarga ⚖️',
      en: 'Keeping household spending balanced ⚖️',
    },
    quote: {
      id: 'Makan dan minumlah, dan janganlah berlebih-lebihan. Sesungguhnya Allah tidak menyukai orang-orang yang berlebih-lebihan.',
      en: 'Eat and drink, but be not excessive. Indeed, He likes not those who commit excess.',
    },
    quoteSource: {
      id: "QS. Al-A'raf (7): 31",
      en: "Quran, Surah Al-A'raf (7): 31",
    },
    message: {
      id: 'Belanja harian sedikit melampaui batas aman. Mari kendalikan pengeluaran tambahan hari ini agar kebutuhan wajib keluarga hingga akhir bulan tetap terjaga dengan amanah.',
      en: 'Daily spending pace is slightly above your safe limit. Moderating flexible spending today helps safeguard your family obligations through month-end.',
    },
    actionType: 'open_dashboard',
    actionLabel: { id: 'Cek Uang Aman Hari Ini', en: 'Check Safe Money Today' },
    privacySafeSummary: {
      id: 'Pengingat keseimbangan belanja harian tersedia di CUKUP.',
      en: 'A spending balance reminder is ready in CUKUP.',
    },
  },
  {
    templateId: 'caut_none_1',
    category: 'caution',
    motivation: 'none',
    title: {
      id: 'Laju Belanja Harian Melebihi Batas Aman',
      en: 'Daily Spending Pace Above Safe Limit',
    },
    message: {
      id: 'Rata-rata belanja harian berjalan melebihi batas Uang Aman Hari Ini. Batasi pengeluaran non-wajib agar proyeksi saldo akhir bulan tetap positif.',
      en: 'Actual daily variable spending exceeds your Safe Money Today guide. Limit discretionary purchases to preserve a positive month-end balance.',
    },
    actionType: 'open_dashboard',
    actionLabel: { id: 'Lihat Kondisi Keuangan', en: 'View Financial Condition' },
    privacySafeSummary: {
      id: 'Peringatan batas belanja harian tersedia di CUKUP.',
      en: 'A daily spending threshold notice is available in CUKUP.',
    },
  },

  // ================= E. RECOVERY / IMPROVING =================
  {
    templateId: 'rec_univ_1',
    category: 'recovery_improving',
    motivation: 'universal',
    title: {
      id: 'Satu langkah baik sudah kamu lakukan! 🌸',
      en: 'You took a great step forward! 🌸',
    },
    message: {
      id: 'Kondisi keuanganmu mulai membaik. Terima kasih sudah berusaha mencatat dan mengatur keuangan hari ini. Mari jaga kemajuan ini, satu langkah demi satu langkah.',
      en: 'Your financial condition is starting to improve. Thank you for staying consistent with tracking and planning today. Let us protect this progress one step at a time.',
    },
    actionType: 'open_dashboard',
    actionLabel: { id: 'Lihat Perkembangan Keuangan', en: 'View Financial Progress' },
    privacySafeSummary: {
      id: 'Ada kabar baik mengenai perkembangan perencanaan keuanganmu di CUKUP.',
      en: 'Good news about your financial progress is waiting in CUKUP.',
    },
  },
  {
    templateId: 'rec_islam_1',
    category: 'recovery_improving',
    motivation: 'islamic',
    title: {
      id: 'Alhamdulillah, satu langkah kemajuan! 🌸',
      en: 'Alhamdulillah, a meaningful step forward! 🌸',
    },
    quote: {
      id: 'Sesungguhnya jika kamu bersyukur, niscaya Aku akan menambah (nikmat) kepadamu.',
      en: 'If you are grateful, I will surely increase you [in favor].',
    },
    quoteSource: {
      id: 'QS. Ibrahim (14): 7',
      en: 'Quran, Surah Ibrahim (14): 7',
    },
    message: {
      id: 'Kondisi keuanganmu mulai membaik. Terima kasih sudah berikhtiar mencatat dan menjaga pengeluaran hari ini. Mari jaga kemajuan ini dengan konsisten dan tenang.',
      en: 'Your financial condition is beginning to recover. Thank you for your steady effort in managing household cashflow today. Keep nurturing this progress calmly.',
    },
    actionType: 'open_dashboard',
    actionLabel: { id: 'Lihat Perkembangan Keuangan', en: 'View Financial Progress' },
    privacySafeSummary: {
      id: 'Ada perkembangan positif pada kondisi keuanganmu di CUKUP.',
      en: 'Positive progress in your financial plan is ready to view in CUKUP.',
    },
  },
  {
    templateId: 'rec_none_1',
    category: 'recovery_improving',
    motivation: 'none',
    title: {
      id: 'Kondisi Arus Kas Membaik',
      en: 'Cashflow Condition Improved',
    },
    message: {
      id: 'Proyeksi saldo dan status keuangan keluarga kembali membaik. Pertahankan kedisiplinan pencatatan dan jaga pengeluaran di bawah Uang Aman Hari Ini.',
      en: 'Projected balance and household cashflow status have improved. Continue logging transactions and keep spending within Safe Money Today.',
    },
    actionType: 'open_dashboard',
    actionLabel: { id: 'Lihat Perkembangan Keuangan', en: 'View Financial Progress' },
    privacySafeSummary: {
      id: 'Status arus kas keluargamu menunjukkan pembaruan positif di CUKUP.',
      en: 'Your cashflow status shows a positive update in CUKUP.',
    },
  },

  // ================= F. TARGET ACHIEVED =================
  {
    templateId: 'targ_univ_1',
    category: 'target_achieved',
    motivation: 'universal',
    title: {
      id: 'Target tercapai! Kerja kerasmu membuahkan hasil 🎉',
      en: 'Goal achieved! Your steady effort paid off 🎉',
    },
    message: {
      id: 'Data catatanmu mengonfirmasi target yang kamu tetapkan berhasil terpenuhi. Pertahankan kebiasaan mencatat yang konsisten dan siapkan target sehat berikutnya.',
      en: 'Your confirmed records show your financial target has been met. Keep up this steady tracking habit and set your next healthy milestone.',
    },
    actionType: 'open_opportunities',
    actionLabel: { id: 'Susun Target Berikutnya', en: 'Plan Next Milestone' },
    privacySafeSummary: {
      id: 'Satu pencapaian target keuanganmu tercatat di CUKUP.',
      en: 'A confirmed financial milestone is recorded in CUKUP.',
    },
  },
  {
    templateId: 'targ_islam_1',
    category: 'target_achieved',
    motivation: 'islamic',
    title: {
      id: 'Alhamdulillah, target tercatat tercapai 🎉',
      en: 'Alhamdulillah, your target is confirmed complete 🎉',
    },
    quote: {
      id: 'Sungguh beruntung orang yang masuk Islam, diberi rezeki yang cukup (kafaf), dan Allah menjadikannya merasa qanaah atas apa yang diberikan kepadanya.',
      en: 'Successful is the one who enters Islam, is provided with sufficient sustenance, and is made content by Allah with what He has given them.',
    },
    quoteSource: {
      id: 'HR. Muslim no. 1054 (Sahih)',
      en: 'Sahih Muslim 1054 (Authentic)',
    },
    message: {
      id: 'Catatan keuanganmu menunjukkan target telah terpenuhi. Jaga rasa syukur, kelola hasilnya dengan amanah, dan lanjutkan rencana sehat berikutnya.',
      en: 'Your records confirm the target has been reached. Preserve gratitude, manage the proceeds responsibly, and plan your next healthy step.',
    },
    actionType: 'open_opportunities',
    actionLabel: { id: 'Susun Target Berikutnya', en: 'Plan Next Milestone' },
    privacySafeSummary: {
      id: 'Satu pencapaian target keuanganmu tercatat di CUKUP.',
      en: 'A confirmed financial milestone is recorded in CUKUP.',
    },
  },
  {
    templateId: 'targ_none_1',
    category: 'target_achieved',
    motivation: 'none',
    title: {
      id: 'Target Keuangan Terpenuhi',
      en: 'Financial Target Achieved',
    },
    message: {
      id: 'Berdasarkan data transaksi dan realisasi yang terkonfirmasi, target periode ini telah terpenuhi. Anda dapat menetapkan target baru pada tab Rencana atau Peluang.',
      en: 'Based on confirmed records, your target for this period has been fulfilled. You may now set a new goal in Plan or Opportunities.',
    },
    actionType: 'open_opportunities',
    actionLabel: { id: 'Atur Target Baru', en: 'Set New Target' },
    privacySafeSummary: {
      id: 'Pencapaian target keuangan terkonfirmasi di CUKUP.',
      en: 'A financial target achievement is confirmed in CUKUP.',
    },
  },

  // ================= G. STABLE =================
  {
    templateId: 'stab_univ_1',
    category: 'stable',
    motivation: 'universal',
    title: {
      id: 'Pertahankan kebiasaan baikmu! 🌱',
      en: 'Keep up your healthy habits! 🌱',
    },
    message: {
      id: 'Keuangan yang sehat dibangun dari kebiasaan kecil yang konsisten. Mari pertahankan pencatatan, kendalikan pengeluaran, dan persiapkan kebutuhan mendatang.',
      en: 'Healthy family finances are built from small, consistent habits. Keep tracking daily cashflow, stay mindful of spending, and prepare calmly for upcoming needs.',
    },
    actionType: 'open_dashboard',
    actionLabel: { id: 'Buka Dashboard Keuangan', en: 'Open Financial Dashboard' },
    privacySafeSummary: {
      id: 'Ringkasan kebiasaan baik keuangan keluargamu siap dilihat di CUKUP.',
      en: 'Your daily family finance habit check-in is ready in CUKUP.',
    },
  },
  {
    templateId: 'stab_univ_2',
    category: 'stable',
    motivation: 'universal',
    title: {
      id: 'Arus kas keluarga terjaga dengan baik ✨',
      en: 'Family cashflow is well balanced ✨',
    },
    message: {
      id: 'Pengeluaran masih berada dalam batas aman. Luangkan 1 menit untuk mencatat transaksi hari ini agar visibilitas kas tetap akurat hingga akhir bulan.',
      en: 'Spending remains within safe boundaries. Take one minute to log today’s transactions so your month-end forecast stays accurate.',
    },
    actionType: 'open_transactions',
    actionLabel: { id: 'Catat / Cek Transaksi', en: 'Check Transactions' },
    privacySafeSummary: {
      id: 'Pengingat singkat pencatatan harian tersedia di CUKUP.',
      en: 'A quick daily logging check-in is available in CUKUP.',
    },
  },
  {
    templateId: 'stab_islam_1',
    category: 'stable',
    motivation: 'islamic',
    title: {
      id: 'Syukuri kecukupan dan jaga ketenangan keluarga 🌱',
      en: 'Cherish sufficiency and family peace 🌱',
    },
    quote: {
      id: 'Sungguh beruntung orang yang masuk Islam, diberi rezeki yang cukup (kafaf), dan Allah menjadikannya merasa qanaah atas apa yang diberikan kepadanya.',
      en: 'Successful is the one who enters Islam, is provided with sufficient sustenance, and is made content by Allah with what He has given them.',
    },
    quoteSource: {
      id: 'HR. Muslim no. 1054 (Sahih)',
      en: 'Sahih Muslim 1054 (Authentic)',
    },
    message: {
      id: 'Kondisi keuangan keluarga saat ini terkendali. Mari terus jaga amanah pengelolaan harta, catat pengeluaran dengan rapi, dan siapkan kewajiban mendatang.',
      en: 'Your household finances are currently steady. Continue guarding your stewardship, log expenses neatly, and prepare for upcoming needs.',
    },
    actionType: 'open_dashboard',
    actionLabel: { id: 'Buka Dashboard Keuangan', en: 'Open Financial Dashboard' },
    privacySafeSummary: {
      id: 'Refleksi harian dan ringkasan keuangan aman tersedia di CUKUP.',
      en: 'Your daily reflection and safe cashflow check-in is ready in CUKUP.',
    },
  },
  {
    templateId: 'stab_none_1',
    category: 'stable',
    motivation: 'none',
    title: {
      id: 'Kondisi Keuangan Stabil — Pengingat Pencatatan',
      en: 'Financial Condition Stable — Logging Reminder',
    },
    message: {
      id: 'Arus kas berada di dalam batas aman. Pastikan transaksi harian serta status pembayaran tagihan wajib tetap diperbarui secara berkala.',
      en: 'Cashflow is within safe limits. Keep daily transactions and mandatory bill payment statuses updated regularly.',
    },
    actionType: 'open_transactions',
    actionLabel: { id: 'Periksa Transaksi', en: 'Review Transactions' },
    privacySafeSummary: {
      id: 'Pengingat pembaruan catatan transaksi tersedia di CUKUP.',
      en: 'A transaction record reminder is available in CUKUP.',
    },
  },
];

/**
 * B. Adaptive Message Generator
 * Selects the most appropriate, non-repetitive, preference-aligned message
 * based on detected financial condition, user activity, and notification history.
 */
export function generateAdaptiveNotification(params: {
  condition: DetectedFinancialCondition;
  state: NotificationEngineState;
  todayLocalDate: string;
  nowIso: string;
  lang: Language;
}): AdaptiveNotificationItem | null {
  const { condition, state, todayLocalDate, nowIso, lang } = params;

  if (condition.hasInsufficientData || !condition.category) {
    return null;
  }

  let effectiveCategory: NotificationCategory = condition.category;

  // Adaptive context rule (Section 5):
  // If user already opened/updated Recovery Mode today while in initial critical state,
  // shift next prompt toward constructive opportunities or caution instead of repeating the same call-to-action.
  if (
    effectiveCategory === 'critical_initial' &&
    condition.hasRecentRecoveryActivity &&
    state.lastNotificationAction === 'open_deficit_mode'
  ) {
    effectiveCategory = 'deficit_continuing';
  }

  const motivation = state.motivationPreference;

  // Filter candidate templates by category + motivation preference
  let candidates = MESSAGE_TEMPLATES.filter(
    (tpl) => tpl.category === effectiveCategory && tpl.motivation === motivation
  );

  // Fallback to same motivation in stable if ever empty
  if (candidates.length === 0) {
    candidates = MESSAGE_TEMPLATES.filter(
      (tpl) => tpl.category === 'stable' && tpl.motivation === motivation
    );
  }

  // Non-repetition filter: avoid repeating the exact last templateId or recent history templates
  const recentTemplateIds = new Set(
    state.history.slice(0, 3).map((item) => item.templateId)
  );
  const nonRepeating = candidates.filter(
    (tpl) =>
      tpl.templateId !== state.lastNotificationContent &&
      !recentTemplateIds.has(tpl.templateId)
  );

  const selected =
    nonRepeating.length > 0
      ? nonRepeating[0]
      : candidates.find((tpl) => tpl.templateId !== state.lastNotificationContent) ||
        candidates[0];

  if (!selected) return null;

  // Contextualize message gently when urgent unpaid bills exist in stable/caution states (without inventing amounts)
  let messageText = selected.message[lang];
  if (
    condition.hasUrgentUnpaidBills &&
    (effectiveCategory === 'stable' || effectiveCategory === 'caution')
  ) {
    const billHint =
      lang === 'en'
        ? ` Note: You have ${condition.unpaidBillsCount} upcoming bill(s) due soon — verify their readiness in Plan.`
        : ` Catatan: Ada ${condition.unpaidBillsCount} kewajiban wajib yang segera jatuh tempo — pastikan kesiapannya di menu Rencana.`;
    messageText = `${messageText}${billHint}`;
  }

  // Contextualize target achievement title if specific target summary exists
  let titleText = selected.title[lang];
  if (
    effectiveCategory === 'target_achieved' &&
    condition.achievedTargetSummary &&
    motivation === 'none'
  ) {
    titleText =
      lang === 'en'
        ? `Confirmed: ${condition.achievedTargetSummary.title}`
        : `Terkonfirmasi: ${condition.achievedTargetSummary.title}`;
  }

  return {
    id: `notif-${todayLocalDate}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    templateId: selected.templateId,
    category: effectiveCategory,
    motivationPreference: motivation,
    title: titleText,
    message: messageText,
    quote: motivation === 'islamic' && selected.quote ? selected.quote[lang] : undefined,
    quoteSource:
      motivation === 'islamic' && selected.quoteSource ? selected.quoteSource[lang] : undefined,
    actionType: selected.actionType,
    actionLabel: selected.actionLabel[lang],
    secondaryActionType: selected.secondaryActionType,
    secondaryActionLabel: selected.secondaryActionLabel
      ? selected.secondaryActionLabel[lang]
      : undefined,
    createdAt: nowIso,
    localDate: todayLocalDate,
    isRead: false,
    privacySafeSummary: selected.privacySafeSummary[lang],
  };
}
