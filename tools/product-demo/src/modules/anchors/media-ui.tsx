"use client";
import {
  useEffect,
  useEffectEvent,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { useScenario } from "../../shared/scenario/scenario-context";
import { Dialog } from "../admin/management-ui";
import { timecode } from "../voices/common";
import { Action, Field, Select, Tick, useText } from "./common";
import { makeClip, matchMasks, validPhoto } from "./rules";
import type { Clip, Config, Fault } from "./types";
export const hostImage = "/jsai-demo/design/host.jpg";
// Only persist a small review thumbnail. Source files stay on the device.
export async function readThumbnail(file: File) {
  const bitmap = await createImageBitmap(file);
  try {
    const canvas = document.createElement("canvas"),
      ratio = Math.min(1, 240 / Math.max(bitmap.width, bitmap.height));
    canvas.width = Math.max(1, Math.round(bitmap.width * ratio));
    canvas.height = Math.max(1, Math.round(bitmap.height * ratio));
    const ctx = canvas.getContext("2d");
    if (!ctx) throw Error("invalidMedia");
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL("image/jpeg", 0.74);
  } finally {
    bitmap.close();
  }
}
type ClipMedia = { clip: Clip; poster?: string; background: string };
export function Player({ close, ...media }: ClipMedia & { close: () => void }) {
  return (
    <Dialog title={media.clip.name} close={close}>
      <ClipPlayback {...media} />
    </Dialog>
  );
}

type PlaybackOptions = {
  autoPlay?: boolean;
  suspended?: boolean;
  onEnded?: () => void;
};
export function ClipPlayback({
  clip,
  background,
  ...options
}: ClipMedia & PlaybackOptions) {
  const t = useText();
  const [sound, mute] = useState(true);
  return (
    <div className="an-stack">
      <ClipTimeline key={clip.id} clip={clip} {...options}>
        <Tick label="sound" value={sound} change={mute} />
      </ClipTimeline>
      <small>
        {clip.width}×{clip.height} · {t(background)} · {clip.file}
      </small>
    </div>
  );
}

function ClipTimeline({
  clip,
  poster,
  autoPlay = false,
  suspended = false,
  onEnded,
  children,
}: Omit<ClipMedia, "background"> & PlaybackOptions & { children: ReactNode }) {
  const t = useText(),
    [play, set] = useState(autoPlay),
    [pos, seek] = useState(0);
  const start = clip.start ?? 0,
    duration = (clip.end ?? clip.seconds) - start,
    playing = play && !suspended && pos < duration;
  const finish = useEffectEvent(() => onEnded?.());
  useEffect(() => {
    if (play && !suspended && pos >= duration) finish();
  }, [play, suspended, pos, duration]);
  useEffect(() => {
    if (!playing) return;
    const timer = setInterval(
      () => seek((v) => Math.min(duration, v + 0.25)),
      250,
    );
    return () => clearInterval(timer);
  }, [playing, duration]);
  return (
    <>
      <div
        className="an-player"
        style={{
          backgroundImage: poster && "url(" + poster + ")",
          backgroundPosition:
            "50% " + (40 + (10 * (pos + start)) / clip.seconds) + "%",
        }}
      >
        <span>{t("result")}</span>
      </div>
      <div className="an-row">
        <Action
          label={playing ? "pause" : "play"}
          onClick={() => {
            if (pos >= duration) {
              seek(0);
              set(true);
            } else set(!play);
          }}
        />
        <input
          type="range"
          aria-label={t("playPosition")}
          aria-valuetext={timecode(pos) + " / " + timecode(duration)}
          min={0}
          max={duration}
          value={pos}
          onChange={(e) => {
            if (pos >= duration) set(false);
            seek(Number(e.target.value));
          }}
        />
        <small>
          {timecode(pos)} / {timecode(duration)}
        </small>
        {children}
      </div>
    </>
  );
}
async function probe(file: File): Promise<Clip> {
  if (!/\.mp4$/i.test(file.name) || !file.size) throw Error("invalidMedia");
  const url = URL.createObjectURL(file),
    video = document.createElement("video");
  try {
    return await new Promise<Clip>((resolve, reject) => {
      const fail = () => reject(Error("invalidMedia"));
      const timer = setTimeout(fail, 6000);
      video.onloadedmetadata = () => {
        clearTimeout(timer);
        resolve({
          ...makeClip(file.name, video.duration),
          width: video.videoWidth,
          height: video.videoHeight,
          bytes: file.size,
        });
      };
      video.onerror = () => {
        clearTimeout(timer);
        fail();
      };
      video.preload = "metadata";
      video.src = url;
    });
  } finally {
    video.onloadedmetadata = null;
    video.onerror = null;
    video.removeAttribute("src");
    video.load();
    URL.revokeObjectURL(url);
  }
}
export function Upload({
  add,
  products = [],
  claim,
  release,
  single = false,
  onReading,
}: {
  add: (clips: Clip[], lease?: string) => void | Promise<void>;
  claim?: (lease: string, count: number) => Promise<boolean>;
  release?: (lease: string) => Promise<boolean>;
  products?: string[];
  single?: boolean;
  onReading?: (value: boolean) => void;
}) {
  const t = useText(),
    [progress, set] = useState<{ done: number; total: number } | null>(null),
    [dragging, setDragging] = useState(false),
    [error, setError] = useState("");
  const reading = useRef(false),
    depth = useRef(0);
  useEffect(() => {
    if (progress === null) return;
    const guard = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", guard);
    return () => window.removeEventListener("beforeunload", guard);
  }, [progress]);
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  async function read(files: File[]) {
    if (reading.current || !files.length) return;
    if (single && files.length > 1) {
      setError("invalidMedia");
      return;
    }
    const token = crypto.randomUUID();
    reading.current = true;
    onReading?.(true);
    setError("");
    set({ done: 0, total: files.length });
    let claimed = false;
    try {
      if (claim) {
        claimed = await claim(token, files.length);
        if (!claimed) return;
      }
      const clips: Clip[] = [];
      for (const f of files) {
        if (!mounted.current) return;
        clips.push(await probe(f));
        if (mounted.current) set({ done: clips.length, total: files.length });
      }
      if (mounted.current) await add(clips, token);
    } catch {
      if (mounted.current) setError("invalidMedia");
    } finally {
      if (claimed && release) await release(token);
      reading.current = false;
      if (mounted.current) {
        set(null);
        onReading?.(false);
      }
    }
  }
  return (
    <div
      className="an-upload"
      data-over={dragging}
      aria-busy={!!progress}
      onDragEnter={(e) => {
        e.preventDefault();
        if (!reading.current && e.dataTransfer.types.includes("Files")) {
          depth.current++;
          setDragging(true);
        }
      }}
      onDragLeave={(e) => {
        e.preventDefault();
        depth.current = Math.max(0, depth.current - 1);
        if (!depth.current) setDragging(false);
      }}
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => {
        e.preventDefault();
        depth.current = 0;
        setDragging(false);
        void read(Array.from(e.dataTransfer.files));
      }}
    >
      <Field label="drop">
        <input
          type="file"
          accept="video/mp4,.mp4"
          multiple={!single}
          disabled={progress !== null}
          onChange={(e) => {
            void read(Array.from(e.target.files ?? []));
            e.target.value = "";
          }}
        />
      </Field>
      {progress && (
        <label className="an-field">
          <span role="status">{t("readFiles", progress)}</span>
          <progress value={progress.done} max={progress.total} />
        </label>
      )}
      {error && (
        <p role="alert" className="mc-danger">
          {t(error)}
        </p>
      )}
      <div className="an-row">
        <Action
          label="sampleMain"
          disabled={!!progress}
          onClick={() => add([makeClip("studio-185.mp4", 185)])}
        />
        <Action
          label="sampleShort"
          disabled={!!progress}
          onClick={() => add([makeClip("sample-120.mp4", 120)])}
        />
        {!single && (
          <>
            <Action
              label="sampleSku"
              disabled={!!progress}
              onClick={() =>
                add(
                  (products.length
                    ? products
                    : ["SKU-001", "SKU-002", "SKU-003"]
                  ).map((key) => makeClip(key + ".mp4", 35)),
                )
              }
            />
            <Action
              label="sample55"
              disabled={!!progress}
              onClick={() =>
                add(
                  Array.from({ length: 55 }, (_, i) =>
                    makeClip("studio-" + (i + 1) + ".mp4", i ? 35 : 185),
                  ),
                )
              }
            />
          </>
        )}
      </div>
    </div>
  );
}
export function FaceInput({
  config,
  change,
}: {
  config: Config;
  change: (c: Config) => void;
}) {
  const { notify } = useScenario(),
    t = useText();
  return (
    <>
      <Tick
        value={config.multiFace}
        change={(v) => change({ ...config, multiFace: v })}
        label="multiFace"
      />
      {config.multiFace && (
        <div className="an-row">
          <Field label="photo">
            <input
              type="file"
              accept=".jpg,.jpeg,.png"
              onChange={async (e) => {
                const f = e.target.files?.[0];
                if (!f) return;
                const photo = { name: f.name, bytes: f.size };
                if (!validPhoto(photo)) {
                  notify(t("invalidPhoto"));
                  return;
                }
                try {
                  change({
                    ...config,
                    photo: { ...photo, image: await readThumbnail(f) },
                  });
                } catch {
                  notify(t("invalidPhoto"));
                }
              }}
            />
          </Field>
          <Action
            label="samplePhoto"
            onClick={() =>
              change({ ...config, photo: { name: "face.jpg", bytes: 32000 } })
            }
          />
          {config.photo?.name}
        </div>
      )}
    </>
  );
}
export function FaultSelect({
  value,
  change,
}: {
  value: Fault;
  change: (f: Fault) => void;
}) {
  return (
    <Select
      label="debug"
      values={["normal", "timeout", "asrError", "fatal"]}
      value={value}
      change={(v) => change(v as Fault)}
    />
  );
}
export function TrainingParams({
  config,
  poster,
  change,
  clips,
  applyMasks,
  locked = false,
}: {
  config: Config;
  poster?: string;
  change: (c: Config) => void;
  clips: Clip[];
  applyMasks: (m: Record<string, string>) => void;
  locked?: boolean;
}) {
  const t = useText(),
    [preview, show] = useState(false),
    [sceneBackground, setSceneBackground] = useState(false),
    [clipId, select] = useState(""),
    [miss, setMiss] = useState<string[]>([]);
  const cfg = config,
    selected = clips.find((c) => c.id === clipId) ?? clips[0],
    g = cfg.green;
  function masks(files: string[]) {
    const res = matchMasks(clips, files);
    applyMasks(res.masks);
    setMiss(res.unmatched);
  }
  return (
    <div className="an-stack">
      {locked && (
        <strong>
          {t("locked")} · {cfg.faceFeatureId}
        </strong>
      )}
      <fieldset className="an-stack" disabled={locked}>
        <div className="an-fields">
          <Select
            label="gender"
            value={cfg.gender}
            values={["female", "male"]}
            allowEmpty
            change={(v) => change({ ...cfg, gender: v as Config["gender"] })}
          />
          <Select
            label="params"
            value={cfg.mode}
            values={["scene", "green", "mask"]}
            change={(v) => change({ ...cfg, mode: v as Config["mode"] })}
          />
        </div>
        {cfg.mode === "green" && (
          <div className="an-fields">
            {(["retain", "blur", "balance", "spill", "color"] as const).map(
              (k) => (
                <Field label={k} key={k}>
                  <input
                    type={k === "color" ? "color" : "number"}
                    min={0}
                    max={k === "spill" ? 1 : 255}
                    step={k === "spill" ? 0.05 : 1}
                    value={g[k]}
                    onChange={(e) =>
                      change({
                        ...cfg,
                        green: {
                          ...g,
                          [k]:
                            k === "color"
                              ? e.target.value
                              : Number(e.target.value),
                        },
                      })
                    }
                  />
                </Field>
              ),
            )}
          </div>
        )}
        <FaceInput config={cfg} change={change} />
        <Tick
          value={cfg.commonLip}
          change={(v) => change({ ...cfg, commonLip: v })}
          label="commonLip"
        />
      </fieldset>
      {cfg.mode === "mask" && (
        <>
          <Field label="masks">
            <input
              type="file"
              multiple
              accept=".mp4"
              onChange={(e) =>
                masks(Array.from(e.target.files ?? []).map((f) => f.name))
              }
            />
          </Field>
          <Action
            label="sampleMask"
            onClick={() =>
              masks([clips[0]?.file ?? "main.mp4", "unmatched-mask.mp4"])
            }
          />
          <small>
            {t("matched")} {clips.filter((c) => c.mask).length} / {clips.length}{" "}
            · {t("missing")} {miss.join(", ") || "—"}
          </small>
        </>
      )}
      {cfg.mode !== "scene" && selected && (
        <>
          <Select
            label="clips"
            value={selected.id}
            change={select}
            values={clips.map((c) => c.id)}
            display={(id) => clips.find((c) => c.id === id)!.file}
          />
          <Action
            label={cfg.mode === "mask" ? "maskPreview" : "testGreen"}
            onClick={() => show(!preview)}
          />
          {preview && cfg.mode === "green" && (
            <Tick
              label="previewBackground"
              value={sceneBackground}
              change={setSceneBackground}
            />
          )}
          {preview && (
            <div className="an-compare">
              <figure style={{ backgroundColor: g.color }}>
                <div
                  className="an-cutout"
                  style={{ backgroundImage: poster && "url(" + poster + ")" }}
                />
                <figcaption>
                  {t("source")} · {selected.name}
                </figcaption>
              </figure>
              <figure
                style={
                  cfg.mode === "mask"
                    ? { background: "white" }
                    : sceneBackground
                      ? {
                          background:
                            "linear-gradient(155deg, #e1eeea, #88a7a3 60%, #d8c4a5 60%)",
                        }
                      : undefined
                }
              >
                <div
                  className="an-cutout"
                  style={{
                    backgroundImage: poster && "url(" + poster + ")",
                    filter:
                      cfg.mode === "mask"
                        ? "grayscale(1) brightness(0)"
                        : `blur(${g.blur / 12}px) saturate(${g.balance / 100}) contrast(${1 + g.spill}) hue-rotate(${Math.round(parseInt(g.color.slice(1), 16) % 360)}deg)`,
                    opacity: cfg.mode === "mask" ? 1 : 0.5 + g.retain / 510,
                  }}
                />
                <figcaption>
                  {t("result")} ·{" "}
                  {cfg.mode === "mask"
                    ? selected.mask || t("missing")
                    : t("preview")}
                </figcaption>
              </figure>
            </div>
          )}
        </>
      )}
    </div>
  );
}
