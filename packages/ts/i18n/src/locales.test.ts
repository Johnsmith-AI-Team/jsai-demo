import { describe, expect, it } from 'vitest';
import { getLocaleDirection, getMessageFallbackLocales, LOCALE_DEFINITIONS, SUPPORTED_LOCALES } from './locales';

describe('locale registry', () => {
  it('contains unique locale codes and Japanese in the first release', () => {
    expect(new Set(LOCALE_DEFINITIONS.map(({ code }) => code)).size).toBe(LOCALE_DEFINITIONS.length);
    expect(SUPPORTED_LOCALES).toContain('ja-JP');
    expect(getLocaleDirection('ja-JP')).toBe('ltr');
  });

  it('provides a finite fallback chain for incremental translations', () => {
    expect(getMessageFallbackLocales('ja-JP')).toEqual(['ja-JP', 'en-US']);
    expect(getMessageFallbackLocales('zh-CN')).toEqual(['zh-CN', 'en-US']);
  });
});
