"use client";

import {
  createContext,
  useContext,
  useEffect,
  useLayoutEffect,
  useSyncExternalStore,
  useState,
  type ReactNode,
} from "react";
import { useLocale } from "@ai-live/i18n/react";
import { DEFAULT_LOCALE, isLocale } from "@ai-live/i18n";
import { useSelectedLayoutSegment } from "next/navigation";
import {
  stored,
  store,
  zones,
  type Prefs,
} from "../shared/components/frame-context";
import type { DemoApp } from "../shared/data/demo-types";
import { initialAdminPersonas } from "../shared/scenario/scenario-context";

function Appearance({
  theme = "system",
  children,
}: {
  theme?: string;
  children: ReactNode;
}) {
  // The prepaint script supplies the initial class. Subsequent layout changes
  // must also work without inserting script elements during client navigation.
  useLayoutEffect(() => {
    const media = window.matchMedia("(prefers-color-scheme: dark)");
    const apply = () => {
      const root = document.documentElement;
      const color =
        theme === "system" ? (media.matches ? "dark" : "light") : theme;
      root.classList.toggle("light", color === "light");
      root.classList.toggle("dark", color === "dark");
      root.style.colorScheme = color;
    };
    apply();
    if (theme !== "system") return;
    media.addEventListener("change", apply);
    return () => media.removeEventListener("change", apply);
  }, [theme]);
  return children;
}

const subscribeToPaint = () => () => {};

export function preferenceScope(
  app: DemoApp,
  path: string,
  board: string | null,
  actor: string,
) {
  if (app === "web" && path.replace(/\/$/, "").endsWith("/web/login")) {
    return board
      ? {
          preferenceKey: null,
          initialTheme: board.endsWith("DARK") ? "dark" : "light",
        }
      : { preferenceKey: "demo.web.login.preferences", initialTheme: "system" };
  }
  return {
    preferenceKey: `demo.${app}.preferences.${actor}`,
    initialTheme: "system",
  };
}

// 在静态 HTML 内执行。只读取和工作台相同的偏好，不等交互脚本下载，也不写入存储。
function paintBeforeLoad(
  app: DemoApp,
  admin: ReturnType<typeof initialAdminPersonas> | null,
  getScope: typeof preferenceScope,
) {
  const query = new URLSearchParams(location.search);
  const scenario = query.get("scenario") ?? "";
  let actor = admin
    ? (query.get("as") ??
      (Object.hasOwn(admin.byScenario, scenario)
        ? admin.byScenario[scenario]!
        : admin.defaultId))
    : "mei@example.com";
  if (!admin) {
    // 这段函数独立运行在静态 HTML 中，不能引用应用脚本里的会话对象。
    try {
      actor = sessionStorage.getItem("demo.web.account") || actor;
    } catch {
      /* 仍可用默认账号的外观。 */
    }
  }
  const { preferenceKey, initialTheme } = getScope(
    app,
    location.pathname,
    query.get("board"),
    actor,
  );
  let theme = initialTheme;
  try {
    if (preferenceKey)
      theme =
        JSON.parse(localStorage.getItem(preferenceKey) ?? "null")?.theme ??
        initialTheme;
  } catch {
    // 浏览器未开放存储或记录损坏时沿用默认外观。
  }
  const color =
    theme === "dark" || theme === "light"
      ? theme
      : window.matchMedia?.("(prefers-color-scheme: dark)").matches
        ? "dark"
        : "light";
  document.documentElement.classList.remove("light", "dark");
  document.documentElement.classList.add(color);
  document.documentElement.style.colorScheme = color;
}

export function Providers({ children }: { children: ReactNode }) {
  const segment = useSelectedLayoutSegment();
  const firstPaint = useSyncExternalStore(
    subscribeToPaint,
    () => false,
    () => true,
  );

  if (segment !== "web" && segment !== "admin")
    return <Appearance>{children}</Appearance>;
  const personas = segment === "admin" ? initialAdminPersonas() : null;
  const data = JSON.stringify(personas).replace(/</g, "\\u003c");
  const script = `(${paintBeforeLoad})(${JSON.stringify(segment)},${data},${preferenceScope})`;
  return (
    <>
      {firstPaint && (
        <script
          suppressHydrationWarning
          dangerouslySetInnerHTML={{ __html: script }}
        />
      )}
      {children}
    </>
  );
}

const PreferencesContext = createContext<{
  prefs: Prefs;
  savePrefs: (next: Prefs, persist?: boolean) => boolean;
} | null>(null);

export function useDemoPreferences() {
  const value = useContext(PreferencesContext);
  if (!value) throw new Error("Missing demo preferences");
  return value;
}

export function adminEntryLocale(actor: string, entry: string) {
  const { preferenceKey } = preferenceScope("admin", "", null, actor);
  try {
    const saved = JSON.parse(stored(preferenceKey!) ?? "null")?.lang;
    if (typeof saved === "string" && isLocale(saved)) return saved;
  } catch {
    /* 只忽略当前账号的无效记录。 */
  }
  return isLocale(entry) ? entry : DEFAULT_LOCALE;
}

function readPrefs(key: string | null, defaults: Prefs): Prefs {
  try {
    const saved: Partial<Prefs> | null = key
      ? JSON.parse(stored(key) ?? "null")
      : null;
    return {
      lang: defaults.lang,
      theme:
        saved?.theme && ["light", "dark", "system"].includes(saved.theme)
          ? saved.theme
          : defaults.theme,
      zone:
        saved?.zone && zones.includes(saved.zone) ? saved.zone : defaults.zone,
    };
  } catch {
    return defaults;
  }
}

export function PreferenceScope({
  preferenceKey,
  initialTheme,
  defaultZone,
  children,
}: {
  preferenceKey: string | null;
  initialTheme: string;
  defaultZone: string;
  children: ReactNode;
}) {
  const locale = useLocale();
  const [prefs, setPrefs] = useState(() =>
    readPrefs(preferenceKey, {
      lang: locale,
      theme: initialTheme,
      zone: defaultZone,
    }),
  );
  useEffect(() => {
    if (!preferenceKey) return;
    function sync(event: StorageEvent) {
      if (
        event.storageArea === localStorage &&
        (event.key === preferenceKey || event.key === null)
      ) {
        // 另一标签页已保存，只更新本页显示，不再写回。
        setPrefs(
          readPrefs(preferenceKey, {
            lang: locale,
            theme: initialTheme,
            zone: defaultZone,
          }),
        );
      }
    }
    window.addEventListener("storage", sync);
    return () => window.removeEventListener("storage", sync);
  }, [preferenceKey, locale, initialTheme, defaultZone]);
  function savePrefs(next: Prefs, persist = true) {
    setPrefs(next);
    return (
      preferenceKey === null ||
      (persist && store(preferenceKey, JSON.stringify(next)))
    );
  }
  return (
    <PreferencesContext.Provider value={{ prefs, savePrefs }}>
      <Appearance theme={prefs.theme}>{children}</Appearance>
    </PreferencesContext.Provider>
  );
}
