"use client";
import { useEffect, useRef, useState, type PointerEvent } from "react";
import { layerTitle } from "./library";
import { useTranslations } from "@ai-live/i18n/react";
import {
  bounds,
  moveLayers,
  resize,
  snappedMove,
  visibleMove,
} from "./geometry";
import {
  prepareFrame,
  StageMedia,
  stageLayers,
  type Simulation,
} from "./render";
import {
  type Box,
  type VisualLayer,
  type Material,
  type SafeZone,
  type VisualTemplateDocument,
} from "./types";
type Props = {
  clean?: boolean;
  inspect?: () => void;
  doc: VisualTemplateDocument;
  assets: Record<string, Material>;
  sim: Simulation;
  playing: boolean;
  zone: SafeZone;
  personBbox?: {
    x: number;
    y: number;
    w: number;
    h: number;
    label: string;
  } | null;
  ids: string[];
  select: (ids: string[]) => void;
  edit?: (d: VisualTemplateDocument) => void;
};
const boxStyle = (b: Box) => ({
  left: b.left / 10.8 + "%",
  top: b.top / 19.2 + "%",
  width: b.width / 10.8 + "%",
  height: b.height / 19.2 + "%",
});
const safeInsets = {
  shopee_9_16: [12, 14, 22, 4],
  tiktok_9_16: [9, 19, 26, 6],
  union_9_16: [12, 19, 26, 6],
} as const;
function safeBounds(zone: Exclude<SafeZone, "none">): Box {
  const [top, right, bottom, left] = safeInsets[zone] ?? [0, 0, 0, 0];
  return {
    left: left * 10.8,
    top: top * 19.2,
    width: (100 - left - right) * 10.8,
    height: (100 - top - bottom) * 19.2,
  };
}
type Drag = {
  x: number;
  y: number;
  pointer: number;
  mode: "box" | "move" | "resize";
  ids: string[];
  handle: string;
  doc: VisualTemplateDocument;
  next?: VisualTemplateDocument;
  previousIds: string[];
};
export function Stage({
  clean = false,
  inspect,
  doc,
  assets,
  sim,
  zone,
  personBbox,
  ids,
  select,
  edit,
  playing,
}: Props) {
  const stage = useRef<HTMLDivElement>(null),
    canvas = useRef<HTMLCanvasElement>(null),
    media = useRef<StageMedia | null>(null),
    drag = useRef<Drag | null>(null);
  const [draft, preview] = useState<VisualTemplateDocument>(),
    [marquee, box] = useState<Box>(),
    [guides, guide] = useState<{ x?: number; y?: number }>({}),
    [failed, setFailed] = useState<string[]>([]),
    [retry, setRetry] = useState(0),
    [loading, setLoading] = useState(false);
  const lastSimulation = useRef(sim);
  const attempted = useRef(0);
  const t = useTranslations("template"),
    shown = draft ?? doc,
    visible = stageLayers(shown, sim);
  useEffect(() => {
    media.current = new StageMedia();
    return () => media.current?.close();
  }, []);
  useEffect(() => {
    let cancelled = false,
      raf = 0;
    const cache = media.current!;
    if (!playing) cache.playback([], false);
    const refresh = attempted.current !== retry;
    attempted.current = retry;
    const delayed = window.setTimeout(() => setLoading(true), 220);
    prepareFrame(cache, shown, sim, assets, refresh)
      .then(({ draw, videos, missing }) => {
        if (cancelled) return;
        clearTimeout(delayed);
        setLoading(false);
        setFailed(missing);
        cache.playback(videos, playing);
        let lastPaint = -Infinity;
        const paint = (now: number) => {
          if (cancelled || !canvas.current) return;
          if (now - lastPaint >= 1000 / 25 || !playing) {
            draw(canvas.current);
            lastPaint = Number.isFinite(lastPaint)
              ? now - ((now - lastPaint) % (1000 / 25))
              : now;
          }
          if (playing && videos.some((v) => !v.ended))
            raf = requestAnimationFrame(paint);
        };
        paint(performance.now());
        if (
          lastSimulation.current !== sim &&
          !window.matchMedia("(prefers-reduced-motion: reduce)").matches
        )
          canvas.current?.animate([{ opacity: 0.8 }, { opacity: 1 }], {
            duration: 120,
            easing: "ease-out",
          });
        lastSimulation.current = sim;
      })
      .catch(() => {
        if (!cancelled) {
          clearTimeout(delayed);
          setLoading(false);
          setFailed([""]);
        }
      });
    return () => {
      cancelled = true;
      clearTimeout(delayed);
      cancelAnimationFrame(raf);
    };
  }, [shown, sim, assets, playing, retry]);
  function point(e: PointerEvent) {
    const b = stage.current!.getBoundingClientRect();
    return {
      x: ((e.clientX - b.left) * 1080) / b.width,
      y: ((e.clientY - b.top) * 1920) / b.height,
    };
  }
  function start(e: PointerEvent, id?: string, handle = "") {
    if (clean || e.button !== 0 || !e.isPrimary || drag.current) return;
    e.stopPropagation();
    e.preventDefault();
    stage.current!.focus({ preventScroll: true });
    let selected = e.shiftKey ? ids : [];
    if (id)
      selected =
        handle || (!e.shiftKey && ids.includes(id))
          ? ids
          : e.shiftKey && ids.includes(id)
            ? ids.filter((x) => x !== id)
            : [...selected, id];
    select(selected);
    if (!edit && id) return;
    drag.current = {
      ...point(e),
      doc,
      previousIds: ids,
      ids: selected,
      mode: handle ? "resize" : id ? "move" : "box",
      handle,
      pointer: e.pointerId,
    };
    stage.current!.setPointerCapture(e.pointerId);
  }
  function move(e: PointerEvent) {
    const g = drag.current;
    if (!g || g.pointer !== e.pointerId) return;
    const p = point(e),
      dx = p.x - g.x,
      dy = p.y - g.y,
      visible = stageLayers(g.doc, sim);
    if (g.mode === "box") {
      const rect = {
        left: Math.min(p.x, g.x),
        top: Math.min(p.y, g.y),
        width: Math.abs(dx),
        height: Math.abs(dy),
      };
      box(rect);
      select([
        ...new Set([
          ...g.ids,
          ...visible
            .filter(
              (l) =>
                !l.isBackground &&
                l.left < rect.left + rect.width &&
                l.left + l.width > rect.left &&
                l.top < rect.top + rect.height &&
                l.top + l.height > rect.top,
            )
            .map((l) => l.id),
        ]),
      ]);
      return;
    }
    const chosen = visible.filter(
        (l) => g.ids.includes(l.id) && !l.locked && !l.isBackground,
      ),
      others: Box[] = visible.filter(
        (l) => !g.ids.includes(l.id) && !l.isBackground,
      );
    if (zone !== "none") others.push(safeBounds(zone));
    if (!edit || !chosen.length) return;
    if (Math.abs(dx) + Math.abs(dy) < 1) {
      g.next = undefined;
      preview(undefined);
      guide({});
      return;
    }
    if (g.mode === "resize") {
      const l = chosen[0]!,
        b = resize(l, g.handle, dx, dy, others, e.shiftKey);
      g.next = moveLayers(g.doc, [l.id], (v) => ({ ...v, ...b }));
      const snap = snappedMove(b, 0, 0, others);
      guide({
        x: Math.abs(snap.dx) < 0.5 ? snap.x : undefined,
        y: Math.abs(snap.dy) < 0.5 ? snap.y : undefined,
      });
    } else {
      const delta = snappedMove(bounds(chosen), dx, dy, others);
      const displacement = visibleMove(
        chosen,
        Math.round(delta.dx),
        Math.round(delta.dy),
      );
      guide({
        x: Math.round(delta.dx) === displacement.dx ? delta.x : undefined,
        y: Math.round(delta.dy) === displacement.dy ? delta.y : undefined,
      });
      g.next = moveLayers(
        g.doc,
        chosen.map((l) => l.id),
        (l) => ({
          ...l,
          left: l.left + displacement.dx,
          top: l.top + displacement.dy,
        }),
      );
    }
    preview(g.next);
  }
  function finish(pointerId: number, commit: boolean) {
    const g = drag.current;
    if (!g || g.pointer !== pointerId) return;
    if (!commit) select(g.previousIds);
    if (commit && g.next) edit?.(g.next);
    drag.current = null;
    preview(undefined);
    box(undefined);
    guide({});
    if (stage.current?.hasPointerCapture(pointerId))
      stage.current.releasePointerCapture(pointerId);
  }
  const selectedLayers = visible.filter((l) => ids.includes(l.id));
  const selection = selectedLayers.length ? bounds(selectedLayers) : null;
  const original =
    selectedLayers.length === 1 && ids.length === 1
      ? [...doc.globalLayers, ...doc.productLayers].find((l) => l.id === ids[0])
      : undefined;
  const documentSizeChanged =
    original &&
    selection &&
    (original.width !== selection.width ||
      original.height !== selection.height);
  return (
    <div
      tabIndex={clean ? -1 : 0}
      onDoubleClick={() => {
        if (!clean && ids.length === 1) inspect?.();
      }}
      onKeyDown={(e) => {
        if (
          !clean &&
          ids.length === 1 &&
          e.target === e.currentTarget &&
          e.key === "Enter"
        ) {
          e.preventDefault();
          inspect?.();
        }
        if (!clean && e.key === "Escape") {
          e.preventDefault();
          e.stopPropagation();
          if (drag.current) finish(drag.current.pointer, false);
          else select([]);
        }
      }}
      data-moving={!!draft}
      className="tpl-stage"
      ref={stage}
      role="group"
      aria-label={t("stage")}
      onPointerDown={(e) => start(e)}
      onPointerMove={move}
      onPointerUp={(e) => finish(e.pointerId, true)}
      onLostPointerCapture={(e) => finish(e.pointerId, false)}
      onPointerCancel={(e) => finish(e.pointerId, false)}
    >
      <canvas ref={canvas} width={1080} height={1920} aria-label={t("stage")} />
      {!clean &&
        sim.host === "hidden" &&
        shown.globalLayers
          .filter((l) => l.isAnchorSlot && l.visible)
          .map((l) => (
            <div key={l.id} className="tpl-host-outline" style={boxStyle(l)} />
          ))}
      {!clean &&
        sim.host !== "hidden" &&
        personBbox &&
        shown.globalLayers
          .filter((l) => l.isAnchorSlot && l.visible)
          .map((l) => (
            <div
              key={l.id + "-bbox"}
              aria-hidden="true"
              className="tpl-person-bbox"
              style={boxStyle({
                left: l.left + personBbox.x * l.width,
                top: l.top + personBbox.y * l.height,
                width: personBbox.w * l.width,
                height: personBbox.h * l.height,
              })}
            >
              <span>{personBbox.label}</span>
            </div>
          ))}
      {!clean &&
        visible
          .filter((l) => !l.isBackground)
          .map((l) => (
            <Hit
              key={l.id}
              layer={l}
              title={layerTitle(l, t)}
              selected={ids.includes(l.id)}
              handles={
                !!edit && !l.locked && ids.length === 1 && ids[0] === l.id
              }
              start={start}
            />
          ))}
      {zone !== "none" && (
        <div className="tpl-safe" style={boxStyle(safeBounds(zone))}>
          <span>{t(zone)}</span>
        </div>
      )}
      {guides.x !== undefined && (
        <i
          className="tpl-guide vertical"
          style={{ left: guides.x / 10.8 + "%" }}
        />
      )}
      {guides.y !== undefined && (
        <i
          className="tpl-guide horizontal"
          style={{ top: guides.y / 19.2 + "%" }}
        />
      )}
      {marquee && <div className="tpl-box" style={boxStyle(marquee)} />}
      {loading && (
        <span className="tpl-loading" role="status">
          {t("loadingFrame")}
        </span>
      )}
      {selection && (
        <div
          aria-hidden="true"
          className="tpl-selection-frame"
          data-group={selectedLayers.length > 1}
          style={boxStyle(selection)}
        >
          <span className="tpl-measure">
            {draft && !documentSizeChanged
              ? "X " +
                Math.round(selection.left) +
                " · Y " +
                Math.round(selection.top)
              : Math.round(selection.width) +
                " × " +
                Math.round(selection.height)}
          </span>
        </div>
      )}
      {!!failed.length && (
        <div
          className="tpl-stage-error"
          role="alert"
          onPointerDown={(e) => e.stopPropagation()}
        >
          {t("frameUnavailable", { layers: failed.join(", ") || t("stage") })}{" "}
          <button onClick={() => setRetry((n) => n + 1)}>
            {t("retryLoad")}
          </button>
        </div>
      )}
    </div>
  );
}

function Hit({
  layer: l,
  title,
  selected,
  handles,
  start,
}: {
  layer: VisualLayer;
  title: string;
  selected: boolean;
  handles: boolean;
  start: (e: PointerEvent, id: string, handle?: string) => void;
}) {
  return (
    <div
      className="tpl-hit"
      data-selected={selected}
      data-locked={l.locked}
      style={boxStyle(l)}
      title={title}
      onPointerDown={(e) => start(e, l.id)}
    >
      {handles &&
        ["nw", "n", "ne", "e", "se", "s", "sw", "w"].map((h) => (
          <i
            key={h}
            className={"tpl-handle h-" + h}
            onPointerDown={(e) => start(e, l.id, h)}
          />
        ))}
    </div>
  );
}
