import {
  enabledChannelIds,
  type AccessData,
} from "../../shared/scenario/admin-access-model";
import type { PublicAnchor } from "../anchors/types";
import {
  bindings,
  framings,
  officialFont,
  safeZones,
  layers,
  type Framing,
  type Material,
  type Metadata,
  type Template,
  type Version,
  type VisualLayer,
  type VisualTemplateDocument,
} from "./types";
export const availableVoice = (v?: { publish: string; limited: boolean }) =>
  v?.publish === "published" && !v.limited;
export const availableAnchor = (
  a?: Pick<PublicAnchor, "publish" | "limited" | "orientation" | "config">,
) =>
  a?.publish === "published" &&
  !a.limited &&
  a.orientation === "portrait" &&
  a.config.mode !== "scene";
export function available(
  a?:
    | Pick<PublicAnchor, "publish" | "limited" | "orientation" | "config">
    | { publish: string; limited: boolean },
) {
  if (!a) return false;
  return "orientation" in a ? availableAnchor(a) : availableVoice(a);
}
export function partners(s: AccessData, m: Metadata) {
  const anchor = s.anchors.public.find((a) => a.id === m.anchor),
    voice = s.voices.public.find((v) => v.id === m.voice);
  return {
    anchor,
    voice,
    invalid: !!(
      (m.anchor && !availableAnchor(anchor)) ||
      (m.voice && !availableVoice(voice))
    ),
    mismatch: !!(
      availableAnchor(anchor) &&
      availableVoice(voice) &&
      anchor?.config.gender &&
      anchor.config.gender !== voice?.gender
    ),
  };
}
export const pairedVoice = (s: AccessData, id: string, current: string) => {
  const pair = s.anchors.public.find(
    (a) => a.id === id && availableAnchor(a),
  )?.voice;
  return pair && s.voices.public.some((v) => v.id === pair && availableVoice(v))
    ? pair
    : current;
};
export const materialState = (m: Material, now = Date.now()) =>
  m.state === "processing" && m.due && m.due <= now
    ? m.fail
      ? "failed"
      : "ready"
    : m.state;
export const portrait = (w: number, h: number) =>
  w > 0 && h > 0 && Math.abs(w / h / (9 / 16) - 1) <= 0.02;
export const intersects = (l: VisualLayer) =>
  [l.width, l.height, l.left, l.top].every(Number.isFinite) &&
  l.width > 0 &&
  l.height > 0 &&
  l.left < 1080 &&
  l.top < 1920 &&
  l.left + l.width > 0 &&
  l.top + l.height > 0;
export function prohibited(value: unknown): boolean {
  if (typeof value === "string")
    return /(?:https?:|data:|javascript:|blob:|file:|^\/\/|[?&](?:signature|token|x-amz-))/i.test(
      value,
    );
  return (
    !!value &&
    typeof value === "object" &&
    Object.entries(value).some(
      ([k, v]) =>
        ["productId", "__proto__", "constructor", "prototype"].includes(k) ||
        prohibited(v),
    )
  );
}
export type Issue = { key: string; at?: string };
export function structure(doc: VisualTemplateDocument): Issue[] {
  const errors: Issue[] = [];
  if (
    !doc ||
    doc.contractVersion !== "visual-doc-v1" ||
    doc.aspectRatio !== "9:16" ||
    doc.canvas?.width !== 1080 ||
    doc.canvas.height !== 1920 ||
    !Array.isArray(doc.globalLayers) ||
    !Array.isArray(doc.productLayers)
  )
    return [{ key: "contract" }];
  if (
    doc.safeZoneProfile !== undefined &&
    !safeZones.includes(doc.safeZoneProfile)
  )
    errors.push({ key: "contract", at: "safeZoneProfile" });
  const all = layers(doc);
  if (all.some((l) => !l || typeof l !== "object"))
    return [{ key: "contract" }];
  if (doc.globalLayers.length > 30 || doc.productLayers.length > 15)
    errors.push({ key: "layerLimit" });
  const bg = doc.globalLayers[0];
  if (
    !bg?.isBackground ||
    bg.left !== 0 ||
    bg.top !== 0 ||
    bg.width !== 1080 ||
    bg.height !== 1920 ||
    !["image", "video"].includes(bg.type) ||
    all.filter((l) => l.isBackground).length !== 1
  )
    errors.push({ key: "backgroundRequired" });
  if (all.filter((l) => l.type === "anchor_slot").length !== 1)
    errors.push({ key: "anchorRequired" });
  const ids = new Set<string>();
  for (const [index, l] of all.entries()) {
    const at =
      (index < doc.globalLayers.length ? "globalLayers" : "productLayers") +
      "[" +
      (index < doc.globalLayers.length
        ? index
        : index - doc.globalLayers.length) +
      "] · " +
      String(l.name ?? "");
    const issue = (key: string) => errors.push({ key, at });
    if (
      typeof l.id !== "string" ||
      !l.id ||
      ids.has(l.id) ||
      typeof l.name !== "string" ||
      !l.name.trim() ||
      l.name.length > 40 ||
      !["image", "video", "text", "anchor_slot"].includes(l.type) ||
      l.scope !== (index < doc.globalLayers.length ? "global" : "product") ||
      ["visible", "locked", "isBackground", "isAnchorSlot"].some(
        (k) => typeof l[k as keyof VisualLayer] !== "boolean",
      ) ||
      !Number.isFinite(l.opacity) ||
      l.opacity < 0 ||
      l.opacity > 1 ||
      l.gOffsetL !== -1 ||
      l.gOffsetR !== -1
    )
      issue("contract");
    ids.add(l.id);
    if (
      (l.binding != null &&
        (typeof l.binding !== "object" || Array.isArray(l.binding))) ||
      (l.materialRef != null &&
        (typeof l.materialRef !== "object" ||
          !l.materialRef.materialId ||
          l.materialRef.kind !== l.type)) ||
      (l.isLoop != null &&
        (typeof l.isLoop !== "boolean" || (l.isLoop && l.type !== "video"))) ||
      (l.needsCustomerAssetReview != null &&
        typeof l.needsCustomerAssetReview !== "boolean") ||
      (l.playRule != null &&
        (typeof l.playRule !== "object" || l.playRule.mode !== "always"))
    ) {
      issue("contract");
      continue;
    }
    if (!intersects(l)) issue("geometry");
    if (
      l.isAnchorSlot !== (l.type === "anchor_slot") ||
      (l.isAnchorSlot &&
        (l.scope !== "global" || Math.abs(l.width - (l.height * 9) / 16) > 1))
    )
      issue("anchorRequired");
    if (
      l.binding &&
      (l.type === "anchor_slot"
        ? l.binding.kind !== "anchor"
        : !bindings.includes(l.binding.kind as (typeof bindings)[number]) ||
          l.scope !== "product" ||
          (["product_image", "brand_logo"].includes(l.binding.kind)
            ? l.type !== "image"
            : l.type !== "text"))
    )
      issue("bindingError");
    if (
      l.hideWhenEmptyBinding &&
      (l.scope !== "product" || !bindings.includes(l.hideWhenEmptyBinding))
    )
      issue("bindingError");
    if (
      l.binding?.kind === "product_price" &&
      /\p{Sc}/u.test((l.binding.prefix ?? "") + (l.binding.suffix ?? ""))
    )
      issue("bindingError");
    if (
      l.binding &&
      ["prefix", "suffix", "fallbackText"].some(
        (k) =>
          k in l.binding! &&
          typeof l.binding![k as keyof typeof l.binding] !== "string",
      )
    )
      issue("bindingError");
    if (l.objectFit && !["cover", "contain"].includes(l.objectFit))
      issue("contract");
    if (l.type === "text") {
      const s = l.textStyle;
      if (
        !s ||
        !Number.isInteger(s.maxLines) ||
        s.maxLines < 1 ||
        s.maxLines > 6 ||
        !Number.isFinite(s.fontSize) ||
        s.fontSize < 12 ||
        s.fontSize > 160 ||
        !["left", "right", "center"].includes(s.textAlign) ||
        s.overflow !== "ellipsis" ||
        [
          s.paddingX,
          s.paddingY,
          s.borderRadius,
          s.lineHeight,
          s.letterSpacing,
          s.fontWeight,
        ].some((n) => !Number.isFinite(n)) ||
        s.lineHeight <= 0 ||
        s.borderRadius < 0 ||
        s.paddingX < 0 ||
        s.paddingY < 0 ||
        typeof s.color !== "string" ||
        !s.color.trim() ||
        typeof s.backgroundColor !== "string" ||
        !s.backgroundColor.trim() ||
        (l.text !== undefined &&
          (typeof l.text !== "string" || l.text.length > 300))
      )
        issue("contract");
    }
  }
  return errors;
}
export const gateKeys = [
  "gateInfo",
  "gateCanvas",
  "gateCover",
  "gateMedia",
  "gateClean",
  "gatePartner",
  "gateReview",
] as const;
export function gates(
  s: AccessData,
  row: Template,
  v: Version,
  consent: boolean,
) {
  const m = row.meta,
    all = layers(v.document),
    mat = s.templates.materials,
    c = mat[v.cover],
    p = mat[v.preview];
  const check = structure(v.document);
  const channels = enabledChannelIds(s);
  return [
    v.document.aspectRatio === "9:16" &&
      !!m.names.en?.trim() &&
      m.names.en.length <= 80 &&
      m.platforms.every((pl) => channels.includes(pl)) &&
      m.categories.length > 0 &&
      m.categories.every((k) =>
        s.anchors.categories.some(
          (o) => o.code === k && (o.enabled || row.ever_published),
        ),
      ) &&
      framings.includes(v.pose as Framing),
    !check.length,
    !!c &&
      c.kind === "image" &&
      c.bytes <= 5 * 1024 ** 2 &&
      portrait(c.width, c.height),
    (!v.preview ||
      (!!p &&
        p.kind === "video" &&
        materialState(p) === "ready" &&
        p.bytes <= 20 * 1024 ** 2 &&
        portrait(p.width, p.height) &&
        (p.seconds ?? 0) >= 5 &&
        (p.seconds ?? 0) <= 15)) &&
      all.every((l) =>
        l.type === "text"
          ? !!l.textStyle &&
            officialFont(l.textStyle.fontFamily, l.textStyle.fontMaterialId)
          : l.type === "anchor_slot" ||
            (!l.materialRef && !!l.binding) ||
            (!!l.materialRef &&
              l.materialRef.kind === l.type &&
              mat[l.materialRef.materialId]?.kind === l.type &&
              materialState(mat[l.materialRef.materialId]!) === "ready"),
      ),
    !prohibited(v.document),
    !partners(s, m).invalid,
    !all.some((l) => l.needsCustomerAssetReview) &&
      (!row.origin.source_org_id || consent),
  ];
}
