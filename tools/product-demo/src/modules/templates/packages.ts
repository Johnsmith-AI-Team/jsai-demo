import type { Payload } from "./actions";
import { seedTemplates } from "./library";
import { ingest, materialBlob, maxPackage, mimeFor } from "./media";
import {
  blankDocument,
  defaultStyle,
  fontId,
  officialFont,
  layers,
  metadata,
  normalizeFraming,
  normalizePlatformCode,
  ref,
  type Material,
  type Metadata,
  type Origin,
  type Version,
  type VisualTemplateDocument,
} from "./types";
import { prohibited, structure, type Issue } from "./validation";
import { safePath, unzip, zip } from "./zip";
export type Report = {
  errors: Issue[];
  warnings: Issue[];
  payload?: Payload;
  files: Map<string, Blob>;
};
const jsonBlob = (value: unknown) =>
  new Blob([JSON.stringify(value, null, 2)], { type: "application/json" });
export async function encodePackage(
  v: Version,
  meta: Metadata,
  origin: Origin,
  materials: Record<string, Material>,
  format: "zip" | "json" = "zip",
  guide?: string,
) {
  const document = structuredClone(v.document),
    framing = normalizeFraming(v.pose),
    info = {
      ...structuredClone(meta),
      framing_type: framing,
      pose: framing,
      origin,
      cover: v.cover,
      preview: v.preview,
      coverLocalPath: "",
      previewLocalPath: "",
    };
  const manifest = { meta: info, document, ...(guide ? { guide } : {}) };
  if (format === "json") return jsonBlob(manifest);
  const assets = new Map<string, Uint8Array<ArrayBuffer>>();
  async function include(id: string) {
    const m = materials[id];
    if (!m) throw Error("missingAsset");
    const path =
      "assets/" + m.sha256 + "." + m.mime.split("/")[1]!.replace("jpeg", "jpg");
    if (!assets.has(path))
      assets.set(
        path,
        new Uint8Array(await (await materialBlob(m)).arrayBuffer()),
      );
    return path;
  }
  for (const l of layers(document))
    if (l.materialRef)
      Object.assign(l, {
        localAssetPath: await include(l.materialRef.materialId),
      });
  if (v.cover) info.coverLocalPath = await include(v.cover);
  if (v.preview) info.previewLocalPath = await include(v.preview);
  assets.set(
    "template.json",
    new TextEncoder().encode(JSON.stringify(manifest, null, 2)),
  );
  return zip(assets);
}
function readMeta(raw: Record<string, unknown>): Metadata {
  const m = metadata("");
  for (const k of ["names", "descriptions"] as const) {
    const val = raw[k];
    if (val != null) {
      if (
        typeof val !== "object" ||
        Array.isArray(val) ||
        Object.values(val).some(
          (s) => typeof s !== "string" || s.length > (k === "names" ? 80 : 200),
        )
      )
        throw Error("contract");
      for (const locale of Object.keys(val)) Intl.getCanonicalLocales(locale);
      m[k] = { ...val } as Record<string, string>;
    }
  }
  for (const k of [
    "platforms",
    "categories",
    "styles",
    "regions",
    "languages",
  ] as const) {
    if (raw[k] !== undefined) {
      if (!Array.isArray(raw[k]) || !raw[k].every((s) => typeof s === "string"))
        throw Error("contract");
      m[k] =
        k === "platforms"
          ? [...new Set(raw[k].map(normalizePlatformCode))]
          : raw[k];
    }
  }
  const note = raw.internalNote ?? raw.internal_note;
  if (note !== undefined) {
    if (typeof note !== "string" || note.length > 300) throw Error("contract");
    m.internalNote = note;
  }
  for (const k of ["anchor", "voice", "interaction", "badge"] as const)
    if (typeof raw[k] === "string") m[k] = raw[k];
  if (
    typeof raw.weight === "number" &&
    Number.isInteger(raw.weight) &&
    raw.weight >= 0 &&
    raw.weight <= 9999
  )
    m.weight = raw.weight;
  if (
    !["", "off", "qa", "qa_ai", "ai"].includes(m.interaction) ||
    !["", "hot", "recommended", "newBadge"].includes(m.badge)
  )
    throw Error("contract");
  return m;
}
export async function parsePackage(
  file: Blob,
  name: string,
  materials: Record<string, Material>,
): Promise<Report> {
  const errors: Issue[] = [],
    warnings: Issue[] = [],
    files = new Map<string, Blob>(),
    report: Report = { errors, warnings, files };
  try {
    if (file.size > maxPackage) throw Error("packageSize");
    const archive = /\.zip$/i.test(name)
      ? await unzip(file)
      : /\.json$/i.test(name)
        ? new Map([["template.json", file]])
        : null;
    if (!archive) throw Error("zipError");
    const input = archive.get("template.json")!;
    if (input.size > 2 * 1024 ** 2) throw Error("packageSize");
    const root = JSON.parse(await input.text());
    if (!root || typeof root !== "object" || Array.isArray(root))
      throw Error("contract");
    const doc: VisualTemplateDocument = root.document ?? root,
      raw = root.meta ?? {};
    if (
      !raw ||
      typeof raw !== "object" ||
      Array.isArray(raw) ||
      prohibited(raw)
    )
      throw Error("unsafe");
    const meta = readMeta(raw),
      table = { ...materials },
      added: Material[] = [],
      used = new Set(["assets/", "template.json"]);
    const v: Version = {
      revision: 1,
      document: doc,
      cover: "",
      preview: "",
      pose: normalizeFraming(raw.framing_type ?? raw.pose),
    };
    async function asset(
      path: unknown,
      group: Material["group"],
      at: string,
      preview = false,
    ) {
      if (typeof path !== "string" || !safePath(path) || !mimeFor(path)) {
        errors.push({ key: "unsafePath", at });
        return "";
      }
      const file = archive!.get(path);
      if (!file) {
        errors.push({ key: "missingAsset", at });
        return "";
      }
      used.add(path);
      try {
        const { material, file: blob } = await ingest(
          file,
          path,
          group,
          table,
          preview,
        );
        table[material.id] = material;
        if (!materials[material.id] && !added.some((a) => a.id === material.id))
          added.push(material);
        if (blob) files.set(material.sha256, blob);
        return material.id;
      } catch (e) {
        const key =
          e instanceof Error &&
          [
            "coverSize",
            "previewSize",
            "videoSize",
            "imageSize",
            "mediaFormat",
            "mediaPortrait",
            "videoDuration",
            "previewDuration",
            "videoDimensions",
            "imageDimensions",
          ].includes(e.message)
            ? e.message
            : "mediaError";
        errors.push({ key, at });
        return "";
      }
    }
    if (
      !Array.isArray(doc.globalLayers) ||
      !Array.isArray(doc.productLayers) ||
      doc.globalLayers.length > 30 ||
      doc.productLayers.length > 15
    )
      throw Error("contract");
    for (const [i, l] of layers(doc).entries()) {
      if (!l || typeof l !== "object") {
        errors.push({
          key: "contract",
          at:
            i < doc.globalLayers.length
              ? "globalLayers[" + i + "]"
              : "productLayers[" + (i - doc.globalLayers.length) + "]",
        });
        continue;
      }
      const at =
        (i < doc.globalLayers.length
          ? "globalLayers[" + i
          : "productLayers[" + (i - doc.globalLayers.length)) +
        "] · " +
        String(l.name ?? "");
      if (prohibited(l)) errors.push({ key: "unsafe", at });
      if (l.type === "text") {
        l.textStyle = { ...defaultStyle, ...l.textStyle };
        if (!officialFont(l.textStyle.fontFamily, l.textStyle.fontMaterialId)) {
          warnings.push({ key: "fontFallback", at });
          l.textStyle.fontFamily = "Noto Sans";
          l.textStyle.fontMaterialId = fontId("Noto Sans");
        }
      }
      if ("localAssetPath" in l) {
        const id = await asset(
          l.localAssetPath,
          l.type === "video"
            ? "video"
            : l.isBackground
              ? "background"
              : "sticker",
          at,
        );
        if (id) l.materialRef = ref(id, table[id]!.kind);
        delete l.localAssetPath;
      }
      if (
        (l.type === "image" || l.type === "video") &&
        !l.materialRef &&
        !l.binding
      )
        warnings.push({ key: "placeholderMedia", at });
      if (
        l.materialRef &&
        (typeof l.materialRef.materialId !== "string" ||
          !Object.hasOwn(table, l.materialRef.materialId) ||
          table[l.materialRef.materialId]?.kind !== l.type ||
          l.materialRef.kind !== l.type)
      )
        errors.push({ key: "missingAsset", at });
    }
    errors.push(...structure(doc));
    if (prohibited(doc) && !errors.some((e) => e.key === "unsafe"))
      errors.push({ key: "unsafe" });
    for (const k of ["cover", "preview"] as const) {
      const path = raw[k + "LocalPath"];
      if (path)
        v[k] = await asset(
          path,
          k === "cover" ? "cover" : "video",
          k,
          k === "preview",
        );
      else if (raw[k]) {
        if (
          typeof raw[k] !== "string" ||
          !Object.hasOwn(table, raw[k]) ||
          table[raw[k]]?.kind !== (k === "cover" ? "image" : "video")
        )
          errors.push({ key: "missingAsset", at: k });
        else v[k] = raw[k];
      }
    }
    if (!meta.categories.length || !v.cover || !meta.voice || !meta.anchor)
      warnings.push({ key: "incompleteMeta" });
    for (const path of archive.keys())
      if (!used.has(path)) warnings.push({ key: "unusedAsset", at: path });
    if (!errors.length)
      report.payload = {
        version: v,
        meta,
        materials: added,
        file: name,
        warnings: warnings.map((w) => w.key),
        origin: {
          kind: "import",
          ...(typeof raw.origin?.source_org_id === "string"
            ? {
                source_org_id: raw.origin.source_org_id,
                source_content_id: String(raw.origin.source_content_id ?? ""),
              }
            : {}),
        },
      };
  } catch (e) {
    const msg = e instanceof Error ? e.message : "";
    errors.push({
      key: [
        "packageSize",
        "unsafePath",
        "missingAsset",
        "contract",
        "unsafe",
        "zipError",
      ].includes(msg)
        ? msg
        : "parseError",
    });
  }
  return report;
}
export async function samplePackage(
  mode: "valid" | "warning" | "invalid" | "blank",
  guide?: string,
) {
  const db = seedTemplates(),
    row = db.items[0]!,
    v = structuredClone(row.online!);
  if (mode === "blank") v.document = blankDocument("room1");
  if (mode === "warning")
    v.document.globalLayers.at(-1)!.textStyle!.fontFamily = "Unlisted Serif";
  if (mode === "invalid") {
    const doc = structuredClone(v.document);
    Object.assign(doc.productLayers[0]!, {
      productId: "PRIVATE-SKU",
      localAssetPath: "../private.jpg",
    });
    return jsonBlob({ meta: row.meta, document: doc });
  }
  return encodePackage(v, row.meta, row.origin, db.materials, "zip", guide);
}
export function download(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob),
    a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 30000);
}
