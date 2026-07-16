import { supabase } from '@/lib/supabase';
import { asPiastres } from '@/lib/types';
import type { Piastres, Subscription, SubscriptionStatus, SubscriptionTarget } from '@/lib/types';

// Session 10B. Every write here is a plain user-scoped write: Session 7's
// RLS (subscriptions_select_own / _insert_own / _update_own) already scopes
// all of it to auth.uid(), so a user can only ever read or change their own
// plan. No DELETE — cancelling sets status='cancelled' and keeps the row.
//
// payment_method_id is deliberately NOT set here. It's written by
// paymob-webhook when the first (tokenizing) charge settles and Paymob
// hands back a card token — the client never sees or holds a token.

type SubscriptionRow = {
  id: string;
  target_kind: 'featured' | 'case';
  target_case_id: string | null;
  amount: number;
  charge_day: number;
  status: SubscriptionStatus;
  started_at: string;
  total_given: number;
};

const SUBSCRIPTION_COLUMNS =
  'id, target_kind, target_case_id, amount, charge_day, status, started_at, total_given';

// target_kind/target_case_id are two flat DB columns; SubscriptionTarget is
// a discriminated union. Collapse them back into the union here, so no
// component ever handles the flat shape (same convention as the case
// zakat-eligibility mapping).
function mapTarget(row: SubscriptionRow): SubscriptionTarget {
  if (row.target_kind === 'case' && row.target_case_id) {
    return { kind: 'case', caseId: row.target_case_id };
  }
  return { kind: 'featured' };
}

function mapSubscription(row: SubscriptionRow): Subscription {
  return {
    id: row.id,
    target: mapTarget(row),
    amount: asPiastres(row.amount),
    chargeDay: row.charge_day,
    status: row.status,
    startedAt: row.started_at,
    totalGiven: asPiastres(row.total_given),
  };
}

/**
 * The user's current plan, or null. Cancelled plans are excluded — a
 * cancelled row is kept for the record, but the app should offer to start
 * a fresh plan rather than show a dead one.
 */
export async function fetchMySubscription(userId: string): Promise<Subscription | null> {
  const { data, error } = await supabase
    .from('subscriptions')
    .select(SUBSCRIPTION_COLUMNS)
    .eq('user_id', userId)
    .in('status', ['active', 'paused'])
    .order('started_at', { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) throw new Error(error.message);
  return data ? mapSubscription(data as unknown as SubscriptionRow) : null;
}

export type CreateSubscriptionInput = {
  userId: string;
  target: SubscriptionTarget;
  amount: Piastres;
  chargeDay: number;
};

// subscriptions.id is `text primary key` with no DB default (Session 7's
// slug convention) — the client supplies it, same as createCase does.
function generateSubscriptionId(): string {
  return `sub-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

/**
 * Creates the plan row as 'active'. The plan exists BEFORE any money moves
 * — the caller then runs a tokenizing first charge against it (see
 * startCardPayment with donationType 'sadaqah_jariya'), and the webhook
 * attaches the resulting card to this row. A plan whose first charge is
 * never completed simply sits with no payment_method_id, and the recurring
 * cron skips it ('skipped_no_payment_method') rather than failing.
 */
export async function createSubscription(input: CreateSubscriptionInput): Promise<Subscription> {
  const id = generateSubscriptionId();
  const { data, error } = await supabase
    .from('subscriptions')
    .insert({
      id,
      user_id: input.userId,
      target_kind: input.target.kind,
      target_case_id: input.target.kind === 'case' ? input.target.caseId : null,
      amount: input.amount,
      charge_day: input.chargeDay,
      status: 'active',
    })
    .select(SUBSCRIPTION_COLUMNS)
    .single();
  if (error) throw new Error(error.message);
  return mapSubscription(data as unknown as SubscriptionRow);
}

async function updateSubscription(
  id: string,
  patch: { status?: SubscriptionStatus; amount?: Piastres },
): Promise<Subscription> {
  const { data, error } = await supabase
    .from('subscriptions')
    .update(patch)
    .eq('id', id)
    .select(SUBSCRIPTION_COLUMNS)
    .single();
  if (error) throw new Error(error.message);
  return mapSubscription(data as unknown as SubscriptionRow);
}

export function pauseSubscription(id: string): Promise<Subscription> {
  return updateSubscription(id, { status: 'paused' });
}

export function resumeSubscription(id: string): Promise<Subscription> {
  return updateSubscription(id, { status: 'active' });
}

export function cancelSubscription(id: string): Promise<Subscription> {
  return updateSubscription(id, { status: 'cancelled' });
}

export function updateSubscriptionAmount(id: string, amount: Piastres): Promise<Subscription> {
  return updateSubscription(id, { amount });
}
