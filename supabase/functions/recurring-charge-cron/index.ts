// Scheduled daily (pg_cron, or manually for testing — see
// REVIEW_SHEET_S8.md for why this session doesn't wire up the actual
// schedule yet). Charges every active subscription whose charge_day
// matches today, in Africa/Cairo time.
//
// ⚠️ IDEMPOTENCY is the entire point of this function's structure. Cron
// can fire more than once for the same day (retries, overlapping runs, a
// manual re-run). A subscription must be charged AT MOST ONCE per
// calendar month. The mechanism: CLAIM the period before charging, not
// after. `charge_attempts` has a UNIQUE(subscription_id, period_key)
// constraint (20260712011858_charge_attempts.sql); this function INSERTs
// a claim row for the period FIRST, and only proceeds to call Paymob if
// that insert actually succeeds. A second attempt at the same period —
// no matter how it happens — hits the unique constraint and fails to
// insert; that failure is read as "already handled, skip," never as
// license to charge again. See derivePeriodKey in _shared/paymob.ts.
//
// Settlement: this function deliberately does NOT mark any donation
// 'succeeded' itself, even though Paymob's payWithToken call returns an
// inline result. paymob-webhook is the single place any donation ever
// becomes succeeded/failed, for both the interactive and recurring
// flows — one settlement path is simpler to reason about and keeps
// Session 7's "only the webhook moves pending -> succeeded/failed"
// invariant true without a special case here. If the async webhook is
// slow or briefly unavailable, the donation just sits 'pending' a little
// longer; it does not get double-processed by two different code paths
// racing to settle it.
//
// One subscription's failure must never block the rest of the run — every
// per-subscription step is wrapped so an exception or a declined card
// moves on to the next subscription instead of aborting the batch.
import { createServiceRoleClient } from '../_shared/supabaseAdmin.ts';
import {
  derivePeriodKey,
  generateDonationId,
  generateReceiptNo,
  getCairoDateParts,
  isChargeDueToday,
} from '../_shared/paymob.ts';
import { createOrder, getAuthToken, getPaymentKey, payWithToken } from '../_shared/paymobClient.ts';

type SubscriptionRow = {
  id: string;
  user_id: string;
  target_kind: 'featured' | 'case';
  target_case_id: string | null;
  amount: number;
  charge_day: number;
  payment_method_id: string | null;
};

type RunResult = { subscriptionId: string; outcome: string };

Deno.serve(async (req: Request) => {
  if (req.method !== 'POST') {
    return new Response('method not allowed', { status: 405 });
  }

  // Internal-only: nothing about this function is meant to be reachable
  // by an app user — it should be invoked by pg_cron (server-to-server,
  // service-role key) or manually by the human for testing. Deploy with
  // JWT verification DISABLED (there is no user session driving a
  // scheduled job), and rely on this explicit header check instead of
  // Supabase's platform-level JWT gate.
  const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  const authHeader = req.headers.get('Authorization');
  if (!serviceRoleKey || authHeader !== `Bearer ${serviceRoleKey}`) {
    return new Response('unauthorized', { status: 401 });
  }

  const baseUrl = Deno.env.get('PAYMOB_BASE_URL') ?? 'https://accept.paymob.com';
  const apiKey = Deno.env.get('PAYMOB_API_KEY');
  const integrationId = Deno.env.get('PAYMOB_INTEGRATION_ID');
  if (!apiKey || !integrationId) {
    return new Response(JSON.stringify({ error: 'Paymob credentials not configured' }), { status: 500 });
  }

  const admin = createServiceRoleClient();
  const { year, month, day } = getCairoDateParts(new Date());

  const { data: subscriptions, error: subsError } = await admin
    .from('subscriptions')
    .select('id, user_id, target_kind, target_case_id, amount, charge_day, payment_method_id')
    .eq('status', 'active');

  if (subsError) {
    return new Response(JSON.stringify({ error: subsError.message }), { status: 500 });
  }

  const dueToday = ((subscriptions ?? []) as SubscriptionRow[]).filter((s) => isChargeDueToday(s.charge_day, day));
  const results: RunResult[] = [];

  for (const sub of dueToday) {
    const periodKey = derivePeriodKey(sub.id, year, month);

    // --- Claim (the idempotency gate) ---
    const { data: claim, error: claimError } = await admin
      .from('charge_attempts')
      .insert({ subscription_id: sub.id, period_key: periodKey, status: 'attempting' })
      .select('id')
      .single();

    if (claimError) {
      // 23505 = unique_violation on (subscription_id, period_key) —
      // this period was already claimed by an earlier run. Skip, don't
      // charge again. Any OTHER error is unexpected and worth surfacing,
      // but still must not stop the batch.
      results.push({
        subscriptionId: sub.id,
        outcome: claimError.code === '23505' ? 'already_attempted_this_period' : `claim_error: ${claimError.message}`,
      });
      continue;
    }

    // --- Charge (only ever reached once per period, per the claim above) ---
    try {
      if (!sub.payment_method_id) {
        await admin
          .from('charge_attempts')
          .update({ status: 'skipped_no_payment_method', updated_at: new Date().toISOString() })
          .eq('id', claim.id);
        results.push({ subscriptionId: sub.id, outcome: 'skipped_no_payment_method' });
        continue;
      }

      const { data: paymentMethod } = await admin
        .from('payment_methods')
        .select('paymob_token, brand, last_four')
        .eq('id', sub.payment_method_id)
        .maybeSingle();

      if (!paymentMethod) {
        await admin
          .from('charge_attempts')
          .update({ status: 'skipped_no_payment_method', updated_at: new Date().toISOString() })
          .eq('id', claim.id);
        results.push({ subscriptionId: sub.id, outcome: 'skipped_no_payment_method' });
        continue;
      }

      let caseId = sub.target_case_id;
      if (sub.target_kind === 'featured') {
        const { data: featuredCase } = await admin
          .from('cases')
          .select('id')
          .eq('featured', true)
          .limit(1)
          .maybeSingle();
        caseId = featuredCase?.id ?? null;
      }

      if (!caseId) {
        await admin
          .from('charge_attempts')
          .update({
            status: 'failed',
            failure_reason: 'no target case resolved',
            updated_at: new Date().toISOString(),
          })
          .eq('id', claim.id);
        results.push({ subscriptionId: sub.id, outcome: 'failed_no_target_case' });
        continue;
      }

      const method =
        paymentMethod.brand && paymentMethod.last_four
          ? `${paymentMethod.brand} •••• ${paymentMethod.last_four}`
          : 'Saved card';

      const { data: donation, error: donationError } = await admin
        .from('donations')
        .insert({
          // Same missing-PK bug the interactive flow had: donations.id is a
          // text PK with no DB default, so every insert here would have
          // failed with 23502 the first time this cron actually ran.
          id: generateDonationId(new Date()),
          user_id: sub.user_id,
          case_id: caseId,
          amount: sub.amount,
          type: 'sadaqah_jariya',
          status: 'pending',
          method,
          receipt_no: generateReceiptNo(new Date()),
          subscription_id: sub.id,
        })
        .select('id')
        .single();

      if (donationError || !donation) {
        await admin
          .from('charge_attempts')
          .update({
            status: 'failed',
            failure_reason: `donation insert failed: ${donationError?.message}`,
            updated_at: new Date().toISOString(),
          })
          .eq('id', claim.id);
        results.push({ subscriptionId: sub.id, outcome: 'failed_donation_insert' });
        continue;
      }

      try {
        const authToken = await getAuthToken(baseUrl, apiKey);
        const order = await createOrder(baseUrl, authToken, sub.amount, donation.id);
        const paymentKeyToken = await getPaymentKey(baseUrl, authToken, {
          amountCents: sub.amount,
          orderId: order.id,
          integrationId,
          billingData: {
            firstName: 'Yalla Kheir',
            lastName: 'Donor',
            email: 'donor@yallakheir.app',
            phoneNumber: '+201000000000',
          },
          // false: charging an EXISTING saved token, not minting a new one.
          saveCard: false,
        });
        // Inline result deliberately unused for settlement — see the file
        // header comment. This call's only job is to hand the charge off
        // to Paymob; paymob-webhook does the rest.
        await payWithToken(baseUrl, paymentKeyToken, paymentMethod.paymob_token);

        await admin.from('donations').update({ paymob_order_id: String(order.id) }).eq('id', donation.id);
        await admin
          .from('charge_attempts')
          .update({ status: 'initiated', donation_id: donation.id, updated_at: new Date().toISOString() })
          .eq('id', claim.id);
        results.push({ subscriptionId: sub.id, outcome: 'initiated' });
      } catch (chargeErr) {
        // The Paymob call itself failed (network/auth/bad request) —
        // don't leave a phantom 'pending' donation with no order id that
        // no webhook will ever settle.
        await admin.from('donations').update({ status: 'failed' }).eq('id', donation.id).eq('status', 'pending');
        await admin
          .from('charge_attempts')
          .update({
            status: 'failed',
            donation_id: donation.id,
            failure_reason: String(chargeErr),
            updated_at: new Date().toISOString(),
          })
          .eq('id', claim.id);
        results.push({ subscriptionId: sub.id, outcome: `failed: ${String(chargeErr)}` });
      }
    } catch (unexpected) {
      console.error(`recurring-charge-cron: unexpected error for subscription ${sub.id}`, unexpected);
      results.push({ subscriptionId: sub.id, outcome: `unexpected_error: ${String(unexpected)}` });
    }
  }

  return new Response(
    JSON.stringify({
      cairoDate: `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`,
      dueCount: dueToday.length,
      results,
    }),
    { status: 200, headers: { 'Content-Type': 'application/json' } },
  );
});
