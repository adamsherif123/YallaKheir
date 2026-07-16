-- Session 10B: (1) NGOs become OPTIONAL on a case, (2) a Storage bucket
-- for case images, writable by admins only.
--
-- Context for (1): the product model changed — a single admin (the app
-- owner) now adds and markets his own cases and is himself the
-- accountable party. The ngos table and the FK are deliberately KEPT, not
-- dropped: verified NGO partners remain a supported concept for later,
-- they're just no longer mandatory.

-- ─── 1a. cases.ngo_id becomes nullable ─────────────────────────────────
-- The foreign key stays exactly as it was: if an ngo_id IS present it
-- must still point at a real NGO row. Dropping NOT NULL only allows the
-- column to be absent, it doesn't weaken referential integrity when it's
-- present.

alter table cases alter column ngo_id drop not null;

-- ─── 1b. zakat attestation: NGO attester becomes optional ──────────────
-- zakat_attested_by_ngo_id was already a nullable COLUMN (Session 7), but
-- the cases_zakat_eligibility_consistent CHECK forced it to be non-null
-- whenever zakat_eligible was true. That CHECK is the only thing being
-- relaxed here.
--
-- The revised rule, in plain English:
--
--   * If a case is NOT zakat-eligible: all three zakat fields must be
--     empty (category, attester, attested_at) — unchanged.
--   * If a case IS zakat-eligible: it must still name an asnaf CATEGORY
--     and carry an ATTESTED_AT timestamp. The attesting NGO is now
--     OPTIONAL — the admin can attest to eligibility himself, without a
--     partner NGO vouching for it.
--
-- What this deliberately does NOT do: it does not let a case be marked
-- zakat-eligible with no category and no timestamp. Zakat is owed to
-- eight categories of PERSON (Surah At-Tawbah 9:60) — a case claiming
-- eligibility while naming no category and no date of attestation is
-- still impossible at the database level, exactly as in Session 7. Only
-- the "who vouched for it" field is now allowed to be absent.

alter table cases drop constraint cases_zakat_eligibility_consistent;

alter table cases add constraint cases_zakat_eligibility_consistent check (
  (
    zakat_eligible = false
    and zakat_category is null
    and zakat_attested_by_ngo_id is null
    and zakat_attested_at is null
  )
  or (
    zakat_eligible = true
    and zakat_category is not null
    and zakat_attested_at is not null
    -- zakat_attested_by_ngo_id intentionally unconstrained in this branch:
    -- null (admin-attested) and not-null (NGO-attested) are both valid.
  )
);

-- ─── 2. Storage bucket for case images ─────────────────────────────────
-- The bucket row itself. `public = true` is what makes an object's URL
-- readable without a signed token, so the app's <Image source={{ uri }}>
-- can render straight from the gallery text[] column with no auth
-- round-trip. These images ARE public content (they're on a public
-- fundraising page), so this is intended, not an oversight.
--
-- If this INSERT fails when you run `supabase db push` (some projects
-- restrict direct writes to storage.buckets), create the bucket in the
-- dashboard instead — Storage -> New bucket -> name "case-images",
-- Public bucket = ON — and re-run. `on conflict do nothing` makes this
-- migration safe to apply either way, in either order.

insert into storage.buckets (id, name, public)
values ('case-images', 'case-images', true)
on conflict (id) do nothing;

-- ─── Storage access policies (on storage.objects) ──────────────────────
-- ⚠️ `public = true` on the bucket above governs READ of an object URL.
-- It does NOT grant write. Writes are governed by RLS policies on
-- storage.objects — which is what these are. Without an INSERT policy,
-- nobody but service_role could upload at all.
--
-- In plain English:
--   * ANYONE (including a logged-out visitor) can READ an object in this
--     bucket. That is what makes the images actually display.
--   * ONLY AN ADMIN can upload, overwrite, or delete an object in this
--     bucket. is_admin() is the very same helper that gates case writes
--     (Session 10A), so "who may add a case" and "who may add a case's
--     images" are one rule, enforced by Postgres — not by the app hiding
--     a button. A non-admin's upload is rejected server-side.
--
-- Every policy below is scoped to bucket_id = 'case-images' — none of
-- them grant anything in any other bucket.

create policy case_images_public_read
  on storage.objects for select
  to public
  using (bucket_id = 'case-images');

create policy case_images_admin_insert
  on storage.objects for insert
  to authenticated
  with check (bucket_id = 'case-images' and is_admin());

create policy case_images_admin_update
  on storage.objects for update
  to authenticated
  using (bucket_id = 'case-images' and is_admin())
  with check (bucket_id = 'case-images' and is_admin());

create policy case_images_admin_delete
  on storage.objects for delete
  to authenticated
  using (bucket_id = 'case-images' and is_admin());
