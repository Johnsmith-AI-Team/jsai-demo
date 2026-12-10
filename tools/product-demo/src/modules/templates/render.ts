import { dataUrl, materialBlob, maxCoverMB } from "./media";
import { resolved, sampleProducts } from "./library";
import {
  layers,
  fonts,
  type Material,
  type VisualLayer,
  type VisualTemplateDocument,
} from "./types";
export type Simulation = {
  product: boolean;
  lang: string;
  empty: boolean;
  host: string;
};
export const defaultSimulation: Simulation = {
  product: true,
  lang: "en",
  empty: false,
  host: "close",
};
export function simulatedProduct(sim: Simulation) {
  return {
    ...sampleProducts[sim.lang === "placeholders" ? "en" : sim.lang],
    ...(sim.empty ? { product_price: "", promotion_text: "" } : {}),
  };
}
export function stageLayers(d: VisualTemplateDocument, s: Simulation) {
  const product = simulatedProduct(s);
  return (s.product ? layers(d) : d.globalLayers).filter(
    (l) =>
      resolved(l, product) !== null && !(l.isAnchorSlot && s.host === "hidden"),
  );
}
type Frame = HTMLImageElement | HTMLVideoElement;
export class StageMedia {
  private cache = new Map<
    string,
    { promise: Promise<Frame>; controller: AbortController; failed: boolean }
  >();
  private playing = new Set<HTMLVideoElement>();
  get(key: string, source: string | Material, loop: boolean) {
    const cached = this.cache.get(key);
    if (cached) return cached.promise;
    const controller = new AbortController();
    const entry = {
      controller,
      failed: false,
      promise: this.load(source, loop, controller.signal),
    };
    entry.promise = entry.promise.catch((error) => {
      entry.failed = true;
      throw error;
    });
    this.cache.set(key, entry);
    return entry.promise;
  }
  retain(keys: Set<string>, retry = false) {
    for (const [key, entry] of this.cache)
      if (!keys.has(key) || (retry && entry.failed)) {
        entry.controller.abort();
        this.cache.delete(key);
      }
  }
  playback(videos: HTMLVideoElement[], play: boolean) {
    const active = new Set(play ? videos : []);
    for (const v of this.playing) if (!active.has(v)) v.pause();
    for (const v of active)
      if (!this.playing.has(v)) void v.play().catch(() => {});
    this.playing = active;
  }
  private async load(
    source: string | Material,
    loop: boolean,
    signal: AbortSignal,
  ): Promise<Frame> {
    let url: string;
    if (typeof source === "string") url = source;
    else if (source.builtin) url = dataUrl(source.builtin);
    else {
      const blob = await materialBlob(source);
      signal.throwIfAborted();
      url = URL.createObjectURL(blob);
      signal.addEventListener("abort", () => URL.revokeObjectURL(url), {
        once: true,
      });
    }
    return new Promise((resolve, reject) => {
      const el =
        typeof source !== "string" && source.kind === "video"
          ? document.createElement("video")
          : new Image();
      const ready = el instanceof HTMLVideoElement ? "loadeddata" : "load";
      const fail = () => finish(false);
      const success = () => finish(true);
      const timer = window.setTimeout(fail, 12000);
      function finish(ok: boolean) {
        clearTimeout(timer);
        el.removeEventListener(ready, success);
        el.removeEventListener("error", fail);
        if (ok) resolve(el);
        else reject(Error("mediaError"));
      }
      signal.addEventListener(
        "abort",
        () => {
          finish(false);
          if (el instanceof HTMLVideoElement) el.pause();
          el.removeAttribute("src");
          if (el instanceof HTMLVideoElement) el.load();
        },
        { once: true },
      );
      if (el instanceof HTMLVideoElement) {
        el.muted = true;
        el.loop = loop;
        el.playsInline = true;
        el.preload = "auto";
      }
      el.addEventListener(ready, success, { once: true });
      el.addEventListener("error", fail, { once: true });
      el.src = url;
    });
  }
  close() {
    this.playback([], false);
    this.retain(new Set());
  }
}
// Load the same local faces before painting the preview or capturing its cover.
let stageFonts: Promise<PromiseSettledResult<FontFace[]>[]> | undefined;
function readyFonts() {
  stageFonts ??= Promise.allSettled(
    fonts.map((family) =>
      document.fonts.load('16px "Template ' + family + '"'),
    ),
  );
  return stageFonts;
}
const textCache = new WeakMap<VisualLayer, { text: string; lines: string[] }>();
const graphemes = new Intl.Segmenter(undefined, { granularity: "grapheme" });
function textLayer(
  ctx: CanvasRenderingContext2D,
  l: VisualLayer,
  text: string,
) {
  const s = l.textStyle;
  if (!s) return;
  ctx.fillStyle = s.backgroundColor;
  ctx.beginPath();
  ctx.roundRect(0, 0, l.width, l.height, Math.max(0, s.borderRadius));
  ctx.fill();
  ctx.font =
    s.fontWeight +
    " " +
    s.fontSize +
    'px "Template ' +
    s.fontFamily +
    '", "Template Noto Sans", "Template Noto Sans Thai", "Template Noto Sans SC", sans-serif';
  ctx.letterSpacing = s.letterSpacing + "px";
  ctx.textBaseline = "top";
  ctx.textAlign = s.textAlign;
  ctx.fillStyle = s.color;
  const w = Math.max(1, l.width - 2 * s.paddingX),
    step = s.fontSize * s.lineHeight,
    max = Math.min(
      s.maxLines,
      Math.max(1, Math.floor((l.height - 2 * s.paddingY) / step)),
    );
  let layout = textCache.get(l);
  if (!layout || layout.text !== text) {
    const lines: string[] = [];
    let line = "";
    for (const { segment: ch } of graphemes.segment(text)) {
      if (ch === "\n" || (line && ctx.measureText(line + ch).width > w)) {
        lines.push(line);
        line = "";
      }
      if (ch !== "\n") line += ch;
    }
    lines.push(line);
    if (lines.length > max) {
      let last = lines[max - 1] ?? "";
      const chars = Array.from(graphemes.segment(last), (part) => part.segment);
      while (chars.length && ctx.measureText(last + "…").width > w) {
        chars.pop();
        last = chars.join("");
      }
      lines[max - 1] = last + "…";
    }
    layout = { text, lines: lines.slice(0, max) };
    textCache.set(l, layout);
  }
  layout.lines.forEach((str, i) =>
    ctx.fillText(
      str,
      s.textAlign === "center"
        ? l.width / 2
        : s.textAlign === "right"
          ? l.width - s.paddingX
          : s.paddingX,
      s.paddingY + i * step,
    ),
  );
}
export async function prepareFrame(
  cache: StageMedia,
  doc: VisualTemplateDocument,
  sim: Simulation,
  assets: Record<string, Material>,
  retry = false,
) {
  const product = simulatedProduct(sim),
    visible = stageLayers(doc, sim);
  const keys = new Set<string>();
  const missing: string[] = [];
  const sources = visible.map((l) => {
    const source = l.isAnchorSlot
      ? sim.host === "desk"
        ? "/jsai-demo/design/templates/host-desk.webp"
        : "/jsai-demo/design/templates/host-poses.webp"
      : l.binding && l.type === "image"
        ? product[l.binding.kind as keyof typeof product]
        : l.materialRef
          ? assets[l.materialRef.materialId]
          : undefined;
    if (!source) {
      if (l.materialRef) missing.push(l.name);
      return null;
    }
    const key =
      (typeof source === "string" ? source : source.id) +
      (l.isLoop === false ? "/once" : "/loop");
    keys.add(key);
    return { key, source, loop: l.isLoop !== false };
  });
  // Resolve every source before releasing media from the previous view.
  cache.retain(keys, retry);
  const frames = await Promise.all(
    sources.map(async (entry, i) => {
      if (!entry) return null;
      try {
        return await cache.get(entry.key, entry.source, entry.loop);
      } catch {
        missing.push(visible[i]!.name);
        return null;
      }
    }),
  );
  await readyFonts();
  const videos = frames.filter(
    (f): f is HTMLVideoElement => f instanceof HTMLVideoElement,
  );
  function draw(canvas: HTMLCanvasElement) {
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.save();
    ctx.scale(canvas.width / 1080, canvas.height / 1920);
    ctx.fillStyle = "#ddd8d4";
    ctx.fillRect(0, 0, 1080, 1920);
    visible.forEach((l, i) => {
      ctx.save();
      ctx.translate(l.left, l.top);
      ctx.globalAlpha = l.opacity;
      ctx.beginPath();
      ctx.rect(0, 0, l.width, l.height);
      ctx.clip();
      const frame = frames[i];
      if (frame) {
        const w =
            frame instanceof HTMLVideoElement
              ? frame.videoWidth
              : frame.naturalWidth,
          h =
            frame instanceof HTMLVideoElement
              ? frame.videoHeight
              : frame.naturalHeight;
        const atlas = l.isAnchorSlot && sim.host !== "desk";
        const sourceWidth = atlas ? w / 3 : w;
        const sourceX = atlas && sim.host === "standing" ? 2 * sourceWidth : 0;
        const scale = (l.objectFit === "contain" ? Math.min : Math.max)(
          l.width / sourceWidth,
          l.height / h,
        );
        if (w && h)
          ctx.drawImage(
            frame,
            sourceX,
            0,
            sourceWidth,
            h,
            (l.width - sourceWidth * scale) / 2,
            (l.height - h * scale) / 2,
            sourceWidth * scale,
            h * scale,
          );
      } else if (l.type === "text")
        textLayer(
          ctx,
          l,
          resolved(l, product, sim.lang === "placeholders") ?? "",
        );
      ctx.restore();
    });
    ctx.restore();
  }
  return { draw, videos, missing };
}

export async function capture(
  doc: VisualTemplateDocument,
  sim: Simulation,
  assets: Record<string, Material>,
) {
  // Keep the live preview at its current time while composing from video first frames.
  const cache = new StageMedia();
  try {
    const frame = await prepareFrame(cache, doc, sim, assets);
    if (frame.missing.length) throw Error("missingAsset");
    const canvas = document.createElement("canvas");
    async function png(width: number, height: number) {
      canvas.width = width;
      canvas.height = height;
      frame.draw(canvas);
      return new Promise<Blob>((resolve, reject) =>
        canvas.toBlob(
          (blob) => (blob ? resolve(blob) : reject(Error("mediaError"))),
          "image/png",
        ),
      );
    }
    const full = await png(1080, 1920);
    return full.size <= maxCoverMB * 1024 ** 2 ? full : await png(720, 1280);
  } finally {
    cache.close();
  }
}
