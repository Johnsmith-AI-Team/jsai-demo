import { openMedia } from "./blob-store";
import content from "./builtin-media.json";
import { builtin } from "./library";
import type { Material } from "./types";
import { portrait } from "./validation";
const encoded: Record<string, string> = content;
export const maxPackage = 100 * 1024 ** 2;
export const mimeFor = (path: string) =>
  ({
    png: "image/png",
    jpg: "image/jpeg",
    jpeg: "image/jpeg",
    webp: "image/webp",
    mp4: "video/mp4",
  })[path.split(".").pop()!.toLowerCase()];
export const dataUrl = (key: string) => {
  const b = builtin[key];
  return b ? "data:" + b.mime + ";base64," + encoded[key] : "";
};
export async function materialBlob(m: Material): Promise<Blob> {
  if (m.builtin) {
    const b = builtin[m.builtin]!;
    return new Blob(
      [Uint8Array.from(atob(encoded[m.builtin]!), (c) => c.charCodeAt(0))],
      {
        type: b.mime,
      },
    );
  }
  const db = await openMedia();
  try {
    return await new Promise((resolve, reject) => {
      const req = db.transaction("files").objectStore("files").get(m.sha256);
      req.onsuccess = () =>
        req.result ? resolve(req.result) : reject(Error("missingAsset"));
      req.onerror = () => reject(req.error);
    });
  } finally {
    db.close();
  }
}
export async function sha256(b: Blob) {
  const hash = new Uint8Array(
    await crypto.subtle.digest("SHA-256", await b.arrayBuffer()),
  );
  return Array.from(hash, (n) => n.toString(16).padStart(2, "0")).join("");
}
export function measure(
  b: Blob,
): Promise<{ width: number; height: number; seconds?: number }> {
  const url = URL.createObjectURL(b);
  return new Promise((resolve, reject) => {
    const el =
      b.type === "video/mp4" ? document.createElement("video") : new Image();
    const done = (ok: boolean) => {
      clearTimeout(timer);
      const dims =
        el instanceof HTMLVideoElement
          ? {
              width: el.videoWidth,
              height: el.videoHeight,
              seconds: el.duration,
            }
          : { width: el.naturalWidth, height: el.naturalHeight };
      el.onerror = null;
      el.onload = null;
      if (el instanceof HTMLVideoElement) {
        el.onloadedmetadata = null;
        el.removeAttribute("src");
        el.load();
      }
      URL.revokeObjectURL(url);
      if (ok) resolve(dims);
      else reject(Error("mediaError"));
    };
    const timer = setTimeout(() => done(false), 12000);
    if (el instanceof HTMLVideoElement) {
      el.preload = "metadata";
      el.onloadedmetadata = () => done(true);
    } else el.onload = () => done(true);
    el.onerror = () => done(false);
    el.src = url;
  });
}
function videoCodec(bytes: Uint8Array): boolean {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength),
    text = new TextDecoder("latin1");
  // ISO BMFF video sample entries live under moov/trak/mdia/minf/stbl/stsd.
  function scan(start: number, end: number, depth: number): boolean {
    const path = ["moov", "trak", "mdia", "minf", "stbl", "stsd"];
    for (let pos = start; pos + 8 <= end; ) {
      let size = view.getUint32(pos),
        header = 8;
      const type = text.decode(bytes.subarray(pos + 4, pos + 8));
      if (size === 1) {
        if (pos + 16 > end) return false;
        size = Number(view.getBigUint64(pos + 8));
        header = 16;
      }
      if (size === 0) size = end - pos;
      if (size < header || size > end - pos) return false;
      if (depth === path.length && (type === "avc1" || type === "avc3"))
        return true;
      if (
        type === path[depth] &&
        scan(pos + header + (type === "stsd" ? 8 : 0), pos + size, depth + 1)
      )
        return true;
      pos += size;
    }
    return false;
  }
  return scan(0, bytes.length, 0);
}
export async function matchesFormat(file: Blob, mime: string) {
  const bytes = new Uint8Array(await file.slice(0, 12).arrayBuffer()),
    text = new TextDecoder("latin1").decode(bytes);
  if (mime === "image/png")
    return [137, 80, 78, 71, 13, 10, 26, 10].every((v, i) => bytes[i] === v);
  if (mime === "image/jpeg")
    return bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255;
  if (mime === "image/webp")
    return text.startsWith("RIFF") && text.slice(8) === "WEBP";
  return (
    mime === "video/mp4" &&
    text.slice(4, 8) === "ftyp" &&
    videoCodec(new Uint8Array(await file.arrayBuffer()))
  );
}
export const maxCoverMB = 5;
export async function ingest(
  blob: Blob,
  name: string,
  group: Material["group"],
  table: Record<string, Material>,
  preview = false,
) {
  const mime = mimeFor(name),
    video = mime === "video/mp4",
    limit = group === "cover" ? maxCoverMB : video ? (preview ? 20 : 50) : 10;
  if (blob.size > limit * 1024 ** 2)
    throw Error(
      group === "cover"
        ? "coverSize"
        : preview
          ? "previewSize"
          : video
            ? "videoSize"
            : "imageSize",
    );
  if (
    !mime ||
    !blob.size ||
    (group === "cover" && video) ||
    (preview && !video)
  )
    throw Error("mediaFormat");
  const file = blob.type === mime ? blob : blob.slice(0, blob.size, mime),
    hash = await sha256(file);
  const known = Object.values(table).find((m) => m.sha256 === hash);
  if (known && known.mime !== mime) throw Error("mediaFormat");
  if (!known && !(await matchesFormat(file, mime))) throw Error("mediaFormat");
  const dims = known ?? (await measure(file));
  if (
    dims.width <= 0 ||
    dims.height <= 0 ||
    dims.width > (video ? 1080 : 2160) ||
    dims.height > (video ? 1920 : 3840)
  )
    throw Error(video ? "videoDimensions" : "imageDimensions");
  if ((preview || group === "cover") && !portrait(dims.width, dims.height))
    throw Error("mediaPortrait");
  if (
    video &&
    (!Number.isFinite(dims.seconds) ||
      dims.seconds! < (preview ? 5 : 3) ||
      dims.seconds! > (preview ? 15 : 30))
  )
    throw Error(preview ? "previewDuration" : "videoDuration");
  const material: Material = known ?? {
    id: "asset-" + hash,
    sha256: hash,
    name,
    mime,
    width: dims.width,
    height: dims.height,
    seconds: dims.seconds,
    bytes: file.size,
    group,
    kind: video ? "video" : "image",
    state: video ? "processing" : "ready",
    due: video ? Date.now() + 2000 : undefined,
  };
  return { material, file: known ? null : file };
}
