// Gets a short-lived Paymob auth token from our long-lived API key.
// Exists as its own callable function mainly so the human can sanity-check
// "can we even reach Paymob with these test credentials" in isolation,
// independent of the rest of the flow — the other functions call
// getAuthToken() from _shared/paymobClient.ts directly rather than making
// an HTTP round-trip to this function.
//
// Access control: this function relies on Supabase's PLATFORM-LEVEL JWT
// verification (the default for every edge function unless explicitly
// disabled at deploy time) to reject unauthenticated callers before this
// code ever runs. It does not re-check the caller's identity itself,
// because it doesn't need to know WHO is calling — it only proxies to
// Paymob using our own secret API key. See REVIEW_SHEET_S8.md for the
// full per-function access-control summary.
import { getAuthToken } from '../_shared/paymobClient.ts';

Deno.serve(async (req: Request) => {
  if (req.method !== 'POST') {
    return new Response(JSON.stringify({ error: 'method not allowed' }), { status: 405 });
  }

  const baseUrl = Deno.env.get('PAYMOB_BASE_URL') ?? 'https://accept.paymob.com';
  const apiKey = Deno.env.get('PAYMOB_API_KEY');
  if (!apiKey) {
    return new Response(JSON.stringify({ error: 'PAYMOB_API_KEY not configured' }), { status: 500 });
  }

  try {
    const token = await getAuthToken(baseUrl, apiKey);
    return new Response(JSON.stringify({ token }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
  } catch (err) {
    return new Response(JSON.stringify({ error: String(err) }), { status: 502 });
  }
});
