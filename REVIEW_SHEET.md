# Session 7 review sheet — read this before applying anything to a live project

This covers every table, every policy, every trigger, and every dashboard
step. Nothing in `supabase/migrations/` or `supabase/seed.sql` has been
applied to any remote project — these are local files only, waiting for
your review.

**Environment note up front:** this sandbox has no Docker installed, so I
could not run `supabase start` / `supabase db reset` to execute these
migrations end-to-end. I validated all 6 SQL files with a real Postgres
grammar parser (`libpg_query`, via the `pglast` package) instead, which
confirms every statement is syntactically valid Postgres DDL/DML — but that
is not the same as having actually run them against a live database. **You
should run `supabase start && supabase db reset` yourself before trusting
this beyond "carefully reviewed."** See "What I could and couldn't verify"
at the bottom for the one part most likely to need a small fix (the
`auth.users` seed insert).

---

## 1. Dashboard steps you need to do (I cannot do these)

- **Enable Phone auth provider** — Authentication → Providers → Phone, turn it on.
- **Configure an SMS gateway** — Supabase's phone OTP needs a third-party SMS
  provider configured (Twilio, MessageBird, Vonage, or Textlocal are the
  built-in options). You'll need an account with one of these and API
  credentials; I can't create or choose this for you.
- **Decide on email as secondary** — if you want email/password or email OTP
  available too, enable the Email provider alongside Phone. The schema
  doesn't care which providers are enabled — `profiles` just mirrors
  whatever `auth.users` row shows up, phone or email.
- **Rate limits / OTP expiry** — worth reviewing Supabase's default SMS rate
  limits and OTP expiry window under Authentication → Rate Limits before
  going live, especially since Egypt-specific SMS delivery can be slower
  than the defaults assume.

Nothing else in Part A requires dashboard work — there is no login UI or OTP
flow in the app this session, by design.

---

## 2. Tables — plain English, one line per table

| Table | What it holds |
|---|---|
| `profiles` | One row per signed-up user, created automatically. |
| `ngos` | The verified charities administering cases. |
| `cases` | The public case catalog (medical, food, etc.), including zakat eligibility. |
| `case_budget_items` | The budget line items shown on a case's detail page. |
| `donations` | Every donation a user makes — the sensitive financial table. |
| `subscriptions` | Monthly recurring giving plans. |
| `zakat_calculations` | A saved snapshot of a user's zakat calculation. |
| `zakat_allocations` | How a zakat calculation's due amount was split across cases. |
| `zakat_donations_report` (view) | A read-only report joining succeeded zakat donations to their case/category/attesting NGO — not a new table, just a query. |

---

## 3. Every RLS policy, plain English

**Every table below has RLS enabled. Every policy is scoped `to
authenticated` — nothing is granted to `anon` (unauthenticated requests see
nothing). No policy anywhere uses `USING (true)` on a table that holds
per-user data.**

### profiles
- `profiles_select_own`: a logged-in user can READ their own profile only —
  `id = auth.uid()`. Nobody reads anyone else's profile.
- `profiles_update_own`: a logged-in user can UPDATE only their own profile
  row, and only to a row that is still their own (`id = auth.uid()` on both
  the read side and the write side). They cannot reassign a profile to
  someone else.
- **No INSERT policy.** A user cannot create their own profile row directly
  — see the trigger explanation in section 4. **No DELETE policy** —
  account deletion is out of scope this session.

### ngos
- `ngos_select_all`: any logged-in user can read the full NGO list. This is
  public catalog data, not per-user data — `USING (true)` here is
  intentional and correct (see the "traps avoided" section for why this
  doesn't violate the no-`USING(true)`-on-user-data rule).
- **No write policy at all.** No user, logged in or not, can create, edit,
  or delete an NGO. Only the service role (an admin panel, later) can.

### cases
- `cases_select_all`: same as `ngos` — any logged-in user reads the full
  case catalog, including each case's zakat eligibility fields.
- **No write policy at all.** Users never create or edit cases.

### case_budget_items
- `case_budget_items_select_all`: any logged-in user can read the budget
  breakdown for any case.
- **No write policy at all.** Same reasoning as `cases`.

### donations — the most sensitive table
- `donations_select_own`: a logged-in user can READ a donation only if
  `user_id = auth.uid()`. Nobody reads anyone else's giving history — this
  is the exact scenario the session brief opened with as the nightmare
  case, and this one line is what prevents it.
- `donations_insert_own_pending`: a logged-in user can CREATE a donation
  only for themselves (`user_id = auth.uid()`), and only with
  `status = 'pending'`. A user cannot self-mark a donation as `succeeded` —
  that transition can only happen via the service role (the payment
  webhook), which bypasses RLS entirely.
- **No UPDATE or DELETE policy at all.** Once a donation row exists, a user
  can never modify or remove it through the normal API. It is an immutable
  financial record from their side.

### subscriptions
- `subscriptions_select_own` / `subscriptions_insert_own` /
  `subscriptions_update_own`: a logged-in user can read, create, and update
  only their own subscription rows (`user_id = auth.uid()` on every one).
  Pausing, resuming, cancelling, and editing the monthly amount are all just
  updates to a row the user already owns, so one UPDATE policy covers all of
  them — cancelling sets `status = 'cancelled'`, it does not delete the row.
- **No DELETE policy.** The subscription record is kept forever, even
  cancelled.

### zakat_calculations
- `zakat_calculations_select_own` / `zakat_calculations_insert_own`: a
  logged-in user can read and create only their own calculations
  (`user_id = auth.uid()`).
- **No UPDATE or DELETE policy.** Recomputing zakat creates a new row
  instead of editing an old one — every calculation a user has ever run
  stays as a permanent, immutable audit record.

### zakat_allocations
- `zakat_allocations_select_own` / `zakat_allocations_insert_own`: same
  "only your own" rule as everywhere else, but this table doesn't have a
  `user_id` column of its own — an allocation belongs to a calculation,
  which belongs to a user. So the check is "does the calculation this
  allocation points at belong to me?" via a one-hop lookup, instead of a
  direct column comparison. It still ultimately reduces to `auth.uid()`,
  just indirectly.
- **No UPDATE or DELETE policy**, same reasoning as `zakat_calculations`.

### zakat_donations_report (view)
- No policy of its own — views don't carry policies. Instead, the view is
  created `WITH (security_invoker = true)`, which makes it run as the
  querying user rather than as the view's owner. That means when a user
  queries this view, it re-applies `donations_select_own` underneath —
  they only ever see their own zakat donations through this view, exactly
  as if they'd queried `donations` directly. **This is the single most
  important line in this whole session to double-check** — without
  `security_invoker = true`, this view would silently expose every user's
  zakat donations to every other user, which is precisely the mistake the
  brief opened with.

---

## 4. Triggers explained

**`on_auth_user_created`** (fires after every `auth.users` insert): creates
the matching `profiles` row automatically, copying the new user's id, phone,
and (if supplied at signup) a `display_name` from signup metadata. It runs
`SECURITY DEFINER` with `search_path` pinned to `public` — meaning it
executes with the privileges of the function's owner (the migration role),
which is also the owner of the `profiles` table, so it bypasses RLS via
Postgres's normal table-owner rule rather than through any policy. This is
exactly why `profiles` has no INSERT policy for users: the only way a
profile row is ever created is through this trigger, never directly.

**`donations_enforce_zakat_eligibility`** (fires before every `donations`
insert/update): if the donation's `type` is `'zakat'`, it looks up the
referenced case's `zakat_eligible` flag and rejects the write outright if
that case isn't eligible. This is the DB-level version of "zakat is
special" — a `CHECK` constraint can't do this because `CHECK` constraints
can only see the row being written, not other tables, so a real trigger is
the only way to make this rule unconditional rather than app-enforced.
Unlike the auth trigger, this one is **not** `SECURITY DEFINER` — it runs
as whoever is inserting the donation (a normal user, or the service role),
and that's fine because both already have `SELECT` on `cases` under this
session's own catalog policy. Keeping it low-privilege is deliberate.

**⚠️ Real bug this trigger surfaced (now fixed):** `mocks/donations.ts` has
`donation-5` as a `zakat` donation to `case-sight-restoring`, but
`mocks/archivedCases.ts` used to mark that case
`zakatEligibility: { eligible: false }` — seeding this as-is would have
failed, correctly, against the new trigger. This is a real data-integrity
bug the trigger caught by design, not a hypothetical. `mocks/archivedCases.ts`
has since been corrected to `{ eligible: true, category: 'miskin',
attestedByNgoId: 'ngo-misr-el-kheir', attestedAt: '2026-02-15T00:00:00.000Z' }`
— matching the donation it already had on record — and `supabase/seed.sql`
was updated to agree. The frontend mocks and the seed data are now
consistent; all 57 tests still pass.

---

## 5. Service-role / elevated-privilege operations

Anything below this line cannot happen through the normal `authenticated`
API — it requires either the service-role key (a trusted backend/webhook)
or the one `SECURITY DEFINER` trigger already covered above.

1. **Payment confirmation.** Transitioning a donation from `pending` to
   `succeeded`/`failed`/`refunded` — no user policy allows updating
   `donations` at all, so this can only happen via the payment gateway's
   webhook handler using the service-role key.
2. **Admin catalog management.** Creating/editing/deleting `ngos`, `cases`,
   or `case_budget_items` — no user policy allows writing any of these
   three tables. This will need an admin panel (or manual SQL) using the
   service-role key, in a later session.
3. **`profiles` row creation** — technically not the service role, but the
   same "elevated privilege, not a policy" category: the `SECURITY
   DEFINER` trigger in section 4, not application code with a service key.
   Worth knowing it's a different mechanism from #1 and #2.
4. *(Flagged, not built this session)* a monthly billing job that creates a
   new `donations` row for each active `sadaqah_jariya` subscription on its
   `charge_day` would also need the service role in practice, since it runs
   on a schedule rather than in response to an interactively authenticated
   user. Out of this session's scope (no payment integration yet) —
   mentioned here so it's on the radar for whichever session builds it.

---

## 6. Traps checklist — confirmed avoided

- ✅ **No policy uses `USING (true)` on a user-data table.** The only two
  `USING (true)` policies in this session are `ngos_select_all` and
  `cases_select_all`/`case_budget_items_select_all` — all three are public
  catalog data with no per-user ownership concept, which is exactly what
  `USING (true)` is for. Every table that has a `user_id` (or a one-hop
  path to one) uses `auth.uid()` instead.
- ✅ **Every user-data policy references `auth.uid()`.** Directly as a
  column comparison on `profiles`, `donations`, `subscriptions`,
  `zakat_calculations`; indirectly via a one-hop `EXISTS` subquery on
  `zakat_allocations` (see section 3).
- ✅ **RLS is actually enabled on every table**, not just policies added
  without the `ENABLE ROW LEVEL SECURITY` statement — see the top of
  `20260711054145_rls_policies.sql`, which enables RLS on all 8 tables
  before a single policy is created.
- ✅ **Service-role/webhook paths are documented** — section 5 above lists
  every operation that requires elevated privilege and why.

---

## 7. Divergences from `lib/types.ts` (flagged for Session 9)

- **ID scheme.** The TS types just say `id: string`; the mocks use
  human-readable slugs (`'case-layla-heart-surgery'`, `'donation-1'`). This
  session mirrors that exactly — every table except `profiles` uses `text`
  primary keys with the same slug-style ids, rather than generating `uuid`s.
  This keeps the seed data 1:1 with the mocks and makes Session 9's swap
  from mock arrays to real queries mostly mechanical. **Worth reconsidering
  for `donations`, `subscriptions`, `zakat_calculations`, and
  `zakat_allocations` specifically** — those are real transactional,
  user-generated tables in production, where a `uuid default
  gen_random_uuid()` is the more standard choice; `cases`/`ngos` staying as
  admin-curated text slugs is fine either way. Deferred rather than decided
  here to keep this review's surface area focused on RLS/security, not ID
  aesthetics.
- **`donations.created_at` vs TS's `date` field.** The TS field is named
  `date` and, in the mocks, only ever holds a date-only string
  (`'2026-06-12'`, no time). This session's schema (per the brief's own
  column list) uses `created_at timestamptz` — a different name and a
  finer-grained type. `seed.sql` converts each mock date to midnight UTC.
  Session 9 should decide whether the app actually needs time-of-day
  precision or should keep displaying date-only granularity.
- **`zakat_calculations.nisab_as_of` is `date`, but `calculateZakat()` in
  `lib/types.ts` actually stamps it with `now.toISOString()`** — a full
  timestamp, not a date. This session follows the brief's explicit column
  spec (`date`) rather than the TS runtime value; `seed.sql` truncates to a
  date. Flagged in case a future session wants sub-day precision here.
- ~~`case-sight-restoring`'s zakat eligibility~~ — resolved, see section 4.
  The TS mock and the seed now agree; no divergence remains here.
- **Two additions beyond the literal column list**, both directly mirroring
  invariants already stated in `lib/types.ts`'s own comments, not new rules
  invented this session:
  - `donations_type_fk_consistent` CHECK — enforces the same "sadaqah has
    neither id, sadaqah_jariya requires subscriptionId, zakat requires
    zakatCalculationId" rule the TS `Donation` discriminated union already
    enforces at compile time.
  - `zakat_allocations_one_per_case` UNIQUE constraint — mirrors
    `app/(tabs)/zakat.tsx`'s own `Record<caseId, Piastres>` allocation
    shape, which structurally cannot hold two entries for the same case.
  Both are called out here in case you'd rather they were separate,
  optional migrations instead of bundled into the base schema.
- **Budget-sum invariant not enforced at the DB level.** `case_budget_items`
  amounts should sum to `cases.goal_amount` for every case (true for all 8
  seeded cases). A real Postgres `CHECK` can't aggregate sibling rows; the
  only DB-level option is a `DEFERRABLE INITIALLY DEFERRED` constraint
  trigger. Skipped deliberately — `case_budget_items` has no user-facing
  write path at all this session (admin/service-role only), so this
  protects against admin typos, not a security boundary. Documented as a
  comment in the schema migration instead of enforced.

---

## 8. What I could and couldn't verify

**Verified:** all 6 SQL files parse as syntactically valid Postgres
(top-level DDL/DML) via `libpg_query`. Table/column/constraint design,
policy logic, and the zakat-eligibility fix were checked by hand, multiple
passes, against `lib/types.ts` and every file in `/mocks`.

**Not verified (no Docker in this sandbox, so no local Postgres to
actually run against):**
- Whether `supabase/migrations/*.sql` actually apply cleanly in order via
  `supabase db reset` — no execution-level errors would be visible to me
  even if one existed.
- Whether `supabase/seed.sql`'s direct `auth.users` insert matches your
  local GoTrue schema version's exact column set. I deliberately used only
  the widely-stable columns and explicitly avoided `confirmed_at` (a
  generated column in newer GoTrue releases that cannot be inserted
  directly), but this is the single piece of SQL in this session most
  likely to need a small adjustment. If it errors, run `\d auth.users` in
  the local Postgres and adjust the column list in the seed's first
  `insert into auth.users (...)` statement.
- The PL/pgSQL statement bodies inside the two trigger functions (`IF`,
  `SELECT ... INTO`, `RAISE EXCEPTION ... USING errcode`) were reviewed by
  hand only — the syntax parser I used has a known limitation with
  `RETURNS trigger` functions specifically (confirmed via a minimal
  reproduction) and couldn't validate those bodies.

**Recommended before going anywhere near a real project:** run `supabase
start && supabase db reset` locally, confirm it completes without error,
then spot-check a few things by hand: try inserting a `zakat` donation
against a non-eligible case as the seeded test user and confirm it's
rejected; try selecting another (nonexistent) user's donations and confirm
you get zero rows, not an error and not real data.
