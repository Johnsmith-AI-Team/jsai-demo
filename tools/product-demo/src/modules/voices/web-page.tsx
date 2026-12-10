"use client";
import { useEffect, useState } from "react";
import { Transport, usePlayback } from "./player";
import { useLocale, useTranslations } from "@ai-live/i18n/react";
import { ChevronRight, Plus, Star } from "lucide-react";
import { useFrame } from "../../shared/components/frame-context";
import { useScenario } from "../../shared/scenario/scenario-context";
import { useAccess } from "../../shared/scenario/admin-access-store";
import { PageState } from "../../shared/components/ui";
import { Filter, options } from "../admin/controls";
import {
  Badge,
  Tabs,
  Empty,
  MoreFilters,
  SearchField,
  dateTime,
  useVoiceRoute,
} from "./common";
import { library, workspace, latestVoices } from "./access";
import { CreateDialog } from "./create-dialog";
import { WebDetail } from "./web-detail";
import { localized, type Workspace } from "./types";
import { favorite, orgCredits, returned } from "./model";
import { editVoices } from "./store";
import { previewTrack, QuickPlay, useDictionary } from "./audio-ui";
export function useVoiceWorkspace(): Workspace {
  const f = useFrame();
  const [source, org] = f.selection?.split(":") ?? [];
  return { source: source ?? "", org: org ?? "", email: f.profileEmail };
}
export function WebVoices() {
  const w = useVoiceWorkspace();
  return <VoiceList key={w.source + w.org + w.email} w={w} />;
}
function VoiceList({ w }: { w: Workspace }) {
  const t = useTranslations("voice"),
    locale = useLocale(),
    s = useAccess(),
    { q, update } = useVoiceRoute(),
    { viewState, notify } = useScenario(),
    dict = useDictionary();
  const [create, setCreate] = useState(q.get("tab") === "create"),
    [selectedFilters, set] = useState<Record<string, string>>({}),
    [closed, showClosed] = useState(false),
    [stars, onlyStars] = useState(false);
  const player = usePlayback(),
    { track, close } = player;
  const user = workspace(s, w);
  const catalogue = library(s, w);
  const mineRecords = latestVoices(s.voices, w.org);
  const isPublic = q.get("tab") === "library";
  const playingVoice =
    track &&
    (isPublic ? catalogue : mineRecords).find((v) => v.id === track.voiceId);
  const playable = !!(
    user &&
    !q.has("request") &&
    viewState === "normal" &&
    playingVoice?.status === "ready" &&
    track?.code &&
    playingVoice.previews[track.code]?.src === track.src &&
    (!("languages" in playingVoice) ||
      playingVoice.languages.includes(track.code))
  );
  useEffect(() => {
    if (track && !playable) close();
  }, [track, playable, close]);
  if (!user) return <PageState state="forbidden" layout="table" />;
  if (viewState !== "normal")
    return <PageState state={viewState} layout="table" />;
  const { customer, manage } = user,
    tab = q.get("tab") === "library" ? "library" : "mine",
    mine = tab === "mine";
  const all = mineRecords,
    request = q.get("request"),
    record = s.voices.requests.find((r) => r.org === w.org && r.id === request);
  const open = (id: string) => update({ request: id, tab: null }),
    back = () => update({ request: null });
  if (request)
    return record ? (
      <WebDetail key={record.id} r={record} w={w} open={open} back={back} />
    ) : (
      <section className="v-detail">
        <p>{t("forbidden")}</p>
        <button className="mg-link" onClick={back}>
          {t("back")}
        </button>
      </section>
    );
  const reset = () => {
    set({});
    onlyStars(false);
    showClosed(false);
  };
  const filters = dict.activeFilters(selectedFilters);
  const put = (k: string, value: string) => set({ ...filters, [k]: value });
  const query = filters.search?.trim().toLowerCase() ?? "",
    status = filters.status;
  const rows = all
    .filter(
      (r) =>
        (closed || r.status !== "closed") &&
        r.name.toLowerCase().includes(query) &&
        (!status ||
          (status === "processing"
            ? ["queued", "training", "pending", "exception"].includes(r.status)
            : status === "returned"
              ? returned(r.status)
              : status === "inactive"
                ? ["disabled", "blocked"].includes(r.status)
                : r.status === status)),
    )
    .sort((a, b) => b.updated - a.updated);
  const selected = s.voices.favorites[w.org] ?? [];
  const list = catalogue.filter(
    (v) =>
      (!stars || selected.includes(v.id)) &&
      (!filters.languages || v.languages.includes(filters.languages)) &&
      (!filters.regions || v.region === filters.regions) &&
      (!filters.gender || v.gender === filters.gender) &&
      (!filters.styles || v.styles.includes(filters.styles)) &&
      [...Object.values(v.name), ...Object.values(v.description)].some((x) =>
        x.toLowerCase().includes(query),
      ),
  );
  const add = (
    <button className="v-btn primary" onClick={() => setCreate(true)}>
      <Plus size={17} />
      {t("create")}
    </button>
  );
  return (
    <section className="v-web vm-web">
      <header className="v-page-head">
        <div>
          <h1>{t("voiceLibrary")}</h1>
          <p>
            {customer.name} · {customer.id}　
            <span
              className="vm-slot"
              role="status"
              data-empty={!orgCredits(s, w.org)}
              key={orgCredits(s, w.org)}
            >
              {t("remaining", { n: orgCredits(s, w.org) })}
            </span>
          </p>
        </div>
        {manage && <div className="v-head-actions">{add}</div>}
      </header>
      <div className="v-library-tabs">
        <Tabs
          label={t("voiceLibrary")}
          active={tab}
          items={[
            { id: "mine", label: t("mine") },
            { id: "library", label: t("library") },
          ]}
          choose={(v) => {
            if (v === tab) return;
            close();
            reset();
            update({ tab: v });
          }}
        />
      </div>
      <div className="v-filters vm-line">
        <SearchField
          label={t(mine ? "search" : "publicQuery")}
          value={filters.search ?? ""}
          set={(v) => put("search", v)}
        />
        {mine ? (
          <>
            <Filter
              value={status ?? ""}
              label={t("status")}
              set={(v) => put("status", v)}
            >
              {options(["processing", "ready", "returned", "inactive"], (k) =>
                t(k),
              )}
            </Filter>
            <label>
              <input
                type="checkbox"
                checked={closed}
                onChange={(e) => showClosed(e.target.checked)}
              />
              {t("includeClosed")}
            </label>
          </>
        ) : (
          <>
            <MoreFilters
              count={
                [
                  filters.languages,
                  filters.regions,
                  filters.gender,
                  filters.styles,
                ].filter(Boolean).length
              }
            >
              {(["languages", "regions", "gender", "styles"] as const).map(
                (k) => (
                  <Filter
                    key={k}
                    label={t(k)}
                    value={filters[k] ?? ""}
                    set={(v) => put(k, v)}
                  >
                    {k === "gender"
                      ? options(["female", "male"], (x) => t(x))
                      : dict.options(k)}
                  </Filter>
                ),
              )}
            </MoreFilters>
            <label>
              <input
                type="checkbox"
                checked={stars}
                onChange={(e) => onlyStars(e.target.checked)}
              />
              {t("onlyStars")}
            </label>
          </>
        )}
        {(Object.values(filters).some(Boolean) || stars || closed) && (
          <button className="v-text" onClick={reset}>
            {t("clear")}
          </button>
        )}
      </div>
      <div className="v-scroll scroll-area" key={tab}>
        {mine && !all.length ? (
          <div className="v-empty">
            <p>{t("emptyHelp")}</p>
            {!manage && <small>{t("readonly")}</small>}
          </div>
        ) : !(mine ? rows : list).length ? (
          <Empty reset={reset} />
        ) : (
          <ul className={"v-list" + (mine ? "" : " v-public")}>
            {mine
              ? rows.map((r) => (
                  <li
                    key={r.id}
                    className="v-row"
                    data-active={track?.voiceId === r.id}
                  >
                    <QuickPlay
                      shared={player}
                      key={r.status}
                      track={{
                        ...previewTrack(r, r.lang, r.name),
                        ...(r.status === "ready" ? {} : { src: "" }),
                      }}
                    />
                    <button
                      data-voice-row={r.id}
                      className="v-row-body"
                      onClick={() => open(r.id)}
                    >
                      <span className="v-voice-label">
                        <b>{r.name}</b>
                        <small>
                          {[t(r.gender), dict.lang(r.lang), r.description]
                            .filter(Boolean)
                            .join(" · ")}
                        </small>
                      </span>
                      <small>
                        {dateTime(r.updated, locale, customer.zone)}
                      </small>
                      <Badge r={r} />
                      <ChevronRight size={17} />
                    </button>
                  </li>
                ))
              : list.map((v) => {
                  const name = localized(v.name, locale),
                    star = selected.includes(v.id),
                    code = filters.languages || v.lang;
                  return (
                    <li
                      key={v.id}
                      className="v-row"
                      data-active={track?.voiceId === v.id}
                    >
                      <QuickPlay
                        shared={player}
                        key={code}
                        track={previewTrack(v, code, name)}
                      />
                      <div className="vm-flex">
                        <span className="v-voice-label">
                          <b>{name}</b>
                          <small>{localized(v.description, locale)}</small>
                        </span>
                        <span className="vm-pair">
                          {t(v.gender)} · {dict.label("regions", v.region)}
                          <small>
                            {v.languages.map(dict.lang).join(" / ")}
                          </small>
                        </span>
                        <span className="vm-tags">
                          {v.styles.map((k) => (
                            <small key={k}>{dict.label("styles", k)}</small>
                          ))}
                        </span>
                      </div>
                      <button
                        className="v-icon vm-star"
                        aria-pressed={star}
                        title={t(star ? "unstar" : "star")}
                        aria-label={t(star ? "unstar" : "star") + " " + name}
                        onClick={async () => {
                          const error = await editVoices((s) =>
                            favorite(s, w, v.id, !star),
                          );
                          if (error) notify(t(error));
                        }}
                      >
                        <Star size={19} fill={star ? "currentColor" : "none"} />
                      </button>
                    </li>
                  );
                })}
          </ul>
        )}
        <footer role="status" className="v-mine-count">
          {t("count", { n: mine ? rows.length : list.length })}
        </footer>
      </div>
      {track && playable && (
        <Transport
          track={{ ...track, download: undefined }}
          player={player}
          dock
          onClose={close}
        />
      )}
      {manage && create && (
        <CreateDialog
          w={w}
          open={open}
          close={() => {
            setCreate(false);
            if (q.get("tab") === "create") update({ tab: null });
          }}
        />
      )}
    </section>
  );
}
