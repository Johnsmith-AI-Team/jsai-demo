import type { Box, VisualLayer, VisualTemplateDocument } from "./types";
export const moveLayers = (
  doc: VisualTemplateDocument,
  ids: string[],
  change: (l: VisualLayer) => VisualLayer,
): VisualTemplateDocument => {
  const update = (l: VisualLayer) => (ids.includes(l.id) ? change(l) : l);
  return {
    ...doc,
    globalLayers: doc.globalLayers.map(update),
    productLayers: doc.productLayers.map(update),
  };
};
export function bounds(boxes: Box[]): Box {
  const left = Math.min(...boxes.map((b) => b.left)),
    top = Math.min(...boxes.map((b) => b.top));
  return {
    left,
    top,
    width: Math.max(...boxes.map((b) => b.left + b.width)) - left,
    height: Math.max(...boxes.map((b) => b.top + b.height)) - top,
  };
}
export const stageBox = { left: 0, top: 0, width: 1080, height: 1920 };
// Constrain one shared displacement so a group keeps its spacing at the edge.
export function visibleMove(boxes: Box[], dx: number, dy: number) {
  if (!boxes.length) return { dx: 0, dy: 0 };
  const constrain = (
    delta: number,
    start: "left" | "top",
    size: "width" | "height",
    limit: number,
  ) =>
    Math.min(
      Math.min(...boxes.map((b) => limit - Math.min(1, b[size]) - b[start])),
      Math.max(
        delta,
        ...boxes.map((b) => Math.min(1, b[size]) - b[size] - b[start]),
      ),
    );
  return {
    dx: constrain(dx, "left", "width", 1080),
    dy: constrain(dy, "top", "height", 1920),
  };
}
export function keepOnStage<B extends Box>(b: B): B {
  const { dx, dy } = visibleMove([b], 0, 0);
  return { ...b, left: b.left + dx, top: b.top + dy };
}
const points = (box: Box, horizontal: boolean) => {
  const a = horizontal ? box.left : box.top,
    b = horizontal ? box.width : box.height;
  return [a, a + b / 2, a + b];
};
export function snap(candidates: number[], lines: number[]) {
  let delta = 9,
    guide: number | undefined;
  for (const a of candidates)
    for (const b of lines)
      if (Math.abs(b - a) <= 8 && Math.abs(b - a) < Math.abs(delta)) {
        delta = b - a;
        guide = b;
      }
  return { delta: guide === undefined ? 0 : delta, guide };
}
export function snappedMove(box: Box, dx: number, dy: number, others: Box[]) {
  const next = { ...box, left: box.left + dx, top: box.top + dy },
    targets = [stageBox, ...others];
  const x = snap(
      points(next, true),
      targets.flatMap((b) => points(b, true)),
    ),
    y = snap(
      points(next, false),
      targets.flatMap((b) => points(b, false)),
    );
  return { dx: dx + x.delta, dy: dy + y.delta, x: x.guide, y: y.guide };
}
export function resize(
  l: VisualLayer,
  handle: string,
  dx: number,
  dy: number,
  others: Box[] = [],
  freeImage = false,
) {
  const west = handle.includes("w"),
    north = handle.includes("n"),
    horizontal = west || handle.includes("e"),
    vertical = north || handle.includes("s");
  const targets = [stageBox, ...others],
    sx = snap(
      [l.left + (west ? 0 : l.width) + dx],
      targets.flatMap((b) => points(b, true)),
    ),
    sy = snap(
      [l.top + (north ? 0 : l.height) + dy],
      targets.flatMap((b) => points(b, false)),
    );
  let width = horizontal
      ? Math.max(4, l.width + (west ? -1 : 1) * (dx + sx.delta))
      : l.width,
    height = vertical
      ? Math.max(4, l.height + (north ? -1 : 1) * (dy + sy.delta))
      : l.height;
  const proportional = l.type !== "text" && !(freeImage && l.type === "image");
  if (proportional) {
    const ratio = l.isAnchorSlot ? 9 / 16 : l.width / l.height;
    if (
      !horizontal ||
      (vertical && Math.abs(dy / l.height) > Math.abs(dx / l.width))
    )
      width = height * ratio;
    else height = width / ratio;
  }
  return keepOnStage({
    left: west
      ? l.left + l.width - width
      : !horizontal && proportional
        ? l.left + (l.width - width) / 2
        : l.left,
    top: north
      ? l.top + l.height - height
      : !vertical && proportional
        ? l.top + (l.height - height) / 2
        : l.top,
    width,
    height,
  });
}
export function align(
  doc: VisualTemplateDocument,
  selected: VisualLayer[],
  side: string,
) {
  if (!selected.length) return doc;
  const b = selected.length > 1 ? bounds(selected) : stageBox;
  return moveLayers(
    doc,
    selected.map((l) => l.id),
    (l) => ({
      ...l,
      ...(side === "left"
        ? { left: b.left }
        : side === "right"
          ? { left: b.left + b.width - l.width }
          : side === "centerX"
            ? { left: b.left + (b.width - l.width) / 2 }
            : side === "top"
              ? { top: b.top }
              : side === "bottom"
                ? { top: b.top + b.height - l.height }
                : { top: b.top + (b.height - l.height) / 2 }),
    }),
  );
}
