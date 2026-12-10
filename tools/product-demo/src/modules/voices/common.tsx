"use client";
import {
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
} from "react";
import { useLocale, useTranslations } from "@ai-live/i18n/react";
import { useSearchParams } from "next/navigation";
import {
  ArrowLeft,
  CircleDot,
  Check,
  Search,
  X,
  SlidersHorizontal,
  ChevronDown,
} from "lucide-react";
import type { Application, Step, Operator } from "./types";
import { useFrame } from "../../shared/components/frame-context";
import { DemoSelect } from "../../shared/components/demo-select";
export function useVoiceRoute() {
  const q = useSearchParams();
  const request = q.get("request");
  const origin = useRef<string | null>(null);
  useLayoutEffect(() => {
    if (request) {
      origin.current ??= request;
      const back = document.querySelector<HTMLElement>(".v-back");
      back?.focus({ preventScroll: true });
      back?.scrollIntoView({ block: "nearest" });
    } else if (origin.current) {
      const row = document.querySelector<HTMLElement>(
        '[data-voice-row="' + CSS.escape(origin.current) + '"]',
      );
      const target =
        row ??
        document.querySelector<HTMLElement>(
          "main [role=tab][aria-selected=true]",
        );
      target?.focus({ preventScroll: true });
      target?.scrollIntoView({ block: "nearest" });
      origin.current = null;
    }
  }, [request]);
  function update(fields: Record<string, string | null>) {
    const url = new URL(window.location.href);
    for (const [key, value] of Object.entries(fields)) {
      if (value) url.searchParams.set(key, value);
      else url.searchParams.delete(key);
    }
    if (url.href === window.location.href) return;
    if (q.get("tab") === "create" || (request && "request" in fields))
      window.history.replaceState(null, "", url);
    else window.history.pushState(null, "", url);
  }
  return { q, update };
}
export const timecode = (s: number) => {
  const sec = Math.max(0, Math.floor(s || 0));
  return (
    String(Math.floor(sec / 60)).padStart(2, "0") +
    ":" +
    String(sec % 60).padStart(2, "0")
  );
};
export function dateTime(at: number, locale: string, zone = "UTC") {
  const format = (timeZone: string) =>
    new Intl.DateTimeFormat(locale, {
      timeZone,
      dateStyle: "short",
      timeStyle: "short",
    }).format(at);
  try {
    return format(zone);
  } catch {
    return format("UTC");
  }
}
export function useAuthor() {
  const m = useTranslations("management"),
    t = useTranslations("voice");
  return (who: Operator, admin: boolean, org: string) => {
    if (who.id === "system") return t("system");
    if (who.org === org) return who.name;
    if (admin) return who.name + " · " + (who.agency || t("platform"));
    return who.agency ? m("agentLabel", { name: who.agency }) : m("official");
  };
}
export function Badge({
  r,
  admin = false,
}: {
  r: Application;
  admin?: boolean;
}) {
  const t = useTranslations("voice"),
    status = !admin && r.status === "exception" ? "training" : r.status;
  return (
    <span key={status} className="v-badge" data-status={status}>
      {t(status)}
    </span>
  );
}
export function TrainingSteps({ r }: { r: Application }) {
  const t = useTranslations("voice");
  const current = {
    pending: 0,
    queued: 1,
    training: 2,
    exception: 2,
    ready: 3,
  } as Record<string, number>;
  const step = current[r.status];
  if (step === undefined) return null;
  return (
    <ol data-status={r.status} className="vm-steps" aria-label={t("stages")}>
      {["reviewStep", "queueStep", "trainStep", "doneStep"].map((key, i) => (
        <li
          key={key}
          aria-current={step === i ? "step" : undefined}
          data-done={i < step || step === 3}
        >
          <span>
            {i < step || step === 3 ? (
              <Check size={13} strokeWidth={3} />
            ) : (
              i + 1
            )}
          </span>
          {t(key)}
        </li>
      ))}
    </ol>
  );
}
export function MoreFilters({
  children,
  count,
  desktop = false,
}: {
  children: ReactNode;
  count: number;
  desktop?: boolean;
}) {
  const t = useTranslations("voice"),
    [open, set] = useState(false);
  return (
    <div className="vm-more" data-open={open} data-desktop={desktop}>
      <button
        type="button"
        aria-expanded={open}
        onClick={() => set(!open)}
        className="vm-toggle"
      >
        <SlidersHorizontal size={15} />
        {t(open ? "lessFilters" : "moreFilters")}
        {count > 0 && <span className="vm-count">{count}</span>}
        <ChevronDown size={14} />
      </button>
      <div className="vm-options">{children}</div>
    </div>
  );
}
export function Back({
  label,
  onClick,
}: {
  label: string;
  onClick: () => void;
}) {
  return (
    <button type="button" className="v-back" onClick={onClick}>
      <ArrowLeft size={15} />
      {label}
    </button>
  );
}
export function SearchField({
  value,
  set,
  label,
}: {
  value: string;
  set: (v: string) => void;
  label: string;
}) {
  const t = useTranslations("voice");
  return (
    <label className="v-search">
      <Search size={16} />
      <input
        type="search"
        value={value}
        placeholder={label}
        aria-label={label}
        onChange={(e) => set(e.target.value)}
      />
      {value && (
        <button type="button" onClick={() => set("")} aria-label={t("clear")}>
          <X size={14} />
        </button>
      )}
    </label>
  );
}
export function Tabs<T extends string>({
  items,
  active,
  choose,
  label,
}: {
  items: { id: T; label: ReactNode; ariaLabel?: string }[];
  active: T;
  choose: (id: T) => void;
  label: string;
}) {
  const list = useRef<HTMLDivElement>(null),
    [line, setLine] = useState({ x: 0, width: 0 });
  useLayoutEffect(() => {
    const el = list.current!,
      current = el.querySelector<HTMLElement>('[aria-selected="true"]')!;
    const measure = () =>
      setLine((v) =>
        v.x === current.offsetLeft && v.width === current.offsetWidth
          ? v
          : { x: current.offsetLeft, width: current.offsetWidth },
      );
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    ro.observe(current);
    return () => ro.disconnect();
  }, [active]);
  function key(e: KeyboardEvent<HTMLButtonElement>, i: number) {
    const next = (
      {
        ArrowRight: (i + 1) % items.length,
        ArrowLeft: (i + items.length - 1) % items.length,
        Home: 0,
        End: items.length - 1,
      } as Record<string, number>
    )[e.key];
    if (next === undefined) return;
    e.preventDefault();
    choose(items[next]!.id);
    list.current?.querySelectorAll("button")[next]?.focus();
  }
  return (
    <div className="v-tabs" role="tablist" ref={list} aria-label={label}>
      {items.map(({ id, label, ariaLabel }, i) => (
        <button
          type="button"
          role="tab"
          aria-selected={active === id}
          aria-label={ariaLabel}
          tabIndex={active === id ? 0 : -1}
          key={id}
          onKeyDown={(e) => key(e, i)}
          onClick={() => choose(id)}
        >
          {label}
        </button>
      ))}
      <i
        aria-hidden="true"
        className="v-ink"
        style={{ width: line.width, transform: "translateX(" + line.x + "px)" }}
      />
    </div>
  );
}
export function Timeline({
  r,
  admin = false,
  zone,
}: {
  r: Application;
  admin?: boolean;
  zone?: string;
}) {
  const t = useTranslations("voice"),
    locale = useLocale(),
    author = useAuthor(),
    { prefs } = useFrame();
  const eventKey = (kind: Step["kind"]) =>
    "record" + kind[0]!.toUpperCase() + kind.slice(1);
  return (
    <ol className="v-events">
      {r.events
        .slice()
        .reverse()
        .map((e, i) => (
          <li key={e.at + "-" + e.kind + "-" + (r.events.length - i)}>
            <CircleDot size={13} />
            <time>
              {dateTime(
                e.at,
                locale,
                zone ?? (prefs.zone === "UTC" ? "UTC" : "Asia/" + prefs.zone),
              )}
            </time>
            <div>
              <strong>
                {t(
                  r.expiredReturn &&
                    ["withdrawn", "failed", "rejected"].includes(e.kind)
                    ? "expiredReturn"
                    : !admin && e.kind === "exception"
                      ? "delayed"
                      : eventKey(e.kind),
                )}
              </strong>
              <p>
                {admin ||
                e.by.org === r.org ||
                [
                  "pending",
                  "withdrawn",
                  "disabled",
                  "resume",
                  "closed",
                ].includes(e.kind)
                  ? author(e.by, admin, r.org)
                  : t("platform")}
              </p>
              {e.reason && <p>{e.reason}</p>}
              {admin && e.internal && (
                <p>
                  {t("internal")} · {e.internal}
                </p>
              )}
            </div>
          </li>
        ))}
    </ol>
  );
}
export function Empty({ reset }: { reset?: () => void }) {
  const t = useTranslations("voice");
  return (
    <div className="v-empty">
      <Search size={22} />
      <p>{t("noRows")}</p>
      {reset && (
        <button className="v-text" onClick={reset}>
          {t("clear")}
        </button>
      )}
    </div>
  );
}
export function Pager({
  total,
  page,
  size,
  onPage,
  onSize,
}: {
  total: number;
  page: number;
  size: number;
  onPage: (next: number) => void;
  onSize: (next: number) => void;
}) {
  const t = useTranslations("voice");
  const pages = Math.max(1, Math.ceil(total / size));
  const current = Math.min(Math.max(1, page), pages);
  const start = total ? (current - 1) * size + 1 : 0;
  const end = Math.min(total, current * size);
  return (
    <div className="vm-pager" role="navigation" aria-label={t("pagination")}>
      <small role="status">
        {total
          ? t("pageRange", { start, end, total })
          : t("noRows")}
      </small>
      <div className="vm-pager-controls">
        <label className="vm-pager-size">
          <span className="vm-pager-label">{t("pageSize")}</span>
          <DemoSelect
            className="vm-pager-select"
            aria-label={t("pageSize")}
            value={String(size)}
            onChange={(e) => {
              onSize(Number(e.target.value));
              onPage(1);
            }}
          >
            {[20, 50, 100].map((n) => (
              <option key={n} value={String(n)}>
                {t("perPage", { n })}
              </option>
            ))}
          </DemoSelect>
        </label>
        <button
          type="button"
          className="mg-link"
          disabled={current <= 1}
          onClick={() => onPage(current - 1)}
        >
          {t("prevPage")}
        </button>
        <small>{t("pageIndicator", { page: current, total: pages })}</small>
        <button
          type="button"
          className="mg-link"
          disabled={current >= pages}
          onClick={() => onPage(current + 1)}
        >
          {t("nextPage")}
        </button>
      </div>
    </div>
  );
}
