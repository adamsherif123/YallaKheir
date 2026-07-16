import { startOfUTCDay } from './format';

// ─── Money ──────────────────────────────────────────────────────────────
//
// All monetary values are INTEGER PIASTRES (1 EGP = 100 piastres), never a
// float, never a raw Number standing in for EGP. 0.1 + 0.2 !== 0.3 — this is
// a donations app; zakat gets split across cases and totals get summed. A
// float here is a wrong receipt.
//
// Piastres is a branded number so a bare `number` cannot be passed where a
// Piastres value is expected — you must go through `asPiastres` (or derive
// one from arithmetic on existing Piastres values), which makes every money
// value's provenance traceable instead of an implicit, silent cast.
export type Piastres = number & { readonly __brand: 'Piastres' };

/** The one sanctioned way to mint a Piastres value from a raw number. */
export function asPiastres(value: number): Piastres {
  return value as Piastres;
}

/** Sums Piastres values. Integer addition is always exact — no rounding needed. */
export function sumPiastres(values: readonly Piastres[]): Piastres {
  return asPiastres(values.reduce((sum: number, v) => sum + v, 0));
}

// Multiplying an integer piastres value by a rate like 0.025 can land just
// under a rounding boundary due to float drift (the same class of bug fixed
// in format.ts's toPiastres — e.g. 40 * 0.025 can render as
// 0.9999999999999999 before rounding). toFixed snaps it back before Math.round.
function roundPiastres(value: number): Piastres {
  return asPiastres(Math.round(Number(value.toFixed(6))));
}

// ─── Domain enums ───────────────────────────────────────────────────────

export type Category =
  | 'medical'
  | 'food'
  | 'water'
  | 'education'
  | 'housing'
  | 'debt-relief'
  | 'orphans';

export type GivingType = 'sadaqah' | 'sadaqah_jariya' | 'zakat';

// Every donation has a lifecycle. Paymob transactions pend before they
// settle; without status we cannot reconcile against the gateway.
export type DonationStatus = 'pending' | 'succeeded' | 'failed' | 'refunded';

// Gold nisab = 85g, silver nisab = 595g. Silver yields a far lower threshold,
// meaning more people owe zakat. Choosing one silently is a fiqh decision —
// the user must choose, and the choice must be recorded (hence `basis` is a
// required, stored field on ZakatCalculation, never an app-wide constant).
export type NisabBasis = 'gold' | 'silver';

// The eight categories of zakat-eligible person (Surah At-Tawbah 9:60).
export type ZakatCategory =
  | 'faqir'
  | 'miskin'
  | 'gharim'
  | 'ibn_sabil'
  | 'riqab'
  | 'fi_sabilillah'
  | 'muallaf'
  | 'amil';

// ─── NGOs and budgets ───────────────────────────────────────────────────

export type NGO = {
  id: string;
  name: string;
  nameEn: string;
  registrationNo: string;
  logoUrl: string;
  verified: boolean;
};

export type BudgetItem = {
  id: string;
  label: string;
  labelEn: string;
  amount: Piastres;
};

// Zakat is owed to eight categories of PERSON (Surah At-Tawbah 9:60), not to
// categories of expense. "Heart surgery for a child" qualifies only if that
// family is faqir or miskin. Eligibility is therefore a fact about the
// recipient — not a boolean on the case.
//
// `category` and `attestedAt` stay REQUIRED on the eligible branch: a case
// can never claim zakat eligibility without naming which asnaf category it
// falls under and when that was attested. `attestedByNgoId` is nullable as
// of Session 10B — the admin is now the accountable party and may attest to
// eligibility himself, with no partner NGO vouching for it. This mirrors
// the revised cases_zakat_eligibility_consistent CHECK exactly.
export type ZakatEligibility =
  | { eligible: false }
  | {
      eligible: true;
      category: ZakatCategory;
      attestedByNgoId: string | null;
      attestedAt: string;
    };

export type Case = {
  id: string;
  title: string;
  titleEn: string;
  summary: string;
  summaryEn: string;
  story: string;
  storyEn: string;
  gallery: string[];
  goalAmount: Piastres;
  raisedAmount: Piastres;
  deadline: string; // ISO date (date-only, e.g. "2026-07-31")
  /** Nullable as of Session 10B — a case need not have an administering
   * NGO. The NGO concept is retained for verified partners, not required. */
  ngoId: string | null;
  budget: BudgetItem[];
  category: Category;
  featured: boolean;
  location: string;
  locationEn: string;
  donorCount: number;
  completed?: boolean;
  outcome?: string;
  outcomeEn?: string;
  zakatEligibility: ZakatEligibility;
};

// ─── Subscriptions ──────────────────────────────────────────────────────

// A real discriminated union. Writing `caseId: string | 'featured'` would
// collapse to `string` (a string literal is a subtype of string), losing all
// type-level distinction between "featured" and a real case id.
export type SubscriptionTarget = { kind: 'featured' } | { kind: 'case'; caseId: string };

export type SubscriptionStatus = 'active' | 'paused' | 'cancelled';

export type Subscription = {
  id: string;
  target: SubscriptionTarget;
  amount: Piastres;
  /** 1–28 inclusive, so the charge day exists in every month including February. */
  chargeDay: number;
  status: SubscriptionStatus;
  startedAt: string;
  totalGiven: Piastres;
};

// ─── Donations ──────────────────────────────────────────────────────────

type DonationCommon = {
  id: string;
  caseId: string;
  amount: Piastres;
  date: string;
  status: DonationStatus;
  method: string;
  receiptNo: string;
};

// Modeled as a discriminated union on `type` rather than two independent
// optional fields, because the brief's own "present iff" language is exactly
// a discriminated-union invariant: a sadaqah_jariya donation MUST carry a
// subscriptionId, a zakat donation MUST carry a zakatCalculationId, and a
// one-off sadaqah has neither. Optional fields on a flat type can't express
// "these two are mutually exclusive and each is required for one specific
// case" — this can.
export type Donation =
  | (DonationCommon & { type: 'sadaqah' })
  | (DonationCommon & { type: 'sadaqah_jariya'; subscriptionId: string })
  | (DonationCommon & { type: 'zakat'; zakatCalculationId: string });

// ─── Zakat calculation ──────────────────────────────────────────────────

export type ZakatInputs = {
  /** Grams of gold the donor personally owns — gold is a zakatable asset. */
  goldGramsOwned: number;
  /** Grams of silver the donor personally owns — silver is a zakatable asset. */
  silverGramsOwned: number;
  cash: Piastres;
  investments: Piastres;
  moneyOwedToYou: Piastres;
  debtsYouOwe: Piastres;
};

export type ZakatCalculation = {
  id: string;
  calculatedAt: string;
  basis: NisabBasis;
  nisabThreshold: Piastres;
  /** The gold/silver price date the threshold derives from. */
  nisabAsOf: string;
  /** Prices as supplied for this calculation, kept for audit. */
  goldPricePerGram: Piastres;
  silverPricePerGram: Piastres;
  /** Holdings and other inputs as entered, kept for audit. */
  goldGramsOwned: number;
  silverGramsOwned: number;
  cash: Piastres;
  investments: Piastres;
  moneyOwedToYou: Piastres;
  debtsYouOwe: Piastres;
  netWealth: Piastres;
  exceedsNisab: boolean;
  zakatDue: Piastres;
};

// One calculation may split its zakatDue across many cases.
export type ZakatAllocation = {
  zakatCalculationId: string;
  caseId: string;
  amount: Piastres;
};

// ─── Pure helpers ───────────────────────────────────────────────────────

export function percentFunded(c: Case): number {
  return c.raisedAmount / c.goalAmount;
}

export function daysRemaining(c: Case, now: Date = new Date()): number {
  const deadline = new Date(c.deadline);
  return Math.round((startOfUTCDay(deadline) - startOfUTCDay(now)) / 86_400_000);
}

// A user-defined type guard: narrows `c.zakatEligibility` to the `eligible:
// true` branch for callers that check this first, e.g.
// `if (isZakatEligible(c)) { c.zakatEligibility.category }`.
export function isZakatEligible(
  c: Case,
): c is Case & { zakatEligibility: Extract<ZakatEligibility, { eligible: true }> } {
  return c.zakatEligibility.eligible;
}

export function budgetTotal(c: Case): Piastres {
  return sumPiastres(c.budget.map((item) => item.amount));
}

// Module-level constants, not fields on any record — these are fixed fiqh
// weights (the nisab thresholds), not something derived per-calculation.
const NISAB_GOLD_GRAMS = 85;
const NISAB_SILVER_GRAMS = 595;
const ZAKAT_RATE = 0.025;

// Deliberately takes `id` and `now` as explicit parameters (beyond the
// brief's literal 4-argument signature) rather than minting a random id or
// reading the wall clock internally: a function that returns the full
// ZakatCalculation record (which includes an id and a calculatedAt
// timestamp) can only be "pure and testable" if those two pieces of
// non-deterministic state are supplied by the caller, not generated inside.
// `now` defaults for convenience, matching the daysRemaining(c, now?) pattern
// already established above.
export function calculateZakat(
  id: string,
  inputs: ZakatInputs,
  basis: NisabBasis,
  goldPricePerGram: Piastres,
  silverPricePerGram: Piastres,
  now: Date = new Date(),
): ZakatCalculation {
  // Gold/silver prices move daily and must never be hardcoded — a real price
  // feed is required before launch; until then callers must supply current
  // per-gram prices explicitly.

  // Gold and silver holdings are zakatable assets in their own right, not
  // just a nisab yardstick — value them and fold them into net wealth.
  const goldValue = roundPiastres(inputs.goldGramsOwned * goldPricePerGram);
  const silverValue = roundPiastres(inputs.silverGramsOwned * silverPricePerGram);

  const nisabThreshold =
    basis === 'gold'
      ? roundPiastres(NISAB_GOLD_GRAMS * goldPricePerGram)
      : roundPiastres(NISAB_SILVER_GRAMS * silverPricePerGram);

  const netWealth = roundPiastres(
    goldValue +
      silverValue +
      inputs.cash +
      inputs.investments +
      inputs.moneyOwedToYou -
      inputs.debtsYouOwe,
  );
  const exceedsNisab = netWealth >= nisabThreshold;
  const zakatDue = exceedsNisab ? roundPiastres(netWealth * ZAKAT_RATE) : asPiastres(0);

  return {
    id,
    calculatedAt: now.toISOString(),
    basis,
    nisabThreshold,
    nisabAsOf: now.toISOString(),
    goldPricePerGram,
    silverPricePerGram,
    goldGramsOwned: inputs.goldGramsOwned,
    silverGramsOwned: inputs.silverGramsOwned,
    cash: inputs.cash,
    investments: inputs.investments,
    moneyOwedToYou: inputs.moneyOwedToYou,
    debtsYouOwe: inputs.debtsYouOwe,
    netWealth,
    exceedsNisab,
    zakatDue,
  };
}
