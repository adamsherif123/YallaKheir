// A thin, typed wrapper around Paymob's classic Accept API (auth -> order
// -> payment key -> iframe/pay-with-token). Not unit tested this session —
// every function here makes a real HTTP call, and no live Paymob test
// credentials were available in this sandbox to test against (see
// REVIEW_SHEET_S8.md). Every function takes its config as parameters
// rather than reading `Deno.env` directly, so the only thing standing
// between this and a mocked-fetch unit test in a later session is
// injecting a fake `fetch`.
//
// Paymob's "amount_cents" field is, for EGP, actually piastres (1 EGP =
// 100 piastres = what Paymob calls "cents") — this lines up exactly with
// this codebase's own bigint-piastres convention, so amounts pass through
// with no unit conversion anywhere in this file.

export type PaymobBillingData = {
  firstName: string;
  lastName: string;
  email: string;
  phoneNumber: string;
};

export type PaymobTransactionResult = {
  success: boolean;
  pending: boolean;
  id: number;
  order: { id: number };
  [key: string]: unknown;
};

async function parseOrThrow<T>(res: Response, what: string): Promise<T> {
  const text = await res.text();
  if (!res.ok) {
    throw new Error(`Paymob ${what} failed: HTTP ${res.status} - ${text}`);
  }
  try {
    return JSON.parse(text) as T;
  } catch {
    throw new Error(`Paymob ${what} returned non-JSON response: ${text}`);
  }
}

// Step 1: exchange the long-lived API key for a short-lived auth token
// (~1hr). Every other call needs this token, not the API key itself.
export async function getAuthToken(baseUrl: string, apiKey: string): Promise<string> {
  const res = await fetch(`${baseUrl}/api/auth/tokens`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ api_key: apiKey }),
  });
  const data = await parseOrThrow<{ token: string }>(res, 'auth');
  return data.token;
}

// Step 2: register an order for this amount. `merchantOrderId` is our own
// reference (this codebase passes the donation id) so Paymob's response
// and later callback can be cross-checked against it, in addition to the
// authoritative paymob order id this returns.
export async function createOrder(
  baseUrl: string,
  authToken: string,
  amountCents: number,
  merchantOrderId: string,
): Promise<{ id: number }> {
  const res = await fetch(`${baseUrl}/api/ecommerce/orders`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      auth_token: authToken,
      delivery_needed: false,
      amount_cents: amountCents,
      currency: 'EGP',
      merchant_order_id: merchantOrderId,
      items: [],
    }),
  });
  return parseOrThrow<{ id: number }>(res, 'order creation');
}

// Step 3: request a payment key for this order. `saveCard: true` is what
// asks Paymob to tokenize the card on a successful transaction so it can
// be reused for recurring charges later (Part A/D) — Paymob requires a
// full billing_data block even for fields this app doesn't otherwise
// collect (address/shipping); 'NA' placeholders are Paymob's own commonly
// documented workaround for required-but-inapplicable ecommerce fields.
export async function getPaymentKey(
  baseUrl: string,
  authToken: string,
  params: {
    amountCents: number;
    orderId: number;
    integrationId: string;
    billingData: PaymobBillingData;
    saveCard: boolean;
  },
): Promise<string> {
  const res = await fetch(`${baseUrl}/api/acceptance/payment_keys`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      auth_token: authToken,
      amount_cents: params.amountCents,
      expiration: 3600,
      order_id: params.orderId,
      billing_data: {
        first_name: params.billingData.firstName,
        last_name: params.billingData.lastName,
        email: params.billingData.email,
        phone_number: params.billingData.phoneNumber,
        apartment: 'NA',
        floor: 'NA',
        street: 'NA',
        building: 'NA',
        shipping_method: 'NA',
        postal_code: 'NA',
        city: 'NA',
        country: 'EG',
        state: 'NA',
      },
      currency: 'EGP',
      integration_id: params.integrationId,
      save_card: params.saveCard,
    }),
  });
  const data = await parseOrThrow<{ token: string }>(res, 'payment key request');
  return data.token;
}

// Step 4 (interactive flow only): the URL the app embeds so the user
// enters their card directly into Paymob's own hosted form. Card data
// never reaches our backend at any point in this flow — see
// REVIEW_SHEET_S8.md's PCI note.
export function buildIframeUrl(baseUrl: string, iframeId: string, paymentKeyToken: string): string {
  return `${baseUrl}/api/acceptance/iframes/${iframeId}?payment_token=${paymentKeyToken}`;
}

// Step 4 (recurring flow only): charge a previously saved token directly,
// no iframe/user interaction needed — this is how Paymob does "no native
// subscriptions" recurring billing. Returns Paymob's inline result, but
// this codebase deliberately does NOT treat that inline result as final
// settlement (see recurring-charge-cron's own comments) — the async
// webhook callback is the single place a donation ever moves to
// succeeded/failed, whether the charge was interactive or token-based.
export async function payWithToken(
  baseUrl: string,
  paymentKeyToken: string,
  cardToken: string,
): Promise<PaymobTransactionResult> {
  const res = await fetch(`${baseUrl}/api/acceptance/payments/pay`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      source: { identifier: cardToken, subtype: 'TOKEN' },
      payment_token: paymentKeyToken,
    }),
  });
  return parseOrThrow<PaymobTransactionResult>(res, 'token charge');
}
