"use client";
import { LOCALE_DEFINITIONS } from "@ai-live/i18n";
import { useLocale, useTranslations } from "@ai-live/i18n/react";
import { Monitor, Moon, Sun } from "lucide-react";
import { usePathname, useRouter } from "next/navigation";
import { useDemoPreferences } from "../../components/providers";

export function useChangeLocale() {
  const path = usePathname(),
    router = useRouter();
  return (next: string) =>
    router.push(
      `/${next}${path.replace(/^\/[^/]+/, "")}${window.location.search}`,
      { scroll: false },
    );
}
export function LanguageTheme({
  beforeLanguageChange,
  languageBusy = false,
}: {
  beforeLanguageChange?: (locale: string) => void;
  languageBusy?: boolean;
} = {}) {
  const t = useTranslations(),
    locale = useLocale(),
    change = useChangeLocale();
  const { prefs, savePrefs } = useDemoPreferences();
  return (
    <div className="auth-utilities">
      <div
        className="pref-segments locale-segments"
        role="group"
        aria-label={t("language.switch")}
      >
        {LOCALE_DEFINITIONS.map(({ code, nativeName }) => (
          <button
            key={code}
            type="button"
            lang={code}
            aria-label={nativeName}
            title={nativeName}
            aria-pressed={locale === code}
            disabled={languageBusy}
            onClick={() => {
              if (code !== locale) {
                beforeLanguageChange?.(code);
                change(code);
              }
            }}
          >
            {t(
              code === "zh-CN"
                ? "design.shortZh"
                : code === "en-US"
                  ? "design.shortEn"
                  : "design.shortJa",
            )}
          </button>
        ))}
      </div>
      <div
        className="pref-segments appearance-segments"
        role="group"
        aria-label={t("design.appearance")}
      >
        {(
          [
            ["light", Sun],
            ["dark", Moon],
            ["system", Monitor],
          ] as const
        ).map(([key, Icon]) => (
          <button
            key={key}
            type="button"
            aria-label={t(`design.${key}`)}
            title={t(`design.${key}`)}
            aria-pressed={prefs.theme === key}
            onClick={() => savePrefs({ ...prefs, theme: key })}
          >
            <Icon size={16} aria-hidden="true" />
          </button>
        ))}
      </div>
    </div>
  );
}
