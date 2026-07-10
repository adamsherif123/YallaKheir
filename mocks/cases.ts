import { asPiastres } from '@/lib/types';
import type { Case } from '@/lib/types';

export const cases: Case[] = [
  {
    id: 'case-layla-heart-surgery',
    title: 'عملية قلب مفتوح لليلى، 6 سنوات',
    titleEn: 'Heart surgery for Layla, age 6',
    summary: 'ليلى تحتاج إلى عملية قلب عاجلة لإنقاذ حياتها',
    summaryEn: 'Layla urgently needs heart surgery to save her life',
    story:
      'ليلى طفلة تبلغ من العمر 6 سنوات تعاني من عيب خلقي في القلب يهدد حياتها. تحتاج أسرتها إلى دعمكم لتغطية تكاليف العملية والرعاية اللاحقة في مؤسسة مجدي يعقوب لجراحة القلب.',
    storyEn:
      "Layla is a 6-year-old girl with a life-threatening congenital heart defect. Her family needs your support to cover the cost of surgery and follow-up care at the Magdi Yacoub Heart Foundation.",
    gallery: [
      'https://placehold.co/800x600?text=Layla+1',
      'https://placehold.co/800x600?text=Layla+2',
    ],
    goalAmount: asPiastres(18_000_000),
    raisedAmount: asPiastres(12_840_000),
    deadline: '2026-07-31',
    ngoId: 'ngo-magdi-yacoub',
    budget: [
      { id: 'budget-layla-surgery', label: 'العملية الجراحية', labelEn: 'Surgery', amount: asPiastres(11_000_000) },
      { id: 'budget-layla-stay', label: 'الإقامة بالمستشفى', labelEn: 'Hospital stay', amount: asPiastres(4_000_000) },
      { id: 'budget-layla-meds', label: 'الأدوية', labelEn: 'Medication', amount: asPiastres(3_000_000) },
    ],
    category: 'medical',
    featured: true,
    location: 'المنيا',
    locationEn: 'Minya',
    donorCount: 1842,
    zakatEligibility: {
      eligible: true,
      category: 'faqir',
      attestedByNgoId: 'ngo-magdi-yacoub',
      attestedAt: '2026-06-01T00:00:00.000Z',
    },
  },
  {
    id: 'case-warm-meals',
    title: 'وجبات دافئة لـ 200 أسرة',
    titleEn: 'Warm meals for 200 families',
    summary: 'توفير وجبات ساخنة يومية للأسر المحتاجة في حلوان',
    summaryEn: 'Providing daily hot meals for families in need in Helwan',
    story:
      'تعمل جمعية رسالة على توفير وجبات دافئة ومغذية يوميًا لـ 200 أسرة في حلوان تعاني من انعدام الأمن الغذائي.',
    storyEn:
      'Resala is working to provide warm, nutritious meals daily to 200 families in Helwan facing food insecurity.',
    gallery: [
      'https://placehold.co/800x600?text=Meals+1',
      'https://placehold.co/800x600?text=Meals+2',
    ],
    goalAmount: asPiastres(9_000_000),
    raisedAmount: asPiastres(6_125_000),
    deadline: '2026-07-20',
    ngoId: 'ngo-resala',
    budget: [
      { id: 'budget-meals-ingredients', label: 'المكونات', labelEn: 'Ingredients', amount: asPiastres(6_000_000) },
      { id: 'budget-meals-cooking', label: 'الطهي', labelEn: 'Cooking', amount: asPiastres(1_800_000) },
      { id: 'budget-meals-distribution', label: 'التوزيع', labelEn: 'Distribution', amount: asPiastres(1_200_000) },
    ],
    category: 'food',
    featured: false,
    location: 'حلوان',
    locationEn: 'Helwan',
    donorCount: 934,
    zakatEligibility: {
      eligible: true,
      category: 'miskin',
      attestedByNgoId: 'ngo-resala',
      attestedAt: '2026-06-03T00:00:00.000Z',
    },
  },
  {
    id: 'case-school-supplies',
    title: 'أدوات مدرسية لـ 500 طالب',
    titleEn: 'School supplies for 500 students',
    summary: 'تجهيز الطلاب بالأدوات والكتب اللازمة للعام الدراسي',
    summaryEn: 'Equipping students with the tools and books needed for the school year',
    story:
      'تسعى مؤسسة مصر الخير لتوفير الحقائب والأدوات المدرسية والكتب لـ 500 طالب وطالبة في أسيوط لضمان استمرارهم في التعليم.',
    storyEn:
      'Misr El Kheir is working to provide bags, school tools, and books for 500 students in Assiut to ensure they can continue their education.',
    gallery: [
      'https://placehold.co/800x600?text=School+1',
      'https://placehold.co/800x600?text=School+2',
    ],
    goalAmount: asPiastres(7_500_000),
    raisedAmount: asPiastres(2_280_000),
    deadline: '2026-08-25',
    ngoId: 'ngo-misr-el-kheir',
    budget: [
      { id: 'budget-school-bags', label: 'الحقائب والأدوات', labelEn: 'Bags & tools', amount: asPiastres(4_500_000) },
      { id: 'budget-school-books', label: 'الكتب', labelEn: 'Books', amount: asPiastres(3_000_000) },
    ],
    category: 'education',
    featured: false,
    location: 'أسيوط',
    locationEn: 'Assiut',
    donorCount: 421,
    zakatEligibility: { eligible: false },
  },
  {
    id: 'case-rebuild-home',
    title: 'إعادة بناء منزل آيل للسقوط',
    titleEn: 'Rebuild a collapsing home',
    summary: 'أسرة تعيش في منزل مهدد بالانهيار تحتاج إلى منزل آمن',
    summaryEn: 'A family living in a home at risk of collapse needs a safe place to live',
    story:
      'تعيش الأسرة في منزل متصدع يهدد سلامتهم في كفر الشيخ. تعمل جمعية أورمان على إعادة بناء المنزل ليكون آمنًا لجميع أفراد الأسرة.',
    storyEn:
      'The family lives in a cracked, unsafe home in Kafr El Sheikh. Orman is working to rebuild the home to be safe for the whole family.',
    gallery: [
      'https://placehold.co/800x600?text=Home+1',
      'https://placehold.co/800x600?text=Home+2',
    ],
    goalAmount: asPiastres(14_000_000),
    raisedAmount: asPiastres(9_870_000),
    deadline: '2026-09-10',
    ngoId: 'ngo-orman',
    budget: [
      { id: 'budget-home-materials', label: 'مواد البناء', labelEn: 'Materials', amount: asPiastres(9_000_000) },
      { id: 'budget-home-labour', label: 'العمالة', labelEn: 'Labour', amount: asPiastres(3_500_000) },
      { id: 'budget-home-finishing', label: 'التشطيبات', labelEn: 'Finishing', amount: asPiastres(1_500_000) },
    ],
    category: 'housing',
    featured: false,
    location: 'كفر الشيخ',
    locationEn: 'Kafr El Sheikh',
    donorCount: 612,
    zakatEligibility: {
      eligible: true,
      category: 'faqir',
      attestedByNgoId: 'ngo-orman',
      attestedAt: '2026-06-10T00:00:00.000Z',
    },
  },
  {
    id: 'case-debt-relief',
    title: 'إغاثة الغارمين من الديون',
    titleEn: 'Relief for those in debt',
    summary: 'مساعدة الأسر المثقلة بالديون على استعادة استقرارها',
    summaryEn: 'Helping families burdened by debt regain their stability',
    story:
      'تدعم جمعية أورمان الأسر التي أثقلتها الديون في الجيزة، من خلال تسوية الديون وتقديم الدعم القانوني اللازم لاستعادة استقرارهم.',
    storyEn:
      'Orman supports families burdened by debt in Giza, through debt settlement and legal support to help them regain stability.',
    gallery: [
      'https://placehold.co/800x600?text=Debt+1',
      'https://placehold.co/800x600?text=Debt+2',
    ],
    goalAmount: asPiastres(20_000_000),
    raisedAmount: asPiastres(15_430_000),
    deadline: '2026-07-28',
    ngoId: 'ngo-orman',
    budget: [
      { id: 'budget-debt-settlement', label: 'تسوية الديون', labelEn: 'Debt settlement', amount: asPiastres(18_000_000) },
      { id: 'budget-debt-legal', label: 'الدعم القانوني', labelEn: 'Legal support', amount: asPiastres(2_000_000) },
    ],
    category: 'debt-relief',
    featured: false,
    location: 'الجيزة',
    locationEn: 'Giza',
    donorCount: 1206,
    zakatEligibility: {
      eligible: true,
      category: 'gharim',
      attestedByNgoId: 'ngo-orman',
      attestedAt: '2026-06-05T00:00:00.000Z',
    },
  },
  {
    id: 'case-orphans-clothing',
    title: 'كسوة ورعاية للأيتام',
    titleEn: 'Clothing & sponsorship for orphans',
    summary: 'توفير الملابس والرعاية الصحية والرعاية المستمرة للأيتام',
    summaryEn: 'Providing clothing, healthcare, and ongoing sponsorship for orphans',
    story:
      'تعمل مؤسسة مصر الخير على توفير الكسوة والرعاية الصحية وبرامج الرعاية المستمرة لأيتام الإسكندرية لضمان حياة كريمة لهم.',
    storyEn:
      'Misr El Kheir provides clothing, healthcare, and ongoing sponsorship programs for orphans in Alexandria to ensure a dignified life for them.',
    gallery: [
      'https://placehold.co/800x600?text=Orphans+1',
      'https://placehold.co/800x600?text=Orphans+2',
    ],
    goalAmount: asPiastres(12_000_000),
    raisedAmount: asPiastres(4_760_000),
    deadline: '2026-08-15',
    ngoId: 'ngo-misr-el-kheir',
    budget: [
      { id: 'budget-orphans-clothing', label: 'الكسوة', labelEn: 'Clothing', amount: asPiastres(5_000_000) },
      { id: 'budget-orphans-sponsorship', label: 'الرعاية المستمرة', labelEn: 'Sponsorship', amount: asPiastres(5_500_000) },
      { id: 'budget-orphans-healthcare', label: 'الرعاية الصحية', labelEn: 'Healthcare', amount: asPiastres(1_500_000) },
    ],
    category: 'orphans',
    featured: false,
    location: 'الإسكندرية',
    locationEn: 'Alexandria',
    donorCount: 389,
    zakatEligibility: {
      eligible: true,
      category: 'miskin',
      attestedByNgoId: 'ngo-misr-el-kheir',
      attestedAt: '2026-06-08T00:00:00.000Z',
    },
  },
];

export const featuredCase: Case = cases.find((c) => c.featured)!;
