import { asPiastres } from '@/lib/types';
import type { Case } from '@/lib/types';

// Budget breakdowns, deadlines, donor counts, and administering NGOs for
// these two were not specified in the brief (only goal=raised, category,
// location, and outcome were given) — the values below are plausible
// invented placeholders. See the session report for the full list.
export const archivedCases: Case[] = [
  {
    id: 'case-water-well',
    title: 'بئر مياه لقرية',
    titleEn: 'Water well for a village',
    summary: 'توفير مياه نظيفة ومستدامة لقرية في أسوان',
    summaryEn: 'Providing clean, sustainable water for a village in Aswan',
    story:
      'عانت القرية من نقص حاد في مياه الشرب النظيفة لسنوات. بفضل تبرعاتكم، تم حفر بئر مياه جديد يخدم القرية بأكملها.',
    storyEn:
      'The village suffered from a severe shortage of clean drinking water for years. Thanks to your donations, a new well was drilled to serve the entire village.',
    gallery: [
      'https://placehold.co/800x600?text=Well+1',
      'https://placehold.co/800x600?text=Well+2',
    ],
    goalAmount: asPiastres(16_000_000),
    raisedAmount: asPiastres(16_000_000),
    deadline: '2026-04-30',
    ngoId: 'ngo-orman',
    budget: [
      { id: 'budget-well-drilling', label: 'الحفر', labelEn: 'Drilling', amount: asPiastres(12_000_000) },
      { id: 'budget-well-infrastructure', label: 'البنية التحتية والمضخات', labelEn: 'Pump & infrastructure', amount: asPiastres(3_000_000) },
      { id: 'budget-well-training', label: 'تدريب المجتمع', labelEn: 'Community training', amount: asPiastres(1_000_000) },
    ],
    category: 'water',
    featured: false,
    location: 'أسوان',
    locationEn: 'Aswan',
    donorCount: 2103,
    completed: true,
    outcome: 'حصلت 300 أسرة على مياه نظيفة',
    outcomeEn: '300 families have clean water',
    zakatEligibility: { eligible: false },
  },
  {
    id: 'case-sight-restoring',
    title: 'عمليات استعادة البصر',
    titleEn: 'Sight-restoring operations',
    summary: 'عمليات جراحية لاستعادة البصر لمرضى في سوهاج',
    summaryEn: 'Sight-restoring surgeries for patients in Sohag',
    story:
      'عانى العديد من المرضى في سوهاج من فقدان البصر بسبب المياه البيضاء وأمراض أخرى قابلة للعلاج. بفضل تبرعاتكم، استعاد 60 مريضًا بصرهم.',
    storyEn:
      'Many patients in Sohag suffered vision loss from cataracts and other treatable conditions. Thanks to your donations, 60 patients regained their sight.',
    gallery: [
      'https://placehold.co/800x600?text=Sight+1',
      'https://placehold.co/800x600?text=Sight+2',
    ],
    goalAmount: asPiastres(9_500_000),
    raisedAmount: asPiastres(9_500_000),
    deadline: '2026-03-15',
    ngoId: 'ngo-misr-el-kheir',
    budget: [
      { id: 'budget-sight-surgeries', label: 'العمليات الجراحية', labelEn: 'Surgeries', amount: asPiastres(8_000_000) },
      { id: 'budget-sight-equipment', label: 'المعدات', labelEn: 'Equipment', amount: asPiastres(1_000_000) },
      { id: 'budget-sight-followup', label: 'الرعاية اللاحقة', labelEn: 'Follow-up care', amount: asPiastres(500_000) },
    ],
    category: 'medical',
    featured: false,
    location: 'سوهاج',
    locationEn: 'Sohag',
    donorCount: 890,
    completed: true,
    outcome: 'استعاد 60 مريضًا بصرهم',
    outcomeEn: '60 patients regained sight',
    // Was `{ eligible: false }` — inconsistent with donation-5 in
    // donations.ts, a zakat donation to this exact case. Session 7's
    // zakat-eligibility DB trigger caught the mismatch; this brings the
    // mock in line with the donation it already had on record.
    zakatEligibility: {
      eligible: true,
      category: 'miskin',
      attestedByNgoId: 'ngo-misr-el-kheir',
      attestedAt: '2026-02-15T00:00:00.000Z',
    },
  },
];
