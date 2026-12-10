export const DEFAULT_LOCALE = 'zh-CN';
export const DEFAULT_MESSAGE_LOCALE = 'en-US';

export type Locale = 'zh-CN' | 'en-US' | 'ja-JP';
export type LocaleDirection = 'ltr' | 'rtl';
export type LocaleDefinition = {
  code: Locale;
  nativeName: string;
  direction: LocaleDirection;
  fallbackLocale?: Locale;
};

export const LOCALE_DEFINITIONS: readonly LocaleDefinition[] = [
  { code: 'zh-CN', nativeName: '中文', direction: 'ltr', fallbackLocale: 'en-US' },
  { code: 'en-US', nativeName: 'English', direction: 'ltr' },
  { code: 'ja-JP', nativeName: '日本語', direction: 'ltr', fallbackLocale: 'en-US' },
] as const;

export const SUPPORTED_LOCALES = ['zh-CN', 'en-US', 'ja-JP'] as const;

export function isLocale(value: string): value is Locale {
  return (SUPPORTED_LOCALES as readonly string[]).includes(value);
}

export function getLocaleDefinition(value: string): LocaleDefinition {
  return LOCALE_DEFINITIONS.find(({ code }) => code === value) ?? LOCALE_DEFINITIONS[0]!;
}

export function getLocaleDirection(value: string): LocaleDirection {
  return getLocaleDefinition(value).direction;
}

export function getMessageFallbackLocales(value: Locale): Locale[] {
  const chain: Locale[] = [value];
  let fallback = getLocaleDefinition(value).fallbackLocale;
  while (fallback && !chain.includes(fallback)) {
    chain.push(fallback);
    fallback = getLocaleDefinition(fallback).fallbackLocale;
  }
  if (!chain.includes(DEFAULT_MESSAGE_LOCALE)) chain.push(DEFAULT_MESSAGE_LOCALE);
  return chain;
}
