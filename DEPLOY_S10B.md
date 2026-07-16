# Session 10B — deploy + Paymob dashboard runbook

Project ref: `bfcrvyuxgstzfeeupvul` (already linked).

Run these in order. Steps 1–3 are required before the app's donate button
can do anything at all; step 4 is required before a payment can ever reach
the database.

---

## 1. Set the Edge Function secrets

Edge Functions do **not** read the app's `.env` — they have their own
secret store. This is the step people forget, and the symptom is a 500
"Paymob credentials not configured".

```bash
supabase secrets set \
  PAYMOB_API_KEY="<from .env>" \
  PAYMOB_INTEGRATION_ID="<from .env>" \
  PAYMOB_IFRAME_ID="<from .env>" \
  PAYMOB_BASE_URL="https://accept.paymob.com" \
  PAYMOB_HMAC_SECRET="<PENDING — see step 4>"
```

Or, since your `.env` already holds the first four:

```bash
supabase secrets set --env-file .env
```

⚠️ That uploads `EXPO_PUBLIC_SUPABASE_*` too, which is harmless but noisy.
Either is fine.

**You do NOT set** `SUPABASE_URL`, `SUPABASE_ANON_KEY`, or
`SUPABASE_SERVICE_ROLE_KEY` — Supabase injects all three into every function
automatically. The webhook's service-role access (the thing that lets it
mark a donation succeeded when no user could) comes from that injected key.

Verify:
```bash
supabase secrets list
```

## 2. Deploy the functions

`paymob-webhook` and `recurring-charge-cron` must deploy with JWT
verification **off** — Paymob's callback carries no Supabase session, and a
cron has no user. Their real gates are the HMAC signature and a
service-role-key header check respectively (Session 8).

```bash
supabase functions deploy paymob-tokenize-and-pay
supabase functions deploy paymob-auth
supabase functions deploy paymob-webhook --no-verify-jwt
supabase functions deploy recurring-charge-cron --no-verify-jwt
```

## 3. Give Paymob the webhook URL

Your webhook is:

```
https://bfcrvyuxgstzfeeupvul.supabase.co/functions/v1/paymob-webhook
```

In the **Paymob dashboard → Developers / Settings → Payment Integrations →
your test Card integration**, paste that URL into **both**:

- **Transaction Processed Callback** ← the important one (this is what
  settles the donation in the DB)
- **Transaction Response Callback** ← where the user's browser lands after
  paying

## 4. ⚠️ The HMAC secret — currently EMPTY

`PAYMOB_HMAC_SECRET` in your `.env` is **blank**. This is the one thing
standing between "the payment works" and "the payment reaches the database".

Get it from **Paymob dashboard → Settings → Payment Integrations → your card
integration → HMAC secret**, then:

```bash
supabase secrets set PAYMOB_HMAC_SECRET="<the value>"
supabase functions deploy paymob-webhook --no-verify-jwt   # redeploy to pick it up
```

### What works with vs. without HMAC

| | Without HMAC | With HMAC |
|---|---|---|
| Donate button opens Paymob's card page | ✅ | ✅ |
| Test card is accepted, Paymob shows success | ✅ | ✅ |
| `donations` row created as `pending` | ✅ | ✅ |
| Row flips `pending → succeeded` | ❌ **never** | ✅ |
| Donation appears in Impact | ❌ | ✅ |
| Card token saved / recurring billing possible | ❌ | ✅ |

Without the secret the webhook **fails closed on purpose**: it rejects every
callback with a 401 rather than trusting unsigned JSON. So you can test the
whole flow up to "Paymob says the payment succeeded", and every donation
will sit at `pending` forever. That is the expected, correct behavior — not
a bug to chase.

## 5. Paymob test card

- Number: `4987654321098769`
- Expiry: any future date · CVV: any 3 digits · OTP if prompted: `123456`

## 6. First end-to-end test — what to actually check

1. Tap **Donate now** → enter an amount → the Paymob page opens.
2. **Before paying**, check the DB: a `donations` row exists with
   `status = 'pending'` and a `paymob_order_id`. Money is integer piastres
   (EGP 100 → `10000`).
3. Pay with the test card, return to the app. You should see **"Payment
   submitted"** — deliberately *not* "succeeded". The client is not allowed
   to know.
4. A few seconds later, re-check the row: `status = 'succeeded'`,
   `paymob_transaction_id` set. It now shows in Impact.
5. **Log the raw callback payload once.** The webhook reads the saved card
   token from `transaction.token`, and that field path was never verified
   against a real Paymob payload (flagged since Session 8). If it's wrong,
   donations still settle fine but **no card is saved and recurring billing
   silently does nothing**. Check the function logs:
   ```bash
   supabase functions logs paymob-webhook
   ```

## 7. Recurring cron (Session 8) — not scheduled yet

`recurring-charge-cron` is deployed but nothing invokes it. Scheduling it
(pg_cron / a scheduled function) is still open. Invoke it manually to test:

```bash
curl -X POST \
  -H "Authorization: Bearer <SERVICE_ROLE_KEY>" \
  https://bfcrvyuxgstzfeeupvul.supabase.co/functions/v1/recurring-charge-cron
```
