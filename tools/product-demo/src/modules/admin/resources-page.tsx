"use client";
import { DemoSelect } from "../../shared/components/demo-select";
import { useLocaleState } from "./locale-state";
import { useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { Button, Input } from "@ai-live/ui";
import { AudioLines, Clock3, Radio, UserRound, ArrowRight } from "lucide-react";
import {
  agencyOn,
  can,
  platform,
  scopeIds,
  type CustomerAccount,
} from "../../shared/scenario/admin-access-model";
import {
  assigned,
  balance,
  expiry,
  move,
  movementVersion,
  kinds,
  today,
  type Kind,
  type Movement,
} from "../../shared/scenario/entitlements";
import {
  DataTable,
  Dialog,
  ManagementPage,
  Mark,
  SearchField,
  useManagement,
} from "./management-ui";
import { useFrame } from "../../shared/components/frame-context";
import { Filter, FilterSummary, options, Panel, Tabs } from "./controls";

function useQuota() {
  const ctx = useManagement(),
    { data, id, person, m } = ctx,
    org = person?.org ?? platform,
    direct = org === platform,
    from = direct ? undefined : org;
  const permitted = can(
    data,
    id,
    direct ? "resources.grant" : "resources.allocate",
  );
  const value = (to: string, k: Kind) =>
    balance(data, to, k, from) +
    (k === "live_concurrency" ? assigned(data, to) : 0);
  const display = (to: string, k: Kind) => {
    const n = value(to, k),
      until = expiry(data, to, k, from),
      c = data.customers.find((c) => c.id === to);
    const used = c
      ? direct
        ? c.live
        : c.streams.filter((x) => x === org).length
      : assigned(data, to);
    return (
      <div className="mc-value">
        <strong key={k === "live_concurrency" ? used + "/" + n : n}>
          {k === "live_concurrency"
            ? used + " / " + n
            : k === "live_duration"
              ? m("minutes", { n })
              : n}
        </strong>
        {k === "live_concurrency" && (
          <span
            className="mc-quota-meter"
            data-full={n > 0 && used >= n}
            aria-hidden="true"
          >
            <i
              style={{
                width: Math.min(100, (100 * used) / Math.max(1, n)) + "%",
              }}
            />
          </span>
        )}
        {until && (
          <small className="mg-sub" title={m("datesThrough", { date: until })}>
            {until}
          </small>
        )}
      </div>
    );
  };
  return { ...ctx, org, direct, permitted, display };
}
function QuotaCards({ to }: { to: string }) {
  const { m, data, direct, org } = useQuota(),
    ownSource = !direct && to !== org ? org : undefined,
    icons = [Radio, Clock3, AudioLines, UserRound];
  return (
    <div className="mc-cards">
      {kinds.map((k, i) => {
        const Icon = icons[i]!,
          n = balance(data, to, k, ownSource),
          allocated = assigned(data, to);
        return (
          <section key={k} className="mc-quota-card">
            {i === 0 && to === org && (
              <svg
                viewBox="0 0 38 38"
                className="mc-pool-ring"
                aria-hidden="true"
              >
                <circle cx={19} cy={19} r={16} />
                <circle
                  cx={19}
                  cy={19}
                  r={16}
                  pathLength={100}
                  strokeDasharray={100}
                  strokeDashoffset={
                    100 - (100 * allocated) / Math.max(1, n + allocated)
                  }
                />
              </svg>
            )}
            <span>
              <Icon size={17} />
              {m(k)}
            </span>
            <strong key={i === 0 ? n + "/" + allocated : n}>
              {i === 1 ? m("minutes", { n }) : n + (i === 0 ? allocated : 0)}
            </strong>
            <small>
              {i === 0
                ? data.agencies.some((a) => a.id === to)
                  ? m("distributed", { n: allocated })
                  : m("streams", {
                      n: ownSource
                        ? (data.customers
                            .find((c) => c.id === to)
                            ?.streams.filter((x) => x === org).length ?? 0)
                        : (data.customers.find((c) => c.id === to)?.live ?? 0),
                    })
                : n
                  ? expiry(data, to, k, ownSource) || m("noExpiry")
                  : "—"}
            </small>
          </section>
        );
      })}
    </div>
  );
}
export function ResourcesPage() {
  const { data, m, id, person, org, direct, display, permitted, name } =
      useQuota(),
    q = useSearchParams();
  const ledgerTarget =
    q.get("ledgerOrg") ??
    (q.get("tab") === "ledger" ? (q.get("org") ?? "") : "");
  const ledgerAnchor = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!direct && ledgerTarget) ledgerAnchor.current?.focus();
  }, [direct, ledgerTarget]);
  const [tab, select] = useLocaleState(
      "resources-page-tab",
      ledgerTarget ? "ledger" : "quotaOverview",
    ),
    [type, setType] = useLocaleState("resources-page-type", ""),
    [search, find] = useLocaleState("orgSearch", q.get("org") ?? ""),
    [to, edit] = useState("");
  const ids = scopeIds(data, id),
    agencies = direct && person?.all ? data.agencies.map((a) => a.id) : [];
  const rows = [...ids, ...agencies].filter(
    (x) =>
      (name(x) + " " + x).toLowerCase().includes(search.trim().toLowerCase()) &&
      (!type || (type === "agencyOrg") === agencies.includes(x)),
  );
  return (
    <ManagementPage page="resources">
      {!direct && (
        <>
          <strong>
            {m("available")} · {name(org)}
          </strong>
          <QuotaCards to={org} />
        </>
      )}
      <Panel>
        {direct && (
          <Tabs
            items={["quotaOverview", "ledger"]}
            value={tab}
            change={select}
          />
        )}
        {!direct || tab === "quotaOverview" ? (
          <>
            <div className="mg-tools mc-tools">
              <SearchField
                value={search}
                onChange={find}
                label={m("searchOrg")}
              />
              {direct && (
                <Filter
                  label={m("organizationType")}
                  value={type}
                  set={setType}
                >
                  {options(["customerOrg", "agencyOrg"], m)}
                </Filter>
              )}
              {(type || search) && (
                <FilterSummary
                  count={rows.length}
                  clear={() => {
                    find("");
                    setType("");
                  }}
                />
              )}
            </div>
            <DataTable
              label={m("quotaOverview")}
              cols={["target", ...kinds, "operation"].map((k) => m(k))}
              rows={rows.map((x) => {
                const a = data.agencies.find((a) => a.id === x),
                  disabled = a
                    ? !agencyOn(a)
                    : data.customers.find((c) => c.id === x)?.disabled;
                return {
                  id: x,
                  cells: [
                    <div
                      key="organization"
                      className="mg-identity mc-quota-org"
                    >
                      <Mark index={a ? 1 : 0}>{Array.from(name(x))[0]}</Mark>
                      <span>
                        <b>{name(x)}</b>
                        <small className="mg-sub">
                          {m(a ? "agencyOrg" : "customerOrg")} · {x}
                        </small>
                      </span>
                    </div>,
                    ...kinds.map((k) => display(x, k)),
                    permitted && !disabled ? (
                      <button className="mg-link" onClick={() => edit(x)}>
                        {m(direct ? "quotaActions" : "agencyActions")}
                      </button>
                    ) : (
                      "—"
                    ),
                  ],
                };
              })}
            />
          </>
        ) : (
          <Ledger initialTarget={ledgerTarget} />
        )}
      </Panel>
      {!direct && (
        <Panel title={m("companyLedger")}>
          <div
            ref={ledgerAnchor}
            tabIndex={-1}
            aria-label={m("companyLedger")}
            role="region"
          >
            <Ledger initialTarget={ledgerTarget} />
          </div>
        </Panel>
      )}
      {to && (ids.includes(to) || agencies.includes(to)) && permitted && (
        <QuotaDialog to={to} close={() => edit("")} />
      )}
    </ManagementPage>
  );
}
export function CustomerQuotas({ c }: { c: CustomerAccount }) {
  const { m, permitted, direct, data, id } = useQuota(),
    frame = useFrame(),
    [open, set] = useState(false);
  return (
    <>
      <div className="mc-pad">
        <QuotaCards to={c.id} />
      </div>
      <div className="mg-panel-head">
        <h2>{m("recentLedger")}</h2>
        <div className="mg-actions">
          {can(data, id, "resources.view") && (
            <button
              type="button"
              className="mg-link"
              onClick={() =>
                frame.go("resources", { org: c.id, tab: "ledger" })
              }
            >
              {m("fullLedger")}
              <ArrowRight size={14} />
            </button>
          )}
          {permitted && !c.disabled && (
            <Button onClick={() => set(true)}>
              {m(direct ? "quotaActions" : "agencyActions")}
            </Button>
          )}
        </div>
      </div>
      <Ledger customer={c.id} />
      {open && permitted && <QuotaDialog to={c.id} close={() => set(false)} />}
    </>
  );
}
function QuotaDialog({ to, close }: { to: string; close: () => void }) {
  const { data, name, m, direct, org, run, permitted, id, person } = useQuota();
  const [action, choose] = useState<Movement["action"]>(
      direct ? "grant" : "allocate",
    ),
    [kind, pick] = useState<Kind>("live_duration"),
    [qty, setQty] = useState(""),
    [reason, setReason] = useState(""),
    [until, setDate] = useState(""),
    [error, fail] = useState(""),
    [confirmed, confirm] = useState<Movement>();
  const capacity = kind === "live_concurrency",
    before =
      balance(data, to, kind, org) +
      (capacity && direct ? assigned(data, to) : 0),
    amount = Number(qty),
    after =
      action === "adjust"
        ? amount
        : before + (action === "reclaim" ? -amount : amount);
  const actionOptions = direct
    ? ["grant", "adjust", "reclaim"]
    : ["allocate", "reclaim"];
  const limit = expiry(data, org, kind);
  const customer = data.customers.find((c) => c.id === to);
  const allowed =
    permitted &&
    (customer
      ? !customer.disabled && scopeIds(data, id).includes(to)
      : direct &&
        person?.all &&
        data.agencies.some((a) => a.id === to && agencyOn(a)));
  const pool = balance(data, org, kind),
    poolAfter = pool + before - after;
  const version = movementVersion(data, org, to, kind);
  const cmd: Movement = {
    type: "quota",
    to,
    kind,
    action,
    amount,
    until: action === "reclaim" ? "" : until,
    reason,
    expected: before,
    expectedLots: version,
  };
  const changed = confirmed && confirmed.expectedLots !== version;
  const total = balance(data, to, kind),
    totalAfter = total + after - before;
  const validate = qty
    ? move(
        {
          ...data,
          lots: structuredClone(data.lots),
          customers: customer ? [{ ...customer }] : [],
          ledger: [],
        },
        org,
        id,
        { ...cmd, reason: "preview" },
        new Date().toISOString(),
        "preview",
      )
    : "";
  const waiting =
    validate === "invalidQuota" &&
    kind === "live_duration" &&
    !cmd.until &&
    action !== "reclaim" &&
    Number.isSafeInteger(amount) &&
    amount > 0;
  const invalid = !allowed
    ? "denied"
    : changed
      ? "quotaChanged"
      : waiting
        ? ""
        : validate;
  const result = !!qty && !invalid && Number.isSafeInteger(after) && after >= 0;
  const overLimit =
    capacity &&
    customer &&
    result &&
    customer.live > totalAfter &&
    after < before;
  const preview = (label: string, from: number, toValue: number) => (
    <div>
      <small>{label}</small>
      <strong>{from}</strong>
      <ArrowRight size={16} />
      <b key={result ? toValue : "empty"}>{result ? toValue : "—"}</b>
    </div>
  );
  return (
    <Dialog
      title={m(direct ? "quotaActions" : "agencyActions") + " · " + name(to)}
      close={close}
      dirty={!!qty || !!reason || !!until}
      submit={m(confirmed ? "confirm" : "next")}
      disabled={!!invalid}
      danger={!!confirmed && (action === "reclaim" || after < before)}
      error={invalid ? m(invalid) : error}
      footer={
        confirmed && (
          <Button
            type="button"
            variant="outline"
            onClick={() => {
              confirm(undefined);
              fail("");
            }}
          >
            {m("back")}
          </Button>
        )
      }
      save={async () => {
        if (!confirmed) {
          if (!reason.trim()) return fail(m("invalidQuota"));
          confirm(cmd);
          fail("");
          return;
        }
        const err = await run(confirmed);
        if (err) {
          fail(err);
          confirm(undefined);
        } else close();
      }}
    >
      {confirmed ? (
        <div className="mc-quota-step mc-stack" key="review">
          <b>
            {m(action)} · {m(kind)}
          </b>
          <p>
            {name(to)} · {to}
          </p>
          <p>
            {confirmed.until || "—"}　{reason}
          </p>
        </div>
      ) : (
        <div
          key="edit"
          className="mc-quota-step mc-stack"
          onChange={() => fail("")}
        >
          <div className="mg-two">
            <label>
              {m("action")}
              <DemoSelect
                value={action}
                onChange={(e) => {
                  const a = e.target.value as Movement["action"];
                  choose(a);
                  if (a === "adjust") pick("live_concurrency");
                  setDate("");
                }}
              >
                {options(actionOptions, m)}
              </DemoSelect>
            </label>
            <label>
              {m("quotaKind")}
              <DemoSelect
                value={kind}
                disabled={action === "adjust"}
                onChange={(e) => {
                  pick(e.target.value as Kind);
                  setDate("");
                }}
              >
                {options(kinds, m)}
              </DemoSelect>
            </label>
          </div>
          <small>
            {action === "reclaim"
              ? m("sourceOnly")
              : direct
                ? m("noWallet")
                : m("available") +
                  " · " +
                  balance(data, org, kind) +
                  "　" +
                  m("sourceLimit") +
                  " · " +
                  (limit || m("noExpiry"))}
          </small>
          <div className="mg-two">
            <label>
              {m(action === "adjust" ? "live_concurrency" : "amount")}
              <Input
                required
                type="number"
                step={1}
                min={action === "adjust" ? 0 : 1}
                value={qty}
                onChange={(e) => setQty(e.target.value)}
              />
            </label>
            {action !== "reclaim" && (
              <label>
                {m("expiry")}
                <input
                  type="date"
                  min={today()}
                  required={kind === "live_duration"}
                  value={until}
                  onChange={(e) => setDate(e.target.value)}
                />
              </label>
            )}
          </div>
          <label>
            {m("reason")} *
            <textarea
              required
              value={reason}
              onChange={(e) => setReason(e.target.value)}
            />
          </label>
        </div>
      )}
      <div
        className="mc-quota-preview"
        aria-live="polite"
        aria-atomic="true"
        data-warning={!!invalid || !!overLimit}
      >
        {preview(m("resourceSourceBalance"), before, after)}
        {!direct && preview(m("available"), pool, poolAfter)}
        {direct &&
          customer &&
          total !== before &&
          preview(m("totalAfter"), total, totalAfter)}
        {result && !direct && (
          <span className="mc-balance" aria-hidden="true">
            <i
              style={{
                transform:
                  "scaleX(" +
                  after /
                    Math.max(1, before, after, !direct ? pool + before : 0) +
                  ")",
              }}
            />
          </span>
        )}
        {overLimit && <p>{m("overLimitWarning", { n: customer.live })}</p>}
      </div>
    </Dialog>
  );
}
export function DateFilters({
  start,
  end,
  setStart,
  setEnd,
}: {
  start: string;
  end: string;
  setStart: (v: string) => void;
  setEnd: (v: string) => void;
}) {
  const { m } = useManagement();
  return (
    <>
      <input
        aria-label={m("fromDate")}
        type="date"
        max={end}
        value={start}
        onChange={(e) => setStart(e.target.value)}
      />
      <span>–</span>
      <input
        aria-label={m("toDate")}
        type="date"
        min={start}
        value={end}
        onChange={(e) => setEnd(e.target.value)}
      />
      {start && end && start > end && (
        <div className="mc-range-error" role="alert">
          {m("rangeInvalid")}
          <button
            type="button"
            className="mg-link"
            onClick={() => {
              setStart(end);
              setEnd(start);
            }}
          >
            {m("swapDates")}
          </button>
        </div>
      )}
    </>
  );
}
function Ledger({
  customer,
  initialTarget = "",
}: {
  customer?: string;
  initialTarget?: string;
}) {
  const { data, m, time, day, name, direct, org, person, id } = useQuota(),
    [to, setTo] = useLocaleState("resources-page-to", initialTarget),
    [kind, setKind] = useLocaleState("resources-page-kind", ""),
    [action, setAction] = useLocaleState("resources-page-action", ""),
    [start, setStart] = useLocaleState("resources-page-start", ""),
    [end, setEnd] = useLocaleState("resources-page-end", "");
  const scope = scopeIds(data, id),
    pool = data.ledger.filter((x) =>
      direct
        ? person?.all || scope.includes(x.to)
        : x.to === org || (x.from === org && scope.includes(x.to)),
    );
  const rows = pool.filter((x) =>
    customer
      ? x.to === customer
      : (!to || to === x.to) &&
        (!kind || kind === x.kind) &&
        (!action || action === x.action) &&
        (!start || day(x.at) >= start) &&
        (!end || day(x.at) <= end),
  );
  return (
    <>
      {!customer && (
        <div className="mg-tools mc-tools">
          <Filter searchable label={m("target")} value={to} set={setTo}>
            {options(
              [
                ...new Set([
                  ...(to && scope.includes(to) ? [to] : []),
                  ...pool.map((x) => x.to),
                ]),
              ],
              name,
            )}
          </Filter>
          <Filter label={m("quotaKind")} value={kind} set={setKind}>
            {options(kinds, m)}
          </Filter>
          <Filter label={m("action")} value={action} set={setAction}>
            {options(
              [
                "grant",
                "allocate",
                "adjust",
                "reclaim",
                "reserve",
                "consume",
                "expire",
                "refund",
              ],
              m,
            )}
          </Filter>
          <DateFilters {...{ start, setStart, end, setEnd }} />
          {(to || kind || action || start || end) && (
            <FilterSummary
              count={rows.length}
              clear={() => {
                setTo("");
                setKind("");
                setAction("");
                setStart("");
                setEnd("");
              }}
            />
          )}
        </div>
      )}
      <DataTable
        label={m("ledger")}
        cols={[
          "time",
          "actor",
          "source",
          "target",
          "quotaKind",
          "action",
          "amount",
          "before",
          "after",
          "expiry",
          "reason",
        ].map((k) => m(k))}
        rows={rows.slice(0, customer ? 10 : undefined).map((x) => ({
          id: x.id,
          cells: [
            time(x.at),
            x.actor === "system"
              ? name(x.actor)
              : direct ||
                  data.people.some((p) => p.id === x.actor && p.org === org)
                ? name(x.actor)
                : name(x.from === platform ? platform : x.to),
            name(x.from),
            name(x.to),
            m(x.kind),
            m(x.action),
            x.amount > 0 ? "+" + x.amount : x.amount,
            x.before,
            x.after,
            x.until || "—",
            [x.reason, x.anchorBatch].filter(Boolean).join(" · ") || "—",
          ],
        }))}
      />
    </>
  );
}
