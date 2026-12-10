import type { Batch, Clip, Clone, Config, Job, Limits, Media } from "./types";
export const defaultLimits: Limits = {
  upload: 100,
  train: 40,
  fileGB: 1.5,
  totalGB: 20,
  mainSeconds: 180,
};
export const defaultConfig = (): Config => ({
  gender: "",
  mode: "scene",
  green: { retain: 160, blur: 3, balance: 100, spill: 0.5, color: "#00ff00" },
  main: "",
  faceFeatureId: "",
  multiFace: false,
  commonLip: false,
  asr: true,
  language: "en",
});
export function nextPendingClip(
  clips: readonly Pick<Clip, "id" | "review">[],
  currentId: string,
) {
  const current = clips.findIndex((clip) => clip.id === currentId);
  if (current < 0) return;
  for (let offset = 1; offset < clips.length; offset++) {
    const clip = clips[(current + offset) % clips.length];
    if (clip?.review === "pending") return clip.id;
  }
}
export function validLimits(l: Limits) {
  return (
    Number.isInteger(l.upload) &&
    l.upload >= 1 &&
    l.upload <= 1000 &&
    Number.isInteger(l.train) &&
    l.train >= 1 &&
    l.train <= l.upload &&
    l.fileGB >= 0.1 &&
    l.fileGB <= 5 &&
    l.totalGB >= 1 &&
    l.totalGB <= 500 &&
    Number.isInteger(l.mainSeconds) &&
    l.mainSeconds >= 60 &&
    l.mainSeconds <= 600
  );
}
export const effective = (
  data: { limits: Limits; overrides: Record<string, Limits> },
  org: string,
) => data.overrides[org] ?? data.limits;
export const active = (b: Batch) =>
  [
    "pending_review",
    "ready_to_train",
    "queued",
    "training",
    "needs_ops_attention",
  ].includes(b.status);
export const available = (c: Clip) => c.status === "ready";
export const locked = (a: Clone) => !!a.config.faceFeatureId;
export const cloneStatus = (a: Clone) =>
  a.blocked
    ? "blocked"
    : a.disabled
      ? "disabled"
      : a.clips.some(available)
        ? "ready"
        : (a.batches[0]?.status ?? "draft");
export const customerStatus = (a: Clone) => {
  const status = cloneStatus(a);
  return status === "needs_ops_attention" ? "training" : status;
};
// A usable host stays in the ready group while extra clips are training.
export function libraryGroup(status: string) {
  switch (status) {
    case "ready":
    case "succeeded":
      return "ready";
    case "disabled":
    case "blocked":
      return "inactive";
    case "rejected":
    case "failed":
    case "canceled":
      return "needsChanges";
    case "draft":
    case "withdrawn":
      return "draft";
    default:
      return "inProgress";
  }
}
export const gb = (clips: Media[]) =>
  clips.reduce((n, c) => n + c.bytes, 0) / 1024 ** 3;
export function makeClip(
  file: string,
  seconds: number,
  id: string = crypto.randomUUID(),
): Clip {
  return {
    id,
    file,
    name: file.replace(/\.[^.]+$/, ""),
    seconds,
    bytes: Math.round(seconds * 180000),
    width: 1080,
    height: 1920,
    note: "",
    review: "pending",
    status: "draft",
    reason: "",
    model: "",
    products: [],
    asr: "none",
  };
}
export function validateMedia(old: Clip[], add: Clip[], limits: Limits) {
  const all = [...old, ...add],
    names = all.map((c) => c.file.toLowerCase());
  if (all.length > limits.upload || gb(all) > limits.totalGB)
    return "uploadLimit";
  if (
    new Set(names).size !== names.length ||
    new Set(all.map((c) => c.id)).size !== all.length
  )
    return "duplicateFile";
  if (
    !add.length ||
    add.some(
      (c) =>
        !c.id ||
        !c.file.toLowerCase().endsWith(".mp4") ||
        !(c.bytes > 0 && c.bytes <= limits.fileGB * 1024 ** 3) ||
        !Number.isFinite(c.seconds) ||
        c.seconds <= 0 ||
        ![1080, 1920].includes(c.width) ||
        c.width + c.height !== 3000,
    )
  )
    return "invalidMedia";
  return null;
}
export function validGreen(c: Config) {
  const g = c.green;
  return (
    Number.isInteger(g.retain) &&
    g.retain >= 0 &&
    g.retain <= 255 &&
    Number.isInteger(g.blur) &&
    g.blur >= 0 &&
    g.blur <= 255 &&
    g.balance >= 0 &&
    g.balance <= 255 &&
    g.spill >= 0 &&
    g.spill <= 1 &&
    /^#[0-9a-f]{6}$/i.test(g.color)
  );
}
export const validPhoto = (p: Config["photo"]) =>
  !!p &&
  /\.(jpe?g|png)$/i.test(p.name) &&
  p.bytes > 0 &&
  p.bytes <= 100 * 1024 ** 2;
export const stem = (file: string) =>
  file
    .trim()
    .replace(/\.[^.]+$/, "")
    .toLowerCase();
export function matchMasks(clips: Clip[], files: string[]) {
  const masks: Record<string, string> = {},
    unmatched: string[] = [];
  for (const file of files) {
    const key = stem(file),
      c = clips.find((x) => stem(x.file) === key);
    if (
      !c ||
      !file.toLowerCase().endsWith(".mp4") ||
      files.filter((f) => stem(f) === key).length !== 1
    )
      unmatched.push(file);
    else masks[c.id] = file;
  }
  return { masks, unmatched };
}
export const validMasks = (clips: Clip[]) =>
  clips.every(
    (c) => c.mask && stem(c.mask) === stem(c.file) && /\.mp4$/i.test(c.mask),
  ) && new Set(clips.map((c) => c.mask?.toLowerCase())).size === clips.length;
// Each worker needs the baseline in its input, even when that clip is owned by another worker.
export function splitJobs(ids: string[], main: string, at = Date.now()): Job[] {
  const ordered = [...new Set(ids)].sort(
    (a, b) => Number(b === main) - Number(a === main),
  );
  const count =
    Math.ceil((ordered.length - Number(ordered.includes(main))) / 39) || 1;
  let offset = 0;
  return Array.from({ length: count }, (_, i) => {
    const size = Math.ceil((ordered.length - offset) / (count - i)),
      clips = ordered.slice(offset, offset + size);
    offset += size;
    return {
      id: "ST-" + crypto.randomUUID().slice(0, 8),
      clips,
      inputs: [...new Set([main, ...clips])],
      attempts: 1,
      status: "queued",
      updated: at,
    };
  });
}
export const sku = (p: { sku?: string; script: string; name: string }) =>
  p.sku ?? p.script.match(/\b[A-Z]{2,10}-\d+\b/i)?.[0] ?? p.name;
export function skuMatches(file: string, code: string) {
  return (
    stem(file)
      .split(/[_ .]+/)
      .includes(code.toLowerCase()) || stem(file) === code.toLowerCase()
  );
}
