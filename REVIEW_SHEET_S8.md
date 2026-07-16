# Session 8 review sheet — read this before deploying anything or pointing at a live Paymob account

TEST MODE ONLY. No real money moves anywhere in this session's design. This
covers the money flow, the idempotency guarantee, the HMAC check, every
secret, and every service-role operation. Nothing has been deployed —
these are local files only.

**Environment note up front:** this sandbox has neither Docker nor Deno
installed, so I could not run `supabase start`, `supabase functions serve`,
or `deno check` — nothing here has been executed end to end. I validated
every SQL file with a real Postgres grammar parser (`libpg_query`, as in
Session 7) and every Edge Function file with the TypeScript compiler's own
parser (syntax-level only, no type/module resolution, since these use
Deno-specific imports a Node-based `tsc` can't resolve). Both passed
cleanly on every file. **You should run this locally yourself
(`supabase start && supabase db reset`, then `supabase functions serve
--env-file .env`) before trusting this beyond "carefully reviewed."** See
"What I could and couldn't verify" at the bottom.

---

## 1. The money flow, step by step

**First payment / saving a card (interactive):**
1. App calls `paymob-tokenize-and-pay` with the user's session, an amount,
   and a case. The function creates a `donations` row with
   `status='pending'`, then calls Paymob: get an auth token → register an
   order (referencing our donation id) → request a payment key with
   `save_card: true`.
2. The function returns an iframe URL. The app (Session 9) embeds it. The
   user types their card number, expiry, and CVV **directly into Paymob's
   own hosted form** — none of that ever reaches our backend.
3. Paymob processes the charge and, asynchronously, POSTs the result to
   `paymob-webhook`.
4. The webhook verifies the callback's signature (§3 below), then — only
   if verification passes — looks up the donation by the Paymob order id,
   and flips it from `pending` to `succeeded` or `failed`. If the card was
   tokenized, it also saves the returned token to `payment_methods`.

**Recurring charge (no user present):**
1. Once a day, `recurring-charge-cron` runs. For every `active`
   subscription whose `charge_day` matches today (in Cairo time), it
   claims that subscription's billing period (§2 below), creates a new
   `pending` donation (`type='sadaqah_jariya'`), and calls Paymob using the
   **saved token** instead of an iframe — no user interaction needed.
2. Exactly the same `paymob-webhook` from the interactive flow above
   settles this donation too. There is only ever one place a donation
   becomes `succeeded`/`failed`, regardless of which flow created it — see
   §6's "why one settlement path" note.
3. On success, the webhook also bumps that subscription's `total_given`.

**Nobody but the webhook can ever mark a donation `succeeded`.** This was
true from Session 7 (no `UPDATE` policy on `donations` for regular users)
and stays true here — `paymob-webhook` uses the service role specifically
because that's the only way to make this transition at all.

---

## 2. The idempotency guarantee, plain English

**The question this answers: if the daily cron fires twice for the same
day (a retry, an overlapping run, a manual re-run), does a subscriber get
charged twice?**

**No — because charging is a two-step "claim, then charge," not "charge,
then record."**

Before ever calling Paymob, the cron computes a `period_key` for the
subscription — a string like `sub_sub-featured-monthly_2026-07`, meaning
"this subscription's charge for July 2026 in Cairo's calendar." It then
tries to `INSERT` a row into `charge_attempts` with that exact
`subscription_id` + `period_key`. That table has a
`UNIQUE(subscription_id, period_key)` constraint. The first run's insert
succeeds — that success **is** the "go ahead and charge" signal, and only
then does the cron call Paymob. A second run for the same subscription,
same month — whether seconds later or three weeks later — tries the exact
same insert, and the database itself refuses it (a unique-constraint
violation) before a single line of charging logic runs. The cron reads
that refusal as "someone already handled this period" and moves on to the
next subscription. **The charge can never happen twice, because the
second run's charging code never executes at all** — it's blocked at the
claim step, not caught and skipped after the fact.

This is why the order matters: claiming first means the guarantee holds
even if two invocations run at the exact same instant (a real overlap, not
just a retry) — only one of them can win the `INSERT` race, because
Postgres's own unique index is doing the arbitration, not application
logic that could itself have a race condition.

A subscription is charged **at most once per calendar month**, in Cairo's
own timezone (not UTC, not the server's local time — see `getCairoDateParts`
in `_shared/paymob.ts`, which uses the IANA `Africa/Cairo` zone so it
survives Egypt's own history of changing DST rules without a code change).

---

## 3. HMAC verification — what's signed, how it's checked, what happens on failure

**⚠️ This is this session's single highest-stakes check** — exactly the
role `security_invoker` played on the `zakat_donations_report` view in
Session 7. If this is ever skipped, or ever accepts a bad signature,
anyone who can guess or observe a Paymob order id can `POST` fake JSON to
the webhook and mark any donation `succeeded` for free.

**What's signed:** Paymob computes an HMAC-SHA512 digest over a fixed,
documented list of 19 fields from the transaction object — amount, id,
order id, success/pending flags, masked card info, and so on (the exact
list is in `_shared/paymob.ts` as `PAYMOB_HMAC_FIELD_ORDER`) —
concatenated as plain strings, in that exact order, with no separator.
Paymob sends the resulting hex digest as an `hmac` query parameter on the
callback URL.

**How it's checked:** `paymob-webhook` re-extracts those same 19 fields
from the posted transaction object, in the same order, recomputes the
digest using our own copy of the integration's HMAC secret, and compares
it to the one Paymob sent — using a timing-safe comparison
(`crypto.timingSafeEqual`), not a plain `===`, so the comparison itself
can't leak information through response-time differences.

**What happens on failure:** the function returns `401` immediately.
**No database write of any kind happens before verification succeeds** —
there is no code path where a donation gets touched first and checked
second. A missing secret (misconfiguration) also fails closed: the
function refuses every callback rather than falling back to "accept
unverified."

**⚠️ One honest caveat:** the 19-field list and its order is Paymob's
documented contract, reconstructed from well-known public integration
guides — I could not check it against your specific dashboard/API version
in this sandbox (no live credentials, no network access assumed reliable
for this). **Getting this list wrong is a SAFE failure** — the recomputed
digest simply won't match Paymob's real one, so the webhook rejects every
single callback, which will be immediately, loudly obvious the first time
you test (nothing settles, ever) rather than a subtle security hole.
Verify this list against your Paymob dashboard's current docs before
relying on it; if it needs correcting, it's a one-line change to the
`PAYMOB_HMAC_FIELD_ORDER` array.

---

## 4. The PCI note

`payment_methods` stores exactly three things about a card: the Paymob
**token** (an opaque reference only Paymob can turn back into a charge),
a display **brand** (e.g. "Visa"), and a display **last_four**. It never
stores a PAN, CVV, or expiry date, and there is no code path anywhere in
this session that reads or transmits raw card data — the card number is
typed directly into Paymob's own hosted iframe (§1, step 2), which posts
straight to Paymob's servers, not ours. Our backend never sees it, not
even transiently.

**What this means for scope:** this is what's normally called "SAQ A"
territory under PCI-DSS — the merchant never touches cardholder data
because a certified processor's hosted form handles entry and storage.
That status **depends entirely** on the iframe integration staying
exactly this shape (hosted form, token-only storage) — if a future session
ever adds a custom card-entry form that posts raw card fields to our own
backend before forwarding to Paymob, that assumption breaks and PCI scope
changes substantially. Flagging this explicitly so it's a deliberate
decision next time, not an accidental scope-creep.

---

## 5. Secrets — what you must set, and where

Four Paymob TEST MODE values, all in `.env.example` (copy to `.env`,
never commit `.env` — it's gitignored):

| Variable | Where to find it in the Paymob dashboard |
|---|---|
| `PAYMOB_API_KEY` | Settings → Account Info → (test-mode) API key |
| `PAYMOB_INTEGRATION_ID` | Settings → Payment Integrations → your test "Online Card" integration's numeric id |
| `PAYMOB_IFRAME_ID` | Settings → Payment Integrations → Iframes → the iframe wired to that card integration |
| `PAYMOB_HMAC_SECRET` | Settings → Payment Integrations → your card integration → HMAC secret |

`PAYMOB_BASE_URL` is optional (defaults to `https://accept.paymob.com` in
code) — only set it if your account is on a different regional endpoint.

**Not something you add to `.env`:** `SUPABASE_URL`, `SUPABASE_ANON_KEY`,
and `SUPABASE_SERVICE_ROLE_KEY` are injected automatically into every edge
function's environment by Supabase itself (both locally via
`supabase functions serve` and once deployed) — do not set these
yourself, and never put the service-role key in a client-facing place.

**Local testing:** `supabase functions serve --env-file .env` reads the
four Paymob variables from your local `.env`.
**Real deployment (still test-mode) — not done this session:**
`supabase secrets set --env-file .env` uploads them to the project so the
deployed functions can read them the same way.

---

## 6. Every service-role / elevated-privilege operation

1. **`paymob-webhook`'s settlement** — transitioning a donation
   `pending → succeeded/failed` and bumping a subscription's
   `total_given`. Gated by HMAC verification (§3), not a Supabase JWT —
   Paymob's callback carries neither. Deploy this function with JWT
   verification **disabled** (`verify_jwt = false`) specifically because
   there is no user session to verify; HMAC is this function's entire
   access-control story.
2. **`recurring-charge-cron`'s entire run** — reading every user's active
   subscriptions and creating donations on their behalf is inherently a
   cross-user operation no `authenticated` RLS policy could ever allow (by
   design — Session 7 made sure of that). Also deployed with JWT
   verification disabled (no user drives a scheduled job), gated instead
   by an explicit check that the caller's `Authorization` header matches
   the service-role key itself — see the function's own comment for why
   that's a deliberate, separate gate from HMAC.
3. **`increment_subscription_total_given`** (a small Postgres function,
   not an edge function) — `REVOKE`d from `PUBLIC` and only `GRANT`ed to
   `service_role`, so a regular authenticated user cannot call it directly
   to inflate their own subscription's total. Only `paymob-webhook` calls
   it.
4. **`paymob-auth` / `paymob-tokenize-and-pay`** — these are **not**
   service-role gated the same way. They rely on Supabase's default
   platform-level JWT verification (the normal, secure default for every
   edge function unless explicitly turned off) — only a logged-in user can
   reach them at all, and `paymob-tokenize-and-pay` additionally resolves
   the caller's own user id from that JWT so the donation it creates is
   correctly attributed and stays consistent with every RLS policy from
   Session 7.

**Summary table — which functions need `verify_jwt` disabled at deploy time:**

| Function | JWT verification | Why |
|---|---|---|
| `paymob-auth` | **on** (default) | Only a logged-in user should burn our Paymob auth-token quota |
| `paymob-tokenize-and-pay` | **on** (default) | Needs to know which user is donating |
| `paymob-webhook` | **off** | Paymob's callback carries no Supabase session; HMAC is the real gate |
| `recurring-charge-cron` | **off** | A scheduled job has no user session; a service-role-key header check is the real gate |

---

## 7. Paymob test cards and how to run one end-to-end test

Paymob's standard test-mode card (works for any test integration unless
your dashboard says otherwise):

- **Number:** `4987654321098769`
- **Expiry:** any future date (e.g. `12/30`)
- **CVV:** any 3 digits (e.g. `123`)
- **3-D Secure OTP (if prompted):** `123456`

**To run one real end-to-end test once you've deployed** (deployment is
NOT part of this session — this is for after your own review):

1. Set the four secrets (§5) on the deployed project.
2. In the Paymob dashboard, point your test card integration's
   "Transaction processed callback" and "Transaction response callback"
   URLs at your deployed `paymob-webhook` function's URL (Paymob needs a
   **publicly reachable** HTTPS URL — see the note below, this is exactly
   why local-only can't receive a real callback).
3. Call `paymob-tokenize-and-pay` with a real user JWT, an amount, and a
   case id. You'll get back an `iframeUrl`.
4. Open that URL in a browser (no app UI wiring exists yet — this is a
   manual test, not something the app does this session). Enter the test
   card above.
5. Confirm: the donation's `status` flips to `succeeded` in the database,
   `paymob_transaction_id` is set, and (if the integration is
   tokenization-enabled) a new row appears in `payment_methods`.
6. To test the recurring path: set a subscription's `charge_day` to
   today's Cairo-calendar day and its `payment_method_id` to the id from
   step 5, then invoke `recurring-charge-cron` manually (with the
   `Authorization: Bearer <service-role key>` header). Confirm a new
   `pending` donation appears, then (once the webhook fires) settles to
   `succeeded`, and `charge_attempts` shows exactly one row for that
   subscription+period no matter how many times you invoke the cron
   again the same month.

**Public tunnel requirement:** Paymob's callback is an outbound `POST`
*from* Paymob's servers *to* yours — a purely local Supabase instance
(`supabase functions serve` on your machine) has no public address for
Paymob to reach. You need either an actual deployment, or a tool like
`ngrok` pointed at your local function during testing
(`ngrok http 54321`, then use the resulting `https://*.ngrok.io/functions/v1/paymob-webhook`
URL in the Paymob dashboard). Nothing in this session sets up a tunnel or
deploys anything — that's your call to make when you're ready to actually
test against Paymob's servers.

---

## 8. Schema additions beyond the literal brief (flagged for sign-off)

- **`subscriptions.payment_method_id`** — Session 7's `subscriptions`
  table predates `payment_methods` and had no way to say which card bills
  a given subscription. Necessary for the cron to function at all;
  nullable (`on delete set null`) so removing a card never fails or
  cascades, it just silently stops that subscription being charged until
  a new card is attached — flagged because it does **not** auto-flip the
  subscription to `paused`, which a future session might want.
- **`increment_subscription_total_given`** — a small atomic-increment
  function rather than a read-then-write from the edge function, to avoid
  a race if two settlements ever landed close together.
- **`charge_attempts.status = 'initiated'` rather than `'succeeded'`** —
  deliberately named to avoid implying money moved. The cron only ever
  claims a period and hands the charge to Paymob; `donations.status`
  (joined via `charge_attempts.donation_id`) is the actual source of
  truth for whether the money arrived. See the "why one settlement path"
  reasoning in `recurring-charge-cron`'s own header comment.

---

## 9. What I could and couldn't verify

**Verified:**
- All 10 SQL migration files (5 from Session 7 + 5 new) parse as valid
  Postgres via `libpg_query`.
- All 7 new TypeScript files (3 shared modules + 4 edge functions) parse
  with no syntax errors via the TypeScript compiler's own parser.
- The pure logic — HMAC field extraction/computation/verification, Cairo
  date-part derivation, period-key formatting, receipt-number formatting —
  has unit tests (17 new tests, `supabase/functions/_shared/paymob.test.ts`),
  run under this repo's existing Jest setup. All pass, alongside the
  original 57.
- HMAC verification was tested against tampering (wrong secret, changed
  field, garbage/malformed signature, empty signature) — all correctly
  rejected.
- The Cairo-timezone day-rollover logic was tested against a concrete
  UTC-to-Cairo day-boundary case in winter (no DST ambiguity), matching
  the exact class of bug `lib/format.ts`'s `startOfUTCDay` already guards
  against elsewhere in this codebase, applied here in the opposite
  direction (UTC evening rolling forward into the next Cairo day).

**Not verified (no Docker, no Deno in this sandbox):**
- Whether the migrations actually apply cleanly via `supabase db reset`.
- Whether the edge functions actually run under `supabase functions
  serve` — Deno-specific behavior (the `npm:@supabase/supabase-js@2`
  import specifier, `Deno.serve`, `Deno.env.get`) could not be executed
  anywhere in this environment.
- Anything about actually reaching Paymob's test-mode API — no live
  credentials were available, and this sandbox's network access wasn't
  assumed reliable for third-party API calls even if credentials existed.
  `_shared/paymobClient.ts`'s functions are untested against a live or
  mocked Paymob response.
- **The exact field path for Paymob's returned card token** in the
  transaction callback (`transaction.token` in `paymob-webhook`) — flagged
  inline in that file's comments as the one piece of this integration I'm
  least confident about from memory alone. Capture a real callback payload
  during your first end-to-end test and correct this path if needed.

**Recommended before deploying or pointing at Paymob at all:** run
`supabase start && supabase db reset` and confirm it completes cleanly;
run `supabase functions serve --env-file .env` and confirm all four
functions start without error; use `curl` to hit `paymob-auth` first (the
simplest possible check that your test credentials are even valid) before
attempting the full tokenize → iframe → webhook chain.
