import {
  asPiastres,
  budgetTotal,
  calculateZakat,
  daysRemaining,
  isZakatEligible,
  percentFunded,
  sumPiastres,
  type Case,
  type Piastres,
} from './types';

function makeCase(overrides: Partial<Case> = {}): Case {
  return {
    id: 'case-test',
    title: 'عنوان',
    titleEn: 'Title',
    summary: 'ملخص',
    summaryEn: 'Summary',
    story: 'قصة',
    storyEn: 'Story',
    gallery: [],
    goalAmount: asPiastres(1_000_000),
    raisedAmount: asPiastres(500_000),
    deadline: '2026-08-01',
    ngoId: 'ngo-test',
    budget: [
      { id: 'b1', label: 'بند', labelEn: 'Item', amount: asPiastres(1_000_000) },
    ],
    category: 'medical',
    featured: false,
    location: 'القاهرة',
    locationEn: 'Cairo',
    donorCount: 10,
    zakatEligibility: { eligible: false },
    ...overrides,
  };
}

describe('Piastres branding', () => {
  it('rejects a raw number literal at the type level (enforced by tsc --noEmit)', () => {
    // @ts-expect-error a bare number must not satisfy the Piastres brand
    const invalid: Piastres = 500;
    expect(invalid).toBe(500);
  });

  it('accepts values minted via asPiastres', () => {
    const value = asPiastres(500);
    expect(value).toBe(500);
  });
});

describe('sumPiastres', () => {
  it('sums exactly with no float drift', () => {
    expect(sumPiastres([asPiastres(100), asPiastres(200), asPiastres(300)])).toBe(600);
  });

  it('sums to zero for an empty array', () => {
    expect(sumPiastres([])).toBe(0);
  });
});

describe('budgetTotal', () => {
  it('sums all budget item amounts', () => {
    const c = makeCase({
      budget: [
        { id: 'b1', label: 'أ', labelEn: 'A', amount: asPiastres(300) },
        { id: 'b2', label: 'ب', labelEn: 'B', amount: asPiastres(700) },
      ],
    });
    expect(budgetTotal(c)).toBe(1000);
  });
});

describe('percentFunded', () => {
  it('returns a fraction between 0 and 1, not a percentage', () => {
    const c = makeCase({ goalAmount: asPiastres(1_000_000), raisedAmount: asPiastres(250_000) });
    expect(percentFunded(c)).toBeCloseTo(0.25);
  });
});

describe('daysRemaining', () => {
  it('is stable across timezones for a date-only deadline', () => {
    const originalTZ = process.env.TZ;
    const c = makeCase({ deadline: '2026-08-01' });
    const now = new Date('2026-07-10T12:00:00.000Z');
    try {
      process.env.TZ = 'America/Los_Angeles';
      const west = daysRemaining(c, now);
      process.env.TZ = 'Pacific/Kiritimati';
      const east = daysRemaining(c, now);
      process.env.TZ = 'UTC';
      const utc = daysRemaining(c, now);
      expect(west).toBe(22);
      expect(east).toBe(22);
      expect(utc).toBe(22);
    } finally {
      process.env.TZ = originalTZ;
    }
  });
});

describe('isZakatEligible', () => {
  it('narrows to the eligible branch', () => {
    const c = makeCase({
      zakatEligibility: {
        eligible: true,
        category: 'faqir',
        attestedByNgoId: 'ngo-test',
        attestedAt: '2026-06-01T00:00:00.000Z',
      },
    });
    expect(isZakatEligible(c)).toBe(true);
    if (isZakatEligible(c)) {
      // Narrowing check: `.category` only exists on the eligible branch.
      // This line would fail to typecheck if isZakatEligible didn't narrow.
      expect(c.zakatEligibility.category).toBe('faqir');
    }
  });

  it('returns false for a non-eligible case', () => {
    expect(isZakatEligible(makeCase({ zakatEligibility: { eligible: false } }))).toBe(false);
  });
});

describe('calculateZakat', () => {
  const zeroInputs = {
    goldGramsOwned: 0,
    silverGramsOwned: 0,
    cash: asPiastres(10_000_000),
    investments: asPiastres(0),
    moneyOwedToYou: asPiastres(0),
    debtsYouOwe: asPiastres(0),
  };
  const goldPricePerGram = asPiastres(450_000); // 4,500 EGP/g
  const silverPricePerGram = asPiastres(5_500); // 55 EGP/g
  const now = new Date('2026-06-01T00:00:00.000Z');

  it('produces a different (lower) threshold on a silver basis than gold', () => {
    const gold = calculateZakat('c1', zeroInputs, 'gold', goldPricePerGram, silverPricePerGram, now);
    const silver = calculateZakat('c2', zeroInputs, 'silver', goldPricePerGram, silverPricePerGram, now);
    expect(gold.nisabThreshold).not.toBe(silver.nisabThreshold);
    expect(silver.nisabThreshold).toBeLessThan(gold.nisabThreshold);
  });

  it('sets zakatDue to 0 when net wealth is below nisab', () => {
    const belowNisab = calculateZakat(
      'c3',
      {
        goldGramsOwned: 0,
        silverGramsOwned: 0,
        cash: asPiastres(1_000),
        investments: asPiastres(0),
        moneyOwedToYou: asPiastres(0),
        debtsYouOwe: asPiastres(0),
      },
      'gold',
      goldPricePerGram,
      silverPricePerGram,
      now,
    );
    expect(belowNisab.exceedsNisab).toBe(false);
    expect(belowNisab.zakatDue).toBe(0);
  });

  it('computes 2.5% of net wealth after subtracting debts', () => {
    const result = calculateZakat(
      'c4',
      {
        goldGramsOwned: 0,
        silverGramsOwned: 0,
        cash: asPiastres(50_000_000),
        investments: asPiastres(10_000_000),
        moneyOwedToYou: asPiastres(0),
        debtsYouOwe: asPiastres(20_000_000),
      },
      'gold',
      goldPricePerGram,
      silverPricePerGram,
      now,
    );
    // netWealth = 50M + 10M + 0 - 20M = 40M piastres
    expect(result.netWealth).toBe(40_000_000);
    expect(result.zakatDue).toBe(1_000_000); // 2.5% of 40M
  });

  it('echoes the supplied id and inputs onto the record', () => {
    const result = calculateZakat('c5', zeroInputs, 'gold', goldPricePerGram, silverPricePerGram, now);
    expect(result.id).toBe('c5');
    expect(result.basis).toBe('gold');
    expect(result.cash).toBe(zeroInputs.cash);
    expect(result.calculatedAt).toBe(now.toISOString());
  });

  // Regression test: gold/silver holdings are zakatable assets in their own
  // right (not merely a yardstick for the nisab threshold). A donor who owns
  // gold but has zero cash still owes zakat on that gold — a version of this
  // function that only summed cash/investments/debts would wrongly return 0.
  it('a user with 2000g gold and zero cash owes zakat', () => {
    const result = calculateZakat(
      'c6',
      {
        goldGramsOwned: 2000,
        silverGramsOwned: 0,
        cash: asPiastres(0),
        investments: asPiastres(0),
        moneyOwedToYou: asPiastres(0),
        debtsYouOwe: asPiastres(0),
      },
      'gold',
      goldPricePerGram,
      silverPricePerGram,
      now,
    );
    // goldValue = 2000g * 450,000 piastres/g = 900,000,000 piastres
    expect(result.netWealth).toBe(900_000_000);
    expect(result.exceedsNisab).toBe(true);
    expect(result.zakatDue).toBe(22_500_000); // 2.5% of 900M
    expect(result.zakatDue).toBeGreaterThan(0);
  });

  it('gold and silver holdings both contribute to net wealth', () => {
    const result = calculateZakat(
      'c7',
      {
        goldGramsOwned: 10,
        silverGramsOwned: 100,
        cash: asPiastres(0),
        investments: asPiastres(0),
        moneyOwedToYou: asPiastres(0),
        debtsYouOwe: asPiastres(0),
      },
      'gold',
      goldPricePerGram,
      silverPricePerGram,
      now,
    );
    // goldValue = 10 * 450,000 = 4,500,000; silverValue = 100 * 5,500 = 550,000
    expect(result.netWealth).toBe(4_500_000 + 550_000);
  });

  it('lets a user be below nisab on gold but above it on silver, at identical prices', () => {
    const inputs = {
      goldGramsOwned: 0,
      silverGramsOwned: 0,
      cash: asPiastres(10_000_000),
      investments: asPiastres(0),
      moneyOwedToYou: asPiastres(0),
      debtsYouOwe: asPiastres(0),
    };
    const gold = calculateZakat('c8', inputs, 'gold', goldPricePerGram, silverPricePerGram, now);
    const silver = calculateZakat('c9', inputs, 'silver', goldPricePerGram, silverPricePerGram, now);
    expect(gold.exceedsNisab).toBe(false);
    expect(silver.exceedsNisab).toBe(true);
  });

  it('rounds zakatDue to a whole piastre with no fractional remainder', () => {
    const result = calculateZakat(
      'c10',
      {
        goldGramsOwned: 0,
        silverGramsOwned: 0,
        cash: asPiastres(100_001),
        investments: asPiastres(0),
        moneyOwedToYou: asPiastres(0),
        debtsYouOwe: asPiastres(0),
      },
      'silver',
      goldPricePerGram,
      asPiastres(100), // 1 EGP/g -> nisabThreshold = 595 * 100 = 59,500 piastres
      now,
    );
    expect(result.netWealth).toBe(100_001);
    expect(result.exceedsNisab).toBe(true);
    expect(Number.isInteger(result.zakatDue)).toBe(true);
    expect(result.zakatDue).toBe(2500); // round(100,001 * 0.025) = round(2500.025)
  });
});
