"use client";
import { DemoSelect } from "../../shared/components/demo-select";
import { useState, useRef } from "react";
import { useTranslations, useLocale } from "@ai-live/i18n/react";
import { AudioLines, Play, Pause, Upload } from "lucide-react";
import { useAccess } from "../../shared/scenario/admin-access-store";
import { DesignLayer } from "../../shared/components/design-layer";
import { useScenario } from "../../shared/scenario/scenario-context";
import { Dialog, useManagement } from "../admin/management-ui";
import {
  useClipUrl,
  stageRecording,
  durationOf,
  recordingEnvelope,
} from "./files";
import {
  checkClip,
  sampleClip,
  previewLanguage,
  localized,
  enabled,
  type Dictionary,
  type Clip,
  type Sound,
  type PublicVoice,
  type Application,
} from "./types";
import { timecode } from "./common";
import { Transport, usePlayback, type Playback, type Track } from "./player";
import { editVoices } from "./store";
import { testVoice } from "./public-model";
import { canManage } from "./access";
import { byChar } from "./previews";
import { durations, peaks } from "./waveforms";

export function useDictionary() {
  const d = useAccess().voices,
    locale = useLocale();
  const label = (key: Dictionary, code: string) => {
    const o = d[key].find((x) => x.code === code);
    return o ? localized(o.name, locale) : code;
  };
  const choices = (key: Dictionary) =>
    enabled(d[key]).map((x) => ({
      id: x.code,
      name: localized(x.name, locale),
    }));
  const options = (key: Dictionary, keep?: string) =>
    [
      ...choices(key),
      ...(keep && !choices(key).some((x) => x.id === keep)
        ? [{ id: keep, name: label(key, keep), disabled: true }]
        : []),
    ].map((x) => (
      <option value={x.id} key={x.id} disabled={"disabled" in x}>
        {x.name}
      </option>
    ));
  function activeFilters(filters: Record<string, string>) {
    const active = { ...filters };
    for (const key of ["lang", "languages", "regions", "styles"] as const) {
      const code = active[key];
      if (
        code &&
        !choices(key === "lang" ? "languages" : key).some((o) => o.id === code)
      )
        delete active[key];
    }
    return active;
  }
  return {
    activeFilters,
    label,
    choices,
    options,
    d,
    lang: (code: string) => label("languages", code),
  };
}
export function previewTrack(v: Sound, code: string, name: string): Track {
  const p = v.previews[code];
  return {
    id: v.id + ":" + code,
    voiceId: v.id,
    code,
    lang: previewLanguage(code),
    src: p?.src ?? "",
    name,
    seconds: p?.seconds,
    download: name + "-" + code + ".mp3",
  };
}
export function QuickPlay({
  track,
  shared,
  waveform = false,
}: {
  track: Track;
  shared?: Playback;
  waveform?: boolean;
}) {
  const local = usePlayback(),
    player = shared ?? local,
    t = useTranslations("voice"),
    active =
      (player.playing || player.waiting) && player.track?.id === track.id;
  const elapsed = player.track?.id === track.id ? player.pos : 0;
  const fraction = elapsed / (track.seconds || 1);
  return (
    <span
      className="vm-play"
      data-waveform={waveform}
      data-playing={active}
      aria-busy={active && player.waiting}
    >
      <button
        type="button"
        className={track.src ? "v-preview-trigger" : "v-preview-static"}
        aria-label={
          t(!track.src ? "previewUnavailable" : active ? "pause" : "play") +
          " " +
          track.name
        }
        title={track.src ? track.name : t("previewUnavailable")}
        disabled={!track.src}
        onClick={() => player.toggle(track)}
      >
        {!track.src ? (
          <AudioLines size={17} />
        ) : active ? (
          <Pause size={15} fill="currentColor" />
        ) : (
          <Play size={15} fill="currentColor" />
        )}
        {waveform && track.src && (
          <span className="vm-mini-audio" aria-hidden="true">
            <span className="vm-mini-wave">
              {peaks[track.lang]
                .filter((_, index) => index % 5 === 0)
                .map((height, index, bars) => (
                  <i
                    key={index}
                    data-elapsed={index / bars.length < fraction}
                    style={{ height: height + "%" }}
                  />
                ))}
            </span>
            <span>{timecode(elapsed || track.seconds || 0)}</span>
          </span>
        )}
      </button>
      {active && !waveform && <small>{timecode(player.pos)}</small>}
      {!shared && player.error && (
        <button
          type="button"
          className="mg-link"
          onClick={() => player.toggle(track)}
        >
          {t("playError")} {t("again")}
        </button>
      )}
    </span>
  );
}
export function Source({
  clip,
  compact = false,
  draft = false,
}: {
  clip: Clip;
  compact?: boolean;
  draft?: boolean;
}) {
  const src = useClipUrl(clip),
    player = usePlayback(),
    t = useTranslations("voice");
  const track = {
    id: clip.key ?? clip.name,
    src: src ?? "",
    lang: clip.sample ?? ("en" as const),
    name: clip.name,
    seconds: clip.seconds,
    wave: clip.wave,
    original: true,
    download: clip.sample ? clip.name.replace(/\.mp4$/i, ".wav") : clip.name,
  };
  if (compact)
    return (
      <div className="vm-line">
        <QuickPlay track={track} />
        {timecode(clip.seconds)}
      </div>
    );
  return (
    <div className="vm-stack">
      <b className="v-source-name">{clip.name}</b>
      <small>
        {clip.name.split(".").at(-1)?.toUpperCase()} ·{" "}
        {t("clipInfo", {
          size: (clip.bytes / 1024 ** 2).toFixed(2),
          seconds: clip.seconds.toFixed(2),
        })}
      </small>
      {/\.mp4$/i.test(clip.name) && (
        <small>{t(draft ? "videoHint" : "videoExtracted")}</small>
      )}
      {src ? (
        <Transport track={track} player={player} />
      ) : src === undefined ? (
        <p role="status">{t("loading")}</p>
      ) : (
        <p role="alert">{t("fileUnavailable")}</p>
      )}
    </div>
  );
}
export function UploadClip({
  clip,
  lang,
  change,
}: {
  clip?: Clip;
  lang: string;
  change: (clip?: Clip, busy?: boolean) => void;
}) {
  const t = useTranslations("voice"),
    [error, set] = useState(""),
    [busy, wait] = useState(false),
    [over, hover] = useState(false),
    [backup, keep] = useState<Clip>(),
    input = useRef<HTMLInputElement>(null);
  function finish(c?: Clip, problem?: string) {
    const e = problem ?? checkClip(c);
    set(e ?? "");
    if (e && clip) keep(clip);
    if (!e) keep(undefined);
    change(e ? undefined : c, false);
    wait(false);
  }
  async function load(file?: File) {
    if (!file || busy) return;
    const info = { name: file.name, bytes: file.size, seconds: 30 };
    const e = checkClip(info);
    if (e) return finish(undefined, e);
    wait(true);
    change(undefined, true);
    set("");
    try {
      const seconds = await durationOf(file),
        value = { ...info, seconds };
      if (checkClip(value)) return finish(value);
      const wave = await recordingEnvelope(file);
      if (!wave.some((n) => n > 8)) return finish(undefined, "silent");
      finish(stageRecording({ ...value, wave }, file));
    } catch (e) {
      finish(
        undefined,
        e instanceof Error && e.message === "fileLength"
          ? "fileLength"
          : "storageError",
      );
    }
  }
  return (
    <div className="vm-stack">
      <div
        className="vm-drop"
        data-filled={!!clip}
        data-over={over}
        aria-busy={busy}
        onDragOver={(e) => {
          e.preventDefault();
          if (!busy) hover(true);
        }}
        onDragLeave={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget as Node | null))
            hover(false);
        }}
        onDrop={(e) => {
          e.preventDefault();
          hover(false);
          if (busy) return;
          if (e.dataTransfer.files.length !== 1)
            return finish(undefined, "oneFile");
          void load(e.dataTransfer.files[0]);
        }}
      >
        <input
          ref={input}
          hidden
          type="file"
          accept=".wav,.mp3,.aac,.mp4"
          onChange={(e) => {
            void load(e.target.files?.[0]);
            e.target.value = "";
          }}
        />
        <button
          type="button"
          className="vm-drop-target"
          disabled={busy}
          aria-label={t(busy ? "checking" : clip ? "replace" : "choose")}
          onClick={() => input.current?.click()}
        >
          <span className="vm-upload-icon">
            <Upload size={20} />
          </span>
          <span>
            <strong>
              {t(busy ? "checking" : clip ? "replace" : "choose")}
            </strong>{" "}
            {t(over ? "dropHere" : "drop")}
            <small>{t("mediaLimits")}</small>
          </span>
        </button>
      </div>
      <div className="vm-line">
        {(["sample", "videoSample", "longSample"] as const).map((k, i) => (
          <button
            className="mg-link"
            type="button"
            key={k}
            disabled={busy}
            onClick={() =>
              finish({
                ...sampleClip(
                  lang,
                  i === 1 ? "studio-sample.mp4" : "studio-sample.wav",
                ),
                seconds: i === 2 ? 241 : 36,
              })
            }
          >
            {t(k)}
          </button>
        ))}
      </div>
      {error && (
        <p role="alert" className="vm-alert">
          {t(error)}{" "}
          {backup && (
            <button
              type="button"
              className="mg-link"
              onClick={() => finish(backup)}
            >
              {t("restoreClip")}
            </button>
          )}
        </p>
      )}
      {clip && (
        <div className="vm-uploaded">
          <button
            type="button"
            className="mg-link"
            disabled={busy}
            onClick={() => {
              change(undefined, false);
              set("");
              keep(undefined);
            }}
          >
            {t("removeClip")}
          </button>
          <Source key={clip.key ?? clip.name} clip={clip} draft />
        </div>
      )}
    </div>
  );
}
export function PreviewSummary({ v, codes }: { v: Sound; codes: string[] }) {
  const t = useTranslations("voice"),
    done = codes.filter((k) => v.previews[k]?.state === "success").length,
    errors = codes.filter((k) => v.previews[k]?.error).length;
  return (
    <span className="vm-pair vm-preview-coverage" data-issue={!!errors}>
      {t("progress", { done, n: codes.length })}
      <span className="vm-coverage-line" aria-hidden="true">
        <i
          style={{
            width: (codes.length ? (100 * done) / codes.length : 0) + "%",
          }}
        />
      </span>
      <small className={errors ? "vm-red" : ""}>
        {errors
          ? t("errors", { n: errors })
          : t(done === codes.length ? "measured" : "incomplete")}
      </small>
    </span>
  );
}
export function TestDrawer({
  v,
  close,
}: {
  v: PublicVoice | Application;
  close: () => void;
}) {
  const { id, time, data, m } = useManagement(),
    t = useTranslations("voice"),
    { lang, options, choices } = useDictionary(),
    { notify } = useScenario();
  const readonly = "languages" in v && !canManage(data, id);
  const codes = "languages" in v ? v.languages : Object.keys(v.previews);
  const [selected, set] = useState(
      choices("languages").some((x) => x.id === v.lang)
        ? v.lang
        : (choices("languages")[0]?.id ?? ""),
    ),
    [text, type] = useState(""),
    [speed, rate] = useState(1),
    [volume, level] = useState(100),
    [busy, wait] = useState(false),
    [result, show] = useState<Track>(),
    [dirty, touch] = useState(false),
    [discard, ask] = useState(false),
    custom = useRef<HTMLTextAreaElement>(null);
  const player = usePlayback();
  const code = choices("languages").some((x) => x.id === selected)
    ? selected
    : (choices("languages")[0]?.id ?? "");
  async function test() {
    if (busy) return;
    player.close();
    wait(true);
    const error = await editVoices((s) =>
      testVoice(s, id, v.id, code, { text, speed, volume }),
    );
    if (error) notify(t(error));
    else {
      await new Promise((resolve) => setTimeout(resolve, 600));
      const audio = previewLanguage(code);
      show({
        id: crypto.randomUUID(),
        src: "/jsai-demo/design/voices/" + audio + ".mp3",
        name: text,
        code,
        seconds: durations[audio],
        download: v.id + "-" + code + ".mp3",
        lang: audio,
        speed,
        volume,
      });
      touch(false);
    }
    wait(false);
  }
  return (
    <DesignLayer
      title={t("test") + " · " + v.id}
      name="voice-test"
      kind="drawer"
      close={() => {
        if (busy) return;
        if (dirty) ask(true);
        else close();
      }}
    >
      {discard && (
        <Dialog
          title={m("discard")}
          close={() => ask(false)}
          danger
          submit={m("discardAction")}
          cancelLabel={m("keep")}
          save={() => close()}
        >
          <p>{t("discard")}</p>
        </Dialog>
      )}
      <div className="vm-stack vm-test">
        <div className="vm-between">
          <b>{t("tryPreview")}</b>
          {!readonly && (
            <button
              type="button"
              className="mg-link"
              onClick={() => {
                custom.current?.focus();
                custom.current?.scrollIntoView({ block: "center" });
              }}
            >
              {t("customTest")} ↓
            </button>
          )}
        </div>
        {codes.map((k) => {
          const p = v.previews[k];
          return (
            <section key={k} className="vm-stack vm-language">
              <div className="vm-between">
                <b>{lang(k)}</b>
                <span
                  className="v-badge"
                  key={p?.state}
                  data-status={p?.state}
                  role="status"
                >
                  {t(p?.state ?? "incomplete")}
                </span>
              </div>
              {p?.speed && (
                <>
                  <small>
                    {t("speedRange", {
                      min: p.speed[0]!,
                      avg: p.speed[1]!,
                      max: p.speed[2]!,
                    })}{" "}
                    {t(byChar(k) ? "chars" : "words")}
                  </small>
                  <Transport
                    track={previewTrack(v, k, lang(k))}
                    player={player}
                  />
                  <small>{p.script}</small>
                </>
              )}
              {p?.error && (
                <p className="vm-alert">
                  {t(p.error)} · {t("attempts", { n: p.failures })} ·{" "}
                  {time(new Date(p.at).toISOString())}
                  {p.due && <> · {t("waitingRetry")}</>}
                </p>
              )}
              {p?.src && p.state !== "success" && (
                <small>{t("cacheKept")}</small>
              )}
              {!readonly && (
                <div className="vm-line">
                  {[false, true].map((fault) => (
                    <button
                      type="button"
                      className="mg-link"
                      key={String(fault)}
                      disabled={
                        p?.state === "generating" ||
                        !choices("languages").some((o) => o.id === k)
                      }
                      onClick={async () => {
                        const error = await editVoices((s) =>
                          testVoice(s, id, v.id, k, undefined, fault),
                        );
                        if (error) notify(t(error));
                      }}
                    >
                      {t(fault ? "simulatePreview" : "regenerate")}
                    </button>
                  ))}
                </div>
              )}
            </section>
          );
        })}
        {!readonly && (
          <fieldset
            className="vm-stack"
            disabled={busy}
            onChange={() => touch(true)}
          >
            <h3>{t("customTest")}</h3>
            {!code && (
              <p role="alert" className="vm-warn">
                {t("noLanguages")}
              </p>
            )}
            <small>{t("sampleNote")}</small>
            <label>
              {t("testLang")}
              <DemoSelect
                searchable
                value={code}
                onChange={(e) => set(e.target.value)}
              >
                {options("languages")}
              </DemoSelect>
            </label>
            <label>
              {t("testText")} · {text.length}/200
              <textarea
                ref={custom}
                maxLength={200}
                rows={3}
                value={text}
                onChange={(e) => type(e.target.value)}
              />
            </label>
            <label>
              {t("rate")} · {speed.toFixed(2)}×
              <input
                type="range"
                min={0.5}
                max={2}
                step={0.01}
                value={speed}
                onChange={(e) => rate(+e.target.value)}
              />
            </label>
            <label>
              {t("volume")} · {volume}
              <input
                type="range"
                min={50}
                max={120}
                step={5}
                value={volume}
                onChange={(e) => level(+e.target.value)}
              />
            </label>
            <button
              type="button"
              className="v-btn primary"
              disabled={busy || !text.trim() || !code}
              onClick={test}
            >
              {t(busy ? "generating" : "synthesize")}
            </button>
          </fieldset>
        )}
        {!readonly && result && (
          <section className="vm-stack vm-generated">
            <small>
              {t("previewLatest")} · {lang(result.code!)} ·{" "}
              {result.speed?.toFixed(2)}× · {t("volume")} {result.volume}
            </small>
            <p>{result.name}</p>
            <Transport track={result} player={player} />
          </section>
        )}
      </div>
    </DesignLayer>
  );
}
