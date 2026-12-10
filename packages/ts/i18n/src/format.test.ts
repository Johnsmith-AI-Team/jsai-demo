import { describe, expect, it } from 'vitest';
import { formatCurrency, formatDateTime, formatNumber } from './format';

describe('Intl helpers', () => {
  it('uses an explicit timezone for dates', () => {
    const result = formatDateTime('2026-01-01T00:00:00.000Z', 'en-US', { timeZone: 'Asia/Shanghai', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false });
    expect(result).toContain('2026');
    expect(result).toContain('08:00');
  });

  it('formats dates in Japanese', () => {
    expect(formatDateTime('2026-01-01T00:00:00.000Z', 'ja-JP', { dateStyle: 'full', timeZone: 'UTC' })).toContain('2026年1月1日');
  });

  it('formats numbers and currency by locale', () => {
    expect(formatNumber(12345.6, 'en-US')).toBe('12,345.6');
    expect(formatCurrency(12.5, 'USD', 'en-US')).toBe('$12.50');
  });
});
