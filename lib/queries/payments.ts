import { supabase } from '@/lib/supabase';
import type { Piastres } from '@/lib/types';

// Session 10B — the app's single entry point into the Paymob flow.
//
// The client NEVER talks to Paymob directly and never holds a Paymob
// secret: it calls the paymob-tokenize-and-pay Edge Function (which holds
// the API key server-side), and gets back a hosted-iframe URL to open.
// Card data is typed into Paymob's own page — it never touches this app.
//
// ⚠️ The client also never confirms a payment. This function's result is
// only "here is where the user should go to pay". The donation row it
// causes to exist is status='pending', and ONLY the paymob-webhook (service
// role) may ever move it to succeeded/failed. Nothing in the app is allowed
// to self-confirm — see REVIEW_SHEET_S8.md.

export type StartCardPaymentInput = {
  amountPiastres: Piastres;
  caseId: string;
  /** 'sadaqah_jariya' is a subscription's first (tokenizing) charge. */
  donationType?: 'sadaqah' | 'zakat' | 'sadaqah_jariya';
  zakatCalculationId?: string;
  subscriptionId?: string;
};

export type StartCardPaymentResult = {
  donationId: string;
  iframeUrl: string;
};

export async function startCardPayment(input: StartCardPaymentInput): Promise<StartCardPaymentResult> {
  // functions.invoke forwards the caller's Supabase JWT automatically —
  // that's how the function resolves WHICH user is donating, so the
  // pending donation is attributed correctly and stays consistent with
  // Session 7's RLS.
  const { data, error } = await supabase.functions.invoke<StartCardPaymentResult>('paymob-tokenize-and-pay', {
    body: {
      amountPiastres: input.amountPiastres,
      caseId: input.caseId,
      donationType: input.donationType ?? 'sadaqah',
      zakatCalculationId: input.zakatCalculationId,
      subscriptionId: input.subscriptionId,
    },
  });

  if (error) {
    // supabase-js's functions.invoke() does NOT put the function's response
    // body in error.message — it only says "Edge Function returned a
    // non-2xx status code". The real message is on error.context, which is
    // the raw Response. Read it, or every payment failure is unfalsifiable.
    //
    // ⚠️ The extraction below is deliberately OUTSIDE the throw. A previous
    // version parsed the body and threw the specific error from inside a
    // try whose own catch swallowed it — so the good message was built,
    // thrown, caught by its own handler, and discarded in favour of the
    // generic string. That single misplaced brace is why three separate
    // debugging rounds saw nothing but "non-2xx".
    const context = (error as { context?: Response }).context;
    let specific: string | null = null;
    if (context && typeof context.json === 'function') {
      try {
        const body = await context.json();
        if (body?.error) {
          specific = body.step ? `${body.error} (step: ${body.step})` : String(body.error);
        }
      } catch {
        // Body wasn't JSON — fall back to the generic message below.
      }
    }
    throw new Error(specific ?? error.message);
  }
  if (!data?.iframeUrl || !data?.donationId) {
    throw new Error('Payment could not be started.');
  }
  return data;
}
