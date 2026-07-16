import { supabase } from '@/lib/supabase';
import { asPiastres } from '@/lib/types';
import type { Donation, DonationStatus, GivingType } from '@/lib/types';

type DonationRow = {
  id: string;
  case_id: string;
  amount: number;
  type: GivingType;
  status: DonationStatus;
  method: string;
  receipt_no: string;
  created_at: string;
  subscription_id: string | null;
  zakat_calculation_id: string | null;
};

const DONATION_COLUMNS =
  'id, case_id, amount, type, status, method, receipt_no, created_at, subscription_id, zakat_calculation_id';

// TS's `date` field is this row's `created_at` — a real name divergence,
// not just a case-convention one (Session 8's schema review flagged this
// same mismatch). Everything else maps by un-snake-casing.
function mapDonation(row: DonationRow): Donation {
  const common = {
    id: row.id,
    caseId: row.case_id,
    amount: asPiastres(row.amount),
    date: row.created_at,
    status: row.status,
    method: row.method,
    receiptNo: row.receipt_no,
  };

  if (row.type === 'sadaqah_jariya') {
    return { ...common, type: 'sadaqah_jariya', subscriptionId: row.subscription_id as string };
  }
  if (row.type === 'zakat') {
    return { ...common, type: 'zakat', zakatCalculationId: row.zakat_calculation_id as string };
  }
  return { ...common, type: 'sadaqah' };
}

// `userId` is passed explicitly and filtered on, even though
// donations_select_own (Session 7 RLS) already scopes every query to
// auth.uid() server-side regardless — belt-and-suspenders, and it makes
// this query legible as "this user's donations" on its own, without
// requiring the reader to already know the RLS policy exists.
export async function fetchMyDonations(userId: string): Promise<Donation[]> {
  const { data, error } = await supabase
    .from('donations')
    .select(DONATION_COLUMNS)
    .eq('user_id', userId)
    .order('created_at', { ascending: false });
  if (error) throw new Error(error.message);
  return (data as unknown as DonationRow[]).map(mapDonation);
}

// Session 10C: the donate screen polls this after the Paymob sheet closes,
// to learn whether the webhook has settled the donation yet. This is a pure
// READ — the client never writes status. donations_select_own (Session 7
// RLS) already scopes it to the caller's own rows, so a donation id it
// doesn't own returns null (no row), not another user's status.
//
// Returns the row's status, or null if the id matches no visible row. The
// three states the caller distinguishes — 'succeeded' / 'failed' / still
// 'pending' — map 1:1 onto donation_status; 'refunded' can't occur in this
// window (only the webhook writes it, and never straight from pending).
export async function fetchDonationStatus(donationId: string): Promise<DonationStatus | null> {
  const { data, error } = await supabase
    .from('donations')
    .select('status')
    .eq('id', donationId)
    .maybeSingle();
  if (error) throw new Error(error.message);
  return (data?.status as DonationStatus | undefined) ?? null;
}
