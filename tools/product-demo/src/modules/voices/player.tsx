"use client";
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type CSSProperties,
} from "react";
import { useTranslations } from "@ai-live/i18n/react";
import { AudioLines, Download, Pause, Play, RotateCcw, X } from "lucide-react";
import { timecode } from "./common";
import { peaks } from "./waveforms";
import type { Lang } from "./types";
export type Track = {
  id: string;
  voiceId?: string;
  code?: string;
  src: string;
  name: string;
  lang: Lang;
  note?: string;
  download?: string;
  original?: boolean;
  seconds?: number;
  wave?: number[];
  speed?: number;
  volume?: number;
};
let playingNode: HTMLAudioElement | null = null;
export function usePlayback() {
  const node = useRef<HTMLAudioElement | null>(null),
    active = useRef<Track | null>(null);
  const [track, setTrack] = useState<Track | null>(null),
    [playing, setPlaying] = useState(false),
    [waiting, setWaiting] = useState(false),
    [ended, setEnded] = useState(false),
    [linear, setLinear] = useState(false),
    [pos, setPos] = useState(0),
    [duration, setDuration] = useState(0),
    [error, setError] = useState(false);
  const stop = useCallback(() => {
    const audio = node.current;
    if (audio) {
      audio.onplaying =
        audio.onwaiting =
        audio.onpause =
        audio.onended =
        audio.ontimeupdate =
        audio.oncanplay =
        audio.onprogress =
        audio.onloadedmetadata =
        audio.onerror =
          null;
      if (playingNode === audio) playingNode = null;
      audio.pause();
      audio.removeAttribute("src");
      audio.load();
    }
    node.current = null;
    active.current = null;
  }, []);
  useEffect(() => stop, [stop]);
  const close = useCallback(() => {
    stop();
    setTrack(null);
    setLinear(false);
    setWaiting(false);
    setEnded(false);
    setPlaying(false);
    setPos(0);
    setDuration(0);
    setError(false);
  }, [stop]);
  const prepare = (next: Track) => {
    if (!next.src) return;
    let a = node.current;
    if (
      active.current?.id !== next.id ||
      active.current?.src !== next.src ||
      // A failed media element can still report paused=false. Recreate it on the first retry.
      !a ||
      a.error ||
      error
    ) {
      stop();
      a = new Audio(next.src);
      a.playbackRate = next.speed ?? 1;
      a.volume = Math.min(1, (next.volume ?? 100) / 100);
      node.current = a;
      active.current = next;
      setTrack(next);
      setLinear(false);
      setWaiting(false);
      setEnded(false);
      setPos(0);
      setDuration(next.seconds ?? 0);
      setPlaying(false);
      setError(false);
      const audio = a;
      // A static host without byte ranges may report a duration but only allow playback from zero.
      audio.oncanplay = audio.onprogress = () => {
        if (audio.readyState < HTMLMediaElement.HAVE_FUTURE_DATA) return;
        const ranges = audio.seekable;
        setLinear(!ranges.length || ranges.end(ranges.length - 1) <= 0);
      };
      audio.ontimeupdate = () => setPos(audio.currentTime);
      audio.onloadedmetadata = () =>
        setDuration(Number.isFinite(audio.duration) ? audio.duration : 0);
      audio.onplaying = () => {
        setWaiting(false);
        setPlaying(true);
      };
      audio.onwaiting = () => {
        if (!audio.paused) setWaiting(true);
      };
      audio.onpause = () => {
        setWaiting(false);
        setPlaying(false);
      };
      audio.onended = () => {
        setEnded(true);
        setWaiting(false);
        setPlaying(false);
      };
      audio.onerror = () => {
        setWaiting(false);
        setError(true);
        setPlaying(false);
      };
    }
    return a;
  };
  const toggle = (next: Track) => {
    const a = prepare(next);
    if (!a) return;
    if (!a.paused) {
      a.pause();
      return;
    }
    setError(false);
    setEnded(false);
    setWaiting(true);
    if (a.ended && linear) a.load();
    const current = a;
    if (playingNode !== a) playingNode?.pause();
    playingNode = a;
    void a.play().catch((error: unknown) => {
      if (error instanceof DOMException && error.name === "AbortError") return;
      if (node.current === current && playingNode === current) {
        setWaiting(false);
        setError(true);
        setPlaying(false);
      }
    });
  };
  return {
    track,
    playing,
    waiting,
    ended,
    linear,
    pos,
    duration,
    error,
    toggle,
    close,
    seek: (next: Track, value: number) => {
      if (!Number.isFinite(value)) return;
      const a = prepare(next);
      if (!a) return;
      // Before metadata arrives, currentTime sets the browser's default start position.
      const target = Math.max(
        0,
        Math.min(
          value,
          Number.isFinite(a.duration) ? a.duration : (next.seconds ?? value),
        ),
      );
      a.currentTime = target;
      setEnded(false);
      setPos(target);
    },
  };
}
export type Playback = ReturnType<typeof usePlayback>;
export function Transport({
  track,
  player,
  dock = false,
  onClose,
}: {
  track: Track;
  player: Playback;
  dock?: boolean;
  onClose?: () => void;
}) {
  const t = useTranslations("voice"),
    current = track.id === player.track?.id && track.src === player.track.src;
  const waiting = current && player.waiting,
    ended = current && player.ended,
    linear = current && player.linear && !player.error,
    playing = current && (player.playing || player.waiting),
    control = playing ? "pause" : ended ? "replay" : "play",
    pos = current ? player.pos : 0,
    duration =
      current && player.duration ? player.duration : (track.seconds ?? 0);
  const wave = track.wave ?? peaks[track.lang];
  const pct = duration ? (pos / duration) * 100 : 0;
  return (
    <div
      className={dock ? "v-dock" : "v-transport-frame"}
      data-playing={current && player.playing}
      aria-busy={waiting}
      data-testid={
        dock
          ? "voice-dock"
          : track.original
            ? "voice-original"
            : "voice-transport"
      }
    >
      {dock && (
        <div className="v-dock-name">
          <AudioLines size={18} />
          <span>
            <small>
              {t(
                waiting
                  ? "loading"
                  : playing
                    ? "previewing"
                    : ended
                      ? "previewEnded"
                      : "previewPaused",
              )}
            </small>
            <b>{track.name}</b>
          </span>
        </div>
      )}
      <button
        type="button"
        className="v-disc"
        title={t(control)}
        aria-label={[
          t(control),
          track.original ? t("sourceAudio") : "",
          track.name,
        ]
          .filter(Boolean)
          .join(" ")}
        disabled={!track.src}
        onClick={() => player.toggle(track)}
      >
        {playing ? (
          <Pause size={17} fill="currentColor" />
        ) : ended ? (
          <RotateCcw size={17} />
        ) : (
          <Play size={17} fill="currentColor" />
        )}
      </button>
      <div
        className="v-wave"
        style={{ "--progress": pct + "%" } as CSSProperties}
      >
        <div aria-hidden="true" className="v-bars">
          {wave.map((h, i) => (
            <i key={i} style={{ height: h + "%" }} />
          ))}
        </div>
        <input
          type="range"
          aria-label={t("seek") + " · " + track.name}
          aria-valuetext={timecode(pos) + " / " + timecode(duration)}
          min="0"
          max={duration || 1}
          step="0.1"
          value={pos}
          disabled={!track.src || !duration || linear}
          onChange={(e) => player.seek(track, Number(e.target.value))}
        />
      </div>
      <span className="v-clock">
        {timecode(pos)} / {timecode(duration)}
      </span>
      {track.download && track.src && (
        <a
          className="v-icon"
          href={track.src}
          download={track.download}
          title={t(track.original ? "downloadOriginal" : "download")}
          aria-label={t(track.original ? "downloadOriginal" : "download")}
        >
          <Download size={16} />
        </a>
      )}
      {onClose && (
        <button
          type="button"
          className="v-icon"
          title={t("clearPlayer")}
          aria-label={t("clearPlayer")}
          onClick={onClose}
        >
          <X size={17} />
        </button>
      )}
      {track.note && (
        <span role="status" className="v-linear-hint vm-fallback-note">
          {track.note}
        </span>
      )}
      {linear && (
        <span role="status" className="v-linear-hint">
          {t("linearPlayback")}
        </span>
      )}
      {current && player.error && (
        <span role="alert" className="v-play-error">
          {t("playError")}{" "}
          <button
            type="button"
            className="mg-link"
            onClick={() => player.toggle(track)}
          >
            {t("again")}
          </button>
        </span>
      )}
    </div>
  );
}
