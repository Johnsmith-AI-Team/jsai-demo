import media from "./builtin-catalogue.json";
import {
  blankDocument,
  defaultStyle,
  layer,
  metadata,
  ref,
  type Field,
  type Material,
  type Scope,
  type Template,
  type TemplateData,
  type VisualLayer,
  type Version,
} from "./types";

export const builtin = media as Record<string, (typeof media)["room1"]>;
function bundledMaterial(key: string): Material {
  const b = builtin[key]!;
  return {
    id: b.key,
    name: b.key,
    sha256: b.sha256,
    mime: b.mime,
    bytes: b.bytes,
    kind: b.mime.startsWith("video") ? "video" : "image",
    width: b.width,
    height: b.height,
    seconds: b.seconds,
    group: b.group as Material["group"],
    state: b.key === "glow" ? "failed" : "ready",
    builtin: b.key,
  };
}
export function seedMaterials(): Record<string, Material> {
  return Object.fromEntries(
    Object.keys(builtin)
      .filter((k) => !k.startsWith("session-"))
      .map((k) => [k, bundledMaterial(k)]),
  );
}
const layerLabels: Record<string, string> = {
  Host: "hostLayer",
  Backdrop: "backdropLayer",
  "Offer card": "offerPlate",
  "Studio headline": "headlineLayer",
  "Studio banner": "bannerLayer",
  text: "text",
};

// Translate the built-in layer defaults for display. Packages retain their original names.
export function layerTitle(l: VisualLayer, label: (key: string) => string) {
  if (l.binding && l.name === l.binding.kind) return label(l.binding.kind);
  return Object.hasOwn(layerLabels, l.name)
    ? label(layerLabels[l.name]!)
    : l.name;
}
export function component(
  field: Field | "text",
  id: string,
  scope: Scope = "product",
) {
  const image = field === "product_image" || field === "brand_logo";
  return layer(
    id,
    field,
    image ? "image" : "text",
    scope,
    {
      left: 80,
      top: 1250,
      width: image ? 250 : 700,
      height: image ? 250 : 154,
    },
    {
      binding: field === "text" ? null : { kind: field },
      ...(image
        ? { objectFit: field === "brand_logo" ? "contain" : "cover" }
        : { text: field === "text" ? "Live collection" : "" }),
    },
  );
}
export function card(style: number, prefix: string): VisualLayer[] {
  const y = [1260, 1555, 260][style]!,
    color = style === 2 ? "#fff4dc" : "#282332";
  const pieces = [
    layer(
      prefix + "-panel",
      "Offer card",
      "image",
      "product",
      { left: 48, top: y, width: 925, height: 275 },
      {
        materialRef: ref(["ivory", "gold", "berry"][style]!),
        hideWhenEmptyBinding: "product_price",
      },
    ),
    {
      ...component("product_image", prefix + "-image"),
      left: 68,
      top: y + 18,
      width: 226,
      height: 232,
    },
    {
      ...component("product_title", prefix + "-title"),
      left: 310,
      top: y + 15,
      width: 637,
      height: 130,
      textStyle: { ...defaultStyle, color, fontSize: 46 },
    },
    {
      ...component("product_price", prefix + "-price"),
      left: 310,
      top: y + 152,
      width: 637,
      height: 100,
      textStyle: { ...defaultStyle, color, fontSize: 61 },
    },
  ];
  const scale = [1, 1080 / 925, 0.63][style]!;
  const x = [48, 0, 1080 - 48 - 925 * scale][style]!;
  return pieces.map((l) => ({
    ...l,
    left: Math.round(x + (l.left - 48) * scale),
    top: Math.round(y + (l.top - y) * scale),
    width: Math.round(l.width * scale),
    height: Math.round(l.height * scale),
    ...(l.textStyle
      ? {
          textStyle: {
            ...l.textStyle,
            fontSize: Math.round(l.textStyle.fontSize * scale),
          },
        }
      : {}),
  }));
}
export const sampleProducts: Record<
  string,
  Partial<Record<Field, string>>
> = Object.fromEntries(
  [
    ["en", "Hydrating glow serum · 50 ml", "US$19.99", "Save 20%", "serum"],
    [
      "id",
      "Serum wajah pelembap dan pencerah dengan ekstrak bunga untuk kulit sensitif · edisi terbatas",
      "Rp1.299.000,00",
      "Hemat hingga 30%",
      "cream",
    ],
    [
      "th",
      "เซรั่มบำรุงผิวหน้าให้ชุ่มชื้นและกระจ่างใส",
      "฿1,250",
      "ลดพิเศษ 20%",
      "sun",
    ],
    [
      "vi",
      "Tinh chất dưỡng ẩm và làm sáng da chuyên sâu",
      "1.250.000 ₫",
      "Giảm 20%",
      "serum",
    ],
    ["zh", "水润焕亮精华液 · 限定礼盒", "¥199.00", "限时八折", "cream"],
    ["ja", "保湿グロウセラム · 限定ギフト", "¥3,980", "期間限定20%OFF", "serum"],
  ].map(([lang, title, price, promo, img]) => [
    lang,
    {
      product_title: title,
      product_price: price,
      promotion_text: promo,
      brand_name: "Atelier",
      custom_text: promo,
      product_image: "/jsai-demo/design/" + img + ".jpg",
      brand_logo: "/jsai-demo/design/cream.jpg",
    },
  ]),
);
export function resolved(
  l: VisualLayer,
  product: Partial<Record<Field, string>>,
  previewPlaceholders = false,
) {
  const k = l.binding?.kind;
  if (
    !l.visible ||
    (l.hideWhenEmptyBinding && !product[l.hideWhenEmptyBinding]) ||
    (k && k !== "anchor" && !product[k])
  )
    return null;
  if (!k || k === "anchor") return l.text ?? "";
  const value =
    previewPlaceholders && l.type === "text"
      ? l.binding?.fallbackText || product[k]
      : product[k];
  return (l.binding?.prefix ?? "") + value + (l.binding?.suffix ?? "");
}
export const sessions = [
  {
    id: "LIVE-C001-01",
    org: "C-001",
    name: "Xinghe · Skin essentials",
    platform: "Shopee",
    ratio: "9:16",
    room: "room1",
  },
  {
    id: "LIVE-C001-02",
    org: "C-001",
    name: "Xinghe · Landscape studio",
    platform: "Shopee",
    ratio: "16:9",
    room: "room5",
  },
  {
    id: "LIVE-C002-01",
    org: "C-002",
    name: "Shanhai · Pantry specials",
    platform: "TikTok",
    ratio: "9:16",
    room: "room3",
  },
  {
    id: "LIVE-C011-01",
    org: "C-011",
    name: "Beichen · Digital picks",
    platform: "TikTok",
    ratio: "9:16",
    room: "room4",
  },
];
export function sessionSnapshot(s: (typeof sessions)[number]) {
  const sticker = bundledMaterial(
    "session-badge-" + { "C-001": 0, "C-002": 1, "C-011": 2 }[s.org],
  );
  const background = bundledMaterial(s.room);
  // The source stores private media and a concrete SKU. Only retained visual
  // bytes enter the official catalogue, identified by their content hashes.
  const source = [
    { kind: "background", media: background },
    { kind: "sticker", media: sticker },
    { kind: "product", productId: s.id + "-SKU", photo: "private-product.jpg" },
    { kind: "audio", file: "private-bgm.mp3" },
  ];
  const materials: Material[] = [],
    document = blankDocument(background.id);
  for (const asset of source) {
    if (asset.media) {
      const official = {
        ...asset.media,
        id: "asset-" + asset.media.sha256,
        name: asset.kind === "background" ? "Studio backdrop" : "Studio banner",
      };
      materials.push(official);
      if (asset.kind === "background")
        document.globalLayers[0]!.materialRef = ref(official.id);
      else
        document.globalLayers.push(
          layer(
            "banner",
            "Studio banner",
            "image",
            "global",
            { left: 55, top: 130, width: 890, height: 143 },
            { materialRef: ref(official.id), needsCustomerAssetReview: true },
          ),
        );
    }
    if (asset.kind === "product")
      document.productLayers.push({
        ...component("product_image", "product"),
        needsCustomerAssetReview: true,
      });
  }
  return {
    document,
    materials,
    audio: source.filter((a) => a.kind === "audio").length,
  };
}
export function seedTemplates(): TemplateData {
  const titles = [
    "Soft Beauty Vanity (ID)",
    "Mega Flash Sale Studio",
    "Cozy Home Living (TH)",
    "Tech Deals Live Desk (VN)",
    "Skincare Minimal Counter (Draft)",
    "Motion Glow Promo (Draft)",
    "Holiday Gift Box 2026",
  ];
  const chinese = [
    "印尼柔光美妆间",
    "闪购大促直播间",
    "泰国家居生活馆",
    "越南数码直播台",
    "极简护肤专柜",
    "流光促销直播间",
    "节日礼盒精选",
  ];
  const materials = seedMaterials(),
    seedSource = sessionSnapshot(sessions[0]!);
  for (const m of seedSource.materials) {
    const stored =
      Object.values(materials).find((a) => a.sha256 === m.sha256) ?? m;
    materials[stored.id] = stored;
    for (const l of seedSource.document.globalLayers)
      if (l.materialRef?.materialId === m.id)
        l.materialRef.materialId = stored.id;
  }
  const items = titles.map((name, i): Template => {
    const n = i + 1,
      meta = metadata(name),
      bg = i === 1 ? "motion" : i === 5 ? "glow" : "room" + n;
    meta.names.zh = chinese[i]!;
    meta.internalNote = [
      "印尼美妆常规日播模板，价格卡避开 Shopee 底部评论区与右侧点赞区。",
      "全平台通用闪购动态模板，大促前可配合推荐角标提权。",
      "TikTok 泰国家居慢节奏带货场景，底部留白适配购物车挂件。",
      "全平台数码 3C 直播台，含高对比度标题栏与紧凑价格区。",
      "从星河美妆历史场次脱敏提取，发布前需完成贴片授权核查。",
      "流光背景视频演示草稿，用于验证转码失败重试与上架门禁。",
      "双平台节日礼盒主推模板，支持日语字库展示。",
    ][i]!;
    meta.weight = 90 - i * 9;
    meta.platforms = [
      ["Shopee"],
      [],
      ["TikTok"],
      [],
      ["Shopee"],
      [],
      ["Shopee", "TikTok"],
    ][i]!;
    meta.categories = [
      ["beauty", "apparel", "home", "tech", "beauty", "beauty", "home"][i]!,
    ];
    meta.styles = [i === 2 ? "casual" : "studio"];
    meta.regions = [["ID", "SG", "TH", "VN", "SG", "ID", "JP"][i]!];
    meta.languages = [["id", "en", "th", "vi", "en", "id", "ja"][i]!];
    meta.interaction = "qa_ai";
    meta.badge = i === 0 ? "recommended" : i === 1 ? "hot" : "";
    meta.anchor = "PA-202612-001";
    meta.voice = i === 3 ? "PV-202611-012" : "PV-202611-001";
    const document = i === 4 ? seedSource.document : blankDocument(bg);
    if (i !== 4) {
      if (i === 1 || i === 5)
        Object.assign(document.globalLayers[0]!, {
          type: "video",
          isLoop: true,
          materialRef: ref(bg, "video"),
        });
      document.globalLayers.push(
        layer(
          "headline",
          "Studio headline",
          "text",
          "global",
          { left: 45, top: 92, width: 990, height: 190 },
          {
            text: name.split(" (")[0]!.toUpperCase(),
            textStyle: {
              ...defaultStyle,
              fontSize: 76,
              color: i === 1 ? "#fff6dc" : "#292633",
            },
          },
        ),
      );
      document.productLayers = card(i % 3, "offer");
    }
    const v: Version = {
      revision: 1,
      document,
      pose: [
        "closeup",
        "universal",
        "universal",
        "half_body",
        "closeup",
        "full_body",
        "full_body",
      ][i]!,
      cover: "cover" + n,
      preview: i === 1 ? "motion" : "",
    };
    const draft = i === 4 || i === 5;
    return {
      id: "019b0000-0000-7000-8000-00000000000" + n,
      code: "TPL-202612-000" + n,
      updatedAt: new Date(Date.UTC(2026, 11, 9 - i, 4, 30)).toISOString(),
      updatedBy: "platform-admin",
      meta,
      revision: 1,
      status: draft ? "draft" : i === 6 ? "offline" : "published",
      ever_published: !draft,
      visibility_mode: "all_customers",
      online: draft ? null : v,
      draft: draft
        ? v
        : i === 2
          ? { ...structuredClone(v), pose: "half_body", revision: 2 }
          : null,
      history: [],
      origin:
        i === 4
          ? {
              kind: "extract",
              source_org_id: "C-001",
              source_content_id: sessions[0]!.id,
            }
          : { kind: "blank" },
      recent: draft ? 0 : 340 - i * 38,
      total: draft ? 0 : 2167 - i * 129,
    };
  });
  return { items, materials, serial: 7 };
}
