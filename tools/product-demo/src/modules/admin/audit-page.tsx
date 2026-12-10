"use client";
import { useLocaleState } from "./locale-state";
import { useState } from "react";
import {
  scopedLog,
  type Entry,
} from "../../shared/scenario/admin-access-model";
import {
  DataTable,
  Dialog,
  ManagementPage,
  SearchField,
  useManagement,
} from "./management-ui";
import { Filter, FilterSummary, options, Panel } from "./controls";
import { Badge } from "../../shared/components/ui";
import { DateFilters } from "./resources-page";
export function AuditPage() {
  const { m, id, name, data, time, day } = useManagement(),
    [actor, setActor] = useLocaleState("audit-page-actor", ""),
    [q, setQ] = useLocaleState("audit-page-q", ""),
    [action, setAction] = useLocaleState("audit-page-action", ""),
    [result, setResult] = useLocaleState("audit-page-result", ""),
    [start, setStart] = useLocaleState("audit-page-start", ""),
    [end, setEnd] = useLocaleState("audit-page-end", ""),
    [selected, set] = useState<Entry>();
  const pool = scopedLog(data, id),
    label = (k: string) => m(m.has("act_" + k) ? "act_" + k : k);
  const rows = pool.filter(
    (e) =>
      (!actor || actor === e.actor) &&
      (!action || action === e.action) &&
      (!result || result === e.result) &&
      (!start || day(e.at) >= start) &&
      (!end || day(e.at) <= end) &&
      (
        name(e.target) +
        e.target +
        e.actorName +
        e.before.join(" ") +
        e.after.join(" ")
      )
        .toLowerCase()
        .includes(q.trim().toLowerCase()),
  );
  const detail = selected && rows.find((x) => x.id === selected.id);
  function values(list: string[]) {
    return (
      list
        .filter(Boolean)
        .map((k) =>
          k.includes(".") && k.split(".").every((x) => m.has(x))
            ? k
                .split(".")
                .map((x) => m(x))
                .join(" · ")
            : m.has(k)
              ? m(k)
              : name(k),
        )
        .join("、") || "—"
    );
  }
  return (
    <ManagementPage page="audit">
      <Panel>
        <div className="mg-panel-head">
          <small>{m("retention")}</small>
        </div>
        <div className="mg-tools mc-tools">
          <SearchField value={q} onChange={setQ} label={m("searchLog")} />
          <Filter searchable value={actor} set={setActor} label={m("actor")}>
            {options([...new Set(pool.map((e) => e.actor))], (key) =>
              key === "system"
                ? m("systemActor")
                : pool.find((e) => e.actor === key)!.actorName,
            )}
          </Filter>
          <Filter value={action} set={setAction} label={m("action")}>
            {options([...new Set(pool.map((e) => e.action))], label)}
          </Filter>
          <Filter value={result} set={setResult} label={m("result")}>
            {options(["success", "failure", "refused"], m)}
          </Filter>
          <DateFilters {...{ start, setStart, end, setEnd }} />
          {(q || actor || action || result || start || end) && (
            <FilterSummary
              count={rows.length}
              clear={() => {
                setQ("");
                setActor("");
                setAction("");
                setResult("");
                setStart("");
                setEnd("");
              }}
            />
          )}
        </div>
        <DataTable
          label={m("audit")}
          cols={[
            "time",
            "actor",
            "teamScope",
            "subject",
            "action",
            "result",
            "operation",
          ].map((k) => m(k))}
          rows={rows.map((e) => ({
            id: e.id,
            cells: [
              time(e.at),
              e.actor === "system" ? m("systemActor") : e.actorName,
              name(e.org),
              name(e.target),
              label(e.action),
              <Badge
                key="result"
                tone={
                  e.result === "success"
                    ? "success"
                    : e.result === "failure"
                      ? "danger"
                      : "warning"
                }
              >
                <span className="mg-status-dot" />
                {m(e.result)}
              </Badge>,
              <button key="details" className="mg-link" onClick={() => set(e)}>
                {m("details")}
              </button>,
            ],
          }))}
        />
      </Panel>
      {detail && (
        <Dialog title={m("detail")} close={() => set(undefined)}>
          <dl className="mg-facts">
            {Object.entries({
              time: time(detail.at),
              actor:
                detail.actor === "system"
                  ? m("systemActor")
                  : detail.actorName + " · " + detail.actor,
              teamScope: name(detail.org),
              subject: name(detail.target),
              action: label(detail.action),
              result: m(detail.result),

              reason:
                detail.failureCode && m.has(detail.failureCode)
                  ? m(detail.failureCode)
                  : detail.reason || "—",
            }).map(([k, v]) => (
              <div key={k}>
                <dt>{m(k)}</dt>
                <dd>{v}</dd>
              </div>
            ))}
          </dl>
          {detail.result === "success" && (
            <section className="mc-audit-diff">
              <strong>{m("seeChanges")}</strong>
              {(["before", "after"] as const).map((side) => (
                <div key={side}>
                  <small>{m(side)}</small>
                  <p>{values(detail[side])}</p>
                </div>
              ))}
            </section>
          )}
        </Dialog>
      )}
    </ManagementPage>
  );
}
