-- Session 8: the idempotency backbone for the recurring-charge cron
-- (Part D). See REVIEW_SHEET_S8.md for the plain-English explanation —
-- summary here: `period_key` identifies "this subscription's charge for
-- this calendar month" (format 'sub_<subscription_id>_<YYYY-MM>' in
-- Africa/Cairo time — see supabase/functions/_shared/paymob.ts). Before
-- ever charging a card, the cron INSERTs a row here for that period_key.
-- The UNIQUE constraint below means a second attempt for the same
-- subscription+period fails to insert — that failure is the signal to
-- skip, not to charge again. This is "claim, then charge," not "charge,
-- then record" — the claim happens first specifically so a duplicate cron
-- run (retry, overlap, manual re-run) can never win the race and charge
-- twice, no matter how close together the two runs are.

-- 'initiated' (not 'succeeded') is deliberate: the cron's job is only to
-- hand a charge request off to Paymob successfully and create the
-- 'pending' donation that goes with it. Whether money actually moved is
-- decided later, exclusively by paymob-webhook, which is the single place
-- any donation ever becomes 'succeeded' or 'failed' — see
-- recurring-charge-cron's own comments for why settling inline here
-- instead would have been the wrong call. Join to donations via
-- donation_id to see the real outcome.
create type charge_attempt_status as enum (
  'attempting', 'initiated', 'failed', 'skipped_no_payment_method'
);

create table charge_attempts (
  id uuid primary key default gen_random_uuid(),
  subscription_id text not null references subscriptions (id) on delete cascade,
  period_key text not null,
  status charge_attempt_status not null default 'attempting',
  donation_id text references donations (id),
  failure_reason text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint charge_attempts_one_per_period unique (subscription_id, period_key)
);

-- Service-role only: RLS is enabled but NO policy is added for
-- `authenticated` at all, so default-deny blocks every user operation —
-- select, insert, update, delete, all of it. Only the cron's own
-- service-role connection (which bypasses RLS entirely) ever touches this
-- table. Nothing here is a user's data to see; it's purely internal
-- billing-run bookkeeping.
alter table charge_attempts enable row level security;
revoke all on charge_attempts from public;
