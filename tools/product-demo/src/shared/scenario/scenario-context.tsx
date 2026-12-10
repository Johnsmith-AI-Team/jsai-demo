"use client";

import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useRef,
  useEffect,
  useState,
  type ReactNode,
} from "react";
import { useLocale, useTranslations } from "@ai-live/i18n/react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import rawScenarios from "../data/scenarios.json";
import { useAccess } from "./admin-access-store";
import type { DemoApp, DemoScenario, DemoViewState } from "../data/demo-types";

const scenarios = rawScenarios as DemoScenario[];

type ScenarioContextValue = {
  scenario: DemoScenario;
  scenarios: DemoScenario[];
  viewState: DemoViewState;
  personaId: string;
  resetKey: number;
  toast: string | null;
  selectScenario: (id: string) => void;
  setViewState: (state: DemoViewState) => void;
  setPersonaId: (id: string) => void;
  reset: () => void;
  notify: (message: string) => void;
};

const ScenarioContext = createContext<ScenarioContextValue | null>(null);

function defaultScenario(app: DemoApp, pathname: string) {
  const normalized = pathname.replace(/\/+$/, "") || "/";
  return (
    scenarios.find(
      (item) => item.app === app && normalized.endsWith(item.route),
    ) ??
    (app === "web"
      ? scenarios.find((item) => item.id === "WEB-WORKBENCH-01")
      : scenarios.find((item) => item.id === "ADMIN-STAFF-01")) ??
    scenarios.find((item) => item.app === app)!
  );
}

export function initialAdminPersonas() {
  return {
    defaultId: "platform-admin",
    byScenario: Object.fromEntries(
      scenarios
        .filter((s) => s.app === "admin")
        .map((s) => [s.id, s.personaId]),
    ) as Record<string, string>,
  };
}

export function ScenarioProvider({
  app,
  children,
}: {
  app: DemoApp;
  children: ReactNode;
}) {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const router = useRouter();
  const locale = useLocale();
  const t = useTranslations();
  const requestedId = searchParams.get("scenario");
  const access = useAccess();
  const requestedPerson = app === "admin" ? searchParams.get("as") : null;
  const normalizedPathname = pathname.replace(/\/+$/, "") || "/";
  const routeScenario =
    scenarios.find((item) => item.id === requestedId && item.app === app) ??
    defaultScenario(app, normalizedPathname);
  const [viewOverride, setViewOverride] = useState<{
    key: string;
    value: DemoViewState;
  } | null>(null);
  const [personaOverride, setPersonaOverride] = useState<{
    key: string;
    value: string;
  } | null>(null);
  const [resetKey, setResetKey] = useState(0);
  const [toast, setToast] = useState<string | null>(null);
  const scenarioKey = `${normalizedPathname}:${routeScenario.id}`;
  const viewState =
    viewOverride?.key === scenarioKey
      ? viewOverride.value
      : searchParams.get("case") === "loading-preview"
        ? "loading"
        : routeScenario.viewState;
  const personaId =
    personaOverride?.key === scenarioKey
      ? personaOverride.value
      : requestedPerson !== null
        ? access.people.some((p) => p.id === requestedPerson)
          ? requestedPerson
          : "unknown"
        : app === "admin" && !requestedId
          ? "platform-admin"
          : routeScenario.personaId;

  const toastTimer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(toastTimer.current), []);
  const notify = useCallback((message: string) => {
    setToast(message);
    window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(null), 2800);
  }, []);

  const selectScenario = useCallback(
    (id: string) => {
      const next = scenarios.find((item) => item.id === id && item.app === app);
      if (!next) return;
      setViewOverride(null);
      setPersonaOverride(null);
      setResetKey((key) => key + 1);
      if (normalizedPathname.endsWith(next.route))
        router.replace(`${normalizedPathname}/?scenario=${next.id}`, {
          scroll: false,
        });
      else router.push(`/${locale}${next.route}/?scenario=${next.id}`);
    },
    [app, locale, normalizedPathname, router],
  );

  const reset = useCallback(() => {
    setViewOverride(null);
    setPersonaOverride(null);
    setResetKey((key) => key + 1);
    notify(t("states.success"));
  }, [notify, t]);

  const setViewState = useCallback(
    (value: DemoViewState) => setViewOverride({ key: scenarioKey, value }),
    [scenarioKey],
  );
  const setPersonaId = useCallback(
    (value: string) => {
      if (app !== "admin") {
        setPersonaOverride({ key: scenarioKey, value });
        return;
      }
      if (!access.people.some((p) => p.id === value)) return;
      const params = new URLSearchParams(searchParams.toString());
      params.set("as", value);
      params.delete("customer");
      params.delete("org");
      if (params.has("sample")) {
        params.delete("sample");
        params.delete("panel");
        params.delete("view");
      }
      setViewOverride({ key: scenarioKey, value: "normal" });
      router.replace(`${normalizedPathname}/?${params}`, { scroll: false });
    },
    [scenarioKey, app, access, searchParams, normalizedPathname, router],
  );
  const value = useMemo(
    () => ({
      scenario: routeScenario,
      scenarios: scenarios.filter((item) => item.app === app),
      viewState,
      personaId,
      resetKey,
      toast,
      selectScenario,
      setViewState,
      setPersonaId,
      reset,
      notify,
    }),
    [
      app,
      notify,
      personaId,
      reset,
      resetKey,
      routeScenario,
      selectScenario,
      setPersonaId,
      setViewState,
      toast,
      viewState,
    ],
  );

  return (
    <ScenarioContext.Provider value={value}>
      {children}
    </ScenarioContext.Provider>
  );
}

export function useScenario() {
  const value = useContext(ScenarioContext);
  if (!value)
    throw new Error("useScenario must be used inside ScenarioProvider");
  return value;
}
