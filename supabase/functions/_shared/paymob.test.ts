import { createHmac } from 'node:crypto';

import {
  computeHmac,
  derivePeriodKey,
  extractHmacFields,
  generateDonationId,
  generateReceiptNo,
  getCairoDateParts,
  isChargeDueToday,
  verifyPaymobHmac,
} from './paymob';

describe('computeHmac', () => {
  it('matches a directly-computed HMAC-SHA512 hex digest', () => {
    const secret = 'test-secret';
    const fields = ['100', 'true', 'EGP'];
    const expected = createHmac('sha512', secret).update(fields.join('')).digest('hex');
    expect(computeHmac(secret, fields)).toBe(expected);
  });

  it('is sensitive to field order (order changes the digest)', () => {
    const secret = 'test-secret';
    expect(computeHmac(secret, ['a', 'b'])).not.toBe(computeHmac(secret, ['b', 'a']));
  });
});

describe('extractHmacFields', () => {
  const sampleTransaction = {
    amount_cents: 50000,
    created_at: '2026-07-12T10:00:00Z',
    currency: 'EGP',
    error_occured: false,
    has_parent_transaction: false,
    id: 987654321,
    integration_id: 12345,
    is_3d_secure: true,
    is_auth: false,
    is_capture: false,
    is_refunded: false,
    is_standalone_payment: true,
    is_voided: false,
    order: { id: 555111 },
    owner: 999,
    pending: false,
    source_data: { pan: '2346', sub_type: 'Visa', type: 'card' },
    success: true,
  };

  it('extracts every field in PAYMOB_HMAC_FIELD_ORDER order, dot-paths included', () => {
    expect(extractHmacFields(sampleTransaction)).toEqual([
      '50000',
      '2026-07-12T10:00:00Z',
      'EGP',
      'false',
      'false',
      '987654321',
      '12345',
      'true',
      'false',
      'false',
      'false',
      'true',
      'false',
      '555111',
      '999',
      'false',
      '2346',
      'Visa',
      'card',
      'true',
    ]);
  });

  it('converts a missing/null field to an empty string rather than "undefined" or "null"', () => {
    const { source_data: _unused, ...withoutSourceData } = sampleTransaction;
    const fields = extractHmacFields(withoutSourceData as Record<string, unknown>);
    // source_data.pan / sub_type / type are the 17th-19th fields (0-indexed 16-18).
    expect(fields.slice(16, 19)).toEqual(['', '', '']);
  });
});

describe('verifyPaymobHmac', () => {
  const secret = 'my-hmac-secret';
  const transaction = {
    amount_cents: 50000,
    created_at: '2026-07-12T10:00:00Z',
    currency: 'EGP',
    error_occured: false,
    has_parent_transaction: false,
    id: 987654321,
    integration_id: 12345,
    is_3d_secure: true,
    is_auth: false,
    is_capture: false,
    is_refunded: false,
    is_standalone_payment: true,
    is_voided: false,
    order: { id: 555111 },
    owner: 999,
    pending: false,
    source_data: { pan: '2346', sub_type: 'Visa', type: 'card' },
    success: true,
  };
  const validHmac = computeHmac(secret, extractHmacFields(transaction));

  it('accepts a correctly computed signature', () => {
    expect(verifyPaymobHmac(secret, transaction, validHmac)).toBe(true);
  });

  it('rejects a tampered field (amount changed after signing)', () => {
    const tampered = { ...transaction, amount_cents: 999999999 };
    expect(verifyPaymobHmac(secret, tampered, validHmac)).toBe(false);
  });

  it('rejects a signature computed with the wrong secret', () => {
    const wrongSecretHmac = computeHmac('a-different-secret', extractHmacFields(transaction));
    expect(verifyPaymobHmac(secret, transaction, wrongSecretHmac)).toBe(false);
  });

  it('rejects a malformed/garbage hmac string instead of throwing', () => {
    expect(verifyPaymobHmac(secret, transaction, 'not-valid-hex-and-wrong-length')).toBe(false);
  });

  it('rejects an empty hmac string instead of throwing', () => {
    expect(verifyPaymobHmac(secret, transaction, '')).toBe(false);
  });
});

describe('getCairoDateParts', () => {
  it('rolls a late-UTC-evening timestamp forward to the next Cairo calendar day (winter, UTC+2)', () => {
    // 2026-01-15T22:30:00Z is deliberately in Egypt's winter (no DST since
    // Egypt's DST window has historically only ever covered spring-autumn)
    // so this is UTC+2 regardless of how that window has shifted over the
    // years — 22:30 UTC + 2h = 00:30 the next day in Cairo.
    const parts = getCairoDateParts(new Date('2026-01-15T22:30:00Z'));
    expect(parts).toEqual({ year: 2026, month: 1, day: 16 });
  });

  it('stays on the same Cairo calendar day for a UTC morning timestamp', () => {
    const parts = getCairoDateParts(new Date('2026-01-15T08:00:00Z'));
    expect(parts).toEqual({ year: 2026, month: 1, day: 15 });
  });

  it('handles a month boundary correctly', () => {
    const parts = getCairoDateParts(new Date('2026-01-31T23:00:00Z'));
    expect(parts).toEqual({ year: 2026, month: 2, day: 1 });
  });
});

describe('isChargeDueToday', () => {
  it('is true only when charge_day equals the Cairo calendar day', () => {
    expect(isChargeDueToday(1, 1)).toBe(true);
    expect(isChargeDueToday(1, 2)).toBe(false);
    expect(isChargeDueToday(28, 28)).toBe(true);
  });
});

describe('derivePeriodKey', () => {
  it('formats as sub_<id>_<YYYY-MM>', () => {
    expect(derivePeriodKey('sub-featured-monthly', 2026, 7)).toBe('sub_sub-featured-monthly_2026-07');
  });

  it('pads single-digit months to two digits', () => {
    expect(derivePeriodKey('sub-x', 2026, 3)).toBe('sub_sub-x_2026-03');
  });

  it('is stable across the same subscription+month (same key both times)', () => {
    const a = derivePeriodKey('sub-x', 2026, 7);
    const b = derivePeriodKey('sub-x', 2026, 7);
    expect(a).toBe(b);
  });

  it('differs across months for the same subscription', () => {
    expect(derivePeriodKey('sub-x', 2026, 7)).not.toBe(derivePeriodKey('sub-x', 2026, 8));
  });
});

describe('generateReceiptNo', () => {
  it('embeds the date as YYYYMMDD and is prefixed RCT-', () => {
    const receiptNo = generateReceiptNo(new Date('2026-07-12T10:00:00Z'));
    expect(receiptNo).toMatch(/^RCT-20260712-[0-9a-f]{8}$/);
  });

  it('is different on every call (random suffix)', () => {
    const now = new Date('2026-07-12T10:00:00Z');
    expect(generateReceiptNo(now)).not.toBe(generateReceiptNo(now));
  });
});

describe('generateDonationId', () => {
  it('embeds the date as YYYYMMDD and is prefixed donation-', () => {
    expect(generateDonationId(new Date('2026-07-13T10:00:00Z'))).toMatch(/^donation-20260713-[0-9a-f]{8}$/);
  });

  it('is unique across calls — donations.id is a PK with no DB default, so a collision would be a hard insert failure', () => {
    const now = new Date('2026-07-13T10:00:00Z');
    expect(generateDonationId(now)).not.toBe(generateDonationId(now));
  });
});
