// Maps a Supabase AuthError to an i18n key, so sign-in/verify-otp screens
// show a clear, translated, non-silent message instead of a raw
// "AuthApiError: ..." string or (worse) nothing at all.
//
// Pure and independent of the actual AuthError class specifically so it's
// trivially unit-testable — it only needs `.code` and/or `.message`,
// which is a structural subset of Supabase's real AuthError.
//
// Codes are Supabase's documented auth error codes
// (supabase.com/docs/guides/auth/debugging/error-codes). `code` is
// checked first since it's a stable contract; the message-substring
// fallback exists only for older client versions or error shapes that
// don't carry `code`.
export type AuthErrorLike = { code?: string | null; message?: string | null } | null | undefined;

export type AuthErrorKey =
  | 'auth.errorOtpInvalid'
  | 'auth.errorRateLimited'
  | 'auth.errorProviderDisabled'
  | 'auth.errorInvalidPhone'
  | 'auth.errorPhoneExists'
  | 'auth.errorGeneric';

export function mapAuthErrorToKey(error: AuthErrorLike): AuthErrorKey {
  const code = error?.code ?? '';
  const message = (error?.message ?? '').toLowerCase();

  if (code === 'otp_expired') return 'auth.errorOtpInvalid';
  if (code === 'over_sms_send_rate_limit' || code === 'over_request_rate_limit') return 'auth.errorRateLimited';
  if (code === 'phone_provider_disabled' || code === 'otp_disabled') return 'auth.errorProviderDisabled';
  if (code === 'validation_failed') return 'auth.errorInvalidPhone';
  if (code === 'phone_exists') return 'auth.errorPhoneExists';

  // Fallback: Supabase's message for both an expired AND a simply-wrong
  // code is the same string ("Token has expired or is invalid") — it
  // doesn't distinguish the two, so neither does this mapping.
  if (message.includes('token') && (message.includes('expired') || message.includes('invalid'))) {
    return 'auth.errorOtpInvalid';
  }
  if (message.includes('rate limit')) return 'auth.errorRateLimited';
  if (message.includes('phone') && (message.includes('invalid') || message.includes('format'))) {
    return 'auth.errorInvalidPhone';
  }

  return 'auth.errorGeneric';
}
