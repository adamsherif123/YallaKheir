-- Session 7: the "zakat separation" reporting story — "how much zakat
-- flowed and to which eligible recipients" as one query, done as a VIEW
-- over the existing tables, not a parallel ledger table.
--
-- security_invoker = true is the load-bearing detail here. Without it, a
-- Postgres view runs with the privileges of its OWNER (by default the
-- migration role), which would silently BYPASS donations' own RLS and
-- expose every user's zakat donations to every other user through this
-- view — the exact "one user reading another's donation history" mistake
-- this whole session exists to prevent. With security_invoker = true, the
-- view instead runs as the querying user, so donations_select_own
-- (20260711054145_rls_policies.sql) applies to it exactly as if the user
-- had queried `donations` directly. The view has no RLS policies of its
-- own because views don't carry policies — its security comes entirely
-- from this setting plus the underlying tables' RLS.
create view zakat_donations_report
  with (security_invoker = true)
as
select
  d.id as donation_id,
  d.user_id,
  d.amount,
  d.status,
  d.created_at,
  c.id as case_id,
  c.title as case_title,
  c.title_en as case_title_en,
  c.zakat_category,
  n.id as attesting_ngo_id,
  n.name as attesting_ngo_name,
  n.name_en as attesting_ngo_name_en
from donations d
join cases c on c.id = d.case_id
left join ngos n on n.id = c.zakat_attested_by_ngo_id
where d.type = 'zakat'
  and d.status = 'succeeded';

-- Grant only — no policy to add (views don't take policies). A user
-- querying this view still only ever sees rows that pass
-- donations_select_own, because of security_invoker above.
grant select on zakat_donations_report to authenticated;
