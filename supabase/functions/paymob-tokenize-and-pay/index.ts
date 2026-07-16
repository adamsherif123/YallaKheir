// The interactive "first payment / save this card" flow: auth -> order ->
// payment key (with save_card: true) -> return an iframe URL for the app
// to embed. The user enters their card directly into that Paymob-hosted
// iframe — card data never reaches this function or any part of our
// backend. Once the user submits, Paymob POSTs the result to
// paymob-webhook, which is the ONLY place that (a) settles the resulting
// donation to succeeded/failed and (b) saves the returned card token to
// payment_methods. This function's job ends at "here is where the user
// should go to pay" — see REVIEW_SHEET_S8.md for the full flow diagram.
//
// NOT wired to the app UI this session (Session 9) — call it directly
// (curl/Postman) with a real user JWT to exercise it.
//
// Access control: relies on Supabase's platform-level JWT verification
// (same as paymob-auth) to reject unauthenticated callers, and
// additionally resolves the JWT to a specific user id below so the
// created donation is attributed to the right person and RLS-consistent
// with everything else in this schema.
import { createServiceRoleClient, createUserScopedClient } from '../_shared/supabaseAdmin.ts';
import { createOrder, buildIframeUrl, getAuthToken, getPaymentKey } from '../_shared/paymobClient.ts';
import { generateDonationId, generateReceiptNo } from '../_shared/paymob.ts';

type RequestBody = {
  amountPiastres: number;
  caseId: string;
  /**
   * Defaults to 'sadaqah'.
   * - 'zakat' requires zakatCalculationId.
   * - 'sadaqah_jariya' requires subscriptionId (Session 10B — this is the
   *   FIRST charge of a monthly plan, and the transaction whose card token
   *   the webhook saves so the recurring cron has something to charge).
   * Both requirements mirror the donations_type_fk_consistent CHECK; the
   * validation below turns a would-be Postgres error into a clear 400.
   */
  donationType?: 'sadaqah' | 'zakat' | 'sadaqah_jariya';
  zakatCalculationId?: string;
  subscriptionId?: string;
};

Deno.serve(async (req: Request) => {
  if (req.method !== 'POST') {
    return new Response(JSON.stringify({ error: 'method not allowed' }), { status: 405 });
  }

  const authHeader = req.headers.get('Authorization');
  if (!authHeader) {
    return new Response(JSON.stringify({ error: 'missing Authorization header' }), { status: 401 });
  }

  const baseUrl = Deno.env.get('PAYMOB_BASE_URL') ?? 'https://accept.paymob.com';
  const apiKey = Deno.env.get('PAYMOB_API_KEY');
  const integrationId = Deno.env.get('PAYMOB_INTEGRATION_ID');
  const iframeId = Deno.env.get('PAYMOB_IFRAME_ID');
  if (!apiKey || !integrationId || !iframeId) {
    // Name the missing variable(s). The old message lumped all three
    // together, which cost a full diagnose-and-redeploy cycle when a
    // secret was set under a slightly different name.
    const missing = [
      !apiKey && 'PAYMOB_API_KEY',
      !integrationId && 'PAYMOB_INTEGRATION_ID',
      !iframeId && 'PAYMOB_IFRAME_ID',
    ].filter(Boolean);
    console.error('paymob-tokenize-and-pay: missing secrets', missing);
    return new Response(
      JSON.stringify({ error: `Paymob credentials not configured: ${missing.join(', ')}`, step: 'config' }),
      { status: 500 },
    );
  }

  let body: RequestBody;
  try {
    body = await req.json();
  } catch {
    return new Response(JSON.stringify({ error: 'invalid JSON body' }), { status: 400 });
  }
  if (!body.amountPiastres || body.amountPiastres <= 0 || !body.caseId) {
    return new Response(
      JSON.stringify({ error: 'amountPiastres (> 0) and caseId are required' }),
      { status: 400 },
    );
  }
  const donationType = body.donationType ?? 'sadaqah';
  if (donationType === 'zakat' && !body.zakatCalculationId) {
    return new Response(
      JSON.stringify({ error: 'zakatCalculationId is required for a zakat donation' }),
      { status: 400 },
    );
  }
  if (donationType === 'sadaqah_jariya' && !body.subscriptionId) {
    return new Response(
      JSON.stringify({ error: 'subscriptionId is required for a sadaqah_jariya donation' }),
      { status: 400 },
    );
  }

  const userClient = createUserScopedClient(authHeader);
  const { data: userData, error: userError } = await userClient.auth.getUser();
  if (userError || !userData?.user) {
    console.error('paymob-tokenize-and-pay: getUser failed', userError);
    return new Response(
      JSON.stringify({ error: 'invalid or expired session', step: 'get_user' }),
      { status: 401 },
    );
  }
  const userId = userData.user.id;

  const admin = createServiceRoleClient();

  const { data: profile } = await admin
    .from('profiles')
    .select('display_name, phone')
    .eq('id', userId)
    .single();

  // donations_type_fk_consistent (Session 7) requires zakat_calculation_id
  // to be set for type='zakat' and null otherwise — this INSERT mirrors
  // that exactly; a mismatched request fails the DB CHECK and this
  // function surfaces it as a 400 rather than a raw Postgres error.
  const { data: donation, error: donationError } = await admin
    .from('donations')
    .insert({
      // Required: donations.id is a text PK with no DB default. Omitting
      // it fails the insert outright — see generateDonationId's comment.
      id: generateDonationId(new Date()),
      user_id: userId,
      case_id: body.caseId,
      amount: body.amountPiastres,
      type: donationType,
      status: 'pending',
      method: 'Card',
      receipt_no: generateReceiptNo(new Date()),
      zakat_calculation_id: donationType === 'zakat' ? body.zakatCalculationId : null,
      subscription_id: donationType === 'sadaqah_jariya' ? body.subscriptionId : null,
    })
    .select('id')
    .single();

  if (donationError || !donation) {
    // Log the full DB error server-side (visible in `supabase functions
    // logs`), but hand the client only a short message plus the STEP that
    // failed. The step label is what makes this diagnosable next time
    // without another instrument-and-redeploy cycle; the raw Postgres text
    // stays out of the client.
    console.error('paymob-tokenize-and-pay: donation insert failed', donationError);
    return new Response(
      JSON.stringify({ error: 'Could not create the donation.', step: 'donation_insert' }),
      { status: 400 },
    );
  }

  try {
    const authToken = await getAuthToken(baseUrl, apiKey);
    const order = await createOrder(baseUrl, authToken, body.amountPiastres, donation.id);

    const [firstName, ...rest] = (profile?.display_name ?? 'Yalla Kheir Donor').split(' ');
    const paymentKeyToken = await getPaymentKey(baseUrl, authToken, {
      amountCents: body.amountPiastres,
      orderId: order.id,
      integrationId,
      billingData: {
        firstName: firstName || 'Donor',
        lastName: rest.join(' ') || 'NA',
        // Paymob requires an email even though this app doesn't collect
        // one yet — placeholder until Session 9 adds real billing_data
        // collection. Flagged in REVIEW_SHEET_S8.md.
        email: 'donor@yallakheir.app',
        phoneNumber: profile?.phone ?? '+201000000000',
      },
      saveCard: true,
    });

    await admin.from('donations').update({ paymob_order_id: String(order.id) }).eq('id', donation.id);

    return new Response(
      JSON.stringify({
        donationId: donation.id,
        iframeUrl: buildIframeUrl(baseUrl, iframeId, paymentKeyToken),
      }),
      { status: 200, headers: { 'Content-Type': 'application/json' } },
    );
  } catch (err) {
    // The Paymob call itself failed (network, auth, bad request) — don't
    // leave an orphaned 'pending' donation with no order id that no
    // webhook will ever settle. The WHERE status='pending' guard makes
    // this safe to run even if some later retry logic calls it twice.
    //
    // paymobClient's parseOrThrow already embeds Paymob's own status + body
    // in the thrown message, so this one console.error captures which of
    // auth/order/payment_key failed and exactly why — the detail stays in
    // the function logs, the client gets a short message plus the step.
    console.error('paymob-tokenize-and-pay: Paymob call failed', err);
    await admin.from('donations').update({ status: 'failed' }).eq('id', donation.id).eq('status', 'pending');
    return new Response(
      JSON.stringify({ error: 'The payment provider rejected the request.', step: 'paymob' }),
      { status: 502 },
    );
  }
});
