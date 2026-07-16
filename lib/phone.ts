// Phone number -> E.164 normalization for Supabase phone auth, which
// requires E.164 (e.g. "+201001234567"). Egypt is phone-first, so a bare
// domestic-style number with no country code typed ("01001234567",
// "1001234567") is assumed to be Egyptian and gets +20 prepended — that's
// a UX DEFAULT, not a validation restriction. Once the user types a
// country code (a leading + or an 00 international prefix), the number is
// validated as a general E.164 international number, not restricted to
// Egypt — diaspora donors and anyone else can sign in with their own
// country's number by typing it with a leading +.
//
// E.164's own shape: a + followed by 8-15 digits total (country code
// included). Not a libphonenumber-grade parser (no per-country length/
// prefix tables) — deliberately simple, since this project has no phone
// validation library as a dependency yet and this is the standard regex
// shape for E.164 without one.
const E164_PATTERN = /^\+\d{8,15}$/;

export type PhoneNormalizationResult = { valid: true; e164: string } | { valid: false; e164: null };

export function normalizePhoneNumber(input: string): PhoneNormalizationResult {
  const digits = input.trim().replace(/[^\d+]/g, '');

  let candidate: string;
  if (digits.startsWith('+')) {
    candidate = digits;
  } else if (digits.startsWith('00')) {
    // General international access code (00<country code><number>) — NOT
    // Egypt-specific. A domestic Egyptian number only ever has a single
    // leading 0, never two, so this can't collide with the Egypt-default
    // branch below.
    candidate = `+${digits.slice(2)}`;
  } else if (digits.startsWith('20')) {
    // Egypt's country code typed without a + — still an explicit country
    // code, not the bare-domestic-number case below.
    candidate = `+${digits}`;
  } else if (digits.startsWith('0')) {
    // Egypt-default UX: bare domestic-style number, no country code typed.
    candidate = `+20${digits.slice(1)}`;
  } else if (digits.length > 0) {
    // No leading 0 and no country code typed at all (e.g. "1001234567",
    // missing only the leading 0) — still the Egypt-default UX. A number
    // from another country must be typed with a leading + (or 00) to be
    // recognized as international — see the file header comment.
    candidate = `+20${digits}`;
  } else {
    candidate = digits;
  }

  if (E164_PATTERN.test(candidate)) {
    return { valid: true, e164: candidate };
  }
  return { valid: false, e164: null };
}
