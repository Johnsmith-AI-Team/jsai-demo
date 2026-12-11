export const fonts = [
  "Noto Sans",
  "Noto Sans Thai",
  "Noto Sans SC",
  "Noto Sans JP",
  "Inter",
] as const;
export const framings = [
  "universal",
  "closeup",
  "half_body",
  "full_body",
] as const;
export type Framing = (typeof framings)[number];
export function normalizeFraming(value: unknown): Framing {
  if (value === "close" || value === "closeup") return "closeup";
  if (value === "desk" || value === "half_body") return "half_body";
  if (value === "standing" || value === "full_body") return "full_body";
  return "universal";
}
export function normalizePlatformCode(platform: string): string {
  return platform === "TikTok Shop" ? "TikTok" : platform;
}
export const fontId = (family: string) =>
  "font_" + family.toLowerCase().replaceAll(" ", "_");
export const officialFont = (family: string, id: string) =>
  fonts.some((f) => f === family) &&
  ["", "_regular", "_semibold", "_bold"].some(
    (suffix) => id === fontId(family) + suffix,
  );
export const bindings = [
  "product_image",
  "product_title",
  "product_price",
  "promotion_text",
  "brand_name",
  "brand_logo",
  "custom_text",
] as const;
export type Field = (typeof bindings)[number];
export type Scope = "global" | "product";
export type LayerType = "image" | "video" | "text" | "anchor_slot";
export const safeZones = [
  "none",
  "shopee_9_16",
  "tiktok_9_16",
  "union_9_16",
] as const;
export type SafeZone = (typeof safeZones)[number];
export type Box = { left: number; top: number; width: number; height: number };
export type TextStyle = {
  fontFamily: string;
  fontMaterialId: string;
  fontSize: number;
  fontWeight: number;
  color: string;
  textAlign: "left" | "center" | "right";
  lineHeight: number;
  letterSpacing: number;
  backgroundColor: string;
  borderRadius: number;
  paddingX: number;
  paddingY: number;
  maxLines: number;
  overflow: "ellipsis";
};
export type VisualLayer = Box & {
  id: string;
  name: string;
  type: LayerType;
  scope: Scope;
  isBackground: boolean;
  isAnchorSlot: boolean;
  opacity: number;
  visible: boolean;
  locked: boolean;
  materialRef?: { materialId: string; kind: "image" | "video" } | null;
  objectFit?: "cover" | "contain";
  isLoop?: boolean;
  text?: string;
  textStyle?: TextStyle;
  binding?: {
    kind: Field | "anchor";
    prefix?: string;
    suffix?: string;
    fallbackText?: string;
  } | null;
  hideWhenEmptyBinding?: Field | null;
  needsCustomerAssetReview?: boolean;
  gOffsetL: number;
  gOffsetR: number;
  playRule?: { mode: "always" } | null;
};
export type VisualTemplateDocument = {
  contractVersion: "visual-doc-v1";
  aspectRatio: "9:16" | "16:9";
  canvas: { width: number; height: number };
  safeZoneProfile?: SafeZone;
  globalLayers: VisualLayer[];
  productLayers: VisualLayer[];
};
export type Material = {
  id: string;
  sha256: string;
  name: string;
  mime: string;
  kind: "image" | "video";
  width: number;
  height: number;
  bytes: number;
  seconds?: number;
  group: "background" | "sticker" | "video" | "cover";
  state: "ready" | "processing" | "failed";
  due?: number;
  fail?: boolean;
  builtin?: string;
};
export type Version = {
  publishedAt?: number;
  document: VisualTemplateDocument;
  cover: string;
  preview: string;
  pose: string;
  revision: number;
};
export type Metadata = {
  names: Record<string, string>;
  descriptions: Record<string, string>;
  internalNote: string;
  platforms: string[];
  categories: string[];
  styles: string[];
  regions: string[];
  languages: string[];
  anchor: string;
  voice: string;
  interaction: string;
  badge: string;
  weight: number;
};
export type Origin = {
  kind: "blank" | "import" | "extract" | "copy";
  source_org_id?: string;
  source_content_id?: string;
};
export type Template = {
  id: string;
  code: string;
  revision: number;
  status: "draft" | "published" | "offline";
  updatedAt?: string;
  updatedBy?: string;
  ever_published: boolean;
  visibility_mode: "all_customers";
  meta: Metadata;
  draft: Version | null;
  online: Version | null;
  history: Version[];
  origin: Origin;
  total: number;
  recent: number;
};
export type TemplateData = {
  items: Template[];
  materials: Record<string, Material>;
  serial: number;
};
export const layers = (doc: VisualTemplateDocument) => [
  ...doc.globalLayers,
  ...doc.productLayers,
];
export const currentVersion = (row: Template) => (row.draft ?? row.online)!;
export const scopeKey = (scope: Scope) =>
  scope === "global" ? "globalLayers" : "productLayers";
export const motion = (v: Version) =>
  layers(v.document).some((l) => l.type === "video") ? "dynamic" : "static";
export const defaultStyle: TextStyle = {
  fontFamily: "Noto Sans",
  fontMaterialId: fontId("Noto Sans"),
  fontSize: 52,
  fontWeight: 700,
  color: "#1d293b",
  textAlign: "left",
  lineHeight: 1.18,
  letterSpacing: 0,
  backgroundColor: "transparent",
  borderRadius: 0,
  paddingX: 12,
  paddingY: 8,
  maxLines: 2,
  overflow: "ellipsis",
};
export function layer(
  id: string,
  name: string,
  type: LayerType,
  scope: Scope,
  box: Box,
  extra: Partial<VisualLayer> = {},
): VisualLayer {
  return {
    id,
    name,
    type,
    scope,
    ...box,
    isBackground: false,
    isAnchorSlot: type === "anchor_slot",
    opacity: 1,
    visible: true,
    locked: false,
    gOffsetL: -1,
    gOffsetR: -1,
    playRule: { mode: "always" },
    ...(type === "text"
      ? { textStyle: { ...defaultStyle }, text: name }
      : { objectFit: "cover" }),
    ...extra,
  };
}
export const ref = (materialId: string, kind: "video" | "image" = "image") => ({
  materialId,
  kind,
});
export function blankDocument(bg: string): VisualTemplateDocument {
  return {
    contractVersion: "visual-doc-v1",
    aspectRatio: "9:16",
    canvas: { width: 1080, height: 1920 },
    safeZoneProfile: "none",
    globalLayers: [
      layer(
        "back",
        "Backdrop",
        "image",
        "global",
        { left: 0, top: 0, width: 1080, height: 1920 },
        { isBackground: true, locked: true, materialRef: ref(bg) },
      ),
      layer(
        "host",
        "Host",
        "anchor_slot",
        "global",
        { left: 252, top: 292, width: 630, height: 1120 },
        { binding: { kind: "anchor" } },
      ),
    ],
    productLayers: [],
  };
}
export function metadata(name: string): Metadata {
  return {
    names: { en: name },
    descriptions: {},
    internalNote: "",
    platforms: [],
    categories: [],
    styles: [],
    regions: [],
    languages: [],
    anchor: "",
    voice: "",
    interaction: "",
    badge: "",
    weight: 0,
  };
}
