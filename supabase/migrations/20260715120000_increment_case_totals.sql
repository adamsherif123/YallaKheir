-- Session 10C: an atomic increment for paymob-webhook to bump a case's
-- running totals when a donation settles as succeeded. Mirrors
-- increment_subscription_total_given (20260712013732) exactly: a single
-- SQL UPDATE, never a read-then-write from the edge function.
--
-- ⚠️ WHY ATOMIC (single statement): two donations to the same case can
-- settle at the same instant (two overlapping webhook deliveries). If this
-- function read raised_amount, added p_amount in Deno, and wrote it back,
-- the two would race and one increment would be lost (classic lost update).
-- `set raised_amount = raised_amount + p_amount` reads and writes inside
-- ONE statement, so Postgres takes a row lock and serializes the two —
-- both increments land. donor_count is bumped in the same statement for
-- the same reason.
--
-- donor_count counts SUCCEEDED DONATIONS, not distinct donors: it is
-- incremented by 1 per settled donation, so a single donor giving three
-- times counts as 3, and each monthly charge of a subscription counts
-- again. This is the "simplest correct-for-now" choice from the brief;
-- distinct-donor counting would need a separate donors-per-case table or a
-- count(distinct user_id) view and is deliberately out of scope. Documented
-- here and in the session report so the number is not mistaken for a unique
-- headcount.
--
-- Idempotency is NOT this function's job — it trusts the caller to invoke
-- it exactly once per settled donation. paymob-webhook guarantees that: it
-- only calls this after the pending->succeeded UPDATE returns a row, and
-- that UPDATE is conditioned on `status = 'pending'`, so a replayed
-- callback matches zero rows, never reaches this call, and never
-- double-counts. See paymob-webhook/index.ts.
--
-- Same PUBLIC-grant hardening as increment_subscription_total_given:
-- Postgres grants EXECUTE to PUBLIC on new functions by default; the
-- revoke/grant pair restricts this to service_role, so a regular
-- authenticated user can never call it to inflate a case's raised_amount
-- directly. It exists solely for the webhook's settlement path, which uses
-- the service role (BYPASSRLS) — no client-facing RLS policy was loosened
-- to allow case writes; cases remain admin-write-only for users.
create or replace function public.increment_case_totals(
  p_case_id text,
  p_amount bigint
)
returns void
language sql
set search_path = public
as $$
  update cases
  set raised_amount = raised_amount + p_amount,
      donor_count = donor_count + 1
  where id = p_case_id;
$$;

revoke execute on function public.increment_case_totals(text, bigint) from public;
grant execute on function public.increment_case_totals(text, bigint) to service_role;
