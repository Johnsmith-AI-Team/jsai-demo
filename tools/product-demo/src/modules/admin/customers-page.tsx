"use client";
import { useLocaleState } from "./locale-state";
import { useState, useLayoutEffect, useRef } from "react";
import { useScenario } from "../../shared/scenario/scenario-context";
import { useLocale } from "@ai-live/i18n/react";
import { useSearchParams } from "next/navigation";
import { Button } from "@ai-live/ui";
import {
  UsersRound,
  Clock3,
  Mail,
  ChevronRight,
  ChevronDown,
  Store,
  ArrowUpRight,
  Plus,
  TriangleAlert,
  CheckCircle2,
} from "lucide-react";
import { useFrame } from "../../shared/components/frame-context";
import { Badge } from "../../shared/components/ui";
import {
  activePerson,
  agencyOn,
  assignedIds,
  can,
  emailOK,
  canOperate,
  mask,
  platform,
  visibleCustomers,
  voidable,
  type CustomerAccount,
} from "../../shared/scenario/admin-access-model";
import {
  balance,
  dayMs,
  expiry,
  service,
  today,
} from "../../shared/scenario/entitlements";
import { writeAccess } from "../../shared/scenario/admin-access-store";
import {
  ManagementPage,
  DataTable,
  Dialog,
  Mark,
  useManagement,
} from "./management-ui";
import { CopyInvite, Panel, Tabs, useDiscard } from "./controls";
import {
  ProfileFields,
  blankProfile,
  useCustomerFilters,
  useMarketName,
} from "./customer-fields";
import { CustomerTab, CustomerAction, shopStatus } from "./customer-tabs";
import { ManagementGate } from "./management-gate";

export function ServiceBadge({ customer: c }: { customer: CustomerAccount }) {
  const { m, data } = useManagement(),
    state = service(data, c);
  const ends = [
    expiry(data, c.id, "live_duration"),
    expiry(data, c.id, "live_concurrency"),
  ]
    .filter(Boolean)
    .sort()[0];
  const missingMinutes =
    state === "ended" && balance(data, c.id, "live_duration") === 0;
  const lastChange =
    state === "ended"
      ? data.ledger.find(
          (row) =>
            row.to === c.id &&
            row.kind ===
              (missingMinutes ? "live_duration" : "live_concurrency"),
        )
      : undefined;
  const elapsed = lastChange?.action === "expire";
  const date = state === "soonService" ? ends : elapsed ? lastChange.until : "";
  const remaining = date
    ? Math.ceil((Date.parse(date) - Date.parse(today())) / dayMs)
    : 0;
  const hint =
    state === "soonService"
      ? remaining === 0
        ? m("shopDueToday")
        : m("daysLeft", { n: remaining })
      : state === "ended"
        ? m(elapsed ? "pastDue" : missingMinutes ? "depleted" : "noCapacity")
        : "";
  return (
    <span key={state} className="mc-service-value">
      <Badge
        tone={
          state === "activeService"
            ? "success"
            : state === "ended"
              ? "danger"
              : state === "pending"
                ? "primary"
                : state === "soonService"
                  ? "warning"
                  : "muted"
        }
      >
        <span className="mg-status-dot" />
        {m(state)}
      </Badge>
      {hint && (
        <small className="mg-sub">
          {hint}
          {date && (
            <time dateTime={date} title={m("datesThrough", { date })}>
              {date}
            </time>
          )}
        </small>
      )}
    </span>
  );
}
function Activity({ n }: { n: number }) {
  const { m } = useManagement();
  return n ? (
    <span className="mc-signal">
      <i />
      <i />
      <i />
      <i />
      {m("onAir")} · {m("streams", { n })}
    </span>
  ) : (
    <span className="mg-muted">{m("offAir")}</span>
  );
}
export function useRelations(c: CustomerAccount) {
  const { data, person, m } = useManagement();
  const agencies = data.agencies.filter(
    (a) =>
      agencyOn(a) &&
      a.ids.includes(c.id) &&
      (person?.org === platform || person?.org === a.id),
  );
  const staff = data.people
    .filter(
      (p) =>
        p.org === person?.org &&
        activePerson(data, p.id) &&
        assignedIds(data, p).includes(c.id) &&
        can(data, p.id, "customers.operate_workspace"),
    )
    .map((p) => p.name);
  return { agencies, staff: staff.join("、") || m("unassigned") };
}
function Relations({
  c,
  staff = false,
}: {
  c: CustomerAccount;
  staff?: boolean;
}) {
  const { m } = useManagement(),
    r = useRelations(c);
  const text = staff
    ? r.staff
    : r.agencies[0]?.name || m("direct");
  return (
    <span
      className={staff ? "mc-operators-clamp" : "mc-wrap"}
      title={text}
    >
      {text}
    </span>
  );
}
function Enter({ c, short = false }: { c: CustomerAccount; short?: boolean }) {
  const { data, id, m } = useManagement(),
    locale = useLocale();
  if (!canOperate(data, id, c.id)) return null;
  return (
    <a
      className={short ? "mc-enter" : "mc-enter full"}
      title={m("enter")}
      aria-label={m("enter")}
      href={`/jsai-demo/${locale}/web/?operator=${encodeURIComponent(id)}&workspace=${c.id}&source=${encodeURIComponent(id)}`}
      target="_blank"
      rel="noopener noreferrer"
    >
      {!short && m("enter")}
      <ArrowUpRight size={16} />
    </a>
  );
}
export function CustomersPage() {
  const { m, data, id, person, t } = useManagement(),
    f = useFrame(),
    query = useSearchParams(),
    target = query.get("customer");
  const marketName = useMarketName();
  const customers = visibleCustomers(data, id),
    { list, filters, rail, empty } = useCustomerFilters(customers);
  const [create, setCreate] = useState(false);
  const [expandedRow, setExpandedRow] = useState("");
  const { notify } = useScenario();
  const anchor = useRef<{
    key: string;
    top: number;
    left: number;
    control: string;
  } | null>(null);
  const customer = customers.find((c) => c.id === target);
  useLayoutEffect(() => {
    if (target || !anchor.current) return;
    const memo = anchor.current;
    const frame = requestAnimationFrame(() => {
      anchor.current = null;
      const button = document.querySelector<HTMLElement>(
        '.mc-customers [data-customer="' + CSS.escape(memo.key) + '"]',
      );
      const row = button?.closest("tr");
      if (!button || !row) {
        document
          .querySelector<HTMLInputElement>(".mc-customer-filters input")
          ?.focus({ preventScroll: true });
        notify(m("leftFilter"));
        return;
      }
      // Read the settled row position without its entrance translation.
      for (const animation of row
        .closest(".mg-content")
        ?.getAnimations({ subtree: true }) ?? []) {
        if (
          animation instanceof CSSAnimation &&
          ["mc-arrive", "mg-arrive"].includes(animation.animationName)
        )
          animation.finish();
      }
      const scroll = row.closest<HTMLElement>(".mc-scroll");
      if (scroll) scroll.scrollLeft = memo.left;
      window.scrollBy({
        top: row.getBoundingClientRect().top - memo.top,
        behavior: "instant",
      });
      (row.querySelector<HTMLElement>(memo.control) ?? button).focus({
        preventScroll: true,
      });
      if (!matchMedia("(prefers-reduced-motion: reduce)").matches) {
        for (const cell of row.cells)
          cell.animate(
            [
              { backgroundColor: "var(--sidebar-active-background)" },
              {
                backgroundColor: "var(--sidebar-active-background)",
                offset: 0.28,
              },
              { backgroundColor: getComputedStyle(cell).backgroundColor },
            ],
            { duration: 1100, easing: "ease-out" },
          );
      }
    });
    return () => cancelAnimationFrame(frame);
  }, [target, m, notify]);
  if (target)
    return customer ? (
      <Details key={customer.id} c={customer} />
    ) : (
      <ManagementGate />
    );
  const open = (c: CustomerAccount, tab?: string) => {
    const row = document
      .querySelector('[data-customer="' + CSS.escape(c.id) + '"]')
      ?.closest("tr");
    if (row)
      anchor.current = {
        key: c.id,
        top: row.getBoundingClientRect().top,
        left: row.closest(".mc-scroll")?.scrollLeft ?? 0,
        control:
          tab === "shopAccess"
            ? ".mc-stores"
            : tab
              ? ".mc-state-action"
              : document.activeElement?.closest(".mg-actions")
                ? ".mg-actions button"
                : ".mc-org",
      };
    f.go("customers", { customer: c.id, tab });
  };
  const internal = person?.org === platform;
  const columns = [
    "customerOrg",
    "service",
    "liveActivity",
    "market",
    "owner",
    "stores",
    ...(internal ? ["partner"] : []),
    "operators",
    "operation",
  ];
  return (
    <ManagementPage
      page="customerList"
      action={
        can(data, id, "customers.create") && (
          <Button onClick={() => setCreate(true)}>
            <Plus size={16} />
            {m("newCustomer")}
          </Button>
        )
      }
    >
      {customers.length > 0 && rail}
      <Panel>
        {filters}
        {!customers.length ? (
          <div className="mg-empty">{m("noScope")}</div>
        ) : !list.length ? (
          empty
        ) : (
          <div className="mc-customers">
            <DataTable
              label={m("customerList")}
              cols={columns.map((k) => m(k))}
              columnKeys={columns}
              rows={list.map((c) => {
                const owner = c.members.find((x) => x.owner),
                  shops = c.shops.filter((x) => !x.detached),
                  warn = shops.filter((x) => shopStatus(x) !== "active").length;
                const status = service(data, c);
                const nextTab =
                  status === "pending"
                    ? "members"
                    : ["soonService", "ended", "unopened"].includes(status)
                      ? "quotas"
                      : undefined;
                return {
                  id: c.id,
                  open: () => open(c),
                  cells: [
                    <button
                      key="organization"
                      data-customer={c.id}
                      className="mg-identity mc-org"
                      onClick={() => open(c)}
                    >
                      <Mark index={Number(c.id.slice(2)) - 1}>
                        {Array.from(c.name)[0]}
                      </Mark>
                      <span>
                        <strong>{c.name}</strong>
                        <small className="mc-org-meta">
                          <span>{c.id}</span>
                          <span>
                            {m(
                              c.origin === "self"
                                ? "originSelf"
                                : "originAdmin",
                            )}
                          </span>
                          {c.industry && (
                            <span>
                              {t.has("industries." + c.industry)
                                ? t("industries." + c.industry)
                                : c.industry}
                            </span>
                          )}
                        </small>
                      </span>
                    </button>,
                    nextTab ? (
                      <button
                        key="service"
                        type="button"
                        className="mc-state-action"
                        onClick={() => open(c, nextTab)}
                        title={m(
                          nextTab === "members" ? (c.invite ? "viewPending" : "members") : "openBalance",
                        )}
                      >
                        <ServiceBadge customer={c} />
                        <ChevronRight size={12} aria-hidden="true" />
                      </button>
                    ) : (
                      <ServiceBadge key="service" customer={c} />
                    ),
                    <Activity key="activity" n={c.live} />,
                    (() => {
                      const markets = c.countries?.length
                        ? c.countries
                        : c.country
                          ? [c.country]
                          : [];
                      const full = markets.map(marketName).join("、");
                      const short = !markets.length
                        ? "—"
                        : markets.length <= 2
                          ? full
                          : `${markets.slice(0, 2).map(marketName).join("、")} +${markets.length - 2}`;
                      return (
                        <span key="market" title={full || "—"}>
                          {short}
                        </span>
                      );
                    })(),
                    owner?.name ?? (
                      <span>
                        {m("pending")}
                        <small className="mg-sub">
                          {mask(c.invite?.email ?? c.revokedOwnerEmail ?? "")}
                        </small>
                      </span>
                    ),
                    <button
                      type="button"
                      key="stores"
                      className="mc-stores"
                      onClick={() => open(c, "shopAccess")}
                      title={
                        warn ? m("shopIssues", { n: warn }) : m("shopShort")
                      }
                      aria-label={
                        c.name +
                        " · " +
                        (warn ? m("shopIssues", { n: warn }) : m("shopShort"))
                      }
                    >
                      {shops.length}
                      {warn > 0 && (
                        <TriangleAlert size={14} aria-hidden="true" />
                      )}
                    </button>,
                    ...(internal ? [<Relations key="agencies" c={c} />] : []),
                    <Relations key="staff" c={c} staff />,
                    <div key="actions" className="mg-actions">
                      <button className="mg-link" onClick={() => open(c)}>
                        {m("details")}
                      </button>
                      <Enter c={c} short />
                      <button
                        type="button"
                        className="mc-row-disclosure"
                        aria-expanded={expandedRow === c.id}
                        onClick={() =>
                          setExpandedRow(expandedRow === c.id ? "" : c.id)
                        }
                      >
                        {m("marketAndTeam")}
                        <ChevronDown size={14} aria-hidden="true" />
                      </button>
                    </div>,
                  ],
                };
              })}
            />
          </div>
        )}
      </Panel>
      {create && can(data, id, "customers.create") && (
        <CreateCustomer close={() => setCreate(false)} />
      )}
    </ManagementPage>
  );
}
function CreateCustomer({ close }: { close: () => void }) {
  const { m, data, id, person } = useManagement(),
    f = useFrame(),
    internal = person?.org === platform,
    [profile, set] = useState(blankProfile),
    [email, setEmail] = useState(""),
    [groups, setGroups] = useState<string[]>([]),
    [agency, setAgency] = useState(internal ? "" : (person?.org ?? "")),
    [error, fail] = useState(""),
    [created, success] = useState<CustomerAccount>();
  const canAssign =
      can(data, id, "staff.manage") &&
      can(data, id, "customers.operate_workspace"),
    [assign, setAssign] = useState(canAssign);
  const invite =
    created &&
    data.customers.find((c) => c.id === created.id && !c.disabled && !c.voided)
      ?.invite;
  if (created)
    return (
      <Dialog
        key="success"
        title={m("created")}
        close={close}
        footer={
          <Button
            type="button"
            onClick={() => {
              close();
              f.go("customers", { customer: created.id, tab: "quotas" });
            }}
          >
            {m("configureNow")}
          </Button>
        }
      >
        <div className="mg-identity">
          <CheckCircle2 size={24} />
          <b>
            {created.name} · {created.id}
          </b>
        </div>
        {invite && invite.token === created.invite?.token ? (
          <>
            <p className="pref-note">{m("inviteEmailNote")}</p>
            <CopyInvite invite={invite} />
          </>
        ) : (
          <p role="status">{m("invitationChanged")}</p>
        )}
      </Dialog>
    );
  return (
    <Dialog
      title={m("newCustomer")}
      close={close}
      wide
      dirty={!!email || profile !== blankProfile || !!agency || !!groups.length}
      submit={m("newCustomer")}
      error={error}
      save={async () => {
        if (!emailOK(email.trim())) return fail(m("invalidEmail"));
        const result = await writeAccess(id, {
          type: "create",
          profile,
          email,
          groups,
          agency,
          assign,
        });
        if (!result.ok) fail(m(result.error));
        else success(result.data.customers[0]);
      }}
    >
      <ProfileFields
        {...{
          profile,
          set,
          groups,
          setGroups,
          email,
          setEmail,
          agency,
          setAgency,
        }}
      />
      {canAssign && (
        <label className="mg-switch">
          <input
            type="checkbox"
            checked={assign}
            onChange={(e) => setAssign(e.target.checked)}
          />
          {m("selfAssign")}
        </label>
      )}
    </Dialog>
  );
}
const customerTabs = [
  "profile",
  "shopAccess",
  "members",
  "quotas",
];
function Details({ c }: { c: CustomerAccount }) {
  const { data, id, m, person } = useManagement(),
    f = useFrame(),
    requested = useSearchParams().get("tab") ?? "",
    tab = customerTabs.includes(requested) ? requested : "profile",
    [action, setAction] = useState(""),
    [dirty, setDirty] = useLocaleState("customers-page-dirty", false),
    { leave, prompt } = useDiscard(dirty);
  const warnings = c.shops.filter((x) =>
    ["expired", "soonService"].includes(shopStatus(x)),
  ).length;
  const change = (k: string) => {
    if (tab !== k)
      leave(() => {
        setDirty(false);
        const url = new URL(location.href);
        if (k === "profile") url.searchParams.delete("tab");
        else url.searchParams.set("tab", k);
        window.history.replaceState(null, "", url.href);
      });
  };
  return (
    <ManagementPage
      page="customerList"
      title={c.name}
      parentLink={{ label: m("returnList"), open: () => f.go("customers") }}
      icon={
        <Mark index={Number(c.id.slice(2)) - 1}>{Array.from(c.name)[0]}</Mark>
      }
      metadata={
        <>
          <span className="mc-customer-id">{c.id}</span>
          <ServiceBadge customer={c} />
          <Activity n={c.live} />
        </>
      }
      action={
        <div className="mg-actions">
          <Enter c={c} />
          {can(data, id, "customers.toggle_status") && (
            <>
              <Button
                variant="outline"
                onClick={() => setAction(c.disabled ? "restore" : "disable")}
              >
                {m(c.disabled ? "restore" : "disable")}
              </Button>
              {voidable(c) && (
                <button className="mc-danger" onClick={() => setAction("void")}>
                  {m("void")}
                </button>
              )}
            </>
          )}
        </div>
      }
    >
      <div className="mc-customer-summary">
        <button
          type="button"
          aria-label={m("openBalance")}
          onClick={() => change("quotas")}
        >
          <Clock3 aria-hidden="true" />
          <span>
            <small>
              {m(person?.org === platform ? "live_duration" : "scopedMinutes")}
            </small>
            <strong>
              {m("minutes", {
                n: balance(
                  data,
                  c.id,
                  "live_duration",
                  person?.org === platform ? undefined : person?.org,
                ),
              })}
            </strong>
          </span>
          <ChevronRight size={15} />
        </button>
        <button type="button" onClick={() => change("shopAccess")}>
          <Store aria-hidden="true" />
          <span>
            <small>{m("shopAccess")}</small>
            <strong>
              {m("storeCount", {
                n: c.shops.filter((shop) => !shop.detached).length,
              })}
            </strong>
          </span>
          {warnings > 0 && (
            <em>
              <TriangleAlert size={13} />
              {m("shopIssues", { n: warnings })}
            </em>
          )}
          <ChevronRight size={15} />
        </button>
        <button type="button" onClick={() => change("members")}>
          {c.activated ? (
            <UsersRound aria-hidden="true" />
          ) : (
            <Mail aria-hidden="true" />
          )}
          <span>
            <small>{m("owner")}</small>
            <strong>
              {c.members.find((member) => member.owner)?.name || m("pending")}
            </strong>
          </span>
          <em>
            {!c.activated && !c.disabled
              ? m(c.invite ? "viewPending" : "members")
              : m("memberCount", { n: c.members.length })}
          </em>
          <ChevronRight size={15} />
        </button>
      </div>
      <Panel>
        <Tabs items={customerTabs} value={tab} change={change} />
        <div key={tab} className="mc-tab">
          <CustomerTab {...{ c, tab, dirty, setDirty, setAction }} />
        </div>
      </Panel>
      {prompt}
      {action && (
        <CustomerAction
          key={action}
          c={c}
          action={action}
          close={() => setAction("")}
        />
      )}
    </ManagementPage>
  );
}
