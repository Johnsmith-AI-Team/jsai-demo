"use client";
import { CircleAlert, Clock3, Send, Check, X, Film } from "lucide-react";
import Link from "next/link";
import { useLocale } from "@ai-live/i18n/react";
import { useRef, useState } from "react";
import {
  DataTable,
  Dialog,
  ManagementPage,
  SearchField,
  useManagement,
} from "../admin/management-ui";
import { Filter, options, Panel } from "../admin/controls";
import { Tabs, useVoiceRoute, useAuthor, timecode } from "../voices/common";
import { PageState } from "../../shared/components/ui";
import { activePerson, can } from "../../shared/scenario/admin-access-model";
import { administrator, canInspect, reviewer, reviewQueue } from "./access";
import {
  Action,
  Confirm,
  Field,
  State,
  Thumbnail,
  useText,
  useWrite,
} from "./common";
import { FaultSelect, TrainingParams, hostImage } from "./media-ui";
import { adminAction, trainingChecks, type ReviewCommand } from "./training";
import {
  active,
  available,
  cloneStatus,
  effective,
  gb,
  locked,
  nextPendingClip,
  splitJobs,
} from "./rules";
import type { Batch, Clone, Config, Fault } from "./types";
import { configVersion } from "./training";
import { ReviewPlayer } from "./review-player";

export function CloneReview() {
  const locale = useLocale();
  const { data, id, name, time, day } = useManagement(),
    { q, update } = useVoiceRoute(),
    t = useText(),
    write = useWrite(),
    author = useAuthor();
  const [search, find] = useState(""),
    [status, filter] = useState(""),
    [agency, setAgency] = useState(""),
    [kind, setKind] = useState(""),
    [start, from] = useState(""),
    [end, to] = useState("");
  const [confirm, ask] = useState<{
    a: Clone;
    op: "lip" | "block" | "unblock";
  }>();
  const queue = reviewQueue(data, id),
    pool = data.anchors.clones.filter((a) => canInspect(data, id, a.org)),
    ledger = q.get("tab") === "register";
  const agent = (org: string) =>
    data.agencies.filter((x) => x.ids.includes(org));
  const selected = pool.find(
    (a) =>
      (q.has("anchor") || q.has("batch")) &&
      (!q.has("anchor") || q.get("anchor") === a.id) &&
      (!q.has("batch") || a.batches.some((b) => b.id === q.get("batch"))),
  );
  if ((q.has("batch") || q.has("anchor")) && !selected)
    return <PageState state="forbidden" layout="table" />;
  const b =
    selected?.batches.find((b) => b.id === q.get("batch")) ??
    selected?.batches[0];
  if (selected)
    return (
      <ManagementPage page="cloneReview">
        <ReviewDetail
          key={selected.id + (b?.id ?? "") + id}
          a={selected}
          b={b}
        />
      </ManagementPage>
    );
  const matches = (a: Clone, b?: Batch) => {
    const date = day(new Date(b?.at ?? a.updated).toISOString());
    return (
      [a.name, a.id, b?.id ?? "", a.org, name(a.org)]
        .join(" ")
        .toLowerCase()
        .includes(search.toLowerCase()) &&
      (!agency || agent(a.org).some((x) => x.id === agency)) &&
      (!status || status === (b ? b.status : cloneStatus(a))) &&
      (!kind ||
        kind === (b ? (b.initial ? "initial" : "extension") : a.config.mode)) &&
      (!start || start <= date) &&
      (!end || end >= date)
    );
  };
  const open = (a: Clone, b?: Batch) =>
    update({ anchor: b ? null : a.id, batch: b?.id ?? null });
  return (
    <ManagementPage page="cloneReview">
      <Panel>
        <Tabs
          label={t("reviewDesk")}
          active={ledger ? "register" : "todo"}
          items={[
            { id: "todo", label: t("todo") + " · " + queue.length },
            { id: "register", label: t("register") },
          ]}
          choose={(v) => {
            filter("");
            setKind("");
            update({ tab: v });
          }}
        />
        {!ledger && (
          <div className="an-queue-summary" role="group" aria-label={t("todo")}>
            {(
              [
                ["needs_ops_attention", CircleAlert],
                ["pending_review", Clock3],
                ["ready_to_train", Send],
              ] as const
            ).map(([key, Icon]) => (
              <button
                type="button"
                key={key}
                data-state={key}
                aria-pressed={status === key}
                onClick={() => filter(status === key ? "" : key)}
              >
                <span className="an-queue-icon">
                  <Icon size={18} aria-hidden="true" />
                </span>
                <span>{t(key)}</span>
                <strong>
                  {queue.filter(({ b }) => b.status === key).length}
                </strong>
              </button>
            ))}
          </div>
        )}
        <div className="an-filters">
          <SearchField value={search} onChange={find} label={t("search")} />
          <Filter searchable label={t("agency")} value={agency} set={setAgency}>
            {options(
              data.agencies.map((x) => x.id),
              name,
            )}
          </Filter>
          <Filter label={t("state")} value={status} set={filter}>
            {options(
              ledger
                ? [...new Set(pool.map(cloneStatus))]
                : ["needs_ops_attention", "pending_review", "ready_to_train"],
              t,
            )}
          </Filter>
          <Filter
            label={t(ledger ? "params" : "batch")}
            value={kind}
            set={setKind}
          >
            {options(
              ledger ? ["scene", "green", "mask"] : ["initial", "extension"],
              t,
            )}
          </Filter>
          <Field label="startDate">
            <input
              type="date"
              value={start}
              onChange={(e) => from(e.target.value)}
            />
          </Field>
          <Field label="endDate">
            <input
              type="date"
              value={end}
              onChange={(e) => to(e.target.value)}
            />
          </Field>
          {(search || agency || status || kind || start || end) && (
            <Action
              label="clearFilters"
              onClick={() => {
                find("");
                setAgency("");
                filter("");
                setKind("");
                from("");
                to("");
              }}
            />
          )}
        </div>
        {ledger ? (
          <DataTable
            label={t("register")}
            cols={[
              "name",
              "customer",
              "params",
              "clips",
              "state",
              "batch",
              "updated",
              "action",
            ].map((k) => t(k))}
            rows={pool
              .filter((a) => matches(a))
              .sort((a, b) => b.updated - a.updated)
              .map((a) => ({
                id: a.id,
                cells: [
                  <div key="n">
                    <button className="mg-link" onClick={() => open(a)}>
                      {a.name}
                    </button>
                    <small>{a.id}</small>
                  </div>,
                  [name(a.org), ...agent(a.org).map((x) => x.name)].join(" · "),
                  [
                    a.config.gender,
                    a.config.mode,
                    a.config.commonLip ? "commonLip" : "specificLip",
                  ]
                    .filter(Boolean)
                    .map((k) => t(k))
                    .join(" · "),
                  a.clips.filter(available).length +
                    " / " +
                    a.clips.length +
                    " · " +
                    gb(a.clips).toFixed(2) +
                    " GB",
                  <State key="s" value={cloneStatus(a)} />,
                  a.batches[0] ? t(a.batches[0].status) : "—",
                  time(new Date(a.updated).toISOString()),
                  <div className="an-row" key="a">
                    <Action label="history" onClick={() => open(a)} />
                    {can(data, id, "anchors.review") &&
                      a.clips.some(available) && (
                        <Action
                          label="lip"
                          onClick={() => ask({ a, op: "lip" })}
                        />
                      )}
                    {administrator(data, id) && (
                      <Action
                        label={a.blocked ? "unblock" : "block"}
                        onClick={() =>
                          ask({ a, op: a.blocked ? "unblock" : "block" })
                        }
                      />
                    )}
                  </div>,
                ],
              }))}
          />
        ) : (
          <DataTable
            label={t("todo")}
            cols={[
              "batch",
              "name",
              "customer",
              "author",
              "params",
              "clips",
              "state",
              "updated",
              "action",
            ].map((k) => t(k))}
            rows={queue
              .filter(({ a, b }) => matches(a, b))
              .map(({ a, b }) => ({
                id: b.id,
                cells: [
                  <button
                    key="batch"
                    className="mg-link"
                    onClick={() => open(a, b)}
                  >
                    {b.id}
                  </button>,
                  a.name,
                  [name(a.org), ...agent(a.org).map((x) => x.name)].join(" · "),
                  author(b.author, true, a.org),
                  t(b.initial ? "initial" : "extension") +
                    " · " +
                    t(b.config.mode),
                  ["approved", "rejected", "pending"]
                    .map(
                      (k) =>
                        t(k) +
                        " " +
                        a.clips.filter(
                          (c) => b.clips.includes(c.id) && c.review === k,
                        ).length,
                    )
                    .join(" / "),
                  <State key="s" value={b.status} />,
                  time(new Date(b.at).toISOString()),
                  <Action key="a" label="details" onClick={() => open(a, b)} />,
                ],
              }))}
          />
        )}
        {!ledger && activePerson(data, id)?.org === "platform" && (
          <details className="an-section">
            <summary>{t("webhookAlert")}</summary>
            {(data.anchors.alerts ?? [])
              .filter((e) =>
                e.org === "platform"
                  ? can(data, id, "anchors.view")
                  : canInspect(data, id, e.org),
              )
              .map((e) => (
                <p key={e.id}>
                  <Link
                    className="mg-link"
                    href={
                      e.org === "platform"
                        ? "/" +
                          locale +
                          "/admin/publicAnchors/?as=" +
                          id +
                          "&anchor=" +
                          e.anchor
                        : "/" +
                          locale +
                          "/admin/cloneReview/?as=" +
                          id +
                          "&batch=" +
                          e.batch
                    }
                  >
                    {name(e.org)} · {e.name} · {e.batch}
                  </Link>{" "}
                  · {e.agency} {e.author} ·{" "}
                  {t(e.initial ? "initial" : "extension")} · {t(e.status)} ·{" "}
                  {t("clips")} {e.count} · {t("failed")} {e.failures} ·{" "}
                  {e.error} · {t(e.slot)} · {time(new Date(e.at).toISOString())}
                </p>
              ))}
          </details>
        )}
      </Panel>
      {confirm && (
        <Confirm
          label={confirm.op}
          max={200}
          needReason={confirm.op !== "lip"}
          close={() => ask(undefined)}
          run={(r) =>
            write((s) =>
              adminAction(
                s,
                id,
                confirm.a.id,
                confirm.a.batches[0]?.id ?? "",
                confirm.op === "lip"
                  ? { op: "lip", expected: confirm.a.config.commonLip }
                  : { op: confirm.op, reason: r },
              ),
            )
          }
        >
          {confirm.op === "lip" && confirm.a.batches.some(active) && (
            <p className="mc-danger">{t("busyLip")}</p>
          )}
          {confirm.op === "lip" &&
            !confirm.a.batches.some(active) &&
            confirm.a.live > 0 && (
              <p className="an-info-hint">{t("lipNextShowHint")}</p>
            )}
          {t("impact", {
            live: confirm.a.live,
            total:
              confirm.a.live +
              confirm.a.planned +
              Object.values(data.anchors.studios).filter(
                (x) => x.anchor === confirm.a.id,
              ).length,
          })}
        </Confirm>
      )}
    </ManagementPage>
  );
}
function ReviewDetail({ a, b }: { a: Clone; b?: Batch }) {
  const { data, id, name, time } = useManagement(),
    { update } = useVoiceRoute(),
    t = useText(),
    write = useWrite(),
    author = useAuthor();
  const detailHeading = useRef<HTMLHeadingElement>(null);
  const [photo, showPhoto] = useState(false);
  const [selected, select] = useState<string[]>([]),
    [search, find] = useState(""),
    [filter, state] = useState(""),
    [player, play] = useState<{ initialId: string; ids: Set<string> }>();
  const [prompt, ask] = useState<
      "reject" | "return" | "trainNow" | "fail" | "cancel"
    >(),
    [fault, simulate] = useState<Fault>("normal"),
    [draft, setDraft] = useState<{
      base: string;
      cfg: Config;
      masks?: Record<string, string>;
    }>(),
    [trainVersion, setTrainVersion] = useState("");
  const version = b ? configVersion(a, b) : "";
  const cfg = draft?.cfg ?? b?.config ?? a.config,
    masks = draft?.masks;
  const setCfg = (v: Config) =>
    setDraft({ base: draft?.base ?? version, cfg: v, masks });
  const setMasks = (v: Record<string, string>) =>
    setDraft({ base: draft?.base ?? version, cfg, masks: v });
  const stale = !!draft && draft.base !== version;
  const source = b?.snapshot ?? a.clips,
    clips = b ? source.filter((c) => b.clips.includes(c.id)) : source;
  const rows = clips.filter(
    (c) =>
      (!filter || c.review === filter || c.status === filter) &&
      [c.name, c.file, c.id]
        .join(" ")
        .toLowerCase()
        .includes(search.toLowerCase()),
  );
  const issue = b ? reviewer(data, id, a, b) : "denied",
    allowed = b && !issue && !a.blocked && a.batches[0]?.id === b.id,
    editable =
      allowed && ["pending_review", "ready_to_train"].includes(b.status);
  const pending = rows.filter((c) => c.review === "pending").map((c) => c.id);
  const remaining = clips.filter((c) => c.review === "pending").length;
  const visibleSelection = selected.filter((id) => pending.includes(id));
  const run = async (cmd: ReviewCommand) => {
    const ok = await write((s) => adminAction(s, id, a.id, b?.id ?? "", cmd));
    if (ok) select([]);
    return ok;
  };
  const shown = clips.map((c) => (masks ? { ...c, mask: masks[c.id] } : c)),
    dirty = JSON.stringify(cfg) !== JSON.stringify(b?.config) || !!masks;
  const checks = b
    ? trainingChecks(
        data,
        {
          ...a,
          clips: a.clips.map((c) =>
            masks && b.clips.includes(c.id) ? { ...c, mask: masks[c.id] } : c,
          ),
        },
        { ...b, config: cfg },
      )
    : [];
  const queue = reviewQueue(data, id);
  const nextTodo = queue.find((item) => item.b.id !== b?.id);
  return (
    <div className="an-stack">
      <div className="an-heading">
        <Action
          label="back"
          onClick={() => update({ batch: null, anchor: null })}
        />
        <div>
          <small>
            {name(a.org)} · {a.id}
          </small>
          <h2 ref={detailHeading} tabIndex={-1}>
            {a.name}
          </h2>
        </div>
        <State value={b?.status ?? cloneStatus(a)} />
        <span className="an-grow" />
        <Action
          label="nextTodo"
          disabled={!nextTodo}
          title={!nextTodo ? "noMoreTodo" : undefined}
          onClick={() =>
            nextTodo && update({ anchor: null, batch: nextTodo.b.id })
          }
        />
      </div>
      <div className="an-columns">
        <Panel>
          <div className="an-section an-stack">
            {b && (
              <>
                <h3>
                  {t("batch")} · {b.id}
                </h3>
                <p>
                  {t(b.initial ? "initial" : "extension")} · {t(b.slot)} ·{" "}
                  {author(b.author, true, a.org)} ·{" "}
                  {data.agencies
                    .filter((x) => x.ids.includes(a.org))
                    .map((x) => x.name)
                    .join(", ")}
                </p>
                <small>
                  {t("confirmTime")} ·{" "}
                  {time(new Date(b.consentAt).toISOString())} ·{" "}
                  {author(b.author, true, a.org)}
                </small>
                <small>
                  {t(b.config.mode)} · {t("asr")}{" "}
                  {b.config.asr ? b.config.language : "—"} · {t("photo")}{" "}
                  {b.config.multiFace && b.config.photo ? (
                    <button
                      className="an-thumb"
                      aria-label={t("photo")}
                      style={{
                        backgroundImage:
                          "url(" + (b.config.photo.image ?? hostImage) + ")",
                      }}
                      onClick={() => showPhoto(true)}
                    >
                      {b.config.photo.name}
                    </button>
                  ) : (
                    "—"
                  )}
                </small>
              </>
            )}
            <div className="an-review-progress">
              <div className="an-row">
                <Film size={19} aria-hidden="true" />
                <h3>{t("reviewClips")}</h3>
                <span className="an-grow" />
                <output>
                  {t("reviewedCount", {
                    n: clips.length - remaining,
                    total: clips.length,
                  })}
                </output>
              </div>
              <span className="an-track" aria-hidden="true">
                <span
                  className="an-track-fill"
                  style={{
                    width:
                      (clips.length
                        ? ((clips.length - remaining) / clips.length) * 100
                        : 0) + "%",
                  }}
                />
              </span>
              {b?.status === "pending_review" && remaining > 0 && (
                <div className="an-row">
                  <span>{t("pendingCount", { n: remaining })}</span>
                  <button
                    type="button"
                    className="mg-link"
                    aria-pressed={filter === "pending"}
                    onClick={() => {
                      find("");
                      state(filter === "pending" ? "" : "pending");
                    }}
                  >
                    {t("onlyPending")}
                  </button>
                </div>
              )}
            </div>
            <div className="an-row">
              <SearchField value={search} label={t("search")} onChange={find} />
              <Filter value={filter} label={t("state")} set={state}>
                {options(
                  [
                    "pending",
                    "approved",
                    "rejected",
                    "training",
                    "ready",
                    "failed",
                  ],
                  t,
                )}
              </Filter>
            </div>
            {allowed && b.status === "pending_review" && (
              <div className="an-row">
                <Action
                  label="selectAll"
                  disabled={!pending.length}
                  onClick={() => select(pending)}
                />
                <Action
                  label="approve"
                  disabled={!visibleSelection.length}
                  onClick={() =>
                    run({ op: "review", approve: true, ids: visibleSelection })
                  }
                />
                <Action
                  label="reject"
                  disabled={!visibleSelection.length}
                  onClick={() => {
                    select(visibleSelection);
                    ask("reject");
                  }}
                />
              </div>
            )}
            {!rows.length && (
              <div className="an-empty" role="status">
                {t("noResults")}{" "}
                {(filter || search) && (
                  <Action
                    label="clearFilters"
                    onClick={() => {
                      find("");
                      state("");
                    }}
                  />
                )}
              </div>
            )}
            {rows.map((c) => (
              <article className="an-clip" key={c.id}>
                {allowed &&
                  b.status === "pending_review" &&
                  c.review === "pending" && (
                    <input
                      type="checkbox"
                      aria-label={c.file}
                      checked={selected.includes(c.id)}
                      onChange={(e) =>
                        select(
                          e.target.checked
                            ? [...selected, c.id]
                            : selected.filter((k) => k !== c.id),
                        )
                      }
                    />
                  )}
                <Thumbnail
                  name={c.name}
                  id={c.id}
                  poster={a.poster}
                  open={() =>
                    play({
                      initialId: c.id,
                      ids: new Set(rows.map((row) => row.id)),
                    })
                  }
                />
                <div className="an-grow">
                  <strong>{c.name}</strong>
                  <small>
                    {c.id} · {timecode(c.seconds)} · {c.width}×{c.height} ·{" "}
                    {(c.bytes / 1024 ** 2).toFixed(1)} MB
                  </small>
                  {cfg.mode === "mask" && (
                    <small>{masks?.[c.id] ?? c.mask ?? t("missing")}</small>
                  )}
                  {c.reason && <small className="mc-danger">{c.reason}</small>}
                </div>
                <span key={c.review} className="an-review-state">
                  <State value={c.review} />
                </span>
                {c.id === cfg.main && <small>{t("main")}</small>}
                {editable &&
                  !locked(a) &&
                  c.seconds >= effective(data.anchors, a.org).mainSeconds &&
                  c.id !== cfg.main && (
                    <Action
                      label="setMain"
                      onClick={() => setCfg({ ...cfg, main: c.id })}
                    />
                  )}
                {allowed &&
                  b.status === "pending_review" &&
                  c.review === "pending" && (
                    <div className="an-row">
                      <Action
                        label="approve"
                        onClick={() =>
                          run({ op: "review", approve: true, ids: [c.id] })
                        }
                      />
                      <Action
                        label="reject"
                        onClick={() => {
                          select([c.id]);
                          ask("reject");
                        }}
                      />
                    </div>
                  )}
              </article>
            ))}
            {!!b?.jobs.length && (
              <>
                <h3>{t("jobs")}</h3>
                {b.jobs.map((j) => (
                  <div
                    className="an-clip an-job"
                    data-state={j.status}
                    key={j.id}
                  >
                    <strong>{j.id}</strong>
                    <State value={j.status} />
                    <small>
                      {t("clips")} {j.clips.length} · {t("attempts")}{" "}
                      {j.attempts} · {time(new Date(j.updated).toISOString())}{" "}
                      {j.error}
                    </small>
                  </div>
                ))}
              </>
            )}
            <details>
              <summary>
                {t("history")} · {a.batches.length}
              </summary>
              {a.batches.map((h) => (
                <p key={h.id}>
                  <button
                    className="mg-link"
                    onClick={() => update({ batch: h.id, anchor: null })}
                  >
                    {h.id} · {t(h.status)} ·{" "}
                    {time(new Date(h.updated).toISOString())}
                  </button>
                </p>
              ))}
            </details>
          </div>
        </Panel>
        {b && (
          <Panel>
            <div className="an-section an-stack">
              <h3>{t("params")}</h3>
              {editable ? (
                <>
                  <TrainingParams
                    poster={a.poster}
                    config={cfg}
                    change={setCfg}
                    clips={shown}
                    applyMasks={setMasks}
                    locked={locked(a)}
                  />
                  {stale && (
                    <div role="alert" className="an-alert">
                      {t("draftChanged")}{" "}
                      <Action
                        label="loadLatest"
                        onClick={() => setDraft(undefined)}
                      />
                    </div>
                  )}
                  <Action
                    label="apply"
                    disabled={!dirty || stale}
                    onClick={async () => {
                      if (
                        await run({
                          op: "config",
                          config: cfg,
                          masks,
                          expected: draft?.base ?? version,
                        })
                      )
                        setDraft(undefined);
                    }}
                  />
                </>
              ) : (
                <p>
                  {t(cfg.mode)} · {cfg.gender ? t(cfg.gender) : "—"} ·{" "}
                  {t(cfg.commonLip ? "commonLip" : "specificLip")}{" "}
                  {issue && t(issue === "selfReview" ? issue : "readOnly")}
                </p>
              )}
              {["pending_review", "ready_to_train"].includes(b.status) && (
                <section className="an-check-panel">
                  <div className="an-heading">
                    <h3>{t("checks")}</h3>
                    <output>
                      {checks.filter(Boolean).length} / {checks.length}
                    </output>
                  </div>
                  <div className="an-track" aria-hidden="true">
                    <span
                      className="an-track-fill"
                      style={{
                        width:
                          (100 * checks.filter(Boolean).length) /
                            checks.length +
                          "%",
                      }}
                    />
                  </div>
                  <ul className="an-checklist">
                    {checks.map((ok, i) => (
                      <li key={i} data-valid={ok}>
                        {ok ? (
                          <Check aria-hidden="true" size={15} />
                        ) : (
                          <X aria-hidden="true" size={15} />
                        )}
                        <span>{t("check" + i)}</span>
                      </li>
                    ))}
                  </ul>
                </section>
              )}
              {allowed &&
                b.status === "pending_review" &&
                clips.some((c) => c.review === "rejected") && (
                  <Action
                    primary
                    label="return"
                    disabled={clips.some((c) => c.review === "pending")}
                    onClick={() => ask("return")}
                  />
                )}
              {allowed && b.status === "ready_to_train" && (
                <>
                  <FaultSelect value={fault} change={simulate} />
                  <small>
                    {t("jobCount", { n: splitJobs(b.clips, cfg.main).length })}
                  </small>
                  <Action
                    primary
                    label="trainNow"
                    disabled={dirty || stale || !checks.every(Boolean)}
                    onClick={() => {
                      setTrainVersion(version);
                      ask("trainNow");
                    }}
                  />
                </>
              )}
              {allowed && b.status === "needs_ops_attention" && (
                <>
                  <p className="mc-danger">
                    {t(b.status)} ·{" "}
                    {b.jobs
                      .filter((j) => j.status === "failed")
                      .map((j) => j.id + " " + j.error)
                      .join(", ")}
                  </p>
                  <Action
                    primary
                    label="retry"
                    onClick={() => run({ op: "retry" })}
                  />
                  <Action label="fail" onClick={() => ask("fail")} />
                </>
              )}
              {allowed &&
                ["training", "queued", "needs_ops_attention"].includes(
                  b.status,
                ) && <Action label="cancel" onClick={() => ask("cancel")} />}
              {b.reason && <p>{b.reason}</p>}
            </div>
          </Panel>
        )}
      </div>
      {allowed && prompt && (
        <Confirm
          label={prompt}
          needReason={["reject", "fail", "cancel"].includes(prompt)}
          close={() => ask(undefined)}
          run={(reason) =>
            run(
              prompt === "reject"
                ? { op: "review", ids: selected, approve: false, reason }
                : prompt === "trainNow"
                  ? { op: "train", fault, expected: trainVersion }
                  : prompt === "return"
                    ? { op: "return" }
                    : { op: prompt, reason },
            )
          }
        >
          {prompt === "return"
            ? t("rejection", {
                n: clips.filter((c) => c.review === "rejected").length,
                m: clips.filter((c) => c.review === "approved").length,
              })
            : a.name}
        </Confirm>
      )}
      {photo && b?.config.photo && (
        <Dialog title={t("photo")} close={() => showPhoto(false)}>
          <div
            className="an-player"
            role="img"
            aria-label={b.config.photo.name}
            style={{
              backgroundImage:
                "url(" + (b.config.photo.image ?? hostImage) + ")",
              backgroundSize: "contain",
            }}
          />
        </Dialog>
      )}
      {player && (
        <ReviewPlayer
          initialId={player.initialId}
          clips={clips.filter((clip) => player.ids.has(clip.id))}
          canReview={!!allowed && b?.status === "pending_review"}
          decide={async (clipId, reason) => {
            let next: string | undefined;
            const ok = await write((s) => {
              const error = adminAction(s, id, a.id, b?.id ?? "", {
                op: "review",
                ids: [clipId],
                approve: reason === undefined,
                reason,
              });
              if (error) return error;
              const live = s.anchors.clones.find((item) => item.id === a.id)!;
              next = nextPendingClip(
                live.clips.filter((item) => player.ids.has(item.id)),
                clipId,
              );
              return null;
            });
            if (ok) select((ids) => ids.filter((key) => key !== clipId));
            return { ok, next };
          }}
          poster={a.poster}
          close={() => {
            play(undefined);
            requestAnimationFrame(() => {
              if (document.activeElement === document.body)
                detailHeading.current?.focus({ preventScroll: true });
            });
          }}
          background={cfg.mode === "scene" ? "fixed" : "transparent"}
        />
      )}
    </div>
  );
}
