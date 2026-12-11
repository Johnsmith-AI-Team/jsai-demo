"use client";
import { DemoSelect } from "../../shared/components/demo-select";
import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { useLocale, useTranslations } from "@ai-live/i18n/react";
import { ChevronDown, Ellipsis, SlidersHorizontal, X } from "lucide-react";
import { useScenario } from "../../shared/scenario/scenario-context";
import { useAccess } from "../../shared/scenario/admin-access-store";
import {
  channelLabel,
  enabledChannelIds,
  scopeIds,
  systemCountries,
} from "../../shared/scenario/admin-access-model";
import { localized } from "../voices/types";
import { DataTable } from "../admin/management-ui";
import { permitted, type Command, type Outcome } from "./actions";
import { commitSafety } from "./store";
export function useSafetyClock(interval: number) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), interval);
    return () => clearInterval(id);
  }, [interval]);
  return now;
}
export function useSafety() {
  const data = useAccess(),
    { personaId: id, notify } = useScenario(),
    locale = useLocale(),
    t = useTranslations("safety");
  const names = new Intl.DisplayNames(locale, { type: "region" });
  const countryName = (code: string) => names.of(code) + " · " + code;
  const langName = (code: string) => {
    const l = data.voices.languages.find((v) => v.code === code);
    return l
      ? localized(l.name, locale) +
          (l.enabled ? "" : " · " + t("disabledLanguage"))
      : code;
  };
  const actorName = (actor: string) =>
    data.people.find((p) => p.id === actor)?.name ??
    (actor === "system" ? t("system") : actor);
  const errorText = (o: Outcome) =>
    o.error ? t(o.error) + (o.detail ? " · " + o.detail : "") : "";
  async function run(command: Command, who = id) {
    const result = await commitSafety(who, command);
    if (!result.error)
      notify(
        result.count !== undefined
          ? t("summary", {
              count: result.count,
              skip: result.skipped ?? 0,
              bad: result.failed ?? 0,
            })
          : t("saved"),
      );
    return result;
  }
  const ids = scopeIds(data, id);
  const channels = enabledChannelIds(data);
  const channelName = (code: string) => channelLabel(data, code);
  const countries = systemCountries(data);
  const manage = permitted(data, id, "safety.rules_manage");
  return {
    data,
    id,
    t,
    locale,
    notify,
    run,
    errorText,
    countryName,
    langName,
    actorName,
    channels,
    channelName,
    countries,
    customers: data.customers.filter((c) => ids.includes(c.id)),
    languages: data.voices.languages
      .filter((l) => l.enabled)
      .map((l) => l.code),
    manage,
    canExportRules: manage,
    canExportBans:
      permitted(data, id, "safety.ban_manage") ||
      permitted(data, id, "safety.global_ban"),
  };
}
export type SafetyUI = ReturnType<typeof useSafety>;
export function Select({
  searchable,
  label,
  value,
  set,
  items,
  name,
  empty,
  disabled,
}: {
  searchable?: boolean;
  label: string;
  value: string;
  set: (v: string) => void;
  items: readonly string[];
  name?: (v: string) => string;
  empty?: string;
  disabled?: boolean;
}) {
  return (
    <label className="sf-field">
      <span>{label}</span>
      <DemoSelect
        searchable={searchable}
        aria-label={label}
        value={value}
        onChange={(e) => set(e.target.value)}
        disabled={disabled}
      >
        {empty !== undefined && <option value="">{empty}</option>}
        {items.map((v) => (
          <option key={v} value={v}>
            {name ? name(v) : v}
          </option>
        ))}
      </DemoSelect>
    </label>
  );
}
export function LinkButton({
  children,
  onClick,
  disabled,
}: {
  children: ReactNode;
  onClick: () => void;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      className="mg-link"
      disabled={disabled}
      onClick={onClick}
    >
      {children}
    </button>
  );
}
export function SecondaryActions({ children }: { children: ReactNode }) {
  const t = useTranslations("safety");
  const [open, show] = useState(false);
  const wrapper = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const id = useId();
  useEffect(() => {
    if (!open) return;
    const outside = (e: PointerEvent) => {
      if (e.target instanceof Node && !wrapper.current?.contains(e.target))
        show(false);
    };
    document.addEventListener("pointerdown", outside);
    return () => document.removeEventListener("pointerdown", outside);
  }, [open]);
  return (
    <div
      className="sf-secondary"
      ref={wrapper}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) show(false);
      }}
      onKeyDown={(e) => {
        if (e.key === "Escape" && open) {
          e.stopPropagation();
          show(false);
          trigger.current?.focus();
        }
      }}
    >
      <button
        ref={trigger}
        className="sf-more"
        type="button"
        aria-label={t("moreActions")}
        title={t("moreActions")}
        aria-expanded={open}
        aria-controls={id}
        onClick={() => show(!open)}
      >
        <Ellipsis size={18} aria-hidden="true" />
      </button>
      <div
        className="sf-secondary-list"
        data-open={open}
        id={id}
        onClickCapture={() => {
          if (open) {
            show(false);
            trigger.current?.focus();
          }
        }}
      >
        {children}
      </div>
    </div>
  );
}
export function FilterBar({
  search,
  active,
  remove,
  tools,
  reset,
  hasQuery,
  children,
}: {
  search: ReactNode;
  active: { key: string; label: string }[];
  remove: (key: string) => void;
  tools?: ReactNode;
  reset: () => void;
  hasQuery: boolean;
  children: ReactNode;
}) {
  const t = useTranslations("safety");
  const [open, setOpen] = useState(false);
  const id = useId();
  return (
    <div className="sf-filterbar">
      <div className="sf-filter-top">
        {search}
        <button
          type="button"
          className="sf-filter-toggle"
          aria-expanded={open}
          aria-controls={id}
          onClick={() => setOpen(!open)}
        >
          <SlidersHorizontal size={15} aria-hidden="true" />
          {t("filters")}
          {!!active.length && <b>{active.length}</b>}
          <ChevronDown size={14} aria-hidden="true" />
        </button>
        {(active.length > 0 || hasQuery) && (
          <LinkButton onClick={reset}>{t("reset")}</LinkButton>
        )}
        {tools && <div className="sf-library-tools">{tools}</div>}
      </div>
      <div className="sf-facets" id={id} hidden={!open}>
        {children}
      </div>
      {!!active.length && (
        <div className="sf-filter-summary">
          {active.map(({ key, label }) => (
            <button
              key={key}
              type="button"
              aria-label={t("removeFilter", { label })}
              onClick={() => remove(key)}
            >
              {label}
              <X size={12} aria-hidden="true" />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
export function Listing({
  label,
  criteria,
  columns,
  rows,
  selected,
  select,
  batch,
}: {
  label: string;
  criteria: string;
  columns: string[];
  rows: { id: string; cells: () => ReactNode[] }[];
  selected: string[];
  select?: (ids: string[]) => void;
  batch?: ReactNode;
}) {
  const t = useTranslations("safety"),
    [size, setSize] = useState(20),
    [position, setPosition] = useState({ criteria, requested: 1 });
  const page = (requested: number) => setPosition({ criteria, requested });
  const pages = Math.max(1, Math.ceil(rows.length / size)),
    current =
      position.criteria === criteria ? Math.min(position.requested, pages) : 1;
  if (position.criteria !== criteria || position.requested !== current)
    setPosition({ criteria, requested: current });
  const slice = rows.slice((current - 1) * size, current * size);
  const picked = new Set(selected);
  const pageIds = slice.map((r) => r.id);
  const count = pageIds.filter((id) => picked.has(id)).length;
  return (
    <>
      <div className="sf-list-tools" data-selected={!!selected.length}>
        {select && slice.length > 0 && (
          <label className="sf-page-check">
            <input
              type="checkbox"
              checked={count === slice.length}
              ref={(node) => {
                if (node)
                  node.indeterminate = count > 0 && count < slice.length;
              }}
              onChange={() => {
                select(
                  count === slice.length
                    ? selected.filter((id) => !pageIds.includes(id))
                    : [...selected, ...pageIds.filter((id) => !picked.has(id))],
                );
              }}
            />
            {t("selectPage", { n: slice.length })}
          </label>
        )}
        {select && !!selected.length && (
          <div className="sf-bulk">
            <b role="status">{t("selected", { n: selected.length })}</b>
            {batch}
            <LinkButton onClick={() => select([])}>
              {t("clearSelection")}
            </LinkButton>
          </div>
        )}
        <small className="sf-range" role="status">
          {rows.length
            ? t("listRange", {
                start: (current - 1) * size + 1,
                end: (current - 1) * size + slice.length,
                total: rows.length,
              })
            : t("noResults")}
        </small>
      </div>
      <DataTable
        label={label}
        cols={select ? [t("select"), ...columns] : columns}
        rows={slice.map((r) => ({
          ...r,
          cells: select
            ? [
                <input
                  key="select"
                  type="checkbox"
                  aria-label={t("select") + " " + r.id}
                  checked={picked.has(r.id)}
                  onChange={(e) =>
                    select(
                      e.target.checked
                        ? [...selected, r.id]
                        : selected.filter((k) => k !== r.id),
                    )
                  }
                />,
                ...r.cells(),
              ]
            : r.cells(),
        }))}
      />
      <div className="sf-pager">
        <Select
          label={t("size")}
          items={["20", "50", "100"]}
          value={String(size)}
          set={(v) => {
            setSize(Number(v));
            page(1);
          }}
        />
        <LinkButton disabled={current <= 1} onClick={() => page(current - 1)}>
          {t("prev")}
        </LinkButton>
        <small>{t("page", { page: current, total: pages })}</small>
        <LinkButton
          disabled={current >= pages}
          onClick={() => page(current + 1)}
        >
          {t("next")}
        </LinkButton>
      </div>
    </>
  );
}
