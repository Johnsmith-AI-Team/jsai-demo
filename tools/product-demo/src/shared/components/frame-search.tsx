"use client";
import { useId, useRef, useState } from "react";

import { useTranslations } from "@ai-live/i18n/react";
import { Button, Input } from "@ai-live/ui";
import {
  BarChart3,
  CornerDownLeft,
  Folder,
  LayoutDashboard,
  Radio,
  Search,
  Settings,
  Users,
  Video,
  X,
  type LucideIcon,
} from "lucide-react";
import { accounts } from "../../modules/admin/design-data";
import { adminRoutes, pathFor } from "../../modules/admin/navigation";

import { samplePages, useFrame, webNavigation } from "./frame-context";
import { DesignLayer } from "./design-layer";
import { useAccess } from "../scenario/admin-access-store";
import {
  activePerson,
  can,
  platform,
  visibleCustomers,
} from "../scenario/admin-access-model";
import { useScenario } from "../scenario/scenario-context";

const shortcuts = [
  "overview",
  "content",
  "schedule",
  "helpMenu",
  "settings",
] as const;
const icons: Record<string, LucideIcon> = {
  overview: LayoutDashboard,
  adminHome: LayoutDashboard,
  live: BarChart3,
  content: Folder,
  helpMenu: Settings,
  customerList: Users,
  sessions: Video,
};
const adminGroups: Record<string, string[]> = {
  "voice-review": ["business", "digitalAssets"],
  customerList: ["business", "customerGroup"],
  sessions: ["business", "liveGroup"],
  reports: ["analytics", "analysisGroup"],
  turnover: ["analytics", "analysisGroup"],
  regions: ["analytics", "analysisGroup"],
  diagnostics: ["tools"],
  adminLogin: ["tools"],
};

export function FrameSearch({ close }: { close: () => void }) {
  const f = useFrame(),
    t = useTranslations("design"),
    admin = f.app === "admin";
  const data = useAccess(),
    { personaId } = useScenario();
  const actor = activePerson(data, personaId),
    internal = actor?.org === platform;
  const customerDemo = admin && !f.sample && can(data, personaId, "customers");
  const [query, setQuery] = useState(""),
    [active, setActive] = useState(-1);
  const inputRow = useRef<HTMLDivElement>(null),
    list = useId();
  const term = query.trim().toLocaleLowerCase();
  const routes: readonly string[] = admin
    ? f.sample
      ? samplePages
      : adminRoutes(data, personaId)
    : f.managed
      ? ["overview", "voices", "organization", "word-rules", "settings"]
      : term
        ? [
            ...new Set([
              ...shortcuts,
              ...webNavigation.main,
              ...webNavigation.resources,
              "avatars",
              "voices",
              "word-rules",
            ]),
          ]
        : shortcuts;
  const entries = routes.map((id) => ({
    id,
    label:
      f.managed && id === "overview"
        ? t("workspaceTitle")
        : t(
            id === "live"
              ? "studio"
              : id === "staff" && !internal
                ? "team"
                : id === "agencies" && !internal
                  ? "myAccess"
                  : id,
          ),
    alias: t(id),
    icon: icons[id] ?? Search,
    group: admin
      ? ["ops", ...(f.sample ? (adminGroups[id] ?? []) : pathFor(id))]
          .map((k) => t(k))
          .join(" / ")
      : t(
          id === "overview"
            ? "workspaceGroup"
            : ["avatars", "voices"].includes(id)
              ? "digitalAssets"
              : ["helpMenu", "settings"].includes(id)
                ? "settingsGroup"
                : "mainGroup",
        ),
    run: () => f.go(id === "adminHome" ? "overviewAdmin" : id),
  }));
  if (term && customerDemo)
    for (const c of visibleCustomers(data, personaId))
      entries.push({
        id: c.id,
        label: c.name,
        alias: c.id,
        icon: Users,
        group: t("customerList") + " · " + c.id,
        run: () => f.go("customers", { customer: c.id }),
      });
  if (term && admin && f.sample)
    for (const c of accounts) {
      entries.push(
        {
          id: c.id,
          label: c.name,
          alias: "",
          icon: Users,
          group: `${t("customerList")} / ${t(c.market)} · ${t(c.industry)}`,
          run: () => f.open(c.id),
        },
        {
          id: c.session,
          label: t(c.session),
          alias: c.name,
          icon: Radio,
          group: `${t("sessions")} / ${c.channel} · ${t(c.market)}`,
          run: () => f.open(c.session),
        },
      );
    }
  const results = term
    ? entries.filter((e) =>
        `${e.label} ${e.group} ${e.alias}`.toLocaleLowerCase().includes(term),
      )
    : entries;
  const selected = results[active];
  function update(text: string) {
    setQuery(text);
    setActive(text.trim() ? 0 : -1);
    document.getElementById(list)?.scrollTo({ top: 0 });
  }
  const clear = () => {
    update("");
    inputRow.current?.querySelector("input")?.focus();
  };
  const caption = t(
    term ? (admin ? "results" : "matchedPages") : admin ? "pageNav" : "quick",
  );
  return (
    <DesignLayer
      kind="search"
      name="globalSearch"
      title={t("globalSearch")}
      customHeading
      close={close}
    >
      <div
        className="palette"
        data-state={!term ? "quick" : results.length ? "matches" : "empty"}
      >
        <div className="palette-input" ref={inputRow}>
          <Search size={19} aria-hidden="true" />
          <Input
            data-initial-focus
            role="combobox"
            aria-autocomplete="list"
            aria-expanded="true"
            aria-controls={list}
            aria-activedescendant={
              selected ? `${list}-${selected.id}` : undefined
            }
            aria-label={t("globalSearch")}
            placeholder={t(
              admin
                ? f.sample
                  ? "adminQuery"
                  : customerDemo
                    ? "customerQuery"
                    : "adminPageQuery"
                : "query",
            )}
            value={query}
            onChange={(e) => update(e.target.value)}
            onKeyDown={(e) => {
              if (e.nativeEvent.isComposing || e.nativeEvent.keyCode === 229)
                return;
              if (!results.length) return;
              if (e.key === "Enter") {
                e.preventDefault();
                (selected ?? results[0])?.run();
              }
              if (e.key === "ArrowDown" || e.key === "ArrowUp") {
                e.preventDefault();
                const next = Math.min(
                  results.length - 1,
                  Math.max(0, active + (e.key === "ArrowDown" ? 1 : -1)),
                );
                setActive(next);
                document
                  .getElementById(`${list}-${results[next]?.id}`)
                  ?.scrollIntoView({ block: "nearest" });
              }
            }}
          />
          <button
            type="button"
            className="palette-close"
            title={t("closeSearch")}
            aria-label={t("closeSearch")}
            onClick={close}
          >
            <X size={17} />
          </button>
        </div>
        {(admin || results.length > 0) && (
          <div className="palette-caption" aria-hidden="true">
            <span>{caption}</span>
            {admin && <span>{t("resultCount", { n: results.length })}</span>}
          </div>
        )}
        <span className="sr-only" role="status">
          {t("resultCount", { n: results.length })}
        </span>
        <div
          id={list}
          role="listbox"
          aria-label={caption}
          className="search-results scroll-area"
        >
          {results.map((e, i) => (
            <button
              type="button"
              className="palette-option"
              key={e.id}
              id={`${list}-${e.id}`}
              role="option"
              aria-selected={i === active}
              tabIndex={-1}
              onMouseDown={(event) => event.preventDefault()}
              onMouseMove={() => setActive(i)}
              onClick={e.run}
            >
              <span className="palette-icon" aria-hidden="true">
                <e.icon size={17} />
              </span>
              <span className="palette-label">{e.label}</span>
              <small className="palette-group">{e.group}</small>
              {admin && (
                <CornerDownLeft
                  className="palette-enter"
                  size={15}
                  aria-hidden="true"
                />
              )}
            </button>
          ))}
        </div>
        {!results.length && (
          <div className="palette-empty">
            {admin && <Search size={22} aria-hidden="true" />}
            <b>{t(admin ? "noResults" : "noPageMatch")}</b>
            <p className="palette-tip">
              {t(admin ? "searchHint" : "clearOrChange")}
            </p>
            <Button variant="outline" onClick={clear}>
              {t("clearSearch")}
            </Button>
          </div>
        )}
      </div>
    </DesignLayer>
  );
}
