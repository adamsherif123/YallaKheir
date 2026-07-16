// The ONLY thing allowed to move a donation pending -> succeeded/failed.
// Session 7's RLS deliberately forbids users from doing this themselves;
// this function uses the service role instead, gated by HMAC
// verification rather than a Supabase JWT (Paymob's callback carries
// neither).
//
// ⚠️ HMAC VERIFICATION IS THE SINGLE HIGHEST-STAKES CHECK IN THIS SESSION.
// Skipping it, or getting it wrong in the "accept anyway" direction,
// means anyone who can guess or observe an order id can POST fake JSON
// here and mark any donation succeeded. Every code path below either
// verifies the signature and proceeds, or fails closed (401, no DB
// write) — there is no path that touches the database before
// verification succeeds.
//
// ⚠️ IDEMPOTENCY: Paymob can and does deliver the same callback more than
// once (retries on their side, network blips). The UPDATE below is
// deliberately conditioned on `status = 'pending'` — a donation that's
// already succeeded/failed simply doesn't match that WHERE clause on a
// second delivery, so re-processing the same transaction id is a no-op,
// not a duplicate. donations.paymob_transaction_id is also UNIQUE
// (20260712011854_donations_payment_columns.sql) as a second,
// independent guard against ever recording the same transaction twice.
//
// Deploy this function with JWT verification DISABLED (Paymob's callback
// carries no Supabase session) — see REVIEW_SHEET_S8.md.
import { createServiceRoleClient } from '../_shared/supabaseAdmin.ts';
import { verifyPaymobHmac } from '../_shared/paymob.ts';

type PaymobCallbackBody = {
  type?: string;
  obj?: Record<string, unknown>;
};

function formatMethod(brand: unknown, last4: unknown): string | null {
  if (typeof brand !== 'string' || typeof last4 !== 'string' || !brand || !last4) return null;
  return `${brand} •••• ${last4}`;
}

Deno.serve(async (req: Request) => {
  if (req.method !== 'POST') {
    return new Response('method not allowed', { status: 405 });
  }

  const hmacSecret = Deno.env.get('PAYMOB_HMAC_SECRET');
  if (!hmacSecret) {
    // Fail closed: if we don't have a secret to check against, we cannot
    // trust anything — never fall back to "accept unverified."
    console.error('paymob-webhook: PAYMOB_HMAC_SECRET not configured, rejecting all callbacks');
    return new Response('server misconfigured', { status: 500 });
  }

  const url = new URL(req.url);
  const providedHmac = url.searchParams.get('hmac');
  if (!providedHmac) {
    return new Response('missing hmac', { status: 401 });
  }

  let body: PaymobCallbackBody;
  try {
    body = await req.json();
  } catch {
    return new Response('invalid JSON', { status: 400 });
  }
  const transaction = body.obj;
  if (!transaction || typeof transaction !== 'object') {
    return new Response('missing obj', { status: 400 });
  }

  if (!verifyPaymobHmac(hmacSecret, transaction, providedHmac)) {
    console.warn('paymob-webhook: HMAC verification failed, rejecting callback');
    return new Response('invalid signature', { status: 401 });
  }

  // From here on the callback is authenticated as genuinely from Paymob.
  const orderRecord = transaction.order as { id?: number } | undefined;
  const paymobOrderId = orderRecord?.id;
  const paymobTransactionId = transaction.id;
  const success = transaction.success === true;

  if (paymobOrderId === undefined || paymobTransactionId === undefined) {
    // Verified but structurally unexpected — ack it so Paymob doesn't
    // retry forever, but there's nothing to settle.
    console.warn('paymob-webhook: verified callback missing order.id or id, nothing to settle');
    return new Response('ok', { status: 200 });
  }

  const admin = createServiceRoleClient();
  const newStatus = success ? 'succeeded' : 'failed';

  const sourceData = transaction.source_data as
    | { pan?: unknown; sub_type?: unknown }
    | undefined;
  const method = formatMethod(sourceData?.sub_type, sourceData?.pan);

  // The WHERE status='pending' clause is the entire idempotency
  // mechanism for this update: a second delivery of the same callback
  // finds the row already settled and matches zero rows here, so nothing
  // happens twice.
  const { data: updated, error: updateError } = await admin
    .from('donations')
    .update({
      status: newStatus,
      paymob_transaction_id: String(paymobTransactionId),
      ...(method ? { method } : {}),
    })
    .eq('paymob_order_id', String(paymobOrderId))
    .eq('status', 'pending')
    .select('id, user_id, subscription_id, case_id, amount')
    .maybeSingle();

  if (updateError) {
    console.error('paymob-webhook: failed to update donation', updateError);
    return new Response('internal error', { status: 500 });
  }

  if (!updated) {
    // Either no donation matches this order id, or it was already
    // settled by an earlier delivery of this same callback — both are
    // safe, expected outcomes. Ack with 200 either way; there's nothing
    // Paymob can do differently by retrying.
    return new Response('ok', { status: 200 });
  }

  // Settlement succeeded and this was the FIRST time (see the
  // maybeSingle() above — a second delivery never reaches this branch).
  //
  // ⚠️ Session 10C: on a verified SUCCESS, bump the case this donation
  // funded. This is the ONLY place cases.raised_amount/donor_count move for
  // a donation, and it is gated by the same idempotency guard as the status
  // flip above: `updated` is non-null ONLY on the first delivery that found
  // the row still 'pending', so a replayed callback (already settled) never
  // reaches here and can never double-count. The RPC does a single-statement
  // atomic UPDATE (raised = raised + amount, donor_count = donor_count + 1)
  // — no read-then-write race. Runs for every succeeded donation regardless
  // of type: a sadaqah, zakat, or the first sadaqah_jariya charge all fund a
  // case_id and all move its total. amount is bigint piastres end to end.
  if (success) {
    const { error: caseError } = await admin.rpc('increment_case_totals', {
      p_case_id: updated.case_id,
      p_amount: updated.amount,
    });
    if (caseError) {
      // The donation is already settled 'succeeded' at this point — that
      // status is the source of truth and must not be rolled back. Log the
      // failed increment for manual reconciliation rather than 500-ing,
      // which would make Paymob retry the whole callback and, because the
      // status flip already matched-and-consumed the pending row, the retry
      // would settle nothing and this increment would never be reattempted
      // anyway. Surfacing it in logs is the honest, non-double-counting
      // recovery path.
      console.error('paymob-webhook: failed to increment case totals', caseError);
    }
  }

  if (success && updated.subscription_id) {
    // amount is bigint piastres end to end — no unit conversion.
    await admin.rpc('increment_subscription_total_given', {
      p_subscription_id: updated.subscription_id,
      p_amount: updated.amount,
    });
  }

  // Save the card token whenever Paymob returns one.
  //
  // ⚠️ Session 10B fix. This used to be gated on `!updated.subscription_id`,
  // on the reasoning that "subscription_id is only ever set by the cron,
  // which reuses an existing token." That reasoning had a hole: the FIRST
  // charge of a subscription (give-monthly's tokenizing payment) also
  // carries a subscription_id — and it is precisely the transaction whose
  // token we must keep, or the recurring cron has no card to charge and
  // every subscription silently never bills. Gating on the token's own
  // presence is both simpler and correct: the cron's own recurring charges
  // pass saveCard: false, so Paymob returns no token for them and there is
  // nothing to re-save. The old guard was solving a problem that couldn't
  // arise, while breaking one that could.
  //
  // ⚠️ STILL-UNVERIFIED FIELD PATH: `transaction.token` is this
  // integration's best-guess location for Paymob's reusable card token in
  // the transaction-processed callback. Paymob's save-card response shape
  // has shifted across API versions and this has never been checked against
  // a real test-mode payload. During the first end-to-end test, log the raw
  // `transaction` object once and correct this path if needed — if it's
  // wrong, donations still settle correctly but no card is ever saved and
  // recurring billing silently does nothing.
  const cardToken = transaction.token;
  if (success && typeof cardToken === 'string' && cardToken.length > 0) {
    const { data: savedMethod, error: methodError } = await admin
      .from('payment_methods')
      .insert({
        user_id: updated.user_id,
        paymob_token: cardToken,
        brand: typeof sourceData?.sub_type === 'string' ? sourceData.sub_type : null,
        last_four: typeof sourceData?.pan === 'string' ? sourceData.pan : null,
      })
      .select('id')
      .single();

    if (methodError) {
      console.error('paymob-webhook: failed to save card token', methodError);
    } else if (savedMethod && updated.subscription_id) {
      // Attach the freshly saved card to the subscription this payment
      // started, so recurring-charge-cron has something to charge. Only
      // fills an EMPTY payment_method_id — a subscription that already has
      // a card keeps it, so a later one-off donation that happens to
      // tokenize can never silently repoint an existing plan at a
      // different card.
      await admin
        .from('subscriptions')
        .update({ payment_method_id: savedMethod.id })
        .eq('id', updated.subscription_id)
        .is('payment_method_id', null);
    }
  }

  return new Response('ok', { status: 200 });
});
