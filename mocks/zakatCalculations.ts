import { asPiastres, calculateZakat } from '@/lib/types';
import type { ZakatCalculation } from '@/lib/types';

// Not listed in the brief's mock file list, but required so
// donations.ts's zakatCalculationId references point at real records —
// without this, that field would be a dangling id. Computed via
// calculateZakat itself (rather than hand-typed) so the mock data can't
// drift from the actual calculation logic it's meant to exercise.
//
// Placeholder gold/silver prices — a real price feed is required before launch.
const GOLD_PRICE_PER_GRAM = asPiastres(450_000); // 4,500 EGP/g
const SILVER_PRICE_PER_GRAM = asPiastres(5_500); // 55 EGP/g

export const zakatCalculations: ZakatCalculation[] = [
  calculateZakat(
    'zakat-calc-debt-relief',
    {
      goldGramsOwned: 15,
      silverGramsOwned: 0,
      cash: asPiastres(30_000_000),
      investments: asPiastres(15_000_000),
      moneyOwedToYou: asPiastres(2_000_000),
      debtsYouOwe: asPiastres(5_000_000),
    },
    'gold',
    GOLD_PRICE_PER_GRAM,
    SILVER_PRICE_PER_GRAM,
    new Date('2026-06-15T00:00:00.000Z'),
  ),
  calculateZakat(
    'zakat-calc-sight-restoring',
    {
      goldGramsOwned: 0,
      silverGramsOwned: 50,
      cash: asPiastres(5_000_000),
      investments: asPiastres(1_000_000),
      moneyOwedToYou: asPiastres(500_000),
      debtsYouOwe: asPiastres(1_500_000),
    },
    'silver',
    GOLD_PRICE_PER_GRAM,
    SILVER_PRICE_PER_GRAM,
    new Date('2026-06-20T00:00:00.000Z'),
  ),
];
