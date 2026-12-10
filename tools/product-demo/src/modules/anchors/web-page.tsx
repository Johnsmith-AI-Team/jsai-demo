"use client";
import { useState } from "react";
import { useLocale } from "@ai-live/i18n/react";
import { MoreHorizontal, Star, Play } from "lucide-react";
import { useAccess } from "../../shared/scenario/admin-access-store";
import { balance } from "../../shared/scenario/entitlements";
import { useScenario } from "../../shared/scenario/scenario-context";
import { DesignLayer } from "../../shared/components/design-layer";
import { PageState } from "../../shared/components/ui";
import { Filter, options } from "../admin/controls";
import { Dialog, SearchField } from "../admin/management-ui";
import { Tabs, useVoiceRoute } from "../voices/common";
import { useVoiceWorkspace } from "../voices/web-page";
import { localized, type Workspace } from "../voices/types";
import {
  Action,
  Confirm,
  Field,
  State,
  Tick,
  useText,
  useWrite,
} from "./common";
import { Player } from "./media-ui";
import { library, recommended, userScope } from "./access";
import { active, available, customerStatus } from "./rules";
import { customerAction } from "./customer-model";
import { usePublicFilters } from "./public-filters";
import { Workbench } from "./workbench";
import { StudioDrawer } from "./studio";
import type { Clip, Clone, PublicAnchor } from "./types";
export function WebAnchors() {
  const w = useVoiceWorkspace();
  return <HostLibrary key={w.org + w.source + w.email} w={w} />;
}
function HostLibrary({ w }: { w: Workspace }) {
  const t = useText(),
    locale = useLocale(),
    s = useAccess(),
    write = useWrite(),
    { notify, viewState } = useScenario(),
    { q, update } = useVoiceRoute();
  const u = userScope(s, w),
    org = w.org,
    mine = s.anchors.clones.filter((a) => a.org === org),
    pubs = library(s, w),
    { list, controls } = usePublicFilters(pubs);
  const [search, find] = useState(""),
    [f, filter] = useState(""),
    [stars, onlyStars] = useState(false),
    [view, show] = useState(
      q.get("tab") === "create" && u?.manage ? "create" : "",
    ),
    [id, focus] = useState(""),
    [name, setName] = useState(""),
    [note, setNote] = useState(""),
    [selectedClip, player] = useState<Clip>();
  const picked = mine.find((a) => a.id === id),
    pub = pubs.find((a) => a.id === id),
    play = pub?.clips.find((c) => c.id === selectedClip?.id && available(c)),
    detail = mine.find((a) => q.get("anchor") === a.id),
    tab = q.get("tab") === "public" ? "public" : "mine",
    slots = balance(s, org, "cloned_anchor_slots"),
    favorites = s.anchors.favorites[org] ?? [],
    publicRows = list.filter((h) => !stars || favorites.includes(h.id));
  if (!u || (q.has("anchor") && !detail))
    return <PageState state="forbidden" layout="table" />;
  if (viewState !== "normal")
    return <PageState state={viewState} layout="table" />;
  if (detail) return <Workbench key={detail.id} w={w} a={detail} />;
  function open(mode: string, a?: Clone) {
    focus(a?.id ?? "");
    setName(a ? a.name + (mode === "copy" ? " " + t("copySuffix") : "") : "");
    setNote(a?.note ?? "");
    show(mode);
  }
  const see = (h: PublicAnchor) => {
    focus(h.id);
    show("publicClips");
  };
  const rows = mine
    .filter(
      (a) =>
        a.name.toLowerCase().includes(search.trim().toLowerCase()) &&
        (!f || customerStatus(a) === f),
    )
    .sort(
      (a, b) => Number(b.pinned) - Number(a.pinned) || b.updated - a.updated,
    );
  return (
    <div className="an-web an-stack">
      <div className="an-heading">
        <div className="an-grow">
          <small>{u.customer.name}</small>
          <h1>{t("library")}</h1>
        </div>
        <strong className="an-slot">{t("slots", { n: slots })}</strong>
        <Action label="studio" onClick={() => show("studio")} />
        {u.manage && (
          <Action
            primary
            label="create"
            onClick={() => (slots ? open("create") : notify(t("noSlots")))}
          />
        )}
      </div>
      <Tabs
        label={t("library")}
        active={tab}
        choose={(v) => update({ tab: v })}
        items={[
          { id: "mine", label: t("mine") + " · " + mine.length },
          { id: "public", label: t("public") + " · " + pubs.length },
        ]}
      />
      {tab === "mine" ? (
        <>
          <div className="an-filters">
            <SearchField value={search} onChange={find} label={t("search")} />
            <Filter value={f} set={filter} label={t("state")}>
              {options([...new Set(mine.map(customerStatus))], t)}
            </Filter>
          </div>
          <div className="an-cards">
            {rows.map((a) => (
              <article className="an-card" key={a.id}>
                <button
                  className="an-cover"
                  style={{
                    backgroundImage: a.poster && "url(" + a.poster + ")",
                  }}
                  data-tone={a.id.charCodeAt(a.id.length - 1) % 4}
                  onClick={() => update({ anchor: a.id })}
                  aria-label={a.name}
                >
                  <State value={customerStatus(a)} />
                </button>
                <div className="an-card-body">
                  <div className="an-row">
                    <button
                      className="mg-link an-grow"
                      onClick={() => update({ anchor: a.id })}
                    >
                      {a.pinned ? "★ " : ""}
                      {a.name}
                    </button>
                    {u.manage && (
                      <button
                        aria-label={t("more") + " " + a.name}
                        onClick={() => open("menu", a)}
                      >
                        <MoreHorizontal size={18} />
                      </button>
                    )}
                  </div>
                  <small>
                    {t("clipCount", {
                      n: a.clips.filter(available).length,
                      total: a.clips.length,
                    })}{" "}
                    ·{" "}
                    {a.paid && a.batches.some(active)
                      ? t("expand")
                      : a.common
                        ? t("common")
                        : "—"}
                  </small>
                  {a.note && <small>{a.note}</small>}
                </div>
              </article>
            ))}
          </div>
          {!rows.length && (
            <p className="an-section">
              {t(mine.length ? "noResults" : "empty")}
            </p>
          )}
        </>
      ) : (
        <>
          {controls}
          <Tick label="favorites" value={stars} change={onlyStars} />
          <div className="an-cards">
            {publicRows.map((h) => {
              const voice = recommended(s, org, h.voice);
              const preview = h.clips.find(
                (c) => c.id === h.common && available(c),
              );
              return (
                <article className="an-card" key={h.id}>
                  <button
                    className="an-cover"
                    style={
                      h.poster
                        ? { backgroundImage: "url(" + h.poster + ")" }
                        : undefined
                    }
                    data-tone={h.id.charCodeAt(h.id.length - 1) % 4}
                    onClick={() => {
                      focus(h.id);
                      player(preview);
                      show("preview");
                    }}
                    disabled={!preview}
                    aria-label={
                      t("preview") + " · " + localized(h.name, locale)
                    }
                  >
                    <span>
                      {t(h.multi ? "multi" : "single")} ·{" "}
                      {h.clips.filter(available).length}
                    </span>
                    <Play size={20} />
                  </button>
                  <div className="an-card-body">
                    <div className="an-row">
                      <button
                        className="mg-link an-grow"
                        onClick={() => see(h)}
                      >
                        {localized(h.name, locale)}
                      </button>
                      <button
                        aria-label={t("star")}
                        aria-pressed={favorites.includes(h.id)}
                        onClick={() =>
                          write((d) => {
                            if (!library(d, w).some((x) => x.id === h.id))
                              return "denied";
                            const old = d.anchors.favorites[org] ?? [];
                            d.anchors.favorites[org] = old.includes(h.id)
                              ? old.filter((k) => k !== h.id)
                              : [...old, h.id];
                            return null;
                          }, "")
                        }
                      >
                        <Star
                          size={16}
                          fill={
                            favorites.includes(h.id) ? "currentColor" : "none"
                          }
                        />
                      </button>
                    </div>
                    <small>
                      {t(h.config.gender)} · {h.regions.join(" / ")} ·{" "}
                      {t(h.config.mode === "scene" ? "fixed" : "transparent")}
                    </small>
                    {voice && (
                      <small>
                        {t("voice")} · {localized(voice.name, locale)}
                      </small>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
          {!publicRows.length && (
            <p className="an-empty" role="status">
              {t("noResults")}
            </p>
          )}
        </>
      )}
      {view === "studio" && <StudioDrawer w={w} close={() => show("")} />}
      {view === "preview" && pub && play && (
        <Player
          clip={play}
          poster={pub.poster}
          background={pub.config.mode === "scene" ? "fixed" : "transparent"}
          close={() => {
            player(undefined);
            show("");
          }}
        />
      )}
      {u.manage && view === "menu" && picked && (
        <Dialog title={picked.name} close={() => show("")}>
          <div className="an-stack">
            {(["pin", "rename", "copy", "toggle", "delete"] as const).map(
              (k) => (
                <Action
                  key={k}
                  label={
                    k === "pin"
                      ? picked.pinned
                        ? "unpinHost"
                        : "pinHost"
                      : k === "toggle"
                        ? picked.disabled
                          ? "enableHost"
                          : "disableHost"
                        : k
                  }
                  disabled={
                    (k === "copy" &&
                      (picked.blocked ||
                        !picked.clips.some(available) ||
                        picked.batches.some(active))) ||
                    (k === "toggle" && picked.blocked) ||
                    (k === "delete" &&
                      (picked.live > 0 || picked.batches.some(active)))
                  }
                  title={k === "copy" ? "copyBlocked" : undefined}
                  onClick={async () => {
                    if (k === "pin") {
                      if (
                        await write((d) =>
                          customerAction(d, w, id, {
                            op: k,
                            expected: picked.pinned,
                          }),
                        )
                      )
                        show("");
                    } else
                      open(
                        k === "toggle"
                          ? picked.disabled
                            ? "enableHost"
                            : "disableHost"
                          : k,
                        picked,
                      );
                  }}
                />
              ),
            )}
          </div>
        </Dialog>
      )}
      {u.manage &&
        (["create", "copy", "rename"] as const).some((k) => k === view) && (
          <Dialog
            title={t(view)}
            close={() => show("")}
            save={async () => {
              let target = id;
              if (
                await write((d) => {
                  const err = customerAction(d, w, id, {
                    op: view as "create" | "copy" | "rename",
                    name,
                    note,
                  });
                  if (!err && view !== "rename")
                    target = d.anchors.clones[0]!.id;
                  return err;
                })
              ) {
                show("");
                update({ anchor: target });
              }
            }}
          >
            <div className="an-stack">
              {view === "copy" && <p>{t("copyHelp")}</p>}
              <Field label="name">
                <input
                  required
                  maxLength={40}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                />
              </Field>
              <Field label="note">
                <textarea
                  maxLength={200}
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                />
              </Field>
            </div>
          </Dialog>
        )}
      {u.manage &&
        (view === "delete" ||
          view === "enableHost" ||
          view === "disableHost") &&
        picked && (
          <Confirm
            label={view}
            close={() => show("")}
            run={() =>
              write((d) =>
                customerAction(
                  d,
                  w,
                  id,
                  view === "delete"
                    ? { op: "delete" }
                    : { op: "toggle", expected: view === "enableHost" },
                ),
              )
            }
          >
            {picked.name} ·{" "}
            {t("impact", {
              live: picked.live,
              total: picked.live + picked.planned,
            })}
          </Confirm>
        )}
      {view === "publicClips" && pub && (
        <DesignLayer
          kind="drawer"
          title={localized(pub.name, locale)}
          close={() => show("")}
        >
          <div className="an-section an-stack scroll-area">
            <p>{localized(pub.description, locale)}</p>
            {pub.clips.filter(available).map((c) => (
              <div className="an-clip" key={c.id}>
                <strong>{c.name}</strong>
                <small>
                  {c.note} · {c.seconds}s{" "}
                  {pub.common === c.id ? t("common") : ""}
                </small>
                <Action label="preview" onClick={() => player(c)} />
              </div>
            ))}
          </div>
          {play && (
            <Player
              clip={play}
              poster={pub.poster}
              background={pub.config.mode === "scene" ? "fixed" : "transparent"}
              close={() => player(undefined)}
            />
          )}
        </DesignLayer>
      )}
    </div>
  );
}
