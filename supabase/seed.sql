-- Session 7 seed data — converts /mocks (cases.ts, archivedCases.ts,
-- ngos.ts, donations.ts, subscription.ts, zakatCalculations.ts) into rows
-- for local testing. All money is already integer piastres in the TS
-- mocks (asPiastres(...) values), so amounts below are copied verbatim,
-- no unit conversion needed.
--
-- IDs are text and copied verbatim from the mocks' own id strings
-- (e.g. 'case-layla-heart-surgery') rather than generated uuids — see
-- REVIEW_SHEET.md's "ID scheme" note for why, and the Session 9
-- reconciliation flag that goes with it.
--
-- case-sight-restoring is zakat_eligible here because mocks/archivedCases.ts
-- now says so too (category 'miskin', attested by its administering NGO) —
-- donation-5 is a type='zakat' donation to this case, and the two used to
-- disagree (mocks said `eligible: false`) until this session's
-- zakat-eligibility trigger caught the mismatch and the mock was fixed to
-- match the donation it already had on record. water-well stays not
-- eligible (nothing references it as a zakat donation).

-- ─── One test auth user ─────────────────────────────────────────────────
-- Mirrors app/(tabs)/profile.tsx's MOCK_USER (Ahmed Hassan / أحمد حسن).
-- This insert exercises the on_auth_user_created trigger, which should
-- create the matching profiles row automatically — if it doesn't, the
-- trigger migration has a bug.
--
-- NOTE: this is the one part of this session not exercised end-to-end —
-- see the session report for why (no local Postgres/Docker available in
-- the execution environment). auth.users' exact column set has shifted
-- across Supabase versions (e.g. `confirmed_at` became a generated
-- column in newer GoTrue releases and must NOT be inserted directly,
-- which is why it's omitted below). If this insert errors on
-- `supabase db reset`, check `\d auth.users` locally and adjust the
-- column list — the columns below are the widely-stable subset.
insert into auth.users (
  instance_id, id, aud, role, phone, encrypted_password,
  phone_confirmed_at, raw_app_meta_data, raw_user_meta_data,
  created_at, updated_at,
  confirmation_token, recovery_token, email_change_token_new, email_change
) values (
  '00000000-0000-0000-0000-000000000000',
  '11111111-1111-1111-1111-111111111111',
  'authenticated',
  'authenticated',
  '+201000000001',
  '',
  '2025-09-15T00:00:00Z',
  '{"provider":"phone","providers":["phone"]}',
  '{"display_name":"Ahmed Hassan"}',
  '2025-09-15T00:00:00Z',
  '2025-09-15T00:00:00Z',
  '', '', '', ''
);

-- profiles row is created by the trigger. Backfill display_name/phone in
-- case the trigger's raw_user_meta_data read doesn't line up with a given
-- local GoTrue version — harmless no-op if the trigger already set it.
update profiles
set display_name = 'Ahmed Hassan', phone = '+201000000001'
where id = '11111111-1111-1111-1111-111111111111';

-- ─── ngos ────────────────────────────────────────────────────────────────

insert into ngos (id, name, name_en, registration_no, logo_url, verified) values
  ('ngo-misr-el-kheir', 'مصر الخير', 'Misr El Kheir', '٢٠٠٧-١٤٥', 'https://placehold.co/200x200?text=Misr+El+Kheir', true),
  ('ngo-resala', 'جمعية رسالة', 'Resala', '٢٠٠٠-٣٢١', 'https://placehold.co/200x200?text=Resala', true),
  ('ngo-magdi-yacoub', 'مؤسسة مجدي يعقوب لجراحة القلب', 'Magdi Yacoub Heart Foundation', '٢٠٠٨-٥٧', 'https://placehold.co/200x200?text=Magdi+Yacoub', true),
  ('ngo-orman', 'جمعية أورمان', 'Orman', '٢٠٠٨-٩١', 'https://placehold.co/200x200?text=Orman', true);

-- ─── cases (active) ──────────────────────────────────────────────────────

insert into cases (
  id, title, title_en, summary, summary_en, story, story_en, gallery,
  goal_amount, raised_amount, deadline, ngo_id, category, location, location_en,
  donor_count, featured, completed, outcome, outcome_en,
  zakat_eligible, zakat_category, zakat_attested_by_ngo_id, zakat_attested_at
) values
  (
    'case-layla-heart-surgery', 'عملية قلب مفتوح لليلى، 6 سنوات', 'Heart surgery for Layla, age 6',
    'ليلى تحتاج إلى عملية قلب عاجلة لإنقاذ حياتها', 'Layla urgently needs heart surgery to save her life',
    'ليلى طفلة تبلغ من العمر 6 سنوات تعاني من عيب خلقي في القلب يهدد حياتها. تحتاج أسرتها إلى دعمكم لتغطية تكاليف العملية والرعاية اللاحقة في مؤسسة مجدي يعقوب لجراحة القلب.',
    'Layla is a 6-year-old girl with a life-threatening congenital heart defect. Her family needs your support to cover the cost of surgery and follow-up care at the Magdi Yacoub Heart Foundation.',
    array['https://placehold.co/800x600?text=Layla+1', 'https://placehold.co/800x600?text=Layla+2'],
    18000000, 12840000, '2026-07-31', 'ngo-magdi-yacoub', 'medical', 'المنيا', 'Minya',
    1842, true, false, null, null,
    true, 'faqir', 'ngo-magdi-yacoub', '2026-06-01T00:00:00.000Z'
  ),
  (
    'case-warm-meals', 'وجبات دافئة لـ 200 أسرة', 'Warm meals for 200 families',
    'توفير وجبات ساخنة يومية للأسر المحتاجة في حلوان', 'Providing daily hot meals for families in need in Helwan',
    'تعمل جمعية رسالة على توفير وجبات دافئة ومغذية يوميًا لـ 200 أسرة في حلوان تعاني من انعدام الأمن الغذائي.',
    'Resala is working to provide warm, nutritious meals daily to 200 families in Helwan facing food insecurity.',
    array['https://placehold.co/800x600?text=Meals+1', 'https://placehold.co/800x600?text=Meals+2'],
    9000000, 6125000, '2026-07-20', 'ngo-resala', 'food', 'حلوان', 'Helwan',
    934, false, false, null, null,
    true, 'miskin', 'ngo-resala', '2026-06-03T00:00:00.000Z'
  ),
  (
    'case-school-supplies', 'أدوات مدرسية لـ 500 طالب', 'School supplies for 500 students',
    'تجهيز الطلاب بالأدوات والكتب اللازمة للعام الدراسي', 'Equipping students with the tools and books needed for the school year',
    'تسعى مؤسسة مصر الخير لتوفير الحقائب والأدوات المدرسية والكتب لـ 500 طالب وطالبة في أسيوط لضمان استمرارهم في التعليم.',
    'Misr El Kheir is working to provide bags, school tools, and books for 500 students in Assiut to ensure they can continue their education.',
    array['https://placehold.co/800x600?text=School+1', 'https://placehold.co/800x600?text=School+2'],
    7500000, 2280000, '2026-08-25', 'ngo-misr-el-kheir', 'education', 'أسيوط', 'Assiut',
    421, false, false, null, null,
    false, null, null, null
  ),
  (
    'case-rebuild-home', 'إعادة بناء منزل آيل للسقوط', 'Rebuild a collapsing home',
    'أسرة تعيش في منزل مهدد بالانهيار تحتاج إلى منزل آمن', 'A family living in a home at risk of collapse needs a safe place to live',
    'تعيش الأسرة في منزل متصدع يهدد سلامتهم في كفر الشيخ. تعمل جمعية أورمان على إعادة بناء المنزل ليكون آمنًا لجميع أفراد الأسرة.',
    'The family lives in a cracked, unsafe home in Kafr El Sheikh. Orman is working to rebuild the home to be safe for the whole family.',
    array['https://placehold.co/800x600?text=Home+1', 'https://placehold.co/800x600?text=Home+2'],
    14000000, 9870000, '2026-09-10', 'ngo-orman', 'housing', 'كفر الشيخ', 'Kafr El Sheikh',
    612, false, false, null, null,
    true, 'faqir', 'ngo-orman', '2026-06-10T00:00:00.000Z'
  ),
  (
    'case-debt-relief', 'إغاثة الغارمين من الديون', 'Relief for those in debt',
    'مساعدة الأسر المثقلة بالديون على استعادة استقرارها', 'Helping families burdened by debt regain their stability',
    'تدعم جمعية أورمان الأسر التي أثقلتها الديون في الجيزة، من خلال تسوية الديون وتقديم الدعم القانوني اللازم لاستعادة استقرارهم.',
    'Orman supports families burdened by debt in Giza, through debt settlement and legal support to help them regain stability.',
    array['https://placehold.co/800x600?text=Debt+1', 'https://placehold.co/800x600?text=Debt+2'],
    20000000, 15430000, '2026-07-28', 'ngo-orman', 'debt-relief', 'الجيزة', 'Giza',
    1206, false, false, null, null,
    true, 'gharim', 'ngo-orman', '2026-06-05T00:00:00.000Z'
  ),
  (
    'case-orphans-clothing', 'كسوة ورعاية للأيتام', 'Clothing & sponsorship for orphans',
    'توفير الملابس والرعاية الصحية والرعاية المستمرة للأيتام', 'Providing clothing, healthcare, and ongoing sponsorship for orphans',
    'تعمل مؤسسة مصر الخير على توفير الكسوة والرعاية الصحية وبرامج الرعاية المستمرة لأيتام الإسكندرية لضمان حياة كريمة لهم.',
    'Misr El Kheir provides clothing, healthcare, and ongoing sponsorship programs for orphans in Alexandria to ensure a dignified life for them.',
    array['https://placehold.co/800x600?text=Orphans+1', 'https://placehold.co/800x600?text=Orphans+2'],
    12000000, 4760000, '2026-08-15', 'ngo-misr-el-kheir', 'orphans', 'الإسكندرية', 'Alexandria',
    389, false, false, null, null,
    true, 'miskin', 'ngo-misr-el-kheir', '2026-06-08T00:00:00.000Z'
  );

-- ─── cases (archived / completed) ────────────────────────────────────────

insert into cases (
  id, title, title_en, summary, summary_en, story, story_en, gallery,
  goal_amount, raised_amount, deadline, ngo_id, category, location, location_en,
  donor_count, featured, completed, outcome, outcome_en,
  zakat_eligible, zakat_category, zakat_attested_by_ngo_id, zakat_attested_at
) values
  (
    'case-water-well', 'بئر مياه لقرية', 'Water well for a village',
    'توفير مياه نظيفة ومستدامة لقرية في أسوان', 'Providing clean, sustainable water for a village in Aswan',
    'عانت القرية من نقص حاد في مياه الشرب النظيفة لسنوات. بفضل تبرعاتكم، تم حفر بئر مياه جديد يخدم القرية بأكملها.',
    'The village suffered from a severe shortage of clean drinking water for years. Thanks to your donations, a new well was drilled to serve the entire village.',
    array['https://placehold.co/800x600?text=Well+1', 'https://placehold.co/800x600?text=Well+2'],
    16000000, 16000000, '2026-04-30', 'ngo-orman', 'water', 'أسوان', 'Aswan',
    2103, false, true, 'حصلت 300 أسرة على مياه نظيفة', '300 families have clean water',
    false, null, null, null
  ),
  (
    -- zakat_eligible=true here matches mocks/archivedCases.ts (fixed to
    -- agree with donation-5, a zakat donation to this case) — see the
    -- file header comment.
    'case-sight-restoring', 'عمليات استعادة البصر', 'Sight-restoring operations',
    'عمليات جراحية لاستعادة البصر لمرضى في سوهاج', 'Sight-restoring surgeries for patients in Sohag',
    'عانى العديد من المرضى في سوهاج من فقدان البصر بسبب المياه البيضاء وأمراض أخرى قابلة للعلاج. بفضل تبرعاتكم، استعاد 60 مريضًا بصرهم.',
    'Many patients in Sohag suffered vision loss from cataracts and other treatable conditions. Thanks to your donations, 60 patients regained their sight.',
    array['https://placehold.co/800x600?text=Sight+1', 'https://placehold.co/800x600?text=Sight+2'],
    9500000, 9500000, '2026-03-15', 'ngo-misr-el-kheir', 'medical', 'سوهاج', 'Sohag',
    890, false, true, 'استعاد 60 مريضًا بصرهم', '60 patients regained sight',
    true, 'miskin', 'ngo-misr-el-kheir', '2026-02-15T00:00:00.000Z'
  );

-- ─── case_budget_items ────────────────────────────────────────────────────

insert into case_budget_items (id, case_id, label, label_en, amount) values
  ('budget-layla-surgery', 'case-layla-heart-surgery', 'العملية الجراحية', 'Surgery', 11000000),
  ('budget-layla-stay', 'case-layla-heart-surgery', 'الإقامة بالمستشفى', 'Hospital stay', 4000000),
  ('budget-layla-meds', 'case-layla-heart-surgery', 'الأدوية', 'Medication', 3000000),

  ('budget-meals-ingredients', 'case-warm-meals', 'المكونات', 'Ingredients', 6000000),
  ('budget-meals-cooking', 'case-warm-meals', 'الطهي', 'Cooking', 1800000),
  ('budget-meals-distribution', 'case-warm-meals', 'التوزيع', 'Distribution', 1200000),

  ('budget-school-bags', 'case-school-supplies', 'الحقائب والأدوات', 'Bags & tools', 4500000),
  ('budget-school-books', 'case-school-supplies', 'الكتب', 'Books', 3000000),

  ('budget-home-materials', 'case-rebuild-home', 'مواد البناء', 'Materials', 9000000),
  ('budget-home-labour', 'case-rebuild-home', 'العمالة', 'Labour', 3500000),
  ('budget-home-finishing', 'case-rebuild-home', 'التشطيبات', 'Finishing', 1500000),

  ('budget-debt-settlement', 'case-debt-relief', 'تسوية الديون', 'Debt settlement', 18000000),
  ('budget-debt-legal', 'case-debt-relief', 'الدعم القانوني', 'Legal support', 2000000),

  ('budget-orphans-clothing', 'case-orphans-clothing', 'الكسوة', 'Clothing', 5000000),
  ('budget-orphans-sponsorship', 'case-orphans-clothing', 'الرعاية المستمرة', 'Sponsorship', 5500000),
  ('budget-orphans-healthcare', 'case-orphans-clothing', 'الرعاية الصحية', 'Healthcare', 1500000),

  ('budget-well-drilling', 'case-water-well', 'الحفر', 'Drilling', 12000000),
  ('budget-well-infrastructure', 'case-water-well', 'البنية التحتية والمضخات', 'Pump & infrastructure', 3000000),
  ('budget-well-training', 'case-water-well', 'تدريب المجتمع', 'Community training', 1000000),

  ('budget-sight-surgeries', 'case-sight-restoring', 'العمليات الجراحية', 'Surgeries', 8000000),
  ('budget-sight-equipment', 'case-sight-restoring', 'المعدات', 'Equipment', 1000000),
  ('budget-sight-followup', 'case-sight-restoring', 'الرعاية اللاحقة', 'Follow-up care', 500000);

-- ─── payment_methods ─────────────────────────────────────────────────────
-- Session 8. FAKE test-mode data — not a real Paymob token, just a
-- placeholder string so local testing has a saved card on file to
-- exercise the recurring-charge cron against. A real token only ever
-- comes back from an actual Paymob test-mode transaction — see
-- REVIEW_SHEET_S8.md's end-to-end test steps for how to get one for real.

insert into payment_methods (id, user_id, paymob_token, brand, last_four, created_at) values
  ('22222222-2222-2222-2222-222222222222', '11111111-1111-1111-1111-111111111111', 'FAKE-TEST-TOKEN-DO-NOT-USE', 'Visa', '4242', '2026-03-01T00:00:00Z');

-- ─── subscriptions ─────────────────────────────────────────────────────────
-- mirrors mocks/subscription.ts. target_kind='featured' means
-- target_case_id is null (the case-of-the-month, not a fixed case).
-- payment_method_id links it to the fake card above (Session 8 addition —
-- mocks/subscription.ts has no such field, see REVIEW_SHEET_S8.md).

insert into subscriptions (id, user_id, target_kind, target_case_id, amount, charge_day, status, started_at, total_given, payment_method_id) values
  ('sub-featured-monthly', '11111111-1111-1111-1111-111111111111', 'featured', null, 30000, 1, 'active', '2026-03-01T00:00:00Z', 120000, '22222222-2222-2222-2222-222222222222');

-- ─── zakat_calculations ──────────────────────────────────────────────────
-- mirrors mocks/zakatCalculations.ts, computed there via the same
-- calculateZakat() this schema's numbers must match. nisab_as_of is
-- truncated to a date (see the schema migration's comment on this column).

insert into zakat_calculations (
  id, user_id, calculated_at, basis, nisab_threshold, nisab_as_of,
  gold_grams_owned, silver_grams_owned, gold_price_per_gram, silver_price_per_gram,
  cash, investments, money_owed_to_you, debts_you_owe,
  net_wealth, exceeds_nisab, zakat_due
) values
  (
    'zakat-calc-debt-relief', '11111111-1111-1111-1111-111111111111', '2026-06-15T00:00:00Z',
    'gold', 38250000, '2026-06-15',
    15, 0, 450000, 5500,
    30000000, 15000000, 2000000, 5000000,
    48750000, true, 1218750
  ),
  (
    'zakat-calc-sight-restoring', '11111111-1111-1111-1111-111111111111', '2026-06-20T00:00:00Z',
    'silver', 3272500, '2026-06-20',
    0, 50, 450000, 5500,
    5000000, 1000000, 500000, 1500000,
    5275000, true, 131875
  );

-- ─── donations ─────────────────────────────────────────────────────────────
-- mirrors mocks/donations.ts. date-only mock strings become midnight UTC
-- timestamptz values (see the schema migration's comment on created_at).

insert into donations (id, user_id, case_id, amount, type, status, method, receipt_no, created_at, subscription_id, zakat_calculation_id) values
  ('donation-1', '11111111-1111-1111-1111-111111111111', 'case-layla-heart-surgery', 50000, 'sadaqah', 'succeeded', 'Visa •••• 4242', 'RCT-2026-0001', '2026-06-12T00:00:00Z', null, null),
  ('donation-2', '11111111-1111-1111-1111-111111111111', 'case-debt-relief', 120000, 'zakat', 'succeeded', 'Mastercard •••• 1157', 'RCT-2026-0002', '2026-06-16T00:00:00Z', null, 'zakat-calc-debt-relief'),
  ('donation-3', '11111111-1111-1111-1111-111111111111', 'case-warm-meals', 25000, 'sadaqah', 'succeeded', 'Vodafone Cash •••• 8890', 'RCT-2026-0003', '2026-06-18T00:00:00Z', null, null),
  ('donation-4', '11111111-1111-1111-1111-111111111111', 'case-water-well', 75000, 'sadaqah_jariya', 'succeeded', 'Visa •••• 4242', 'RCT-2026-0004', '2026-04-01T00:00:00Z', 'sub-featured-monthly', null),
  ('donation-5', '11111111-1111-1111-1111-111111111111', 'case-sight-restoring', 30000, 'zakat', 'succeeded', 'Mastercard •••• 1157', 'RCT-2026-0005', '2026-06-21T00:00:00Z', null, 'zakat-calc-sight-restoring');

-- ─── zakat_allocations ─────────────────────────────────────────────────────
-- No mocks/zakatAllocations.ts exists — app/(tabs)/zakat.tsx computes
-- allocations as local component state only, nothing persisted in mocks.
-- The two rows below are INVENTED illustrative data (not derived from any
-- mock file), added purely to exercise this table's structure and its
-- join-based RLS policy during local testing.

insert into zakat_allocations (id, zakat_calculation_id, case_id, amount) values
  ('alloc-debt-relief-1', 'zakat-calc-debt-relief', 'case-debt-relief', 1218750),
  ('alloc-sight-restoring-1', 'zakat-calc-sight-restoring', 'case-sight-restoring', 131875);
