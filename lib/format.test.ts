import {
  formatCurrency,
  formatDate,
  formatNumber,
  formatPercent,
  formatRelativeDays,
  toEGP,
  toPiastres,
} from './format';

describe('formatNumber', () => {
  it('formats en with Latin digits', () => {
    expect(formatNumber(1234, 'en')).toBe('1,234');
  });

  it('formats ar with Arabic-Indic digits', () => {
    expect(formatNumber(1234, 'ar')).toBe('١٬٢٣٤');
  });

  it('formats zero', () => {
    expect(formatNumber(0, 'en')).toBe('0');
    expect(formatNumber(0, 'ar')).toBe('٠');
  });

  it('formats negative numbers', () => {
    expect(formatNumber(-42, 'en')).toBe('-42');
    expect(formatNumber(-42, 'ar')).toBe('؜-٤٢');
  });

  it('never leaks Arabic-Indic digits into English UI', () => {
    expect(formatNumber(999, 'en')).toMatch(/^[0-9,.-]+$/);
  });

  it('honors an explicit numeralSystem override', () => {
    expect(formatNumber(12, 'ar', { numeralSystem: 'latn' })).toBe('12');
    expect(formatNumber(12, 'en', { numeralSystem: 'arab' })).toBe('١٢');
  });
});

describe('formatPercent', () => {
  it('formats en percent', () => {
    expect(formatPercent(0.68, 'en')).toBe('68%');
  });

  it('formats ar percent with Arabic-Indic digits', () => {
    // ICU appends an Arabic Letter Mark (U+061C) after the percent sign for
    // correct RTL rendering; strip it since it's invisible, not user-facing text.
    expect(formatPercent(0.68, 'ar').replace(/؜/g, '')).toBe('٦٨٪');
  });

  it('formats zero percent', () => {
    expect(formatPercent(0, 'en')).toBe('0%');
  });
});

describe('formatCurrency', () => {
  it('formats en currency as EGP-prefixed whole amount', () => {
    expect(formatCurrency(25000, 'en')).toBe('EGP 250');
  });

  it('formats ar currency with a ج.م suffix and Arabic-Indic digits', () => {
    expect(formatCurrency(25000, 'ar')).toBe('٢٥٠ ج.م');
  });

  it('formats zero', () => {
    expect(formatCurrency(0, 'en')).toBe('EGP 0');
  });

  it('formats negative amounts (e.g. a refund)', () => {
    expect(formatCurrency(-500, 'en')).toBe('EGP -5');
  });

  it('handles the piastre rounding boundary without leaking cents into whole EGP', () => {
    // 199 piastres = 1.99 EGP, must not round up to "2"
    expect(formatCurrency(199, 'en')).toBe('EGP 1.99');
    // 100 piastres is a whole EGP amount, must not show trailing zeros
    expect(formatCurrency(100, 'en')).toBe('EGP 1');
  });
});

describe('toPiastres / toEGP', () => {
  it('round-trips whole EGP amounts', () => {
    expect(toPiastres(250)).toBe(25000);
    expect(toEGP(25000)).toBe(250);
  });

  it('rounds fractional EGP input to the nearest piastre', () => {
    expect(toPiastres(1.005)).toBe(101);
    expect(toPiastres(1.994)).toBe(199);
  });
});

describe('formatDate', () => {
  it('does not roll back a date-only ISO string in negative-UTC-offset zones', () => {
    const originalTZ = process.env.TZ;
    process.env.TZ = 'America/Los_Angeles';
    try {
      expect(formatDate('2026-07-09', 'en')).toBe('July 9, 2026');
    } finally {
      process.env.TZ = originalTZ;
    }
  });

  it('formats ar dates with Arabic-Indic digits', () => {
    const originalTZ = process.env.TZ;
    process.env.TZ = 'America/Los_Angeles';
    try {
      expect(formatDate('2026-07-09', 'ar')).toContain('٢٠٢٦');
    } finally {
      process.env.TZ = originalTZ;
    }
  });
});

describe('formatRelativeDays', () => {
  it('formats future days left in en', () => {
    const now = new Date();
    const future = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 22));
    expect(formatRelativeDays(future.toISOString(), 'en')).toBe('22 days left');
  });

  it('formats a single day left with correct singular', () => {
    const now = new Date();
    const future = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1));
    expect(formatRelativeDays(future.toISOString(), 'en')).toBe('1 day left');
  });

  it('formats past days in ar', () => {
    const now = new Date();
    const past = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - 3));
    expect(formatRelativeDays(past.toISOString(), 'ar')).toContain('منذ');
  });
});
