-- Session 8: saved card tokens. Paymob has no native subscriptions —
-- recurring billing means storing the TOKEN Paymob returns from a first
-- transaction, then charging that token on our own schedule (Part D).
--
-- ⚠️ This table stores ONLY the Paymob token plus display metadata (brand,
-- last_four). It must NEVER hold a PAN, CVV, expiry date, or any other raw
-- card data — the card number is entered directly into Paymob's own
-- hosted iframe, never passes through our backend, and the token is an
-- opaque reference Paymob understands, not a reversible encoding of the
-- card. This is what keeps this project out of PCI-DSS scope for card
-- data storage — see REVIEW_SHEET_S8.md's PCI note.

create table payment_methods (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references profiles (id) on delete cascade,
  paymob_token text not null check (length(paymob_token) > 0),
  brand text,
  last_four text,
  created_at timestamptz not null default now()
);

alter table payment_methods enable row level security;
revoke all on payment_methods from public;
grant select, insert, delete on payment_methods to authenticated;

-- Own-only SELECT/INSERT/DELETE. No UPDATE policy — a saved card's token
-- is immutable once stored; to "change" a card, delete it and add a new
-- one rather than editing a row in place.

create policy payment_methods_select_own
  on payment_methods for select
  to authenticated
  using (user_id = (select auth.uid()));

create policy payment_methods_insert_own
  on payment_methods for insert
  to authenticated
  with check (user_id = (select auth.uid()));

create policy payment_methods_delete_own
  on payment_methods for delete
  to authenticated
  using (user_id = (select auth.uid()));
