-- Session 10A: in-app admin — is_admin flag + letting admins write cases
-- directly (previously service-role only). Human-review-lite: smaller
-- than Sessions 7/8, but still touches who can write the public catalog,
-- so read this migration alongside the session report before applying.

-- ─── profiles.is_admin ──────────────────────────────────────────────────
-- Default false. There is NO in-app way to become admin — this column is
-- flipped manually in the Supabase dashboard (Table Editor -> profiles ->
-- edit the row -> is_admin -> true) or via SQL as a superuser/service
-- role. Nothing in this app's own code ever writes this column.

alter table profiles add column is_admin boolean not null default false;

-- ⚠️ Closing a real gap, not a hypothetical one: Session 9's
-- profiles_update_own RLS policy only checks `id = auth.uid()` — it does
-- NOT restrict which COLUMNS a user can change on their own row. Without
-- the column-level grant below, a user could today already run
-- `update profiles set is_admin = true where id = auth.uid()` and it
-- would succeed, because nothing has ever stopped it — RLS is row-level,
-- not column-level, so the existing policy alone can't express "own row,
-- but not this column." A GRANT UPDATE naming specific columns is
-- Postgres's actual mechanism for that. This makes "no in-app way to
-- become admin, ever" literally true instead of just true-by-convention.
-- lib/queries/profile.ts's updateDisplayName is the only UPDATE this app
-- issues against profiles and only ever touches display_name, so this is
-- a no-op for existing functionality.
revoke update on profiles from authenticated;
grant update (display_name) on profiles to authenticated;

-- ─── is_admin() helper ──────────────────────────────────────────────────
-- Used inside the new cases/case_budget_items write policies below.
-- NOT security definer: it runs as the calling user, and every user
-- already has SELECT on their own profiles row via profiles_select_own
-- (Session 7) — no elevated privilege is needed to read one's own
-- is_admin flag, matching the same low-privilege reasoning already used
-- for the zakat-eligibility trigger in Session 8 (that function isn't
-- security definer either, for the same kind of reason). `coalesce(...,
-- false)` fails closed: a missing profile row (shouldn't happen, given
-- the Session-7 signup trigger) reads as "not admin," never as an error
-- that could be mishandled into "admin."
create function public.is_admin()
returns boolean
language sql
stable
security invoker
set search_path = public
as $$
  select coalesce((select is_admin from profiles where id = auth.uid()), false);
$$;

-- ─── cases, case_budget_items — admin write access ─────────────────────
-- SELECT is unchanged (cases_select_all / case_budget_items_select_all
-- from Session 7 still apply — any authenticated user reads the catalog).
-- Previously INSERT/UPDATE/DELETE on both tables had no policy at all,
-- meaning only service_role (which bypasses RLS) could write them. This
-- adds a policy allowing the same three operations when the caller is an
-- admin — service_role's access is unchanged (it was never gated by
-- policy). A non-admin authenticated user still cannot write either
-- table: is_admin() evaluates false for them, no USING(true) anywhere.

grant insert, update, delete on cases to authenticated;
grant insert, update, delete on case_budget_items to authenticated;

create policy cases_insert_admin
  on cases for insert
  to authenticated
  with check (is_admin());

create policy cases_update_admin
  on cases for update
  to authenticated
  using (is_admin())
  with check (is_admin());

create policy cases_delete_admin
  on cases for delete
  to authenticated
  using (is_admin());

create policy case_budget_items_insert_admin
  on case_budget_items for insert
  to authenticated
  with check (is_admin());

create policy case_budget_items_update_admin
  on case_budget_items for update
  to authenticated
  using (is_admin())
  with check (is_admin());

create policy case_budget_items_delete_admin
  on case_budget_items for delete
  to authenticated
  using (is_admin());

-- Every existing table-level CHECK constraint from Session 7 still
-- applies to admin-issued writes exactly as before — this migration adds
-- WHO may write, not what a write may contain:
--   * cases_zakat_eligibility_consistent (eligible=true requires
--     category + attested_by_ngo_id + attested_at all present, false
--     requires all three null) — an admin submitting an inconsistent
--     zakat state gets rejected by the DB the same as anyone would.
--   * goal_amount/amount CHECK (... > 0) on cases and case_budget_items —
--     still bigint piastres, still no float, still enforced.
--   * case_budget_items summing to goal_amount is still NOT a DB
--     constraint (documented, not enforced, per Session 7's own note in
--     the schema migration) — the admin UI is what enforces this for
--     admin-created cases this session; still no DB-level guarantee for
--     any future service-role or SQL-console write that skips the UI.
