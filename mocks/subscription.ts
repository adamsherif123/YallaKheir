import { asPiastres } from '@/lib/types';
import type { Subscription } from '@/lib/types';

export const subscription: Subscription = {
  id: 'sub-featured-monthly',
  target: { kind: 'featured' },
  amount: asPiastres(30_000),
  chargeDay: 1,
  status: 'active',
  startedAt: '2026-03-01',
  totalGiven: asPiastres(120_000),
};
