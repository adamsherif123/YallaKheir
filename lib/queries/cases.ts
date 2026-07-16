import { supabase } from '@/lib/supabase';
import { asPiastres } from '@/lib/types';
import type { BudgetItem, Case, Category, Piastres, ZakatCategory, ZakatEligibility } from '@/lib/types';

// Session 7's DB schema mirrors lib/types.ts's *shapes* but not always its
// *structure*: the mocks split cases across two files (cases.ts +
// archivedCases.ts), but the real schema has ONE `cases` table with a
// `completed` boolean — there's no separate "archived" table to mirror.
// This actually maps more cleanly onto the TS `Case` type than the mocks'
// two-array split did, since `Case.completed`/`outcome`/`outcomeEn` were
// always just optional fields on the same type, never a separate type.
type CaseRow = {
  id: string;
  title: string;
  title_en: string;
  summary: string;
  summary_en: string;
  story: string;
  story_en: string;
  gallery: string[];
  goal_amount: number;
  raised_amount: number;
  deadline: string;
  ngo_id: string | null;
  category: Category;
  location: string;
  location_en: string;
  donor_count: number;
  featured: boolean;
  completed: boolean;
  outcome: string | null;
  outcome_en: string | null;
  zakat_eligible: boolean;
  zakat_category: ZakatCategory | null;
  zakat_attested_by_ngo_id: string | null;
  zakat_attested_at: string | null;
};

const CASE_COLUMNS =
  'id, title, title_en, summary, summary_en, story, story_en, gallery, goal_amount, raised_amount, ' +
  'deadline, ngo_id, category, location, location_en, donor_count, featured, completed, outcome, ' +
  'outcome_en, zakat_eligible, zakat_category, zakat_attested_by_ngo_id, zakat_attested_at';

// zakat_eligible/zakat_category/zakat_attested_by_ngo_id/zakat_attested_at
// are 4 flat, independently-nullable DB columns — mirroring
// lib/types.ts's ZakatEligibility discriminated union means collapsing
// them back into that union HERE, in the query layer, so no component
// ever has to know the DB doesn't store this as a union directly.
function mapZakatEligibility(row: CaseRow): ZakatEligibility {
  if (!row.zakat_eligible) return { eligible: false };
  return {
    eligible: true,
    category: row.zakat_category as ZakatCategory,
    // Nullable as of Session 10B (admin-attested cases have no NGO) — no
    // cast needed, unlike the two fields either side of it, which the
    // CHECK still guarantees are present whenever eligible is true.
    attestedByNgoId: row.zakat_attested_by_ngo_id,
    attestedAt: row.zakat_attested_at as string,
  };
}

// `budget` defaults to [] for every list-context fetch below — no list
// card in this app (Home's CaseListCard, the zakat-eligible list) ever
// reads a case's budget breakdown, only Case Detail does. fetchCaseById
// populates it for real via a second query. Money is asPiastres(...)
// straight from the bigint DB column — no float ever enters this mapping.
function mapCase(row: CaseRow, budget: BudgetItem[] = []): Case {
  return {
    id: row.id,
    title: row.title,
    titleEn: row.title_en,
    summary: row.summary,
    summaryEn: row.summary_en,
    story: row.story,
    storyEn: row.story_en,
    gallery: row.gallery,
    goalAmount: asPiastres(row.goal_amount),
    raisedAmount: asPiastres(row.raised_amount),
    deadline: row.deadline,
    ngoId: row.ngo_id,
    budget,
    category: row.category,
    featured: row.featured,
    location: row.location,
    locationEn: row.location_en,
    donorCount: row.donor_count,
    completed: row.completed,
    outcome: row.outcome ?? undefined,
    outcomeEn: row.outcome_en ?? undefined,
    zakatEligibility: mapZakatEligibility(row),
  };
}

// supabase-js's fancy select()-string type inference only works when the
// argument is a string LITERAL, not a `const` variable like CASE_COLUMNS
// above (chosen deliberately to avoid repeating this long column list 5
// times) — with a variable, the inferred row type collapses to an
// unhelpful `GenericStringError`, hence the `as unknown as CaseRow[]`
// casts below rather than a direct `as CaseRow[]`. CaseRow is this
// module's own hand-written contract against the schema migration, not
// generated from the DB, so these casts are exactly as trustworthy as
// that hand-written type — no more, no less.
export async function fetchFeaturedCase(): Promise<Case | null> {
  const { data, error } = await supabase.from('cases').select(CASE_COLUMNS).eq('featured', true).maybeSingle();
  if (error) throw new Error(error.message);
  return data ? mapCase(data as unknown as CaseRow) : null;
}

export async function fetchNonFeaturedCases(): Promise<Case[]> {
  const { data, error } = await supabase.from('cases').select(CASE_COLUMNS).eq('featured', false);
  if (error) throw new Error(error.message);
  return (data as unknown as CaseRow[]).map((row) => mapCase(row));
}

export async function fetchZakatEligibleCases(): Promise<Case[]> {
  const { data, error } = await supabase.from('cases').select(CASE_COLUMNS).eq('zakat_eligible', true);
  if (error) throw new Error(error.message);
  return (data as unknown as CaseRow[]).map((row) => mapCase(row));
}

// Used by Impact to resolve each donation's case (active or completed)
// in one batch query — the mocks' ALL_CASES = [...cases, ...archivedCases]
// concatenation collapses to a single table + .in() filter here.
export async function fetchCasesByIds(ids: string[]): Promise<Case[]> {
  const uniqueIds = Array.from(new Set(ids));
  if (uniqueIds.length === 0) return [];
  const { data, error } = await supabase.from('cases').select(CASE_COLUMNS).in('id', uniqueIds);
  if (error) throw new Error(error.message);
  return (data as unknown as CaseRow[]).map((row) => mapCase(row));
}

export async function fetchCaseById(id: string): Promise<Case | null> {
  const [caseResult, budgetResult] = await Promise.all([
    supabase.from('cases').select(CASE_COLUMNS).eq('id', id).maybeSingle(),
    supabase.from('case_budget_items').select('id, label, label_en, amount').eq('case_id', id),
  ]);
  if (caseResult.error) throw new Error(caseResult.error.message);
  if (!caseResult.data) return null;
  if (budgetResult.error) throw new Error(budgetResult.error.message);

  const budget: BudgetItem[] = budgetResult.data.map((b) => ({
    id: b.id,
    label: b.label,
    labelEn: b.label_en,
    amount: asPiastres(b.amount),
  }));
  return mapCase(caseResult.data as unknown as CaseRow, budget);
}

// ─── Admin write (Session 10A) ──────────────────────────────────────────
// cases.id / case_budget_items.id are `text primary key` with no DB
// default (Session 7 chose human-readable slugs over generated uuids for
// this admin-curated table) — the app must supply an id on insert.
// Slugified from the English title, plus a short random suffix so two
// cases with the same title can't collide.
function slugify(text: string): string {
  return text
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '') // strip combining diacritics left behind by NFKD
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40);
}

function generateCaseId(titleEn: string): string {
  const slug = slugify(titleEn) || 'case';
  const suffix = Math.random().toString(36).slice(2, 8);
  return `case-${slug}-${suffix}`;
}

export type CreateCaseBudgetItem = {
  label: string;
  labelEn: string;
  amount: Piastres;
};

export type CreateCaseInput = {
  title: string;
  titleEn: string;
  summary: string;
  summaryEn: string;
  story: string;
  storyEn: string;
  gallery: string[];
  goalAmount: Piastres;
  /** ISO date-only, e.g. "2026-12-31". */
  deadline: string;
  /** Optional as of Session 10B — null means "no administering NGO". */
  ngoId: string | null;
  category: Category;
  location: string;
  locationEn: string;
  featured: boolean;
  budget: CreateCaseBudgetItem[];
  zakatEligibility: ZakatEligibility;
};

// raisedAmount/donorCount/completed are never admin-entered — every new
// case starts at 0/0/false, matching lib/types.ts's own Case shape
// (raisedAmount and donorCount aren't optional there, so a freshly
// created case must have *some* value, and 0 is the only honest one for
// something nobody has donated to yet).
//
// Two sequential inserts, not one transaction: supabase-js has no
// multi-table transaction primitive from the client, only a real Postgres
// RPC function would give true atomicity. If the budget-items insert
// fails after the case insert already succeeded, this compensates with a
// best-effort delete of the just-created case (the admin now has DELETE
// via this session's new RLS policy) rather than leaving a case with zero
// budget items sitting in the catalog — not a real rollback (the delete
// itself could theoretically fail too), flagged as a follow-up in the
// session report.
export async function createCase(input: CreateCaseInput): Promise<string> {
  const caseId = generateCaseId(input.titleEn);
  const zakat = input.zakatEligibility;

  const { error: caseError } = await supabase.from('cases').insert({
    id: caseId,
    title: input.title,
    title_en: input.titleEn,
    summary: input.summary,
    summary_en: input.summaryEn,
    story: input.story,
    story_en: input.storyEn,
    gallery: input.gallery,
    goal_amount: input.goalAmount,
    raised_amount: 0,
    deadline: input.deadline,
    ngo_id: input.ngoId,
    category: input.category,
    location: input.location,
    location_en: input.locationEn,
    donor_count: 0,
    featured: input.featured,
    completed: false,
    zakat_eligible: zakat.eligible,
    zakat_category: zakat.eligible ? zakat.category : null,
    zakat_attested_by_ngo_id: zakat.eligible ? zakat.attestedByNgoId : null,
    zakat_attested_at: zakat.eligible ? zakat.attestedAt : null,
  });
  if (caseError) throw new Error(caseError.message);

  const budgetRows = input.budget.map((item, index) => ({
    id: `${caseId}-budget-${index}`,
    case_id: caseId,
    label: item.label,
    label_en: item.labelEn,
    amount: item.amount,
  }));

  const { error: budgetError } = await supabase.from('case_budget_items').insert(budgetRows);
  if (budgetError) {
    await supabase.from('cases').delete().eq('id', caseId);
    throw new Error(budgetError.message);
  }

  return caseId;
}
