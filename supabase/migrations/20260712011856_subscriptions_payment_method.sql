-- Session 8 addition beyond Session 7's schema: the recurring-charge cron
-- (Part D) needs to know WHICH saved card to charge for a given
-- subscription. Session 7's `subscriptions` table had no such link — it
-- was written before payment_methods existed. Nullable, because a
-- subscription can be created (today's app flow, give-monthly.tsx) before
-- any card is on file; the cron skips subscriptions with no linked
-- payment method rather than failing (see recurring-charge-cron and
-- charge_attempts' 'skipped_no_payment_method' status).
--
-- `on delete set null` rather than `on delete cascade`/`restrict`:
-- deleting a saved card should never fail or cascade-delete a
-- subscription — it should just silently stop that subscription from
-- being charged until the user attaches a new card. Flagged in
-- REVIEW_SHEET_S8.md: this does NOT auto-flip the subscription's status
-- to 'paused', which a future session may want to add via a trigger; kept
-- out this session to keep the trigger surface small, matching Session
-- 7's stated preference.

alter table subscriptions
  add column payment_method_id uuid references payment_methods (id) on delete set null;
