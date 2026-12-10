"use client";
import { useState } from "react";
import { useLocale } from "@ai-live/i18n/react";
import {
  MoreHorizontal,
  Star,
  Play,
  Clapperboard,
  ArrowRight,
  Film,
  Pin,
  Layers,
} from "lucide-react";
import { useAccess } from "../../shared/scenario/admin-access-store";
import { balance } from "../../shared/scenario/entitlements";
import { useScenario } from "../../shared/scenario/scenario-context";
import { DesignLayer } from "../../shared/components/design-layer";
import { PageState } from "../../shared/components/ui";
import { normalized } from "../voices/model";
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
import {
  active,
  available,
  customerStatus,
  libraryGroup,
  effective,
} from "./rules";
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
    { list, controls, reset } = usePublicFilters(pubs);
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
        (!f || libraryGroup(customerStatus(a)) === f),
    )
    .sort(
      (a, b) => Number(b.pinned) - Number(a.pinned) || b.updated - a.updated,
    );
  const duplicate =
    !!name.trim() &&
    mine.some(
      (a) =>
        (view !== "rename" || a.id !== id) &&
        normalized(a.name) === normalized(name),
    );
  return (
    <div className="an-web an-stack an-library">
      <div className="an-heading an-library-head">
        <div className="an-grow">
          <small>{u.customer.name}</small>
          <h1>{t("library")}</h1>
        </div>
        <span className="an-slot">
          <Layers size={15} aria-hidden="true" />
          {t("slots", { n: slots })}
        </span>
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
          <div className="an-library-tools">
            <SearchField value={search} onChange={find} label={t("search")} />
            <div className="an-pills" role="group" aria-label={t("state")}>
              {[
                "",
                "draft",
                "inProgress",
                "ready",
                "needsChanges",
                "inactive",
              ].map((group) => (
                <button
                  key={group}
                  type="button"
                  aria-pressed={f === group}
                  onClick={() => filter(group)}
                >
                  {t(group || "allHosts")}
                </button>
              ))}
            </div>
          </div>
          <div className="an-cards">
            {rows.map((a) => {
              const status = customerStatus(a);
              const group = libraryGroup(status);
              const action =
                status === "rejected"
                  ? "reviewResult"
                  : group === "needsChanges"
                    ? "inspectBlock"
                    : group === "inProgress"
                      ? "inspectProgress"
                      : status === "blocked"
                        ? "inspectBlock"
                        : "openClips";
              return (
                <article className="an-card an-host-card" key={a.id}>
                  <div
                    className="an-cover"
                    style={{
                      backgroundImage: a.poster && "url(" + a.poster + ")",
                    }}
                    data-tone={a.id.charCodeAt(a.id.length - 1) % 4}
                  >
                    <span className="an-photo-status">
                      <State value={status} />
                    </span>
                    {a.pinned && (
                      <Pin
                        size={16}
                        className="an-pin"
                        aria-label={t("pinHost")}
                      />
                    )}
                  </div>
                  <div className="an-card-body">
                    <div className="an-row">
                      <button
                        className="mg-link an-grow an-host-link"
                        onClick={() => update({ anchor: a.id })}
                      >
                        {a.name}
                      </button>
                      {u.manage && (
                        <button
                          className="an-host-menu"
                          aria-label={t("more") + " " + a.name}
                          onClick={() => open("menu", a)}
                        >
                          <MoreHorizontal size={18} />
                        </button>
                      )}
                    </div>
                    <small className="an-card-metadata">
                      <Film size={14} aria-hidden="true" />
                      {t("clipCount", {
                        n: a.clips.filter(available).length,
                        total: a.clips.length,
                      })}
                    </small>
                    <small>
                      {a.paid && a.batches.some(active)
                        ? t("expand")
                        : a.common
                          ? t("common")
                          : t("missingFallback")}
                    </small>
                    {a.note && (
                      <small className="an-card-note" title={a.note}>
                        {a.note}
                      </small>
                    )}
                    <span className="an-card-next">
                      {t(action)} <ArrowRight size={15} aria-hidden="true" />
                    </span>
                  </div>
                </article>
              );
            })}
          </div>
          {!rows.length && (
            <div className="an-empty an-empty-state">
              <Clapperboard size={28} aria-hidden="true" />
              <strong>{t(mine.length ? "noResults" : "emptyLibrary")}</strong>
              {mine.length ? (
                <Action
                  label="clearFilters"
                  onClick={() => {
                    find("");
                    filter("");
                  }}
                />
              ) : (
                <>
                  <p>
                    {t("firstUploadHint", {
                      n: effective(s.anchors, org).mainSeconds,
                    })}
                  </p>
                  {u.manage && (
                    <Action
                      label="create"
                      onClick={() =>
                        slots ? open("create") : notify(t("noSlots"))
                      }
                    />
                  )}
                </>
              )}
            </div>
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
                <article className="an-card an-host-card" key={h.id}>
                  <button
                    className="an-cover an-hover-preview"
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
                    title={t("hoverPreviewHint")}
                    aria-label={t("preview") + " · " + h.name.en}
                  >
                    <span>
                      {t(h.multi ? "multi" : "single")} ·{" "}
                      {h.clips.filter(available).length}
                    </span>
                    <span className="an-play-mark">
                      <Play size={16} fill="currentColor" aria-hidden="true" />
                    </span>
                  </button>
                  <div className="an-card-body">
                    <div className="an-row">
                      <button
                        className="mg-link an-grow"
                        onClick={() => see(h)}
                      >
                        {h.name.en}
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
                    {(h.categories.length > 0 || h.styles.length > 0) && (
                      <small>
                        {[...h.categories, ...h.styles]
                          .map((code) => {
                            const tag = [
                              ...s.anchors.categories,
                              ...s.anchors.styles,
                            ].find((x) => x.code === code);
                            return tag ? localized(tag.name, locale) : code;
                          })
                          .join(" · ")}
                      </small>
                    )}
                    {voice && (
                      <small>
                        {t("voice")} · {localized(voice.name, locale)}
                      </small>
                    )}
                    {h.multi && (
                      <button className="an-card-next" onClick={() => see(h)}>
                        {t("viewClips")}
                        <ArrowRight size={15} aria-hidden="true" />
                      </button>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
          {!publicRows.length && (
            <p className="an-empty" role="status">
              {t("noResults")}{" "}
              <Action
                label="clearFilters"
                onClick={() => {
                  reset();
                  onlyStars(false);
                }}
              />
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
            disabled={!name.trim() || duplicate}
            error={duplicate ? t("invalidName") : undefined}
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
              {view === "create" && <p>{t("draftCost")}</p>}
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
          title={pub.name.en}
          close={() => show("")}
        >
          <div className="an-section an-stack scroll-area">
            <small>{t("studioMultilingualPreviewHint")}</small>
            <small>
              {[
                t(pub.config.gender),
                t(pub.orientation),
                t(pub.config.mode === "scene" ? "fixed" : "transparent"),
                ...pub.regions,
                ...pub.categories.map((code) => {
                  const tag = s.anchors.categories.find((x) => x.code === code);
                  return tag ? localized(tag.name, locale) : code;
                }),
                ...pub.styles.map((code) => {
                  const tag = s.anchors.styles.find((x) => x.code === code);
                  return tag ? localized(tag.name, locale) : code;
                }),
              ].join(" · ")}
            </small>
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
