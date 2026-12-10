"use client";
import {
  useState,
  useRef,
  useEffect,
  useLayoutEffect,
  type ReactNode,
  type FormEvent,
  type KeyboardEvent,
} from "react";
import { useLocale, useTranslations } from "@ai-live/i18n/react";
import { Button, Input } from "@ai-live/ui";
import { Check, Search, SearchX, ShieldCheck } from "lucide-react";
import {
  DesignLayer,
  dismissLayer,
} from "../../shared/components/design-layer";
import { Badge, PageState } from "../../shared/components/ui";
import { useDemoPreferences } from "../../components/providers";
import {
  platform,
  type Permission,
  domains,
  changePermission,
  operations,
  type Person,
  type Role,
} from "../../shared/scenario/admin-access-model";
import {
  useAccess,
  writeAccess,
} from "../../shared/scenario/admin-access-store";
import { useScenario } from "../../shared/scenario/scenario-context";
import { AdminPageHeader } from "./admin-page-header";

export function useManagement() {
  const data = useAccess(),
    { personaId, notify } = useScenario(),
    t = useTranslations(),
    m = useTranslations("management"),
    locale = useLocale();
  const { prefs } = useDemoPreferences();
  const customers = data.customers;
  const person = data.people.find((p) => p.id === personaId);
  const roleName = (role: Role | undefined) =>
    role ? (role.custom ? role.label : m(role.label)) : "—";
  const name = (id: string) =>
    id === "system"
      ? m("systemActor")
      : id === platform
        ? t("resources.platform")
        : (data.people.find((p) => p.id === id)?.name ??
          data.agencies.find((a) => a.id === id)?.name ??
          customers.find((c) => c.id === id)?.name ??
          data.groups.find((g) => g.id === id)?.name ??
          (data.roles.some((r) => r.id === id)
            ? roleName(data.roles.find((r) => r.id === id))
            : id));
  const run = async (
    cmd: Parameters<typeof writeAccess>[1],
    message = m("saved"),
  ) => {
    const result = await writeAccess(personaId, cmd);
    if (result.ok) {
      notify(message);
      return "";
    }
    return ["overdraft", "invalid"].includes(result.error)
      ? t(`resources.${result.error}`)
      : m(result.error);
  };
  const timeZone = prefs.zone === "UTC" ? "UTC" : "Asia/" + prefs.zone;
  const time = (iso: string) =>
    new Intl.DateTimeFormat(locale, {
      dateStyle: "short",
      timeStyle: "short",
      timeZone,
    }).format(new Date(iso)) +
    " " +
    prefs.zone;
  // Compare date-input values to the same calendar day the user sees.
  const day = (iso: string) =>
    new Intl.DateTimeFormat("sv-SE", {
      timeZone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(new Date(iso));
  return { data, id: personaId, person, name, roleName, run, t, m, time, day };
}
export function ManagementPage({
  page,
  title,
  action,
  description,
  metadata,
  parentLink,
  icon,
  children,
}: {
  page: string;
  title?: string;
  action?: ReactNode;
  description?: string;
  metadata?: ReactNode;
  parentLink?: { label: string; open: () => void };
  icon?: ReactNode;
  children: ReactNode;
}) {
  const m = useTranslations("management"),
    { viewState } = useScenario();
  return (
    <div className="admin-dashboard mg-page">
      <AdminPageHeader
        title={title ?? m(page)}
        description={description}
        metadata={metadata}
        parentLink={parentLink}
        icon={icon}
        path={
          ["words","comments","bans"].includes(page) ? ["business", "safety", page] : page === "voice-settings"
            ? ["systemMenu", page]
            : ["publicVoices", "voice-review","publicAnchors","cloneReview","templates"].includes(page)
              ? ["business", "assetMenu", page]
              : [
                    "customerList",
                    "customer-groups",
                    "agencies",
                    "myAccess",
                  ].includes(page)
                ? ["business", "customerGroup", page]
                : page === "resources"
                  ? ["commercial", page]
                  : page === "manageUsers" || page === "adminLogin"
                    ? [page]
                    : ["manageUsers", page]
        }
      >
        {viewState === "normal" && action}
      </AdminPageHeader>
      <div className="admin-data mg-content">
        {viewState === "normal" ? (
          children
        ) : (
          <PageState state={viewState} layout="table" />
        )}
      </div>
    </div>
  );
}
export function SearchField({
  value,
  onChange,
  label,
}: {
  value: string;
  onChange: (v: string) => void;
  label: string;
}) {
  return (
    <label className="mg-search">
      <Search size={15} aria-hidden="true" />
      <Input
        aria-label={label}
        type="search"
        placeholder={label}
        value={value}
        onChange={(e) => onChange(e.target.value)}
      />
    </label>
  );
}
export function StateBadge({
  status,
}: {
  status: Person["status"] | "expired" | "enabled";
}) {
  const m = useTranslations("management");
  return (
    <Badge
      tone={
        status === "active" || status === "enabled"
          ? "success"
          : status === "invited" || status === "expired"
            ? "warning"
            : "muted"
      }
    >
      <span className="mg-status-dot" />
      {m(status)}
    </Badge>
  );
}
export function DataTable({
  cols,
  columnKeys,
  rows,
  label,
}: {
  cols: string[];
  columnKeys?: string[];
  rows: { id: string; cells: ReactNode[]; open?: () => void }[];
  label: string;
}) {
  const m = useTranslations("management");
  const tbody = useRef<HTMLTableSectionElement>(null);
  const positions = useRef(new Map<string, number>());
  useLayoutEffect(() => {
    const body = tbody.current;
    const previous = positions.current;
    const measured = new Map<string, number>();
    positions.current = measured;
    if (!body || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const visible = Array.from(body.rows).slice(0, 24);
    for (const [i, row] of visible.entries())
      measured.set(rows[i]!.id, row.offsetTop);
    for (const [i, row] of visible.entries()) {
      const key = rows[i]!.id,
        y = measured.get(key)!;
      const delta = (previous.get(key) ?? y) - y;
      if (delta)
        row.animate(
          [
            {
              translate: "0 " + Math.min(60, Math.max(-60, delta)) + "px",
              opacity: 0.5,
            },
            { translate: "0 0", opacity: 1 },
          ],
          { duration: 240, easing: "cubic-bezier(.2,.75,.22,1)" },
        );
    }
  }, [rows]);
  return rows.length ? (
    <div className="mc-scroll scroll-area">
      <table className="mg-table" aria-label={label} role="table">
        <thead role="rowgroup">
          <tr role="row">
            {cols.map((c) => (
              <th role="columnheader" scope="col" key={c}>
                {c}
              </th>
            ))}
          </tr>
        </thead>
        <tbody ref={tbody} role="rowgroup">
          {rows.map((r) => (
            <tr
              key={r.id}
              role="row"
              className={r.open ? "mc-open-row" : undefined}
              onClick={
                r.open
                  ? (e) => {
                      if (
                        !(e.target as Element).closest(
                          "button, a, label, input",
                        ) &&
                        !window.getSelection()?.toString()
                      )
                        r.open?.();
                    }
                  : undefined
              }
            >
              {r.cells.map((v, i) => (
                <td key={cols[i]} role="cell" data-label={cols[i]} data-column={columnKeys?.[i]}>
                  {v}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  ) : (
    <div className="mg-empty">
      <SearchX size={23} />
      <p>{m("empty")}</p>
    </div>
  );
}
export function Dialog({
  title,
  children,
  close,
  save,
  submit,
  dirty = false,
  error,
  wide = false,
  drawer = false,
  footer,
  disabled = false,
  danger = false,
  cancelLabel,
}: {
  title: string;
  children: ReactNode;
  close: () => void;
  save?: (event: FormEvent<HTMLFormElement>) => void | Promise<void>;
  danger?: boolean;
  cancelLabel?: string;
  submit?: string;
  dirty?: boolean;
  error?: string;
  wide?: boolean;
  drawer?: boolean;
  footer?: ReactNode;
  disabled?: boolean;
}) {
  const m = useTranslations("management"),
    t = useTranslations(),
    [discard, setDiscard] = useState(false);
  const [touched, touch] = useState(false);
  const lock = useRef(false),
    [busy, setBusy] = useState(false);
  const previous = useRef<HTMLElement | null>(null),
    keep = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (discard)
      keep.current?.querySelector("button")?.focus({ preventScroll: true });
    else if (previous.current) {
      previous.current.focus({ preventScroll: true });
      previous.current = null;
    }
  }, [discard]);
  const cancel = () => {
    if (lock.current) return;
    if (discard) {
      setDiscard(false);
      return;
    }
    if (dirty || (save && touched)) {
      previous.current =
        document.activeElement instanceof HTMLElement
          ? document.activeElement
          : null;
      setDiscard(true);
    } else dismissLayer(close);
  };
  // Native dialogs may force a close after consecutive cancelled Escape events.
  // Handle the keystroke before it becomes a native close request.
  const escape = (e: KeyboardEvent<HTMLElement>) => {
    if (e.key !== "Escape" || e.nativeEvent.isComposing || e.defaultPrevented)
      return;
    if (
      e.target instanceof HTMLInputElement &&
      e.target.type === "search" &&
      e.target.value
    )
      return;
    e.preventDefault();
    e.stopPropagation();
    if (!e.repeat) cancel();
  };
  return (
    <DesignLayer
      title={discard ? m("discard") : title}
      name={drawer ? "management-drawer" : wide ? "management-wide" : "management"}
      kind={drawer ? "drawer" : "modal"}
      close={cancel}
    >
      {discard && (
        <div className="mg-footer mc-discard" ref={keep} onKeyDown={escape}>
          <Button variant="outline" onClick={() => setDiscard(false)}>
            {m("keep")}
          </Button>
          <Button
            className="mc-destructive"
            onClick={() => dismissLayer(close)}
          >
            {m("discardAction")}
          </Button>
        </div>
      )}
      <form
        onKeyDown={escape}
        hidden={discard}
        aria-busy={busy}
        className="mg-form"
        onChange={(e) => {
          if (
            !(
              e.target instanceof Element &&
              e.target.closest('[data-filter],input[type="search"]')
            )
          )
            touch(true);
        }}
        onSubmit={async (e) => {
          e.preventDefault();
          if (
            !save ||
            disabled ||
            discard ||
            lock.current ||
            e.currentTarget.closest("dialog[data-closing]")
          )
            return;
          lock.current = true;
          setBusy(true);
          try {
            await save(e);
          } finally {
            lock.current = false;
            setBusy(false);
          }
        }}
      >
        {children != null && (
          <div className="mg-form-body scroll-area" inert={busy}>
            {children}
          </div>
        )}
        {error && (
          <p role="alert" className="mg-error">
            {error}
          </p>
        )}
        <div className="mg-footer">
          {footer}
          <Button
            type="button"
            variant="outline"
            data-initial-focus={cancelLabel || danger ? true : undefined}
            disabled={busy}
            onClick={cancel}
          >
            {cancelLabel ??
              (save ? t("actions.cancel") : t("organization.done"))}
          </Button>
          {save && (
            <Button
              type="submit"
              className={danger ? "mc-destructive" : undefined}
              disabled={disabled || busy}
            >
              {busy ? m("savingNow") : (submit ?? m("save"))}
            </Button>
          )}
        </div>
      </form>
    </DesignLayer>
  );
}
export function CustomerPicker({
  pool,
  ids,
  onChange,
  exclude,
  blockedLabels,
  pageSize = 8,
}: {
  pool: string[];
  ids: string[];
  onChange: (ids: string[]) => void;
  exclude?: string[];
  blockedLabels?: Record<string, string>;
  pageSize?: number;
}) {
  const m = useTranslations("management"),
    [query, setQuery] = useState(""),
    [page, setPage] = useState(1);
  const { customers } = useAccess();
  const excluded = new Set(exclude ?? []);
  const list = customers.filter(
    (c) =>
      pool.includes(c.id) &&
      !excluded.has(c.id) &&
      `${c.name} ${c.id}`.toLowerCase().includes(query.trim().toLowerCase()),
  );
  const isBlocked = (c: (typeof customers)[number]) =>
    (c.disabled || Boolean(blockedLabels?.[c.id])) && !ids.includes(c.id);
  const eligible = list.filter((c) => !isBlocked(c));
  const all = eligible.length > 0 && eligible.every((c) => ids.includes(c.id));
  const totalPages = Math.max(1, Math.ceil(list.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const shown = list.slice((safePage - 1) * pageSize, safePage * pageSize);
  return (
    <div className="mg-picker">
      <div className="mg-picker-tools">
        <SearchField
          value={query}
          onChange={(v) => {
            setQuery(v);
            setPage(1);
          }}
          label={m("searchCustomers")}
        />
        <button
          type="button"
          className="mg-link"
          disabled={!eligible.length}
          onClick={() =>
            onChange(
              all
                ? ids.filter((i) => !list.some((c) => c.id === i))
                : [
                    ...new Set([
                      ...ids,
                      ...eligible.map((c) => c.id),
                    ]),
                  ],
            )
          }
        >
          {m(
            all
              ? "clearShown"
              : eligible.length === list.length
                ? "selectShown"
                : "selectValid",
          )}
        </button>
      </div>
      <div className="mg-check-list scroll-area">
        {shown.map((c) => {
          const blocked = isBlocked(c);
          const blockedNote = blockedLabels?.[c.id];
          return (
            <label key={c.id} className={blocked ? "mc-option-blocked" : undefined}>
              <input
                type="checkbox"
                disabled={blocked}
                checked={ids.includes(c.id)}
                onChange={(e) =>
                  onChange(
                    e.target.checked
                      ? [...ids, c.id]
                      : ids.filter((k) => k !== c.id),
                  )
                }
              />
              <span>{c.name}</span>
              <small>{c.id}</small>
              {blockedNote && <em className="mc-blocked-tag">{blockedNote}</em>}
            </label>
          );
        })}
        {!list.length && <p className="mg-muted">{m("empty")}</p>}
      </div>
      <div className="mg-picker-foot">
        <small className="mg-selected">{m("selected", { n: ids.length })}</small>
        {totalPages > 1 && (
          <div className="mg-pager">
            <button
              type="button"
              className="mg-link"
              disabled={safePage <= 1}
              onClick={() => setPage(safePage - 1)}
            >
              {m("prevPage")}
            </button>
            <small>{m("pageIndicator", { page: safePage, total: totalPages })}</small>
            <button
              type="button"
              className="mg-link"
              disabled={safePage >= totalPages}
              onClick={() => setPage(safePage + 1)}
            >
              {m("nextPage")}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
const permissionMenuGroups: {
  label: string;
  domains: (typeof domains)[number][];
}[] = [
  { label: "menuGroupBusiness", domains: ["customers", "customer_groups", "agencies"] },
  { label: "menuGroupAssets", domains: ["voices", "anchors", "safety", "templates"] },
  { label: "menuGroupOrg", domains: ["staff", "roles", "audit"] },
  { label: "menuGroupSystem", domains: ["system_config", "resources"] },
];
export function PermissionEditor({
  value,
  onChange,
  allowed,
  readOnly = false,
  agency = false,
}: {
  value: Permission[];
  onChange: (value: Permission[]) => void;
  allowed: Permission[];
  readOnly?: boolean;
  agency?: boolean;
}) {
  const m = useTranslations("management");
  return (
    <div className="mc-perm-groups">
      {permissionMenuGroups.map((group) => {
        const blocks = group.domains
          .map((d) => ({
            d,
            keys: ["view", ...operations[d]]
              .map((op) => (d + "." + op) as Permission)
              .filter((k) => !agency || allowed.includes(k) || value.includes(k)),
          }))
          .filter((item) => item.keys.length > 0);
        if (!blocks.length) return null;
        return (
          <section key={group.label} className="mc-perm-group">
            <h4>{m(group.label)}</h4>
            <div className="mc-perms">
              {blocks.map(({ d, keys }) => (
                <fieldset key={d}>
                  <legend>{m(d)}</legend>
                  {keys.map((k) => (
                    <label key={k}>
                      <input
                        type="checkbox"
                        disabled={readOnly || !allowed.includes(k)}
                        checked={value.includes(k)}
                        onChange={(e) =>
                          onChange(changePermission(value, k, e.target.checked))
                        }
                      />
                      {m(k.split(".")[1]!)}
                      {!allowed.includes(k) && value.includes(k) && !readOnly && (
                        <small>{m("limited")}</small>
                      )}
                    </label>
                  ))}
                </fieldset>
              ))}
            </div>
          </section>
        );
      })}
    </div>
  );
}
export function Mark({
  index = 0,
  children,
}: {
  index?: number;
  children?: ReactNode;
}) {
  return (
    <span aria-hidden="true" className="mg-mark" data-hue={index % 4}>
      {children ?? <ShieldCheck size={17} />}
    </span>
  );
}
export function Checked() {
  return <Check size={15} aria-hidden="true" />;
}
