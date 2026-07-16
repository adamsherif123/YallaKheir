// Deno-only (uses Deno.env.get and Deno's npm: import specifier) —
// deliberately kept out of paymob.ts so Jest never has to load a `Deno`
// reference. Only the edge function entrypoints import this file.
import { createClient } from 'npm:@supabase/supabase-js@2';

// SUPABASE_URL / SUPABASE_ANON_KEY / SUPABASE_SERVICE_ROLE_KEY are NOT
// secrets the human adds to .env — Supabase's platform injects all three
// into every deployed (and locally-served) edge function's environment
// automatically. See REVIEW_SHEET_S8.md.

// service_role bypasses RLS entirely by design. This client must only
// ever be used inside a function whose OWN access control has already
// gated who can reach this code — JWT verification (paymob-auth,
// paymob-tokenize-and-pay), HMAC verification (paymob-webhook), or a
// service-role-key header check (recurring-charge-cron). See each
// function's own comments for which gate applies.
export function createServiceRoleClient() {
  const url = Deno.env.get('SUPABASE_URL');
  const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (!url || !serviceRoleKey) {
    throw new Error('SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY not set in the function environment');
  }
  return createClient(url, serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
}

// A client scoped to the CALLER's own JWT (forwarded from the incoming
// Authorization header) — respects RLS exactly as if the app queried
// Supabase directly, and is how a function identifies "which user is
// calling me" without ever seeing another user's data.
export function createUserScopedClient(authorizationHeader: string) {
  const url = Deno.env.get('SUPABASE_URL');
  const anonKey = Deno.env.get('SUPABASE_ANON_KEY');
  if (!url || !anonKey) {
    throw new Error('SUPABASE_URL / SUPABASE_ANON_KEY not set in the function environment');
  }
  return createClient(url, anonKey, {
    global: { headers: { Authorization: authorizationHeader } },
    auth: { autoRefreshToken: false, persistSession: false },
  });
}
