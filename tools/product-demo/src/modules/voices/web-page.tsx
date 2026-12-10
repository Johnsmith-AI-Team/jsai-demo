"use client";
import { useEffect, useState } from "react";
import { Transport, usePlayback } from "./player";
import { useLocale, useTranslations } from "@ai-live/i18n/react";
import {
  AudioLines,
  ChevronRight,
  Globe2,
  Library,
  Mic2,
  Plus,
  Star,
  Ticket,
} from "lucide-react";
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
import { defaultLanguage, type Workspace } from "./types";
import { favorite, orgCredits, returned } from "./model";
import { resolvePublicPlayback } from "./previews";
import { editVoices } from "./store";
import { previewTrack, QuickPlay, useDictionary } from "./audio-ui";

const preferredLangKey = "demo.voices.preferredLang";
function readPreferredLang() {
  if (typeof window === "undefined") return "";
  try {
    return window.sessionStorage.getItem(preferredLangKey) ?? "";
  } catch {
    return "";
  }
}
function savePreferredLang(code: string) {
  if (typeof window === "undefined") return;
  try {
    window.sessionStorage.setItem(preferredLangKey, code);
  } catch {
    // Ignore storage restriction in private browsing.
  }
}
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
    [tabFilters, setTabFilters] = useState<
      Record<string, Record<string, string>>
    >({}),
    [closed, showClosed] = useState(false),
    [stars, onlyStars] = useState(false),
    [preferredLang, setPreferredLang] = useState<string>(readPreferredLang);
  const player = usePlayback(),
    { track, close } = player;
  const user = workspace(s, w);
  const enabledLangs = dict.choices("languages");
  const orgLangRaw = user
    ? user.customer.lang === "zh"
      ? "zh-CN"
      : user.customer.lang
    : "";
  const defaultPriorityLang = enabledLangs.some((o) => o.id === orgLangRaw)
    ? orgLangRaw
    : defaultLanguage(s.voices, locale);
  const priorityLang = enabledLangs.some((o) => o.id === preferredLang)
    ? preferredLang
    : defaultPriorityLang;
  const catalogue = library(s, w, priorityLang);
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
      playingVoice.languages.includes(track.code) ||
      playingVoice.lang === track.code)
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
  const set = (value: Record<string, string>) =>
    setTabFilters((last) => ({ ...last, [tab]: value }));
  const reset = () => {
    set({});
    if (mine) showClosed(false);
    else onlyStars(false);
  };
  const filters = dict.activeFilters(tabFilters[tab] ?? {});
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
  const playTarget = filters.languages || priorityLang;
  const list = catalogue.filter(
    (v) =>
      (!stars || selected.includes(v.id)) &&
      (!filters.languages || v.languages.includes(filters.languages)) &&
      (!filters.accents || v.accent === filters.accents) &&
      (!filters.gender || v.gender === filters.gender) &&
      (!filters.styles || v.styles.includes(filters.styles)) &&
      [v.name, v.id].some((x) => x.toLowerCase().includes(query)),
  );
  const visibleMine = all.filter((r) => closed || r.status !== "closed");
  const credits = orgCredits(s, w.org);
  const activeFilter =
    Object.values(filters).some(Boolean) || (mine ? closed : stars);
  const add = (
    <button className="v-btn primary" onClick={() => setCreate(true)}>
      <Plus size={17} />
      {t("create")}
    </button>
  );
  return (
    <section className="v-web vm-web">
      <header className="v-page-head">
        <div className="vm-library-title">
          <span className="vm-library-mark" aria-hidden="true">
            <AudioLines size={30} />
          </span>
          <div>
            <h1>{t("voiceLibrary")}</h1>
            <p>
              {customer.name} · {customer.id}
            </p>
          </div>
        </div>
        <div className="v-head-actions">
          <span className="vm-slot" role="status" data-empty={!credits}>
            <Ticket size={15} />
            <span className="vm-credit-full">{t("remaining", { n: credits })}</span>
            <span className="vm-credit-short">{t("compactSlots", { n: credits })}</span>
          </span>
          {manage && add}
        </div>
      </header>
      <div className="vm-library-panel">
        <div className="v-library-tabs">
          <Tabs
            label={t("voiceLibrary")}
            active={tab}
            items={[
              {
                id: "mine",
                ariaLabel: t("mine"),
                label: (
                  <>
                    <Mic2 size={16} />
                    {t("mine")}
                    <span className="vm-tab-total">{visibleMine.length}</span>
                  </>
                ),
              },
              {
                id: "library",
                ariaLabel: t("library"),
                label: (
                  <>
                    <Library size={16} />
                    {t("library")}
                    <span className="vm-tab-total">{catalogue.length}</span>
                  </>
                ),
              },
            ]}
            choose={(v) => {
              if (v === tab) return;
              close();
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
              <Filter
                label={t("languages")}
                value={filters.languages ?? ""}
                set={(v) => put("languages", v)}
              >
                {dict.options("languages")}
              </Filter>
              <MoreFilters
                desktop
                count={
                  [filters.accents, filters.gender, filters.styles].filter(
                    Boolean,
                  ).length
                }
              >
                {(["accents", "gender", "styles"] as const).map((k) => (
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
                ))}
              </MoreFilters>
              <button
                type="button"
                className="vm-favorite-filter"
                aria-pressed={stars}
                onClick={() => onlyStars(!stars)}
              >
                <Star size={15} fill={stars ? "currentColor" : "none"} />
                {t("onlyStars")}
              </button>
            </>
          )}
          {activeFilter && (
            <button className="v-text" onClick={reset}>
              {t("clear")}
            </button>
          )}
        </div>
        <div className="v-scroll scroll-area" key={tab}>
          {!mine && !filters.languages && enabledLangs.length > 0 && (
            <div
              className="vm-lang-bar"
              role="group"
              aria-label={t("priorityLang")}
            >
              <span className="vm-lang-label">
                <Globe2 size={14} />
                {t("recommendedLang", { lang: dict.lang(priorityLang) })}
              </span>
              <div className="vm-lang-pills">
                {enabledLangs.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    className="vm-lang-pill"
                    aria-pressed={priorityLang === opt.id}
                    onClick={() => {
                      setPreferredLang(opt.id);
                      savePreferredLang(opt.id);
                    }}
                  >
                    {opt.name}
                  </button>
                ))}
              </div>
            </div>
          )}
          {mine && !visibleMine.length ? (
            <div className="v-empty">
              <Mic2 size={27} />
              <strong>{t("emptyMine")}</strong>
              <p>{t("emptyHelp")}</p>
              {manage && add}
              {!manage && <small>{t("readonly")}</small>}
            </div>
          ) : !mine &&
            stars &&
            !catalogue.some((v) => selected.includes(v.id)) ? (
            <div className="v-empty">
              <Star size={27} />
              <strong>{t("emptyFavorites")}</strong>
              <p>{t("favoriteHelp")}</p>
              <button className="v-text" onClick={reset}>
                {t("browsePublic")}
              </button>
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
                          <span className="vm-voice-name">
                            <b>{r.name}</b>
                            <Badge r={r} />
                          </span>
                          <small>
                            {[t(r.gender), dict.lang(r.lang), r.description]
                              .filter(Boolean)
                              .join(" · ")}
                          </small>
                        </span>
                        <time
                          className="vm-row-time"
                          dateTime={new Date(r.updated).toISOString()}
                        >
                          {dateTime(r.updated, locale, customer.zone)}
                        </time>
                        <span className="vm-row-action">
                          {t(
                            r.status === "ready"
                              ? "listenDetails"
                              : ["rejected", "failed", "blocked"].includes(
                                    r.status,
                                  )
                                ? "viewReason"
                                : [
                                      "pending",
                                      "training",
                                      "queued",
                                      "exception",
                                    ].includes(r.status)
                                  ? "viewProgress"
                                  : "editRequest",
                          )}
                          <ChevronRight size={15} />
                        </span>
                      </button>
                    </li>
                  ))
                : list.map((v) => {
                    const name = v.name,
                      star = selected.includes(v.id),
                      resolved = resolvePublicPlayback(v, playTarget),
                      fallbackNote = resolved.fallback
                        ? t("fallbackPreviewHint", {
                            original: dict.lang(resolved.code),
                            target: dict.lang(playTarget),
                          })
                        : undefined;
                    return (
                      <li
                        key={v.id}
                        className="v-row"
                        data-active={track?.voiceId === v.id}
                      >
                        <QuickPlay
                          shared={player}
                          waveform
                          key={resolved.code + "-" + playTarget}
                          track={previewTrack(
                            v,
                            resolved.code,
                            name,
                            fallbackNote,
                          )}
                        />
                        <div className="vm-flex">
                          <span className="v-voice-label">
                            <b>{name}</b>
                            <small>
                              {[
                                t(v.gender),
                                dict.lang(v.lang),
                                v.accent ? dict.label("accents", v.accent) : "",
                              ]
                                .filter(Boolean)
                                .join(" · ")}
                            </small>
                            {fallbackNote && (
                              <small className="vm-fallback-tag">
                                {fallbackNote}
                              </small>
                            )}
                          </span>
                          <span className="vm-pair">
                            <small>{t("applicable")}</small>
                            <span>{v.languages.map(dict.lang).join(" / ")}</span>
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
                          <Star
                            size={19}
                            fill={star ? "currentColor" : "none"}
                          />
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
