-- Session 8: link a donation to its Paymob order/transaction, for
-- reconciliation and for webhook dedupe (Part B). Both nullable — a
-- donation row is created as 'pending' before we necessarily have
-- Paymob's order id back, and paymob_transaction_id is only ever set once
-- the webhook settles the donation. Both UNIQUE: two donations must never
-- share the same Paymob reference, and paymob_transaction_id doubling as
-- a dedupe key is exactly what makes the webhook idempotent (see
-- paymob-webhook's own comments and REVIEW_SHEET_S8.md).

alter table donations
  add column paymob_order_id text,
  add column paymob_transaction_id text;

alter table donations
  add constraint donations_paymob_order_id_unique unique (paymob_order_id);

alter table donations
  add constraint donations_paymob_transaction_id_unique unique (paymob_transaction_id);

-- No RLS changes needed: RLS is row-level, not column-level, and the
-- existing donations_select_own / donations_insert_own_pending policies
-- from Session 7 already cover these new columns on rows a user owns.
-- Neither column holds card data or anything else sensitive beyond what
-- the row's existing amount/status already exposes to its owner.
