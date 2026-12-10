import { DEFAULT_LOCALE, DEFAULT_MESSAGE_LOCALE, getMessageFallbackLocales, type Locale } from './locales';

export type MessageNamespace = (typeof MESSAGE_NAMESPACES)[number];

export const MESSAGE_NAMESPACES = ['common', 'overview', 'runtime', 'admin', 'workbench', 'workbench-help', 'organization'] as const;
export type Messages = { [key: string]: string | string[] | Messages };

function isObject(value: unknown): value is Messages {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function mergeMessages(base: Messages, override: Messages): Messages {
  const result: Messages = { ...base };
  for (const [key, value] of Object.entries(override)) {
    const current = result[key];
    result[key] = isObject(current) && isObject(value) ? mergeMessages(current, value) : value;
  }
  return result;
}

export async function loadMessages(locale: Locale = DEFAULT_LOCALE, namespaces: readonly MessageNamespace[] = ['common']): Promise<Messages> {
  let messages: Messages = {};
  const fallbackChain = getMessageFallbackLocales(locale).reverse();
  for (const currentLocale of fallbackChain) {
    const modules = await Promise.all(namespaces.map((namespace) => import(`../locales/${currentLocale}/${namespace}.json`)));
    for (const module of modules) messages = mergeMessages(messages, module);
  }
  if (Object.keys(messages).length === 0) throw new Error(`No messages found for ${locale}; required fallback: ${DEFAULT_MESSAGE_LOCALE}`);
  return messages;
}
