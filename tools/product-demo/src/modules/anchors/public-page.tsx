"use client";
import { useState } from "react";
import { useLocale } from "@ai-live/i18n/react";
import {
  DataTable,
  Dialog,
  ManagementPage,
  useManagement,
} from "../admin/management-ui";
import { Panel } from "../admin/controls";
import { useVoiceRoute, timecode } from "../voices/common";
import { localized } from "../voices/types";
import { PageState } from "../../shared/components/ui";
import { activePerson, can } from "../../shared/scenario/admin-access-model";
import { managePublic } from "./access";
import {
  Action,
  Confirm,
  Field,
  State,
  Thumbnail,
  useText,
  useWrite,
} from "./common";
import { PublicEditor } from "./public-editor";
import { Player } from "./media-ui";
import { publicAction, canPublish, type PublicCommand } from "./public-model";
import { available } from "./rules";
import { usePublicFilters } from "./public-filters";
import type { Clip, PublicAnchor } from "./types";
export function PublicAnchors() {
  const { data, id, time } = useManagement(),
    locale = useLocale(),
    t = useText(),
    write = useWrite(),
    { q, update } = useVoiceRoute(),
    allowed = managePublic(data, id);
  const rows = [...data.anchors.public].sort(
      (a, b) => b.weight - a.weight || b.updated - a.updated,
    ),
    { list, controls, offline } = usePublicFilters(rows, true);
  const [editor, edit] = useState<"create" | "edit" | "append">(),
    [player, play] = useState<{ clip: Clip; bg: string; poster?: string }>(),
    [prompt, ask] = useState<
      | { id: string; op: "offline" | "delete" }
      | { id: string; op: "lip"; expected: boolean }
    >(),
    [editing, setClip] = useState<Clip>();
  const a = rows.find((h) => h.id === q.get("anchor")),
    target = rows.find((x) => x.id === prompt?.id);
  if (
    !can(data, id, "anchors.view") ||
    activePerson(data, id)?.org !== "platform" ||
    (q.has("anchor") && !a)
  )
    return <PageState state="forbidden" layout="table" />;
  const run = (host: PublicAnchor, cmd: PublicCommand) =>
    write((s) => publicAction(s, id, host.id, cmd));
  function actions(h: PublicAnchor) {
    return (
      <div className="an-row">
        {!a && (
          <Action label="details" onClick={() => update({ anchor: h.id })} />
        )}
        {allowed && (
          <>
            {h.publish === "published" ? (
              <Action
                label="takeOffline"
                onClick={() => ask({ id: h.id, op: "offline" })}
              />
            ) : (
              <Action
                label="publish"
                disabled={!canPublish(h)}
                title={!canPublish(h) ? "publishRequirements" : undefined}
                onClick={() => run(h, { op: "publish" })}
              />
            )}
            <Action
              label="lip"
              onClick={() =>
                ask({ id: h.id, op: "lip", expected: h.config.commonLip })
              }
            />
            {h.clips.some((c) => c.status === "failed") && (
              <Action label="retry" onClick={() => run(h, { op: "retry" })} />
            )}
            {!h.ever && (
              <Action
                label="delete"
                onClick={() => ask({ id: h.id, op: "delete" })}
              />
            )}
          </>
        )}
      </div>
    );
  }
  const voice = (h: PublicAnchor) => {
    const v = data.voices.public.find((x) => x.id === h.voice);
    return (
      <span className={offline(h) ? "mc-danger" : ""}>
        {v ? localized(v.name, locale) : "—"}
        {offline(h) && <small>{t("voiceOffline")}</small>}
      </span>
    );
  };
  const show = (h: PublicAnchor, c = h.clips[0]) => {
    if (c)
      play({
        clip: c,
        poster: h.poster,
        bg: h.config.mode === "scene" ? "fixed" : "transparent",
      });
  };
  return (
    <ManagementPage
      page="publicAnchors"
      action={
        allowed && (
          <Action
            primary
            label={a ? "edit" : "newPublic"}
            onClick={() => edit(a ? "edit" : "create")}
          />
        )
      }
    >
      {a ? (
        <Panel>
          <div className="an-section an-stack">
            <Action label="back" onClick={() => update({ anchor: null })} />
            <div className="an-heading">
              <Thumbnail
                name={a.name.en}
                id={a.id}
                poster={a.poster}
                open={() => show(a)}
              />
              <div>
                <small>{a.id}</small>
                <h2>{a.name.en}</h2>
                {a.internalNote && (
                  <p className="mg-muted">
                    {t("internalOpsNote")}：{a.internalNote}
                  </p>
                )}
                {a.framingMeta?.framingType && (
                  <small>
                    {t("framingMetaLabel")} · {t(a.framingMeta.framingType)}
                  </small>
                )}
              </div>
              <State value={a.ready} />
              <State value={a.publish} />
              {voice(a)}
            </div>
            {actions(a)}
            {allowed && (
              <Action
                label={a.multi ? "append" : "upgrade"}
                onClick={() =>
                  a.multi ? edit("append") : run(a, { op: "upgrade" })
                }
              />
            )}
            <DataTable
              label={t("clips")}
              cols={[
                "clipName",
                "sceneNote",
                "main",
                "common",
                "state",
                "action",
              ].map((tk) => t(tk))}
              rows={a.clips.map((c) => ({
                id: c.id,
                cells: [
                  <button
                    key="p"
                    className="mg-link"
                    onClick={() => show(a, c)}
                  >
                    {c.name} ▷ {timecode(c.seconds)}
                  </button>,
                  c.note || "—",
                  a.config.main === c.id ? "✓" : "—",
                  a.common === c.id ? "✓" : "—",
                  <span key="s">
                    <State value={c.status} />
                    {c.reason}
                  </span>,
                  allowed && (
                    <div key="a" className="an-row">
                      <Action
                        label="clipEdit"
                        onClick={() => setClip(structuredClone(c))}
                      />
                      {available(c) && (
                        <>
                          <Action
                            label="setCommon"
                            disabled={c.id === a.common}
                            onClick={() => run(a, { op: "common", clip: c.id })}
                          />
                          <Action
                            label="clipOffline"
                            onClick={() =>
                              run(a, { op: "clipOffline", clip: c.id })
                            }
                          />
                        </>
                      )}
                      {c.status === "offline" && (
                        <Action
                          label="clipOnline"
                          onClick={() =>
                            run(a, { op: "clipOnline", clip: c.id })
                          }
                        />
                      )}
                      {["failed", "draft"].includes(c.status) && (
                        <Action
                          label="remove"
                          onClick={() =>
                            run(a, { op: "removeClip", clip: c.id })
                          }
                        />
                      )}
                    </div>
                  ),
                ],
              }))}
            />
            {!!a.jobs.length && (
              <small>
                {t("jobs")} ·{" "}
                {a.jobs
                  .map(
                    (j) => j.id + " · " + j.clips.length + " · " + t(j.status),
                  )
                  .join(" / ")}
              </small>
            )}
          </div>
        </Panel>
      ) : (
        <Panel>
          {controls}
          <DataTable
            label={t("public")}
            cols={[
              "name",
              "mode",
              "params",
              "categories",
              "voice",
              "state",
              "publishState",
              "audience",
              "updated",
              "action",
            ].map((k) => t(k))}
            rows={list.map((h) => ({
              id: h.id,
              cells: [
                <div key="n" className="an-row">
                  <Thumbnail
                    id={h.id}
                    poster={h.poster}
                    name={h.name.en}
                    open={() => show(h)}
                  />
                  <div>
                    <button
                      className="mg-link"
                      onClick={() => update({ anchor: h.id })}
                    >
                      {h.name.en}
                    </button>
                    <small>{h.id}</small>
                  </div>
                </div>,
                <div key="c">
                  {t(h.multi ? "multi" : "single")} ·{" "}
                  {h.clips.filter(available).length}/{h.clips.length}
                  {h.due && h.ready === "ready" && <small>{t("expand")}</small>}
                  {h.clips.some((c) => c.status === "failed") && (
                    <small className="mc-danger">{t("failed")}</small>
                  )}
                </div>,
                [
                  h.config.gender,
                  h.orientation,
                  h.config.mode === "scene" ? "fixed" : "transparent",
                  h.config.commonLip ? "commonLip" : "specificLip",
                ]
                  .map((k) => t(k))
                  .join(" · "),
                [...h.regions, ...h.categories, ...h.styles]
                  .map((k) => {
                    const tag = [
                      ...data.voices.regions,
                      ...data.anchors.categories,
                      ...data.anchors.styles,
                    ].find((x) => x.code === k);
                    return tag ? localized(tag.name, locale) : k;
                  })
                  .join(" · "),
                voice(h),
                <State key="r" value={h.ready} />,
                <State key="p" value={h.publish} />,
                t(h.limited ? "limited" : "allCustomers") +
                  (h.limited
                    ? " · " + h.customers.length + " / " + h.groups.length
                    : ""),
                h.weight + " · " + time(new Date(h.updated).toISOString()),
                actions(h),
              ],
            }))}
          />
        </Panel>
      )}
      {allowed && editor && (
        <PublicEditor
          old={editor === "create" ? undefined : a}
          append={editor === "append"}
          close={() => edit(undefined)}
          done={(anchor) => update({ anchor })}
        />
      )}
      {player && (
        <Player
          clip={player.clip}
          poster={player.poster}
          background={player.bg}
          close={() => play(undefined)}
        />
      )}
      {allowed && target && prompt && (
        <Confirm
          label={prompt.op === "offline" ? "takeOffline" : prompt.op}
          needReason={prompt.op === "offline"}
          max={200}
          close={() => ask(undefined)}
          run={async (reason) => {
            const ok = await run(
              target,
              prompt.op === "offline"
                ? { op: "offline", reason }
                : prompt.op === "lip"
                  ? { op: "lip", expected: prompt.expected }
                  : { op: prompt.op },
            );
            if (ok && prompt.op === "delete") update({ anchor: null });
            return ok;
          }}
        >
          {prompt.op === "lip" && target.due && (
            <p className="mc-danger">{t("busyLip")}</p>
          )}
          {prompt.op === "lip" && !target.due && target.live > 0 && (
            <p className="an-info-hint">{t("lipNextShowHint")}</p>
          )}
          {t("impact", {
            live: target.live,
            total:
              target.live +
              target.planned +
              Object.values(data.anchors.studios).filter(
                (x) => x.anchor === target.id,
              ).length,
          })}
        </Confirm>
      )}
      {allowed && editing && a && (
        <Dialog
          title={t("clipEdit")}
          close={() => setClip(undefined)}
          save={async () => {
            if (
              await run(a, {
                op: "clipEdit",
                clip: editing.id,
                name: editing.name,
                note: editing.note,
                model: editing.model,
              })
            )
              setClip(undefined);
          }}
        >
          {(
            [
              "name",
              "note",
              ...(editing.status === "failed" ? ["model"] : []),
            ] as ("name" | "note" | "model")[]
          ).map((k) => (
            <Field
              label={
                k === "name"
                  ? "clipName"
                  : k === "note"
                    ? "sceneNote"
                    : "providerId"
              }
              key={k}
            >
              <input
                value={editing[k]}
                onChange={(e) => setClip({ ...editing, [k]: e.target.value })}
              />
            </Field>
          ))}
        </Dialog>
      )}
    </ManagementPage>
  );
}
