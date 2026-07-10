import { budgetTotal, isZakatEligible, percentFunded, sumPiastres } from '@/lib/types';

import { archivedCases } from './archivedCases';
import { cases, featuredCase } from './cases';
import { donations } from './donations';

describe('cases budgets', () => {
  it.each(cases.map((c) => [c.titleEn, c] as const))(
    '%s budget sums exactly to goalAmount',
    (_title, c) => {
      expect(budgetTotal(c)).toBe(c.goalAmount);
    },
  );

  it.each(archivedCases.map((c) => [c.titleEn, c] as const))(
    '%s (archived) budget sums exactly to goalAmount',
    (_title, c) => {
      expect(budgetTotal(c)).toBe(c.goalAmount);
    },
  );
});

describe('donations', () => {
  it('sum to exactly 300,000 piastres (EGP 3,000)', () => {
    expect(sumPiastres(donations.map((d) => d.amount))).toBe(300_000);
  });
});

describe('percentFunded on mock data', () => {
  it('is ≈ 0.7133 for the featured case', () => {
    expect(percentFunded(featuredCase)).toBeCloseTo(0.7133, 4);
  });
});

describe('isZakatEligible on mock data', () => {
  it('is false for the archived water well case', () => {
    const well = archivedCases.find((c) => c.id === 'case-water-well')!;
    expect(isZakatEligible(well)).toBe(false);
  });

  it('is true for the featured (Layla) case, narrowed to faqir', () => {
    expect(isZakatEligible(featuredCase)).toBe(true);
    if (isZakatEligible(featuredCase)) {
      expect(featuredCase.zakatEligibility.category).toBe('faqir');
    }
  });

  it('is false for the school supplies case', () => {
    const school = cases.find((c) => c.id === 'case-school-supplies')!;
    expect(isZakatEligible(school)).toBe(false);
  });
});
