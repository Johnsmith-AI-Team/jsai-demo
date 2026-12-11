import type { AccessData } from "../../shared/scenario/admin-access-model";
import type { Template, VisualLayer } from "./types";
import { available, partners } from "./validation";
type Market = {
  platform: string;
  aspectRatio: string;
  region?: string;
  language?: string;
  category?: string;
};
function matchRank(r: Template, m: Market) {
  return [
    r.meta.weight,
    Number(!!r.meta.badge),
    Number(r.meta.regions.includes(m.region ?? "")) +
      Number(r.meta.languages.includes(m.language ?? "")),
    Number(r.meta.categories.includes(m.category ?? "")),
    r.online?.publishedAt ?? 0,
  ];
}
export function listings(s: AccessData, market: Market) {
  return s.templates.items
    .filter(
      (r) =>
        r.status === "published" &&
        r.online?.document.aspectRatio === market.aspectRatio &&
        (r.meta.platforms.length === 0 ||
          r.meta.platforms.includes(market.platform)),
    )
    .sort((a, b) => {
      const x = matchRank(a, market),
        y = matchRank(b, market);
      for (let i = 0; i < x.length; i++) {
        const diff = y[i]! - x[i]!;
        if (diff) return diff;
      }
      return b.code.localeCompare(a.code);
    })
    .map((r) => {
      const p = partners(s, r.meta);
      return structuredClone({
        id: r.id,
        code: r.code,
        meta: {
          ...r.meta,
          anchor: available(p.anchor) ? r.meta.anchor : "",
          voice: available(p.voice) ? r.meta.voice : "",
        },
        version: r.online!,
      });
    });
}
type Listing = ReturnType<typeof listings>[number];
export type RoomLayer = VisualLayer & {
  sourceTemplateId: string;
  sourceTemplateVersionId: string;
  sourceTemplateLayerId: string;
};
function snapshot(r: Listing, ls: VisualLayer[]): RoomLayer[] {
  return ls.map((l) => ({
    ...structuredClone(l),
    sourceTemplateId: r.id,
    sourceTemplateVersionId: r.id + "/" + r.version.revision,
    sourceTemplateLayerId: l.id,
  }));
}
export function roomFromTemplate(r: Listing) {
  return {
    globalLayers: snapshot(r, r.version.document.globalLayers),
    productPrototype: snapshot(r, r.version.document.productLayers),
    products: [] as { id: string; custom: boolean; layers: RoomLayer[] }[],
    anchor: r.meta.anchor,
    voice: r.meta.voice,
    interaction: r.meta.interaction,
    pendingConfirmation: (["anchor", "voice", "interaction"] as const).filter(
      (k) => !!r.meta[k],
    ),
  };
}
type Room = ReturnType<typeof roomFromTemplate>;
export function addProduct(room: Room, id: string) {
  room.products.push({
    id,
    custom: false,
    layers: structuredClone(room.productPrototype),
  });
}
export function switchVisuals(room: Room, r: Listing, resetCustom = false) {
  const next = roomFromTemplate(r);
  room.globalLayers = next.globalLayers;
  room.productPrototype = next.productPrototype;
  for (const p of room.products)
    if (!p.custom || resetCustom) {
      p.layers = structuredClone(next.productPrototype);
      p.custom = false;
    }
}
export function applyToNewRoom(data: AccessData, market: Market, id: string) {
  const listing = listings(data, market).find((r) => r.id === id);
  if (!listing) return null;
  const room = roomFromTemplate(listing),
    r = data.templates.items.find((t) => t.id === id)!;
  r.total++;
  r.recent++;
  return room;
}
