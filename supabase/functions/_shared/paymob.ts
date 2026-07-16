// Pure logic shared by the Paymob edge functions — HMAC verification,
// billing period-key derivation, and Cairo-timezone date handling.
//
// Deliberately environment-agnostic: no `Deno.*` global, no network call,
// no Supabase client. Every input arrives as a function parameter so this
// file runs identically under Deno (the edge functions' real runtime) and
// under Node/Jest (this repo's existing test runner) — see
// paymob.test.ts, which imports this file directly. `node:crypto` is used
// rather than the Web Crypto API specifically because it's synchronous
// and Deno's Node-compat layer supports it, avoiding an async ceremony
// for something as simple as an HMAC digest.
import { createHmac, randomUUID } from 'node:crypto';

// ─── HMAC verification ────────────────────────────────────────────────
//
// Paymob signs its "Transaction Processed Callback" by concatenating a
// fixed, documented list of fields (in this exact order, values only, no
// separator) and computing HMAC-SHA512 with the integration's HMAC
// secret from the Paymob dashboard. The callback arrives with that digest
// as a `hmac` query-string parameter; we must recompute it from the
// posted transaction object and reject anything that doesn't match byte
// for byte.
//
// ⚠️ This exact field list is Paymob's documented contract, not something
// derived from this codebase — verify it against your Paymob dashboard's
// integration docs before trusting this in anything beyond test mode.
// Getting this list wrong is a SAFE failure (the HMAC will never match,
// so the webhook rejects every callback, loud and obvious in testing) —
// the dangerous failure would be skipping verification entirely, which
// this code never does.
export const PAYMOB_HMAC_FIELD_ORDER = [
  'amount_cents',
  'created_at',
  'currency',
  'error_occured',
  'has_parent_transaction',
  'id',
  'integration_id',
  'is_3d_secure',
  'is_auth',
  'is_capture',
  'is_refunded',
  'is_standalone_payment',
  'is_voided',
  'order.id',
  'owner',
  'pending',
  'source_data.pan',
  'source_data.sub_type',
  'source_data.type',
  'success',
] as const;

function resolveDotPath(obj: Record<string, unknown>, path: string): unknown {
  return path.split('.').reduce<unknown>((acc, key) => {
    if (acc === null || acc === undefined || typeof acc !== 'object') return undefined;
    return (acc as Record<string, unknown>)[key];
  }, obj);
}

// Paymob's documented HMAC string conversion: booleans become the literal
// strings "true"/"false", missing/null values become an empty string, and
// everything else is concatenated via its plain string form.
function toHmacFieldString(value: unknown): string {
  if (value === null || value === undefined) return '';
  if (typeof value === 'boolean') return value ? 'true' : 'false';
  return String(value);
}

export function extractHmacFields(transaction: Record<string, unknown>): string[] {
  return PAYMOB_HMAC_FIELD_ORDER.map((path) => toHmacFieldString(resolveDotPath(transaction, path)));
}

export function computeHmac(secret: string, fields: string[]): string {
  return createHmac('sha512', secret).update(fields.join('')).digest('hex');
}

// Constant-time comparison of two hex digest strings. Pure JS on purpose,
// so it behaves identically under Node (this repo's Jest tests) and under
// Deno (the deployed edge runtime).
//
// ⚠️ Session 10C — this is the fix for a confirmed production outage. The
// previous version used Buffer.from(...) + node:crypto's timingSafeEqual.
// `Buffer` is a Node GLOBAL and is NOT defined in Supabase's Deno edge
// runtime, so the deployed webhook threw `ReferenceError: Buffer is not
// defined` on the FIRST line of the comparison for EVERY callback carrying
// an hmac — i.e. every real Paymob callback — and returned a generic 500,
// so no donation ever settled. The Node/Jest tests never caught it because
// Node DOES expose Buffer globally; only the real runtime differs. This
// rewrite depends on nothing beyond createHmac (which is confirmed working
// in the deployed runtime — it executes before the old throwing line) and
// plain JS, removing the whole "Node global/primitive missing under Deno"
// risk class from this security-critical path.
//
// Comparing the hex ENCODINGS in constant time leaks nothing a byte-wise
// compare wouldn't: hex is a fixed 1:2 encoding of the same bytes, and the
// expected length (128 chars for SHA-512) is public. A length mismatch —
// including an empty or malformed provided hmac — returns false up front
// (the length itself is not secret), so no partial-length compare occurs.
function timingSafeEqualHex(expectedHex: string, providedHex: string): boolean {
  if (expectedHex.length !== providedHex.length) return false;
  let diff = 0;
  for (let i = 0; i < expectedHex.length; i++) {
    diff |= expectedHex.charCodeAt(i) ^ providedHex.charCodeAt(i);
  }
  return diff === 0;
}

export function verifyPaymobHmac(
  secret: string,
  transaction: Record<string, unknown>,
  providedHmac: string,
): boolean {
  const expected = computeHmac(secret, extractHmacFields(transaction));
  // digest('hex') is lowercase; normalize the provided value so a
  // correctly-signed callback that happens to arrive upper/mixed case still
  // verifies. Any non-hex/length difference just fails the compare.
  return timingSafeEqualHex(expected, providedHmac.toLowerCase());
}

// ─── Cairo-timezone billing period ────────────────────────────────────
//
// pg_cron/the scheduler invoke this function on a fixed UTC schedule, but
// "is today the subscriber's charge_day" must be answered in the
// subscriber's own calendar (Africa/Cairo), not the server's or UTC's —
// the same class of bug lib/format.ts's startOfUTCDay guards against for
// date-only display strings, applied here to "which calendar day is it
// right now in Cairo" instead. Egypt has changed its DST rules more than
// once in the last decade (abolished 2014, reintroduced 2023), so a
// hardcoded UTC+2/UTC+3 offset would silently go wrong the next time that
// happens — Intl.DateTimeFormat with the IANA zone name defers to the
// runtime's own tzdata, which is what actually tracks those changes.
export function getCairoDateParts(now: Date): { year: number; month: number; day: number } {
  // en-CA formats as YYYY-MM-DD, which is directly parseable without any
  // locale-specific month-name or ordering guesswork.
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Africa/Cairo',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(now);
  const get = (type: string) => Number(parts.find((p) => p.type === type)?.value);
  return { year: get('year'), month: get('month'), day: get('day') };
}

export function isChargeDueToday(chargeDay: number, cairoDay: number): boolean {
  return chargeDay === cairoDay;
}

// One billing period per subscription per Cairo calendar month. This is
// the string the UNIQUE(subscription_id, period_key) constraint on
// charge_attempts keys off — see that migration and
// REVIEW_SHEET_S8.md for why this one string is the entire idempotency
// mechanism.
export function derivePeriodKey(subscriptionId: string, year: number, month: number): string {
  const paddedMonth = String(month).padStart(2, '0');
  return `sub_${subscriptionId}_${year}-${paddedMonth}`;
}

// donations.id is `text primary key` with NO database default (Session 7
// chose human-readable text ids over generated uuids for every table), so
// whoever inserts a donation MUST supply one. Both Edge Functions that
// create donations previously omitted it and every insert died with
// `23502 null value in column "id" violates not-null constraint` — the
// donation row was never created, so the whole donate flow failed before
// Paymob was ever called. Mirrors the id-generation both createCase() and
// createSubscription() already do client-side for the same reason.
export function generateDonationId(now: Date): string {
  const datePart = now.toISOString().slice(0, 10).replace(/-/g, '');
  return `donation-${datePart}-${randomUUID().slice(0, 8)}`;
}

// Shared by both places a donation gets created (paymob-tokenize-and-pay,
// recurring-charge-cron) so the format stays in one place. Not
// cryptographically meaningful — receipt_no's only real constraint is
// donations.receipt_no's UNIQUE index, which this comfortably satisfies.
export function generateReceiptNo(now: Date): string {
  const datePart = now.toISOString().slice(0, 10).replace(/-/g, '');
  const randomPart = randomUUID().slice(0, 8);
  return `RCT-${datePart}-${randomPart}`;
}
