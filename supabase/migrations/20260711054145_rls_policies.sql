-- Session 7: Row-Level Security. Default-deny on every table, then
-- explicit, minimal policies. See REVIEW_SHEET.md for a plain-English
-- explanation of each policy below — this file and that document must be
-- read together before anything here goes near a live project.
--
-- Conventions used throughout this file:
--   * `(select auth.uid())` rather than a bare `auth.uid()` call — wrapping
--     it in a scalar subquery lets Postgres evaluate it once per query
--     instead of once per row (Supabase's own documented RLS performance
--     guidance). This is a performance detail only; it does not change
--     what any policy allows or denies.
--   * Every policy is scoped `to authenticated` — nothing here is granted
--     to `anon`. Unauthenticated requests see nothing, full stop.
--   * `service_role` is never mentioned below because it doesn't need to
--     be: Supabase's service_role has BYPASSRLS and is not subject to any
--     policy on this list. Every place a table has no write policy for
--     `authenticated`, that write can only happen via service_role (a
--     backend/webhook using the service key) or, for `profiles`, via the
--     SECURITY DEFINER trigger. This is intentional and is the
--     "service-role operations" list in REVIEW_SHEET.md.

-- ─── Enable RLS on every table (default-deny) ──────────────────────────

alter table profiles enable row level security;
alter table ngos enable row level security;
alter table cases enable row level security;
alter table case_budget_items enable row level security;
alter table subscriptions enable row level security;
alter table zakat_calculations enable row level security;
alter table zakat_allocations enable row level security;
alter table donations enable row level security;

-- Lock down default grants before adding back exactly what's needed.
-- Belt-and-suspenders: RLS is the real gate, but a table with no grant at
-- all can't be queried through PostgREST regardless of policy, which is a
-- second independent layer against a misconfigured policy.
revoke all on profiles, ngos, cases, case_budget_items, subscriptions,
  zakat_calculations, zakat_allocations, donations
  from public;

-- ─── profiles ───────────────────────────────────────────────────────────
-- Own row only. No INSERT policy for users — that row is created solely
-- by the on_auth_user_created trigger (20260711054141_auth_trigger.sql),
-- which bypasses RLS via table-owner privilege, not via a policy. No
-- DELETE policy — account deletion is out of this session's scope.

grant select, update on profiles to authenticated;

create policy profiles_select_own
  on profiles for select
  to authenticated
  using (id = (select auth.uid()));

create policy profiles_update_own
  on profiles for update
  to authenticated
  using (id = (select auth.uid()))
  with check (id = (select auth.uid()));

-- ─── ngos, cases, case_budget_items — public catalog ───────────────────
-- Readable by any authenticated user. No write policy for any of the
-- three: users can never create/edit/delete an NGO, a case, or a budget
-- line. Only service_role (a future admin panel or manual admin SQL) can
-- write these tables.

grant select on ngos to authenticated;
grant select on cases to authenticated;
grant select on case_budget_items to authenticated;

create policy ngos_select_all
  on ngos for select
  to authenticated
  using (true);

create policy cases_select_all
  on cases for select
  to authenticated
  using (true);

create policy case_budget_items_select_all
  on case_budget_items for select
  to authenticated
  using (true);

-- ─── donations ──────────────────────────────────────────────────────────
-- SELECT/INSERT own only. INSERT additionally requires status='pending'
-- — a user can create the initial pending record for their own donation,
-- but only the payment webhook (service_role) can ever transition it to
-- succeeded/failed/refunded. No UPDATE or DELETE policy at all: once
-- written, a donation row is immutable from the user's side — the exact
-- "immutable financial record" requirement.

grant select, insert on donations to authenticated;

create policy donations_select_own
  on donations for select
  to authenticated
  using (user_id = (select auth.uid()));

create policy donations_insert_own_pending
  on donations for insert
  to authenticated
  with check (
    user_id = (select auth.uid())
    and status = 'pending'
  );

-- ─── subscriptions ──────────────────────────────────────────────────────
-- SELECT/INSERT/UPDATE own. Pausing/resuming/cancelling/editing the
-- amount are all just UPDATEs to a row the user already owns — the brief
-- doesn't ask for column-level restriction beyond ownership, so none is
-- added. No DELETE policy: cancelling sets status='cancelled', the row
-- itself is kept.

grant select, insert, update on subscriptions to authenticated;

create policy subscriptions_select_own
  on subscriptions for select
  to authenticated
  using (user_id = (select auth.uid()));

create policy subscriptions_insert_own
  on subscriptions for insert
  to authenticated
  with check (user_id = (select auth.uid()));

create policy subscriptions_update_own
  on subscriptions for update
  to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

-- ─── zakat_calculations ─────────────────────────────────────────────────
-- SELECT/INSERT own. No UPDATE/DELETE — a recompute is a new row, per the
-- brief; this also means a calculation, once saved, is an immutable audit
-- record of what was calculated and when.

grant select, insert on zakat_calculations to authenticated;

create policy zakat_calculations_select_own
  on zakat_calculations for select
  to authenticated
  using (user_id = (select auth.uid()));

create policy zakat_calculations_insert_own
  on zakat_calculations for insert
  to authenticated
  with check (user_id = (select auth.uid()));

-- ─── zakat_allocations ──────────────────────────────────────────────────
-- Same own-only SELECT/INSERT as zakat_calculations, but this table has
-- no user_id column of its own (it belongs to a calculation, which
-- belongs to a user) — ownership is checked by joining to
-- zakat_calculations. This still fundamentally reduces to auth.uid(), just
-- one join away instead of a bare column comparison.

grant select, insert on zakat_allocations to authenticated;

create policy zakat_allocations_select_own
  on zakat_allocations for select
  to authenticated
  using (
    exists (
      select 1 from zakat_calculations zc
      where zc.id = zakat_allocations.zakat_calculation_id
        and zc.user_id = (select auth.uid())
    )
  );

create policy zakat_allocations_insert_own
  on zakat_allocations for insert
  to authenticated
  with check (
    exists (
      select 1 from zakat_calculations zc
      where zc.id = zakat_allocations.zakat_calculation_id
        and zc.user_id = (select auth.uid())
    )
  );
