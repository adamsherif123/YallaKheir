import { normalizePhoneNumber } from './phone';

describe('normalizePhoneNumber', () => {
  describe('Egypt-default UX (no country code typed)', () => {
    it('normalizes a domestic number with a leading 0', () => {
      expect(normalizePhoneNumber('01001234567')).toEqual({ valid: true, e164: '+201001234567' });
    });

    it('normalizes a number missing the leading 0', () => {
      expect(normalizePhoneNumber('1001234567')).toEqual({ valid: true, e164: '+201001234567' });
    });

    it('normalizes a number with the country code but no +', () => {
      expect(normalizePhoneNumber('201001234567')).toEqual({ valid: true, e164: '+201001234567' });
    });

    it('normalizes a number with an 00 international prefix', () => {
      expect(normalizePhoneNumber('0020100123 4567')).toEqual({ valid: true, e164: '+201001234567' });
    });

    it('strips spaces and dashes before normalizing', () => {
      expect(normalizePhoneNumber('010 0123-4567')).toEqual({ valid: true, e164: '+201001234567' });
    });
  });

  describe('already-E.164 Egyptian numbers', () => {
    it('normalizes an already-E.164 number as-is', () => {
      expect(normalizePhoneNumber('+201001234567')).toEqual({ valid: true, e164: '+201001234567' });
    });
  });

  describe('international numbers (explicit + or 00 prefix)', () => {
    it('accepts a US number', () => {
      expect(normalizePhoneNumber('+14155552671')).toEqual({ valid: true, e164: '+14155552671' });
    });

    it('accepts a UK number', () => {
      expect(normalizePhoneNumber('+447911123456')).toEqual({ valid: true, e164: '+447911123456' });
    });

    it('accepts a US number typed with an 00 prefix', () => {
      expect(normalizePhoneNumber('0014155552671')).toEqual({ valid: true, e164: '+14155552671' });
    });

    it('strips spaces from an international number', () => {
      expect(normalizePhoneNumber('+1 415 555 2671')).toEqual({ valid: true, e164: '+14155552671' });
    });

    it('accepts a 1-digit country code number', () => {
      expect(normalizePhoneNumber('+12025551234')).toEqual({ valid: true, e164: '+12025551234' });
    });
  });

  describe('rejects malformed input', () => {
    it('rejects a too-short number (fewer than 8 digits total under general E.164)', () => {
      expect(normalizePhoneNumber('01001')).toEqual({ valid: false, e164: null });
    });

    it('rejects a too-long number', () => {
      expect(normalizePhoneNumber('+1234567890123456')).toEqual({ valid: false, e164: null });
    });

    it('rejects empty input', () => {
      expect(normalizePhoneNumber('')).toEqual({ valid: false, e164: null });
    });

    it('rejects a bare + with no digits', () => {
      expect(normalizePhoneNumber('+')).toEqual({ valid: false, e164: null });
    });

    it('rejects a too-short international number', () => {
      expect(normalizePhoneNumber('+1234567')).toEqual({ valid: false, e164: null });
    });
  });
});
