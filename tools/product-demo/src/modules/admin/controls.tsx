"use client";
import { DemoSelect } from "../../shared/components/demo-select";
import {
  useLayoutEffect,
  useRef,
  useEffect,
  useState,
  type ReactNode,
} from "react";
import { useLocale, useTranslations } from "@ai-live/i18n/react";
import { Check, Copy } from "lucide-react";
import {
  toggle,
  inviteExpired,
  type Invite,
} from "../../shared/scenario/admin-access-model";
import { Dialog, useManagement } from "./management-ui";

export const options = (
  values: readonly string[],
  label: (key: string) => string = (k) => k,
) =>
  values.map((k) => (
    <option key={k} value={k}>
      {label(k)}
    </option>
  ));
export function Filter({
  searchable,
  label,
  value,
  set,
  children,
}: {
  searchable?: boolean;
  label: string;
  value: string;
  set: (v: string) => void;
  children: ReactNode;
}) {
  return (
    <DemoSelect
      searchable={searchable}
      data-filter
      aria-label={label}
      value={value}
      onChange={(e) => set(e.target.value)}
    >
      <option value="">{label}</option>
      {children}
    </DemoSelect>
  );
}
export function FilterSummary({
  count,
  clear,
}: {
  count: number;
  clear: () => void;
}) {
  const m = useTranslations("management");
  return (
    <div className="mc-filter-summary">
      <span role="status">{m("recordCount", { n: count })}</span>
      <button className="mg-link" type="button" onClick={clear}>
        {m("clearAll")}
      </button>
    </div>
  );
}
export function Checks({
  items,
  ids,
  change,
}: {
  items: { id: string; name: string; disabled?: boolean }[];
  ids: string[];
  change: (ids: string[]) => void;
}) {
  return (
    <div className="mc-choices">
      {items.map((x) => (
        <label key={x.id}>
          <input
            type="checkbox"
            disabled={x.disabled}
            checked={ids.includes(x.id)}
            onChange={(e) => change(toggle(ids, x.id, e.target.checked))}
          />
          {x.name}
        </label>
      ))}
    </div>
  );
}
export function CopyInvite({ invite }: { invite: Invite }) {
  const { m, time } = useManagement(),
    locale = useLocale(),
    [status, set] = useState("");
  useEffect(() => {
    if (status !== "copied") return;
    const timer = window.setTimeout(() => set(""), 2200);
    return () => window.clearTimeout(timer);
  }, [status]);
  if (inviteExpired(invite))
    return (
      <small className="mc-danger" role="status">
        {m("expiredInvite")}
      </small>
    );
  const url =
    "/jsai-demo/" +
    locale +
    "/admin/login/?invite=" +
    encodeURIComponent(invite.token);
  return (
    <div className="mc-invite">
      <small>{m("inviteExpiry", { time: time(invite.expires) })}</small>
      <button
        type="button"
        className="mg-link"
        onClick={async () => {
          if (inviteExpired(invite)) return;
          const link = new URL(url, location.origin).href;
          try {
            await navigator.clipboard.writeText(link);
            set("copied");
          } catch {
            set(link);
          }
        }}
      >
        {status === "copied" ? <Check size={15} /> : <Copy size={15} />}
        {m(status === "copied" ? "copied" : "copyInvite")}
      </button>
      {status && status !== "copied" && (
        <label>
          {m("copyManually")}
          <input readOnly onFocus={(e) => e.target.select()} value={status} />
        </label>
      )}
    </div>
  );
}
export function MotionRail({
  value,
  children,
  label,
  className,
}: {
  value: string;
  children: ReactNode;
  label?: string;
  className: string;
}) {
  const rail = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const node = rail.current!;
    const buttons = Array.from(node.querySelectorAll("button"));
    const active = buttons.find(
      (b) => b.getAttribute("aria-pressed") === "true",
    );
    if (!active) return;
    const edges = () => {
      node.toggleAttribute("data-scroll-start", node.scrollLeft > 2);
      node.toggleAttribute(
        "data-scroll-end",
        node.scrollWidth - node.scrollLeft - node.clientWidth > 2,
      );
    };
    node.addEventListener("scroll", edges, { passive: true });
    const measure = () => {
      edges();
      node.style.setProperty("--mc-offset", active.offsetLeft + "px");
      node.style.setProperty("--mc-width", active.offsetWidth + "px");
      const left = active.offsetLeft - node.scrollLeft;
      const right = left + active.offsetWidth - node.clientWidth;
      if (left < 0 || right > 0)
        node.scrollBy({
          left: left < 0 ? left - 14 : right + 14,
          behavior: matchMedia("(prefers-reduced-motion: reduce)").matches
            ? "instant"
            : "smooth",
        });
    };
    measure();
    const observer = new ResizeObserver(measure);
    for (const item of [node, ...buttons]) observer.observe(item);
    return () => {
      observer.disconnect();
      node.removeEventListener("scroll", edges);
    };
  }, [value]);
  return (
    <div
      ref={rail}
      className={className + " scroll-area"}
      role="group"
      aria-label={label}
      onKeyDown={(e) => {
        if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(e.key)) return;
        const buttons = Array.from(
          e.currentTarget.querySelectorAll<HTMLButtonElement>(
            "button:not(:disabled)",
          ),
        );
        const i = buttons.indexOf(e.target as HTMLButtonElement);
        if (i < 0) return;
        e.preventDefault();
        const next =
          buttons[
            e.key === "Home"
              ? 0
              : e.key === "End"
                ? buttons.length - 1
                : (i + (e.key === "ArrowRight" ? 1 : -1) + buttons.length) %
                  buttons.length
          ]!;
        next.focus({ preventScroll: true });
        next.click();
      }}
    >
      {children}
      <i aria-hidden="true" className="mc-underline" />
    </div>
  );
}
export function Tabs({
  items,
  value,
  change,
}: {
  items: string[];
  value: string;
  change: (k: string) => void;
}) {
  const m = useTranslations("management");
  return (
    <MotionRail className="mc-tabs" value={value} label={m(value)}>
      {items.map((key) => (
        <button
          type="button"
          key={key}
          aria-pressed={key === value}
          onClick={() => change(key)}
        >
          {m(key)}
        </button>
      ))}
    </MotionRail>
  );
}
export function useDiscard(dirty: boolean) {
  const m = useTranslations("management"),
    [pending, set] = useState<(() => void) | null>(null);
  useEffect(() => {
    if (!dirty) return;
    const intercept = (e: Event) => {
      e.preventDefault();
      set(() => (e as CustomEvent<() => void>).detail);
    };
    const block = (e: BeforeUnloadEvent) => {
      e.preventDefault();
    };
    window.addEventListener("demo-leave", intercept);
    window.addEventListener("beforeunload", block);
    return () => {
      window.removeEventListener("demo-leave", intercept);
      window.removeEventListener("beforeunload", block);
    };
  }, [dirty]);
  return {
    leave: (go: () => void) => (dirty ? set(() => go) : go()),
    prompt: pending && (
      <Dialog
        title={m("discard")}
        close={() => set(null)}
        cancelLabel={m("keep")}
        danger
        submit={m("discardAction")}
        save={() => {
          set(null);
          pending();
        }}
      >
        {null}
      </Dialog>
    ),
  };
}
export function Panel({
  children,
  title,
  action,
}: {
  children: ReactNode;
  title?: string;
  action?: ReactNode;
}) {
  return (
    <section className="mg-panel">
      {(title || action) && (
        <div className="mg-panel-head">
          <h2>{title}</h2>
          {action}
        </div>
      )}
      {children}
    </section>
  );
}
