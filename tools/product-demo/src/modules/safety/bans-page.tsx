"use client";
import { useState } from "react";
import { useSearchParams } from "next/navigation";
import { Button } from "@ai-live/ui";
import { Download, ShieldCheck, UserRoundX } from "lucide-react";
import { useFrame } from "../../shared/components/frame-context";
import { MotionRail } from "../admin/controls";
import { Dialog, ManagementPage, SearchField } from "../admin/management-ui";
import {
  banSource,
  canChangeBan,
  history,
  permitted,
  visibleBans,
} from "./actions";
import { banStatus, conflict, durations, expiry, sameViewer } from "./inbound";
import type { Ban, Duration, Scope } from "./data";
import { csv, download } from "./files";
import {
  FilterBar,
  LinkButton,
  Listing,
  Select,
  useSafety,
  useSafetyClock,
  type SafetyUI,
} from "./ui";
const blank = (): Ban => ({
  id: "",
  platform: "",
  viewer: "",
  nickname: "",
  scope: "organization",
  org: "",
  room: "",
  duration: "24h",
  at: 0,
  expires: null,
  reason: "",
  ruleId: "",
  by: "",
  evidence: "",
});
function BanEditor({
  ui,
  original,
  close,
}: {
  ui: SafetyUI;
  original?: Ban;
  close: () => void;
}) {
  const { t, data, id } = ui,
    customers = ui.customers.filter((c) => !c.disabled && !c.voided);
  const scopes = [
    ...(permitted(data, id, "safety.ban_manage") && customers.length
      ? ["organization"]
      : []),
    ...(permitted(data, id, "safety.global_ban") ? ["global"] : []),
    ...(permitted(data, id, "safety.ban_manage") && customers.length
      ? ["room"]
      : []),
  ];
  const [b, set] = useState<Ban>(() =>
      original ? { ...original } : { ...blank(), scope: scopes[0] as Scope },
    ),
    [approved, ask] = useState<Pick<Ban, "id" | "at" | "revision">>(),
    [error, fail] = useState("");
  const now = useSafetyClock(1000),
    existing = conflict(data.safety, { ...b, viewer: b.viewer.trim() }, now);
  const update = (v: Partial<Ban>) => {
    set({ ...b, ...v });
    ask(undefined);
    fail("");
  };
  const local = (n: number) => new Date(n).toLocaleString(ui.locale);
  const expires = expiry(b.duration, now);
  const rooms = data.safety.rooms.filter((r) => r.org === b.org);
  const stale =
    !!original &&
    (!existing ||
      existing.id !== original.id ||
      existing.at !== original.at ||
      existing.revision !== original.revision);
  return (
    <Dialog
      wide
      title={t(original ? "overwrite" : "manualBan")}
      close={close}
      error={stale ? t("stale") : error}
      disabled={stale}
      submit={t(approved ? "confirm" : "save")}
      save={async () => {
        if (
          existing &&
          (existing.id !== approved?.id ||
            existing.at !== approved.at ||
            existing.revision !== approved.revision)
        ) {
          ask({
            id: existing.id,
            at: existing.at,
            revision: existing.revision,
          });
          fail(t("conflict"));
          return;
        }
        const res = await ui.run({
          type: "ban",
          ban: b,
          overwrite: approved,
          editing: original,
        });
        if (res.error) {
          ask(undefined);
          fail(ui.errorText(res));
        } else close();
      }}
    >
      <section className="sf-form-section sf-ban-identity">
        <header>
          <h3>{t("viewerIdentity")}</h3>
        </header>
        {!original && <p className="sf-hint-banner">{t("banScopeHint")}</p>}
      <div className="sf-grid">
          <Select
            label={t("platform")}
            value={b.platform}
            set={(platform) => update({ platform })}
            items={ui.channels}
            name={ui.channelName}
            empty={t("choose")}
            disabled={!!original}
          />
          <label>
            {t("viewer")}
            <input
              required
              disabled={!!original}
              maxLength={100}
              value={b.viewer}
              onChange={(e) => update({ viewer: e.target.value })}
            />
          </label>
        </div>
        <small>{t("viewerHint")}</small>
        <label>
          {t("nickname")}
          <input
            maxLength={100}
            value={b.nickname}
            onChange={(e) => update({ nickname: e.target.value })}
          />
        </label>
      </section>
      {!original && <p className="sf-hint-banner">{t("banScopeHint")}</p>}
      <div className="sf-grid">
        <Select
          label={t("scopeBan")}
          items={scopes}
          name={t}
          value={b.scope}
          disabled={!!original}
          set={(scope) =>
            update({
              scope: scope as Scope,
              org: "",
              room: "",
              duration: scope === "room" ? "session" : "24h",
            })
          }
        />
        {b.scope !== "global" && (
          <Select
            searchable
            label={t("organization")}
            items={customers.map((c) => c.id)}
            name={(id) => customers.find((c) => c.id === id)!.name + " · " + id}
            value={b.org}
            empty={t("choose")}
            disabled={!!original}
            set={(org) => update({ org, room: "" })}
          />
        )}
        {b.scope === "room" && (
          <Select
            searchable
            label={t("roomId")}
            items={rooms.map((r) => r.id)}
            name={(id) =>
              id +
              (rooms.find((r) => r.id === id)?.ended ? " · " + t("ended") : "")
            }
            value={b.room}
            empty={t("choose")}
            disabled={!!original}
            set={(room) => update({ room })}
          />
        )}
        <Select
          label={t("duration")}
          items={durations(b.scope)}
          name={t}
          value={b.duration}
          set={(duration) => update({ duration: duration as Duration })}
        />
      </div>
      {b.duration === "permanent" && (
        <p className="sf-notice">{t("permanentHint")}</p>
      )}
      <label>
        {t("evidence")}
        <textarea
          maxLength={500}
          value={b.evidence}
          onChange={(e) => update({ evidence: e.target.value })}
        />
      </label>
      <label>
        {t("banReason")}
        <textarea
          required
          minLength={2}
          maxLength={300}
          value={b.reason}
          onChange={(e) => update({ reason: e.target.value })}
        />
      </label>
      {existing && (
        <section className="sf-results">
          <b>{t("conflict")}</b>
          <p>
            {t("expires")} ·{" "}
            {existing.expires ? local(existing.expires) : t(existing.duration)}
          </p>
          <p>
            {t(banSource(existing))} · {existing.reason}
          </p>
        </section>
      )}
      <p className="sf-expiry">
        {t("newExpiry")} <b>{expires ? local(expires) : t(b.duration)}</b>
      </p>
    </Dialog>
  );
}
type Modal =
  | { type: "edit"; row?: Ban }
  | { type: "details"; id: string }
  | { type: "release"; ids: string[]; versions: Record<string, number> };
export function BansPage() {
  const ruleId = useSearchParams().get("ruleId") ?? "";
  return <BanList key={ruleId} ruleId={ruleId} />;
}
function BanList({ ruleId }: { ruleId: string }) {
  const ui = useSafety(),
    { t, data, id } = ui,
    { go } = useFrame(),
    now = useSafetyClock(1000);
  const [tab, choose] = useState(ruleId ? "all" : "active"),
    [f, set] = useState<Record<string, string>>({
      trigger: ruleId,
    }),
    [query, search] = useState(""),
    [selection, select] = useState<string[]>([]),
    [modal, open] = useState<Modal | null>(null),
    [reason, setReason] = useState(""),
    [error, fail] = useState("");
  const visible = visibleBans(data, id),
    customerName = (id: string) =>
      ui.customers.find((c) => c.id === id)?.name ?? id;
  const ruleName = (id: string) =>
    data.safety.comments.find((r) => r.id === id)?.name ?? id;
  const rows = visible.filter(
    (b) =>
      (tab === "all" || banStatus(data.safety, b, now) === tab) &&
      (!f.platform || b.platform === f.platform) &&
      (!f.scopeBan || b.scope === f.scopeBan) &&
      (!f.organization || b.org === f.organization) &&
      (!f.source || banSource(b) === f.source) &&
      (!f.trigger || f.trigger === b.ruleId) &&
      (!f.duration || f.duration === b.duration) &&
      [b.viewer, b.nickname, b.reason, b.evidence]
        .join(" ")
        .toLowerCase()
        .includes(query.trim().toLowerCase()),
  );
  const rowIds = new Set(rows.map((b) => b.id));
  const selected = selection.filter((id) => rowIds.has(id));
  const facet = (
    key: string,
    items: readonly string[],
    name: (v: string) => string = t,
  ) => (
    <Select
      searchable={["organization", "trigger"].includes(key) || undefined}
      label={t(key)}
      empty={t("all")}
      value={f[key] ?? ""}
      items={items}
      name={name}
      set={(v) => {
        set({ ...f, [key]: v });
        select([]);
      }}
    />
  );
  const local = (n: number) => new Date(n).toLocaleString(ui.locale);
  const close = () => {
    open(null);
    fail("");
    setReason("");
  };
  const details =
    modal?.type === "details"
      ? visible.find((b) => b.id === modal.id)
      : undefined;
  const eligible = (ids: string[]) =>
    visible.filter(
      (b) =>
        ids.includes(b.id) &&
        canChangeBan(data, id, b) &&
        banStatus(data.safety, b, now) === "active",
    );
  const release = (ids: string[]) =>
    open({
      type: "release",
      ids,
      versions: Object.fromEntries(
        eligible(ids).map((b) => [b.id, b.revision ?? 0]),
      ),
    });
  const releasable =
    modal?.type === "release"
      ? eligible(modal.ids).filter(
          (b) => (b.revision ?? 0) === modal.versions[b.id],
        )
      : [];
  const canBan =
    permitted(data, id, "safety.ban_manage") ||
    permitted(data, id, "safety.global_ban");
  const ruleLink = (b: Ban) =>
    b.ruleId ? (
      <LinkButton onClick={() => go("comments", { ruleId: b.ruleId })}>
        {ruleName(b.ruleId)}
      </LinkButton>
    ) : (
      ui.actorName(b.by)
    );
  const statusText = (b: Ban) => {
    const status = banStatus(data.safety, b, now);
    if (b.release)
      return local(b.release.at) + " · " + ui.actorName(b.release.by);
    if (status === "expired") return b.expires ? local(b.expires) : t("ended");
    return b.expires
      ? t("remaining", { n: Math.ceil((b.expires - now) / 3600000) })
      : t(b.duration);
  };
  return (
    <ManagementPage
      page="bans"
      title={t("bans")}
      description={t("bansIntro")}
      icon={<ShieldCheck />}
      action={
        <div className="sf-toolbar">
          {canBan && (
            <Button
              disabled={
                !ui.customers.some((c) => !c.disabled && !c.voided) &&
                !permitted(data, id, "safety.global_ban")
              }
              onClick={() => open({ type: "edit" })}
            >
              <UserRoundX size={15} />
              {t("manualBan")}
            </Button>
          )}
          {ui.canExportBans && (
            <Button
              variant="outline"
              onClick={async () => {
                const res = await ui.run({
                  type: "export",
                  subject: "bans",
                  ids: rows.map((b) => b.id),
                });
                if (res.error) ui.notify(ui.errorText(res));
                else
                  download(
                    "bans.csv",
                    csv([
                      [
                        "id",
                        "platform",
                        "viewer",
                        "nickname",
                        "scope",
                        "customer",
                        "room",
                        "duration",
                        "status",
                        "start",
                        "expires",
                        "rule",
                        "actor",
                        "reason",
                        "comment",
                        "released",
                        "releasedBy",
                        "releaseReason",
                      ],
                      ...rows.map((b) => [
                        b.id,
                        b.platform,
                        b.viewer,
                        b.nickname,
                        b.scope,
                        b.org,
                        b.room,
                        b.duration,
                        banStatus(data.safety, b, now),
                        new Date(b.at).toISOString(),
                        b.expires ? new Date(b.expires).toISOString() : "",
                        b.ruleId,
                        b.by,
                        b.reason,
                        b.evidence,
                        b.release ? new Date(b.release.at).toISOString() : "",
                        b.release?.by ?? "",
                        b.release?.reason ?? "",
                      ]),
                    ]),
                  );
              }}
            >
              <Download size={15} />
              {t("export")}
            </Button>
          )}
        </div>
      }
    >
      <p className="sf-notice sf-ban-notice">
        <ShieldCheck size={19} />
        {t("banNotice")}
      </p>
      {!ui.customers.length && <p className="sf-notice">{t("noBanScope")}</p>}
      <section className="mg-panel sf-panel">
        <MotionRail className="mc-tabs" value={tab} label={t("state")}>
          {["active", "all", "expired", "released"].map((k) => (
            <button
              key={k}
              aria-pressed={tab === k}
              onClick={() => {
                choose(k);
                select([]);
              }}
            >
              {t(k)}
              <span className="sf-tab-count" aria-hidden="true">
                {k === "all"
                  ? visible.length
                  : visible.filter((b) => banStatus(data.safety, b, now) === k)
                      .length}
              </span>
            </button>
          ))}
        </MotionRail>
        <FilterBar
          remove={(key) => {
            set({ ...f, [key]: "" });
            select([]);
          }}
          search={
            <SearchField
              value={query}
              onChange={(v) => {
                search(v);
                select([]);
              }}
              label={t("search")}
            />
          }
          hasQuery={!!query}
          active={Object.entries(f)
            .filter(([, v]) => v)
            .map(([k, v]) => ({
              key: k,
              label:
                k === "organization"
                  ? customerName(v)
                  : k === "trigger"
                    ? ruleName(v)
                    : k === "platform"
                      ? ui.channelName(v)
                      : t(v),
            }))}
          reset={() => {
            set({});
            search("");
            select([]);
          }}
        >
          {facet("platform", ui.channels, ui.channelName)}
          {facet("scopeBan", ["organization", "global", "room"])}
          {facet(
            "organization",
            ui.customers.map((c) => c.id),
            customerName,
          )}
          {facet("source", ["manual", "automatic", "live_monitor"])}
          {facet(
            "trigger",
            data.safety.comments
              .filter((r) => r.auto || visible.some((b) => b.ruleId === r.id))
              .map((r) => r.id),
            ruleName,
          )}
          {facet("duration", ["session", "1h", "24h", "7d", "permanent"])}
        </FilterBar>
        <Listing
          criteria={JSON.stringify([query, f, tab])}
          label={t("bans")}
          columns={[
            "viewer",
            "scopeBan",
            "state",
            "source",
            "history",
            "actions",
          ].map((k) => t(k))}
          selected={selected}
          select={canBan ? select : undefined}
          batch={
            <LinkButton
              disabled={!eligible(selected).length}
              onClick={() => release(selected)}
            >
              {t("release")}
            </LinkButton>
          }
          rows={rows.map((b) => ({
            id: b.id,
            cells: () => [
              <div key="viewer" className="sf-cell">
                <strong>{b.viewer}</strong>
                <small>
                  {ui.channelName(b.platform)} · {b.nickname || "—"}
                </small>
              </div>,
              <div key="scope" className="sf-cell">
                <b data-global={b.scope === "global"}>{t(b.scope)}</b>
                <small>
                  {customerName(b.org)} {b.room}
                </small>
              </div>,
              <div key="state" className="sf-cell">
                <b
                  className="sf-ban-state"
                  data-state={banStatus(data.safety, b, now)}
                >
                  {t(banStatus(data.safety, b, now))}
                </b>
                <small>{statusText(b)}</small>
              </div>,
              <div key="source" className="sf-cell">
                <span>
                  {t(banSource(b))} · {ruleLink(b)}
                </span>
                <small>{b.reason}</small>
              </div>,
              t("times", {
                n: data.safety.bans.filter((other) => sameViewer(b, other))
                  .length,
              }),
              <div key="actions" className="sf-links">
                <LinkButton onClick={() => open({ type: "details", id: b.id })}>
                  {t("details")}
                </LinkButton>
                {eligible([b.id]).length > 0 && (
                  <>
                    {(!b.org ||
                      ui.customers.some(
                        (c) => c.id === b.org && !c.disabled && !c.voided,
                      )) && (
                      <LinkButton
                        onClick={() => open({ type: "edit", row: b })}
                      >
                        {t("overwrite")}
                      </LinkButton>
                    )}
                    <LinkButton onClick={() => release([b.id])}>
                      {t("release")}
                    </LinkButton>
                  </>
                )}
              </div>,
            ],
          }))}
        />
      </section>
      {modal?.type === "edit" &&
        canBan &&
        (!modal.row || canChangeBan(data, id, modal.row)) && (
          <BanEditor ui={ui} original={modal.row} close={close} />
        )}
      {modal?.type === "release" && canBan && (
        <Dialog
          title={t("release")}
          close={close}
          error={error}
          submit={t("release")}
          disabled={!releasable.length}
          save={async () => {
            const result = await ui.run({
              type: "release",
              ids: modal.ids,
              versions: modal.versions,
              reason,
            });
            if (result.error) fail(ui.errorText(result));
            else {
              select([]);
              close();
            }
          }}
        >
          <p>
            {t("eligible", {
              n: modal.ids.length,
              m: releasable.length,
            })}
          </p>
          <label>
            {t("releaseLabel")}
            <textarea
              required
              minLength={2}
              maxLength={200}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
            />
          </label>
        </Dialog>
      )}
      {details && (
        <Dialog drawer title={t("details")} close={close}>
          <strong>
            {ui.channelName(details.platform)} · {details.viewer}{" "}
            {details.nickname}
          </strong>
          <dl className="mg-facts">
            {Object.entries({
              scopeBan: [
                t(details.scope),
                customerName(details.org),
                details.room,
              ]
                .filter(Boolean)
                .join(" · "),
              time: local(details.at),
              duration: t(details.duration),
              expires: details.expires
                ? local(details.expires)
                : t(details.duration),
              state: t(banStatus(data.safety, details, now)),
              source: (
                <>
                  {t(banSource(details))} · {ruleLink(details)}
                </>
              ),
              banReason: details.reason,
              evidence: details.evidence || "—",
              ...(details.release
                ? {
                    released: statusText(details),
                    releaseLabel: details.release.reason,
                  }
                : {}),
            }).map(([k, v]) => (
              <div key={k}>
                <dt>{t(k)}</dt>
                <dd>{v}</dd>
              </div>
            ))}
          </dl>
          <h3>{t("history")}</h3>
          <ol className="sf-timeline">
            {history(data, id, details, now).map((e, i) => (
              <li key={i}>
                <time>{local(e.at)}</time>
                <b>
                  {e.record
                    ? e.record.scope === "global"
                      ? t("global")
                      : customerName(e.record.org)
                    : t("redacted")}
                </b>
                <small>
                  {t(e.duration)} · {t(e.status)} ·{" "}
                  {t(e.automatic ? "automatic" : "manual")}
                </small>
                {e.record && (
                  <small>
                    {e.record.room} {e.record.evidence}{" "}
                    {e.record.release &&
                      [
                        local(e.record.release.at),
                        ui.actorName(e.record.release.by),
                        e.record.release.reason,
                      ].join(" · ")}
                  </small>
                )}
              </li>
            ))}
          </ol>
        </Dialog>
      )}
    </ManagementPage>
  );
}
