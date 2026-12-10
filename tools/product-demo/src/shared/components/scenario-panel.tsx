"use client";

import { DemoSelect } from "./demo-select";
import { Button } from "@ai-live/ui";
import { useLocale, useTranslations } from "@ai-live/i18n/react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import boards from "../data/auth-boards.json";
import { DesignLayer } from "./design-layer";
import { personas } from "../data/fixtures";
import type { DemoApp, DemoViewState } from "../data/demo-types";
import { useScenario } from "../scenario/scenario-context";
import { Badge } from "./ui";
import { useAccess, resetAccess } from "../scenario/admin-access-store";
import { startDemoSession } from "./frame-context";
import { useState } from "react";

const viewStates: DemoViewState[] = [
  "normal",
  "loading",
  "empty",
  "error",
  "forbidden",
];

export function ScenarioPanel({
  app,
  open,
  onClose,
}: {
  app: DemoApp;
  open: boolean;
  onClose: (after?: () => void) => void;
}) {
  const t = useTranslations();
  const access = useAccess(),
    [confirmReset, setConfirmReset] = useState(false);
  const locale = useLocale(),
    path = usePathname(),
    router = useRouter(),
    q = useSearchParams();
  const login = path.replace(/\/$/, "").endsWith("/web/login");
  const adminFrame = app === "admin" && /\/admin(?:\/login)?\/?$/.test(path);
  const designNode = login
    ? (boards.find((b) => b.id === q.get("board"))?.node ?? "2111:449")
    : adminFrame
      ? q.get("sample") === "1"
        ? "2985:353"
        : "3060:228"
      : /\/web\/live\/?$/.test(path)
        ? "2601:1558"
        : /\/web\/?$/.test(path)
          ? "2601:1304"
          : null;
  const cases = login
    ? [
        ["send-fail", "sendFail"],
        ["send-unknown", "unknown"],
        ["stopped", "stopped"],
        ["google-hidden", "google"],
        ["google-new", "googleNew"],
        ["google-linked", "googleLinked"],
        ["google-invalid", "googleInvalid"],
        ["google-down", "googleDown"],
        ["legal-fail", "readFail"],
        ["legal-updated", "updated"],
        ["open-fail", "openFail"],
        ["closed", "closed"],
        ["pick-space", "pickSpace"],
        ["no-space", "noSpace"],
      ]
    : [
        ["save-fail", "saveFail"],
        ["session", "session"],
        ["forbidden", "forbidden"],
        ...(app === "web"
          ? [
              ["switch-fail", "switchFailed"],
              ["list-fail", "listFail"],
              ["workspace-draft", "draftNote"],
              ["logout-draft", "discard"],
              ["logout-fail", "logoutFailed"],
              ["help-fail", "helpFail"],
              ["no-workspace", "noSpace"],
              ["local-only", "localOnly"],
              ["apply-fail", "applyFailed"],
            ]
          : [["diag-fail", "failed"]]),
      ];
  function configure(field: string, value: string) {
    const params = new URLSearchParams(q.toString());
    params.delete("board");
    params.delete("case");
    params.delete("panel");
    if (value) params.set(field, value);
    const lang =
      field !== "board" || !value
        ? locale
        : value.includes("HOME-EN")
          ? "en-US"
          : value.includes("FIG-JA-")
            ? "ja-JP"
            : "zh-CN";
    router.replace(`/${lang}${path.replace(/^\/[^/]+/, "")}?${params}`, {
      scroll: false,
    });
    onClose();
  }
  const {
    scenario,
    notify,
    scenarios,
    viewState,
    personaId,
    selectScenario,
    setViewState,
    setPersonaId,
    reset,
  } = useScenario();
  if (!open) return null;
  const voicePage =
    /\/(voices|avatars|publicAnchors|cloneReview|voice-review|publicVoices|voice-settings)\/?$/.test(path);
  const showScenario = !voicePage && (app !== "admin" || q.has("scenario"));
  const scenarioCopy = (item: typeof scenario, field: "title" | "summary") => {
    const key = "management." + item.id + "-" + field;
    return t.has(key) ? t(key) : item[field];
  };
  return (
    <DesignLayer
      title={t("demo.scenarioTitle")}
      kind="drawer"
      close={() => onClose()}
    >
      <div className="flex items-start justify-between gap-4">
        <div>
          {adminFrame ? (
            <strong>{t("design.frameReview")}</strong>
          ) : (
            <Badge
              tone={
                scenario.status === "approved"
                  ? "success"
                  : scenario.status === "explore"
                    ? "warning"
                    : "primary"
              }
            >
              {t(
                `demo.${scenario.status === "in_review" ? "inReview" : scenario.status}`,
              )}
            </Badge>
          )}
          <p className="mt-2 text-sm leading-6 text-muted-foreground">
            {t(
              adminFrame ? "design.frameAuthority" : "demo.scenarioDescription",
            )}
          </p>
        </div>
      </div>
      <div className="mt-6 space-y-6">
        {login && (
          <>
            <p className="text-xs leading-5 text-muted-foreground">
              {t("design.demoCredentials")}
            </p>
            <label className="review-select">
              {t("design.board")}
              <DemoSelect
                value={q.get("board") ?? ""}
                onChange={(e) => configure("board", e.target.value)}
              >
                <option value="">{t("design.free")}</option>
                {boards.map((b) => (
                  <option key={b.id} value={b.id}>
                    {locale === "zh-CN" ? b.title : b.id.replace("FIG-", "")}
                  </option>
                ))}
              </DemoSelect>
            </label>
          </>
        )}
        {app === "web" && /\/web\/(voices|avatars)/.test(path) && (
          <>
            <label className="review-select">
              {t("voice.org")} · {t("demo.persona")}
              <DemoSelect
                searchable
                value=""
                onChange={(e) => {
                  const [id, email] = e.target.value.split(":");
                  if (!id || !email) return;
                  // Switching the account remounts the preference scope and its dialog.
                  onClose(() => {
                    startDemoSession(email, null);
                    router.replace(
                      "/" +
                        locale +
                        (path.includes("/avatars")?"/web/avatars/":"/web/voices/")+"?source=member&workspace=" +
                        id,
                    );
                  });
                }}
              >
                <option value="">{t("voice.org")}</option>
                {access.customers
                  .filter((c) => !c.voided && !c.disabled)
                  .flatMap((c) =>
                    c.members
                      .filter((m) => !m.disabled)
                      .map((m) => (
                        <option
                          key={c.id + m.email}
                          value={c.id + ":" + m.email}
                        >
                          {c.name} · {c.id} · {m.name} ·{" "}
                          {t(
                            m.owner || (path.includes("/avatars") ? m.manageAnchors : m.manageVoices)
                              ? "voice.manage"
                              : "voice.readonly",
                          )}
                        </option>
                      )),
                  )}
              </DemoSelect>
            </label>
            <label className="review-select">
              {t("voice.simulation")}
              <DemoSelect
                value={q.get("case") ?? ""}
                onChange={(e) => configure("case", e.target.value)}
              >
                <option value="">{t("voice.none")}</option>
                <option value="voice-timeout">{t("voice.timeout")}</option>
                <option value="voice-preview-error">
                  {t("voice.synthesisError")}
                </option>
                <option value="voice-limit">{t("voice.limit")}</option>
              </DemoSelect>
            </label>
          </>
        )}
        {designNode && (
          <label className="review-select">
            {t("design.reviewCases")}
            <DemoSelect
              value={q.get("case") ?? ""}
              onChange={(e) => configure("case", e.target.value)}
            >
              <option value="">{t("design.free")}</option>
              {cases.map(([key, label]) => (
                <option key={key} value={key}>
                  {t(`design.${label}`)}
                </option>
              ))}
            </DemoSelect>
          </label>
        )}
        <label className="block space-y-2 text-sm font-medium">
          <span>{t("demo.selectScenario")}</span>
          <DemoSelect
            className="h-11 w-full rounded-md border border-input bg-surface px-3 text-sm"
            value={showScenario ? scenario.id : ""}
            onChange={(event) => selectScenario(event.target.value)}
          >
            {!showScenario && (
              <option value="">{t("design.chooseFlow")}</option>
            )}
            {scenarios.map((item) => (
              <option key={item.id} value={item.id}>
                {scenarioCopy(item, "title")}
              </option>
            ))}
          </DemoSelect>
        </label>
        <div>
          <h3 className="text-sm font-medium">{t("demo.persona")}</h3>
          <DemoSelect
            searchable
            aria-label={t("demo.persona")}
            className="mt-2 h-11 w-full rounded-md border border-input bg-surface px-3 text-sm"
            value={app === "web" ? (q.get("operator") ?? personaId) : personaId}
            onChange={(event) => {
              const key = event.target.value;
              if (app === "web" && access.people.some((x) => x.id === key)) {
                router.push("/" + locale + "/web/?operator=" + key);
                onClose();
                return;
              }
              if (app === "web" && (q.has("operator") || q.has("workspace"))) {
                router.push("/" + locale + "/web/");
                onClose();
              }
              setPersonaId(key);
            }}
          >
            {app === "web" &&
              access.people
                .filter((x) => x.status === "active")
                .map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} ·{" "}
                    {access.agencies.find((a) => a.id === p.org)?.name ??
                      t("resources.platform")}
                  </option>
                ))}
            {(app === "admin"
              ? access.people.map((p) => ({
                  id: p.id,
                  name: p.name,
                  organization:
                    access.agencies.find((a) => a.id === p.org)?.name ??
                    t("resources.platform"),
                }))
              : personas.filter((p) => p.app === app)
            ).map((persona) => (
              <option key={persona.id} value={persona.id}>
                {persona.name} · {persona.organization}
              </option>
            ))}
          </DemoSelect>
        </div>
        <div>
          <h3 className="text-sm font-medium">{t("demo.viewState")}</h3>
          <div className="mt-2 flex flex-wrap gap-2">
            {viewStates.map((state) => (
              <Button
                key={state}
                size="sm"
                variant={viewState === state ? "default" : "outline"}
                onClick={() => setViewState(state)}
              >
                {t(`demo.${state}`)}
              </Button>
            ))}
          </div>
        </div>
        {showScenario && !adminFrame && (
          <div className="rounded-lg border border-border bg-surface-subtle p-4">
            <h3 className="text-sm font-semibold">
              {scenarioCopy(scenario, "title")}
            </h3>
            <p className="mt-2 text-sm leading-6 text-muted-foreground">
              {scenarioCopy(scenario, "summary")}
            </p>
            <dl className="mt-4 space-y-2 text-xs">
              <div className="flex justify-between gap-4">
                <dt className="text-muted-foreground">Spec</dt>
                <dd>{scenario.specVersion}</dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-muted-foreground">
                  {t("demo.currentVersion")}
                </dt>
                <dd className="text-right">{scenario.designVersion}</dd>
              </div>
            </dl>
            <p className="mt-4 border-t border-border pt-3 text-xs leading-5 text-muted-foreground">
              {app === "admin" ? t("demo.mockNotice") : scenario.mockNote}
            </p>
          </div>
        )}
        {confirmReset ? (
          <div>
            <strong>{t("management.resetTitle")}</strong>
            <p>{t("management.resetInfo")}</p>
            <div className="mg-footer">
              <Button variant="outline" onClick={() => setConfirmReset(false)}>
                {t("actions.cancel")}
              </Button>
              <Button
                onClick={async () => {
                  const result = await resetAccess();
                  if (!result.ok) {
                    notify(t("management.saveFailed"));
                    return;
                  }
                  setConfirmReset(false);
                  reset();
                  onClose();
                  router.replace("/" + locale + "/" + app + "/");
                }}
              >
                {t("demo.reset")}
              </Button>
            </div>
          </div>
        ) : (
          <Button
            className="w-full"
            variant="outline"
            onClick={() => setConfirmReset(true)}
          >
            {t("demo.reset")}
          </Button>
        )}
      </div>
    </DesignLayer>
  );
}
