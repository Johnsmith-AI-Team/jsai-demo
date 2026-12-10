"use client";
import { DemoSelect } from "../../shared/components/demo-select";
import {
  ArrowRight,
  Headphones,
  ListChecks,
  Inbox,
  Clock3,
  TriangleAlert,
  ShieldCheck,
} from "lucide-react";
import { useState } from "react";
import { useTranslations } from "@ai-live/i18n/react";
import { Button } from "@ai-live/ui";
import {
  DataTable,
  ManagementPage,
  Dialog,
  SearchField,
  useManagement,
} from "../admin/management-ui";
import { Filter, options, Panel, FilterSummary } from "../admin/controls";
import { DateFilters } from "../admin/resources-page";
import {
  operationsAlerts,
  nextReview,
  canReview,
  isAdmin,
  reviewRows,
  selfReview,
} from "./access";
import { decide, reservationExpired, returned, type Action } from "./model";
import { editVoices } from "./store";
import {
  Badge,
  Back,
  MoreFilters,
  Pager,
  TrainingSteps,
  Tabs,
  Timeline,
  useVoiceRoute,
  useAuthor,
} from "./common";
import { PreviewSummary, Source, TestDrawer, useDictionary } from "./audio-ui";
import { statuses, type Application } from "./types";
import { useScenario } from "../../shared/scenario/scenario-context";
function Decision({ r }: { r: Application }) {
  const { data, id, person, time } = useManagement(),
    { notify } = useScenario(),
    t = useTranslations("voice");
  const [action, set] = useState<Action>(),
    [reason, write] = useState(""),
    [error, fail] = useState(""),
    [fault, simulate] = useState<Application["fault"]>(r.fault);
  const review = canReview(data, id, r.org),
    admin = isAdmin(data, id),
    self = selfReview(data, id, r),
    superUser = person?.role === "super";
  const actions: Action[] =
    r.status === "pending" && review
      ? ["approve", "reject"]
      : r.status === "exception" && review
        ? ["retry", "fail"]
        : admin && r.status === "ready"
          ? ["block"]
          : admin && r.status === "blocked"
            ? ["unblock"]
            : [];
  const required =
    action && ["reject", "fail", "block", "unblock"].includes(action);
  const last = r.events.at(-1)!;
  return (
    <aside className="vm-decision vm-stack" tabIndex={-1} id="voice-decision">
      <h2>{t(actions.length ? "decision" : "opsResult")}</h2>
      <Badge r={r} admin />
      <TrainingSteps r={r} />
      <small>
        {time(new Date(r.updated).toISOString())} ·{" "}
        {last.by.id === "system" ? t("system") : last.by.name}
      </small>
      {last.reason && <p className="vm-alert">{last.reason}</p>}
      {r.status === "failed" && !last.reason && (
        <p className="vm-alert">{t("trainingFatal")}</p>
      )}
      {r.status === "exception" && (
        <p className="vm-warn">
          TTS_TIMEOUT · {t("timeout")}
          <br />
          {t("retryCount")} · {r.retries}
        </p>
      )}
      {r.status === "blocked" && <p className="vm-alert">{t("blockedHint")}</p>}
      {r.status === "disabled" && <p>{t("disabledHint")}</p>}
      {self && r.status === "pending" && review && (
        <p className="vm-warn">{t(superUser ? "privileged" : "noSelf")}</p>
      )}
      {actions.map((a) => (
        <Button
          key={a}
          variant={a === "approve" || a === "retry" ? "default" : "outline"}
          disabled={
            self && r.status === "pending" && (!superUser || a === "reject")
          }
          onClick={() => {
            write("");
            fail("");
            set(a);
          }}
        >
          {t(a)}
        </Button>
      ))}
      {!actions.length && <small>{t("readonly")}</small>}
      {action && actions.includes(action) && (
        <Dialog
          title={t(action)}
          close={() => set(undefined)}
          danger={!!required}
          disabled={!!required && !reason.trim()}
          error={error && t(error)}
          submit={t(
            action === "reject"
              ? "confirmReject"
              : self && action === "approve"
                ? "privileged"
                : action,
          )}
          save={async () => {
            const e = await editVoices((s) => {
              const problem = decide(s, id, r.id, action, reason, Date.now());
              if (!problem && action === "approve")
                s.voices.requests.find((x) => x.id === r.id)!.fault = fault;
              return problem;
            });
            if (e) return fail(e);
            set(undefined);
            notify(t("applied"));
          }}
        >
          <div className="vm-stack">
            <p className={required ? "vm-warn" : "vm-note"}>
              {t(
                action === "approve"
                  ? "approveHint"
                  : action === "reject" || action === "fail"
                    ? "visibleReason"
                    : action === "retry"
                      ? "retryHint"
                      : action === "block"
                        ? "blockedHint"
                        : "confirmResume",
              )}
            </p>
            {action === "block" && (
              <p>
                {t("customImpact", {
                  live: r.live ?? 0,
                  planned: r.planned ?? 0,
                })}
              </p>
            )}
            {(action === "fail" || action === "reject") && (
              <p>
                {t(
                  reservationExpired(data, r.id)
                    ? "expiredWarning"
                    : "refundHint",
                )}
              </p>
            )}
            {action === "approve" && (
              <label>
                {t("simulation")}
                <DemoSelect
                  value={fault ?? ""}
                  onChange={(e) =>
                    simulate(e.target.value as Application["fault"])
                  }
                >
                  <option value="">{t("success")}</option>
                  {options(["timeout", "fatal"], (k) => t(k))}
                </DemoSelect>
              </label>
            )}
            {action !== "retry" && (
              <label>
                {t(
                  action === "approve"
                    ? "reviewNote"
                    : action === "reject"
                      ? "rejectReason"
                      : action === "fail"
                        ? "failReason"
                        : "reason",
                )}{" "}
                · {reason.length}/500
                <textarea
                  maxLength={500}
                  required={required}
                  rows={4}
                  value={reason}
                  onChange={(e) => write(e.target.value)}
                />
              </label>
            )}
          </div>
        </Dialog>
      )}
    </aside>
  );
}
function ReviewDetail({
  r,
  back,
  request,
  pending,
  next,
}: {
  next: (id: string) => void;
  pending?: Application[];
  r: Application;
  back: () => void;
  request: string;
}) {
  const { data, id, name, time } = useManagement(),
    dict = useDictionary(),
    t = useTranslations("voice"),
    author = useAuthor();
  const [test, show] = useState(false),
    [batch, select] = useState(request);
  const history = data.voices.requests.filter(
      (x) => x.org === r.org && x.voice === r.voice,
    ),
    x = history.find((x) => x.id === batch) ?? r;
  const a = data.agencies.find((a) => a.ids.includes(x.org));
  const agency = x.author.org !== x.org;
  const upcoming = pending && nextReview(pending, r.id);
  function jump(id: string) {
    const el = document.getElementById(id);
    el?.focus({ preventScroll: true });
    el?.scrollIntoView({
      block: "start",
      behavior: matchMedia("(prefers-reduced-motion: reduce)").matches
        ? "instant"
        : "smooth",
    });
  }
  return (
    <section className="v-admin vm-stack" data-testid="review-detail">
      <div className="vm-review-nav">
        <Back label={t("backQueue")} onClick={back} />
        <div className="vm-line vm-review-shortcuts">
          <button
            className="mg-link"
            type="button"
            onClick={() => jump("voice-original")}
          >
            <Headphones size={15} />
            {t("jumpAudio")}
          </button>
          {x === r && (
            <button
              className="mg-link"
              type="button"
              onClick={() => jump("voice-decision")}
            >
              <ListChecks size={15} />
              {t("jumpDecision")}
            </button>
          )}
        </div>
        {pending && (
          <div className="vm-line vm-next" role="status">
            <small>
              {t(pending.length ? "reviewLeft" : "finishReview", {
                n: pending.length,
              })}
            </small>
            {upcoming && (
              <button
                className="mg-link"
                type="button"
                onClick={() => next(upcoming.id)}
                title={upcoming.name}
              >
                {t("nextReview")}
                <ArrowRight size={14} />
              </button>
            )}
          </div>
        )}
      </div>
      <div className="vm-review">
        <Panel title={x.name} action={<Badge r={x} admin />}>
          <div className="vm-stack vm-padding">
            {history.length > 1 && (
              <label>
                {t("otherAttempts")}
                <DemoSelect
                  searchable
                  value={x.id}
                  onChange={(e) => select(e.target.value)}
                >
                  {history.map((h) => (
                    <option key={h.id} value={h.id}>
                      {h.name} · {h.id}
                    </option>
                  ))}
                </DemoSelect>
              </label>
            )}
            <section
              className="vm-review-source vm-stack"
              id="voice-original"
              tabIndex={-1}
            >
              <h2>
                <Headphones size={17} />
                {t("sourceAudio")}
              </h2>
              <Source key={x.id} clip={x.clip} />
            </section>
            <h2 className="vm-detail-title">
              <ShieldCheck size={17} />
              {t("info")}
            </h2>
            <dl className="mg-facts">
              {Object.entries({
                id: x.id,
                name: x.name,
                org: name(x.org) + " · " + x.org,
                agent: a?.name ?? "—",
                by:
                  author(x.author, true, x.org) +
                  (agency ? " · " + t("onBehalf") : ""),
                timestamp: time(new Date(x.at).toISOString()),
                credit: t(
                  x.expiredReturn
                    ? "expiredReturn"
                    : returned(x.status) || x.status === "closed"
                      ? "refunded"
                      : ["ready", "disabled", "blocked"].includes(x.status)
                        ? "settled"
                        : "charged",
                ),
                gender: t(x.gender),
                lang: dict.lang(x.lang),
                description: x.description || "—",
                consent:
                  t("confirmed") +
                  " · " +
                  time(new Date(x.at).toISOString()) +
                  " · " +
                  x.author.name,
              }).map(([k, value]) => (
                <div key={k}>
                  <dt>{t(k)}</dt>
                  <dd>{value}</dd>
                </div>
              ))}
            </dl>
            {x.status === "ready" && (
              <>
                <div className="vm-between">
                  <PreviewSummary v={x} codes={Object.keys(x.previews)} />
                  {canReview(data, id, r.org) && (
                    <button className="mg-link" onClick={() => show(true)}>
                      {t("test")}
                    </button>
                  )}
                </div>
                {test && canReview(data, id, r.org) && (
                  <TestDrawer v={x} close={() => show(false)} />
                )}
              </>
            )}
            <h2>{t("history")}</h2>
            {history.map((h) => (
              <section key={h.id}>
                <b>
                  {h.name} · {h.id}
                </b>
                <Timeline r={h} admin />
              </section>
            ))}
          </div>
        </Panel>
        {x === r ? (
          <Decision key={r.id + r.status} r={r} />
        ) : (
          <aside className="vm-decision">{t("readonly")}</aside>
        )}
      </div>
    </section>
  );
}
export function AdminReviews() {
  const { data, id, person, time, day, name } = useManagement(),
    dict = useDictionary(),
    t = useTranslations("voice"),
    { q, update } = useVoiceRoute(),
    author = useAuthor();
  const [alerts, showAlerts] = useState(false),
    [selectedFilters, set] = useState<Record<string, string>>({}),
    [start, setStart] = useState(""),
    [end, setEnd] = useState(""),
    [page, setPage] = useState(1),
    [pageSize, setPageSize] = useState(20);
  const tab = q.get("tab") === "all" ? "all" : "todo";
  const messages = operationsAlerts(data, id);
  const todo = reviewRows(data, id, true),
    all = reviewRows(data, id, false);
  const request = q.get("request"),
    r = all.find(
      (r) =>
        r.id === request ||
        data.voices.requests.some(
          (h) => h.voice === r.voice && h.id === request,
        ),
    );
  const back = () => update({ request: null }),
    open = (id: string) => update({ request: id });
  const filters = dict.activeFilters(selectedFilters);
  const put = (k: string, v: string) => {
      set({ ...filters, [k]: v });
      setPage(1);
    },
    reset = () => {
      set({});
      setStart("");
      setEnd("");
      setPage(1);
    };
  const agency = (org: string) =>
    data.agencies.find((a) => a.ids.includes(org));
  const matching = (tab === "todo" ? todo : all).filter((x) => {
    const date = day(new Date(x.at).toISOString());
    return (
      [x.id, x.name, x.org, name(x.org)]
        .join(" ")
        .toLowerCase()
        .includes(filters.search?.trim().toLowerCase() ?? "") &&
      (!filters.agent || agency(x.org)?.id === filters.agent) &&
      (!filters.lang || x.lang === filters.lang) &&
      (!filters.gender || x.gender === filters.gender) &&
      (!start || date >= start) &&
      (!end || date <= end)
    );
  });
  const rows = matching.filter(
    (x) => !filters.status || filters.status === x.status,
  );
  const totalPages = Math.max(1, Math.ceil(rows.length / pageSize));
  const currentPage = Math.min(page, totalPages);
  const pageRows = rows.slice(
    (currentPage - 1) * pageSize,
    currentPage * pageSize,
  );
  const eligible = rows.filter(
    (x) =>
      canReview(data, id, x.org) &&
      (x.status !== "pending" ||
        !selfReview(data, id, x) ||
        person?.role === "super"),
  );
  const first = eligible[0];
  return (
    <ManagementPage
      page="voice-review"
      title={t("voice-review")}
      action={
        !request &&
        messages.length > 0 && (
          <Button variant="outline" onClick={() => showAlerts(true)}>
            {t("operationAlerts")}
          </Button>
        )
      }
    >
      {alerts && messages.length > 0 && (
        <Dialog title={t("operationAlerts")} close={() => showAlerts(false)}>
          <div className="vm-stack">
            <small>{t("groupNote")}</small>
            {messages.map(({ r, event }, index) => (
              <section
                className={event.kind === "pending" ? "vm-note" : "vm-warn"}
                key={r.id + "-" + index}
              >
                <div className="vm-between">
                  <strong>
                    {t(event.kind)} · {r.name}
                  </strong>
                  <small>{time(new Date(event.at).toISOString())}</small>
                </div>
                <p>
                  {name(r.org)} · {agency(r.org)?.name ?? "—"}
                </p>
                {event.kind === "pending" ? (
                  <p>
                    {t(r.gender)} · {dict.lang(r.lang)} ·{" "}
                    {author(r.author, true, r.org)}
                  </p>
                ) : (
                  <p>
                    {event.reason ||
                      t(
                        event.kind === "exception"
                          ? "timeout"
                          : "trainingFatal",
                      )}{" "}
                    ·{" "}
                    {t(
                      event.kind === "failed"
                        ? r.expiredReturn
                          ? "expiredReturn"
                          : "refunded"
                        : "charged",
                    )}
                  </p>
                )}
                <button
                  type="button"
                  className="mg-link"
                  onClick={() => {
                    showAlerts(false);
                    open(r.id);
                  }}
                >
                  {t("details")} · {r.id}
                </button>
              </section>
            ))}
          </div>
        </Dialog>
      )}
      {request ? (
        r ? (
          <ReviewDetail
            key={request}
            request={request}
            r={r}
            back={back}
            next={open}
            pending={
              tab === "todo" && canReview(data, id, r.org)
                ? eligible
                : undefined
            }
          />
        ) : (
          <>
            <Back label={t("backQueue")} onClick={back} />
            <p>{t("forbidden")}</p>
          </>
        )
      ) : (
        <Panel>
          <div className="vm-tabs">
            <Tabs
              active={tab}
              choose={(v) => {
                if (v === tab) return;
                update({ tab: v === "all" ? "all" : null });
                reset();
              }}
              label={t("voice-review")}
              items={[
                {
                  id: "todo",
                  label: (
                    <>
                      {t("todo")}{" "}
                      <span className="vm-count">{todo.length}</span>
                    </>
                  ),
                },
                { id: "all", label: t("allCustom") },
              ]}
            />
          </div>
          {tab === "todo" && (
            <div
              className="vm-view-strip vm-queue-strip"
              role="group"
              aria-label={t("status")}
            >
              {[
                { value: "", label: "allTasks", icon: Inbox },
                { value: "exception", label: "exception", icon: TriangleAlert },
                { value: "pending", label: "pending", icon: Clock3 },
              ].map(({ value, label, icon: Icon }) => (
                <button
                  type="button"
                  key={label}
                  aria-pressed={(filters.status || "") === value}
                  onClick={() => put("status", value)}
                >
                  <Icon size={15} />
                  {t(label)}
                  <span>
                    {value
                      ? matching.filter((x) => x.status === value).length
                      : matching.length}
                  </span>
                </button>
              ))}
              {first && (
                <button
                  type="button"
                  className="vm-open-first"
                  onClick={() => open(first.id)}
                >
                  {t("startReview")}
                  <ArrowRight size={15} />
                </button>
              )}
            </div>
          )}
          <div className="mg-tools mc-tools vm-tools">
            <SearchField
              value={filters.search ?? ""}
              onChange={(v) => put("search", v)}
              label={t("adminSearch")}
            />
            <MoreFilters
              desktop
              count={
                [
                  filters.agent,
                  filters.lang,
                  filters.gender,
                  tab === "all" && filters.status,
                  start,
                  end,
                ].filter(Boolean).length
              }
            >
              {(["agent", "lang", "gender", "status"] as const)
                .filter((k) => k !== "status" || tab === "all")
                .map((k) => (
                  <Filter
                    key={k}
                    searchable={k === "agent" || k === "lang" || undefined}
                    label={t(k)}
                    value={filters[k] ?? ""}
                    set={(v) => put(k, v)}
                  >
                    {k === "lang"
                      ? dict.options("languages")
                      : k === "agent"
                        ? options(
                            data.agencies
                              .filter((a) =>
                                all.some((x) => a.ids.includes(x.org)),
                              )
                              .map((a) => a.id),
                            name,
                          )
                        : options(
                            k === "gender"
                              ? ["female", "male"]
                              : tab === "todo"
                                ? ["pending", "exception"]
                                : statuses,
                            (x) => t(x),
                          )}
                  </Filter>
                ))}
              <DateFilters
                start={start}
                setStart={(v) => {
                  setStart(v);
                  setPage(1);
                }}
                end={end}
                setEnd={(v) => {
                  setEnd(v);
                  setPage(1);
                }}
              />
            </MoreFilters>
            {(start || end || Object.values(filters).some(Boolean)) && (
              <FilterSummary count={rows.length} clear={reset} />
            )}
          </div>
          <div className="v-admin vm-table vm-queue-table">
            <DataTable
              key={tab}
              label={t("voice-review")}
              cols={[
                "name",
                "org",
                "by",
                "sourceAudio",
                "status",
                "timestamp",
                "updated",
                "operations",
              ].map((k) => t(k))}
              rows={pageRows.map((x) => ({
                id: x.id,
                open: () => open(x.id),
                cells: [
                  <div key="name" className="vm-pair">
                    <button
                      data-voice-row={x.id}
                      className="mg-link"
                      onClick={() => open(x.id)}
                    >
                      {x.name}
                    </button>
                    <small>{x.id}</small>
                  </div>,
                  <span className="vm-pair" key="org">
                    {name(x.org)} · {x.org}
                    <small>{agency(x.org)?.name ?? "—"}</small>
                  </span>,
                  <span key="by" className="vm-pair">
                    {author(x.author, true, x.org)}
                    <small>
                      {t(x.gender)} · {dict.lang(x.lang)}
                    </small>
                  </span>,
                  <Source key="source" clip={x.clip} compact />,
                  <div key="status" className="vm-pair">
                    <Badge r={x} admin />
                    {x.status === "ready" ? (
                      <PreviewSummary v={x} codes={Object.keys(x.previews)} />
                    ) : (
                      <small className="vm-ellipsis">
                        {x.status === "exception"
                          ? t("timeout")
                          : x.events.at(-1)?.reason}
                      </small>
                    )}
                  </div>,
                  time(new Date(x.at).toISOString()),
                  time(new Date(x.updated).toISOString()),
                  <button
                    key="view"
                    className="mg-link"
                    onClick={() => open(x.id)}
                  >
                    {t("details")}
                  </button>,
                ],
              }))}
            />
            <Pager
              total={rows.length}
              page={currentPage}
              size={pageSize}
              onPage={setPage}
              onSize={setPageSize}
            />
          </div>
        </Panel>
      )}
    </ManagementPage>
  );
}
