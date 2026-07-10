import { asPiastres } from '@/lib/types';
import type { Donation } from '@/lib/types';

// Five donations summing to exactly EGP 3,000 (300,000 piastres).
export const donations: Donation[] = [
  {
    id: 'donation-1',
    caseId: 'case-layla-heart-surgery',
    amount: asPiastres(50_000),
    date: '2026-06-12',
    type: 'sadaqah',
    status: 'succeeded',
    method: 'Visa •••• 4242',
    receiptNo: 'RCT-2026-0001',
  },
  {
    id: 'donation-2',
    caseId: 'case-debt-relief',
    amount: asPiastres(120_000),
    date: '2026-06-16',
    type: 'zakat',
    status: 'succeeded',
    method: 'Mastercard •••• 1157',
    receiptNo: 'RCT-2026-0002',
    zakatCalculationId: 'zakat-calc-debt-relief',
  },
  {
    id: 'donation-3',
    caseId: 'case-warm-meals',
    amount: asPiastres(25_000),
    date: '2026-06-18',
    type: 'sadaqah',
    status: 'succeeded',
    method: 'Vodafone Cash •••• 8890',
    receiptNo: 'RCT-2026-0003',
  },
  {
    id: 'donation-4',
    caseId: 'case-water-well',
    amount: asPiastres(75_000),
    date: '2026-04-01',
    type: 'sadaqah_jariya',
    status: 'succeeded',
    method: 'Visa •••• 4242',
    receiptNo: 'RCT-2026-0004',
    subscriptionId: 'sub-featured-monthly',
  },
  {
    id: 'donation-5',
    caseId: 'case-sight-restoring',
    amount: asPiastres(30_000),
    date: '2026-06-21',
    type: 'zakat',
    status: 'succeeded',
    method: 'Mastercard •••• 1157',
    receiptNo: 'RCT-2026-0005',
    zakatCalculationId: 'zakat-calc-sight-restoring',
  },
];
