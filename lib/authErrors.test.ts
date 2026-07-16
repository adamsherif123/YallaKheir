import { mapAuthErrorToKey } from './authErrors';

describe('mapAuthErrorToKey', () => {
  it('maps otp_expired to errorOtpInvalid', () => {
    expect(mapAuthErrorToKey({ code: 'otp_expired', message: 'OTP code for this sign-in has expired' })).toBe(
      'auth.errorOtpInvalid',
    );
  });

  it('maps over_sms_send_rate_limit to errorRateLimited', () => {
    expect(mapAuthErrorToKey({ code: 'over_sms_send_rate_limit' })).toBe('auth.errorRateLimited');
  });

  it('maps over_request_rate_limit to errorRateLimited', () => {
    expect(mapAuthErrorToKey({ code: 'over_request_rate_limit' })).toBe('auth.errorRateLimited');
  });

  it('maps phone_provider_disabled to errorProviderDisabled (dashboard not configured)', () => {
    expect(mapAuthErrorToKey({ code: 'phone_provider_disabled' })).toBe('auth.errorProviderDisabled');
  });

  it('maps validation_failed to errorInvalidPhone', () => {
    expect(mapAuthErrorToKey({ code: 'validation_failed' })).toBe('auth.errorInvalidPhone');
  });

  it('maps phone_exists to errorPhoneExists', () => {
    expect(mapAuthErrorToKey({ code: 'phone_exists' })).toBe('auth.errorPhoneExists');
  });

  it('falls back to message-substring matching when code is missing (token expired/invalid)', () => {
    expect(mapAuthErrorToKey({ message: 'Token has expired or is invalid' })).toBe('auth.errorOtpInvalid');
  });

  it('falls back to message-substring matching for rate limits', () => {
    expect(mapAuthErrorToKey({ message: 'Request rate limit reached' })).toBe('auth.errorRateLimited');
  });

  it('falls back to message-substring matching for invalid phone format', () => {
    expect(mapAuthErrorToKey({ message: 'Invalid phone number format' })).toBe('auth.errorInvalidPhone');
  });

  it('falls back to errorGeneric for an unrecognized error', () => {
    expect(mapAuthErrorToKey({ code: 'something_unexpected', message: 'huh' })).toBe('auth.errorGeneric');
  });

  it('falls back to errorGeneric for null/undefined', () => {
    expect(mapAuthErrorToKey(null)).toBe('auth.errorGeneric');
    expect(mapAuthErrorToKey(undefined)).toBe('auth.errorGeneric');
  });

  it('prefers code over message when both are present', () => {
    expect(mapAuthErrorToKey({ code: 'otp_expired', message: 'some unrelated message' })).toBe(
      'auth.errorOtpInvalid',
    );
  });
});
