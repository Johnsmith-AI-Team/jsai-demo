"use client";
import { useEffect, useState } from "react";
import { useLocale } from "@ai-live/i18n/react";

// The locale prefix is a different Next layout. Carry the current page's fields
// across that one transition in memory, never into a persisted account record.
const handoff = new Map<string, unknown>();
export function keepFieldsForLocale(locale: string) {
  handoff.clear();
  window.dispatchEvent(new CustomEvent("demo-locale", { detail: locale }));
}
export function useLocaleState<T>(keyName: string, initial: T | (() => T)) {
  const locale = useLocale();
  const field =
    (typeof window === "undefined"
      ? ""
      : location.pathname.replace(/^.*?\/(?:zh-CN|en-US|ja-JP)\//, "") +
        location.search) +
    "/" +
    keyName;
  const state = useState<T>(() => {
    const key = locale + "/" + field;
    if (handoff.has(key)) return handoff.get(key) as T;
    return typeof initial === "function" ? (initial as () => T)() : initial;
  });
  const value = state[0];
  useEffect(() => {
    handoff.delete(locale + "/" + field);
    const remember = (event: Event) => {
      handoff.set((event as CustomEvent<string>).detail + "/" + field, value);
    };
    window.addEventListener("demo-locale", remember);
    return () => window.removeEventListener("demo-locale", remember);
  }, [field, locale, value]);
  return state;
}
