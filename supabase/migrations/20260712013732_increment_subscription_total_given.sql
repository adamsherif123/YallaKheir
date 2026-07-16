-- Session 8: an atomic increment for paymob-webhook to bump
-- subscriptions.total_given on settlement, without a read-then-write
-- round trip from the edge function (which would be a race if two
-- webhook deliveries ever overlapped).
--
-- Postgres grants EXECUTE on newly created functions to PUBLIC by
-- default (unlike tables, which start with no grants) — the revoke/grant
-- pair below closes that: only service_role may call this, never a
-- regular authenticated user directly. Regular users have no business
-- incrementing their own subscription's total_given arbitrarily; this
-- exists solely for the webhook's settlement path.
create or replace function public.increment_subscription_total_given(
  p_subscription_id text,
  p_amount bigint
)
returns void
language sql
set search_path = public
as $$
  update subscriptions
  set total_given = total_given + p_amount
  where id = p_subscription_id;
$$;

revoke execute on function public.increment_subscription_total_given(text, bigint) from public;
grant execute on function public.increment_subscription_total_given(text, bigint) to service_role;
