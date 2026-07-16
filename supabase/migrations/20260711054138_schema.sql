-- Session 7: core schema. Mirrors lib/types.ts. Money is always bigint
-- piastres (1 EGP = 100 piastres) — never float/numeric for currency.
-- No RLS yet (see 20260711054145_rls_policies.sql) — this file only
-- creates structure and cross-field CHECK constraints.

-- ─── Enums ──────────────────────────────────────────────────────────────

create type category as enum (
  'medical', 'food', 'water', 'education', 'housing', 'debt-relief', 'orphans'
);

create type giving_type as enum ('sadaqah', 'sadaqah_jariya', 'zakat');

create type donation_status as enum ('pending', 'succeeded', 'failed', 'refunded');

create type nisab_basis as enum ('gold', 'silver');

-- The eight categories of zakat-eligible person (Surah At-Tawbah 9:60).
create type zakat_category as enum (
  'faqir', 'miskin', 'gharim', 'ibn_sabil', 'riqab', 'fi_sabilillah', 'muallaf', 'amil'
);

create type subscription_target_kind as enum ('featured', 'case');

create type subscription_status as enum ('active', 'paused', 'cancelled');

-- ─── profiles ───────────────────────────────────────────────────────────
-- One row per auth user. id is NOT self-generated — it IS the auth user's
-- id, created by the trigger in 20260711054141_auth_trigger.sql, never by
-- a direct user insert (see RLS: no INSERT policy for profiles).

create table profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text,
  phone text,
  created_at timestamptz not null default now()
);

-- ─── ngos ───────────────────────────────────────────────────────────────

create table ngos (
  id text primary key,
  name text not null,
  name_en text not null,
  registration_no text not null,
  logo_url text,
  verified boolean not null default false
);

-- ─── cases ──────────────────────────────────────────────────────────────
-- zakat_eligible/zakat_category/zakat_attested_by_ngo_id/zakat_attested_at
-- mirror lib/types.ts's ZakatEligibility discriminated union — the CHECK
-- below makes "eligible without attestation" impossible, exactly like the
-- TS tagged union does at compile time.
--
-- completed/outcome/outcome_en are left as three independent nullable
-- columns with NO cross-field CHECK, because lib/types.ts models them as
-- three independent optional fields (not a union) — a DB constraint
-- requiring outcome whenever completed=true would be stricter than the
-- TypeScript contract it's meant to mirror.

create table cases (
  id text primary key,
  title text not null,
  title_en text not null,
  summary text not null,
  summary_en text not null,
  story text not null,
  story_en text not null,
  gallery text[] not null default '{}',
  goal_amount bigint not null check (goal_amount > 0),
  raised_amount bigint not null default 0 check (raised_amount >= 0),
  deadline date not null,
  ngo_id text not null references ngos (id),
  category category not null,
  location text not null,
  location_en text not null,
  donor_count int not null default 0 check (donor_count >= 0),
  featured boolean not null default false,
  completed boolean not null default false,
  outcome text,
  outcome_en text,
  zakat_eligible boolean not null default false,
  zakat_category zakat_category,
  zakat_attested_by_ngo_id text references ngos (id),
  zakat_attested_at timestamptz,
  constraint cases_zakat_eligibility_consistent check (
    (
      zakat_eligible = false
      and zakat_category is null
      and zakat_attested_by_ngo_id is null
      and zakat_attested_at is null
    )
    or (
      zakat_eligible = true
      and zakat_category is not null
      and zakat_attested_by_ngo_id is not null
      and zakat_attested_at is not null
    )
  )
);

-- ─── case_budget_items ──────────────────────────────────────────────────
-- Invariant (documented, NOT enforced by a DB constraint): for every case,
-- SUM(case_budget_items.amount) should equal cases.goal_amount. A real
-- CHECK constraint cannot aggregate sibling rows in Postgres; the only way
-- to enforce this at the DB level is a DEFERRABLE INITIALLY DEFERRED
-- constraint trigger (fires at COMMIT, after all of a case's budget rows
-- are inserted). Skipped deliberately this session: case_budget_items has
-- no user-facing write policy at all (admin/service-role only — see RLS),
-- so this protects against admin data-entry mistakes, not a security
-- boundary a user could exploit. Adding a second trigger class for a
-- non-security invariant increases this review's surface area for
-- comparatively little safety benefit. Flagged in REVIEW_SHEET.md as a
-- deliberate simplification, not an oversight.

create table case_budget_items (
  id text primary key,
  case_id text not null references cases (id) on delete cascade,
  label text not null,
  label_en text not null,
  amount bigint not null check (amount > 0)
);

-- ─── subscriptions ──────────────────────────────────────────────────────
-- target_kind/target_case_id mirror lib/types.ts's SubscriptionTarget
-- discriminated union the same way cases' zakat fields mirror
-- ZakatEligibility above.

create table subscriptions (
  id text primary key,
  user_id uuid not null references profiles (id) on delete cascade,
  target_kind subscription_target_kind not null,
  target_case_id text references cases (id),
  amount bigint not null check (amount > 0),
  -- 1-28 inclusive, so the charge day exists in every month including
  -- February — same reasoning as the TS chargeDay comment.
  charge_day int not null check (charge_day between 1 and 28),
  status subscription_status not null default 'active',
  started_at timestamptz not null default now(),
  total_given bigint not null default 0 check (total_given >= 0),
  constraint subscriptions_target_consistent check (
    (target_kind = 'featured' and target_case_id is null)
    or (target_kind = 'case' and target_case_id is not null)
  )
);

-- ─── zakat_calculations ─────────────────────────────────────────────────
-- nisab_as_of is `date` per this session's spec. Note: lib/types.ts's
-- calculateZakat() actually stamps nisabAsOf with now.toISOString() (a
-- full timestamp) at runtime — see REVIEW_SHEET.md's divergence list.
-- seed.sql truncates to a date when loading the mock calculations.

create table zakat_calculations (
  id text primary key,
  user_id uuid not null references profiles (id) on delete cascade,
  calculated_at timestamptz not null default now(),
  basis nisab_basis not null,
  nisab_threshold bigint not null check (nisab_threshold >= 0),
  nisab_as_of date not null,
  gold_grams_owned numeric not null default 0 check (gold_grams_owned >= 0),
  silver_grams_owned numeric not null default 0 check (silver_grams_owned >= 0),
  gold_price_per_gram bigint not null check (gold_price_per_gram > 0),
  silver_price_per_gram bigint not null check (silver_price_per_gram > 0),
  cash bigint not null default 0 check (cash >= 0),
  investments bigint not null default 0 check (investments >= 0),
  money_owed_to_you bigint not null default 0 check (money_owed_to_you >= 0),
  debts_you_owe bigint not null default 0 check (debts_you_owe >= 0),
  net_wealth bigint not null,
  exceeds_nisab boolean not null,
  zakat_due bigint not null check (zakat_due >= 0)
);

-- ─── donations ──────────────────────────────────────────────────────────
-- user_id is NOT NULL — login is required to donate, matching the brief
-- literally ("[login required]"). There is deliberately no anonymous
-- donation path in this schema.
--
-- The type/subscription_id/zakat_calculation_id CHECK below is an addition
-- beyond this session's literal column list, added to mirror
-- lib/types.ts's Donation discriminated union exactly the same way the
-- cases zakat CHECK mirrors ZakatEligibility — "a sadaqah_jariya donation
-- MUST carry a subscriptionId, a zakat donation MUST carry a
-- zakatCalculationId, and a one-off sadaqah has neither" is direct
-- TypeScript-comment language this CHECK enforces at the DB level too.
-- Flagged in REVIEW_SHEET.md as an addition for explicit sign-off.
--
-- The cross-table "zakat type -> case must be zakat_eligible" rule is
-- NOT here (a CHECK cannot reference another table) — see
-- 20260711054143_zakat_eligibility_trigger.sql.

create table donations (
  id text primary key,
  user_id uuid not null references profiles (id) on delete cascade,
  case_id text not null references cases (id),
  amount bigint not null check (amount > 0),
  type giving_type not null,
  status donation_status not null default 'pending',
  method text not null,
  receipt_no text not null unique,
  created_at timestamptz not null default now(),
  subscription_id text references subscriptions (id),
  zakat_calculation_id text references zakat_calculations (id),
  constraint donations_type_fk_consistent check (
    (type = 'sadaqah' and subscription_id is null and zakat_calculation_id is null)
    or (type = 'sadaqah_jariya' and subscription_id is not null and zakat_calculation_id is null)
    or (type = 'zakat' and subscription_id is null and zakat_calculation_id is not null)
  )
);

-- ─── zakat_allocations ──────────────────────────────────────────────────
-- `id` is a DB-only surrogate key: lib/types.ts's ZakatAllocation has no
-- id field (it's keyed implicitly by the (calculation, case) pair —
-- app/(tabs)/zakat.tsx's own `allocations: Record<caseId, Piastres>`
-- shape literally cannot hold two entries for the same case). The unique
-- constraint below enforces that same "one allocation per case per
-- calculation" invariant at the DB level; it's an addition beyond the
-- literal column list, flagged in REVIEW_SHEET.md.

create table zakat_allocations (
  id text primary key,
  zakat_calculation_id text not null references zakat_calculations (id) on delete cascade,
  case_id text not null references cases (id),
  amount bigint not null check (amount > 0),
  constraint zakat_allocations_one_per_case unique (zakat_calculation_id, case_id)
);
