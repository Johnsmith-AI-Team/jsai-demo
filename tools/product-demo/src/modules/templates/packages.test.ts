import { describe, it, expect } from "vitest";
import { encodePackage, parsePackage, samplePackage } from "./packages";
import { seedTemplates } from "./library";
import { unzip, zip } from "./zip";
import { materialBlob, sha256, matchesFormat } from "./media";
describe("offline ZIP and JSON packages", () => {
  it("checks raster signatures and the H.264 sample entry of actual MP4 files", async () => {
    const db = seedTemplates();
    for (const m of Object.values(db.materials)) {
      const blob = await materialBlob(m);
      expect(await matchesFormat(blob, m.mime)).toBe(true);
      expect(blob.size).toBe(m.bytes);
      expect(await sha256(blob)).toBe(m.sha256);
    }
    expect(await matchesFormat(new Blob(["<svg/>"]), "image/png")).toBe(false);
    expect(
      await matchesFormat(new Blob(["fake data with avc1"]), "video/mp4"),
    ).toBe(false);
  });
  it("rejects unsupported stage settings or malformed bindings without losing the layer location", async () => {
    const db = seedTemplates(),
      doc = structuredClone(db.items[0]!.online!.document);
    const raw = {
      ...doc,
      safeZoneProfile: "wide",
      productLayers: doc.productLayers.map((l, i) =>
        i === 1 ? { ...l, binding: "product_image" } : l,
      ),
    };
    const report = await parsePackage(
      new Blob([JSON.stringify(raw)]),
      "layout.json",
      db.materials,
    );
    expect(report.payload).toBeUndefined();
    expect(report.errors).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ at: "safeZoneProfile" }),
        expect.objectContaining({
          at: expect.stringContaining("productLayers[1]"),
        }),
      ]),
    );
    doc.globalLayers[0]!.materialRef = null;
    const skeleton = await parsePackage(
      new Blob([JSON.stringify(doc)]),
      "layout.json",
      db.materials,
    );
    expect(skeleton.payload).toBeDefined();
    expect(skeleton.warnings).toContainEqual(
      expect.objectContaining({ key: "placeholderMedia" }),
    );
  });
  it("round-trips every layer and media byte, deduplicating by actual SHA-256", async () => {
    const db = seedTemplates(),
      r = db.items[1]!,
      v = r.online!,
      blob = await encodePackage(v, r.meta, r.origin, db.materials);
    const entries = await unzip(blob);
    expect([...entries.keys()]).toContain("template.json");
    for (const m of [db.materials.motion!, db.materials[v.cover]!]) {
      const bytes = entries.get(
        "assets/" + m.sha256 + (m.kind === "video" ? ".mp4" : ".jpg"),
      )!;
      expect(await sha256(bytes)).toBe(await sha256(await materialBlob(m)));
    }
    for (const format of ["zip", "json"] as const) {
      const report = await parsePackage(
        format === "zip"
          ? blob
          : await encodePackage(v, r.meta, r.origin, db.materials, "json"),
        "kit." + format,
        db.materials,
      );
      expect(report.errors).toEqual([]);
      expect(report.payload?.version).toEqual(v);
      expect(report.payload?.materials).toEqual([]);
      expect(report.payload?.meta).toEqual(r.meta);
    }
  });
  it("runs both quick examples through the real parser with layer-specific warnings and blocking errors", async () => {
    const db = seedTemplates(),
      warn = await parsePackage(
        await samplePackage("warning"),
        "warning.zip",
        db.materials,
      );
    expect(warn.errors).toEqual([]);
    expect(warn.warnings[0]).toMatchObject({
      key: "fontFallback",
      at: expect.stringContaining("globalLayers[2]"),
    });
    expect(
      warn.payload!.version.document.globalLayers[2]!.textStyle!.fontFamily,
    ).toBe("Noto Sans");
    const bad = await parsePackage(
      await samplePackage("invalid"),
      "bad.json",
      db.materials,
    );
    expect(bad.payload).toBeUndefined();
    expect(bad.errors.map((e) => e.key)).toEqual(
      expect.arrayContaining(["unsafe", "unsafePath"]),
    );
  });
  it("rejects unsafe entries, broken CRCs, unknown refs, external links and invalid geometry", async () => {
    const db = seedTemplates(),
      enc = new TextEncoder(),
      r = db.items[0]!,
      v = r.online!;
    for (const path of [
      "../escape.png",
      "/absolute.jpg",
      "assets/a.exe",
      "assets/../test.png",
    ]) {
      const bad = zip(
        new Map([
          ["template.json", enc.encode("{}")],
          [path, enc.encode("x")],
        ]),
      );
      expect(
        (await parsePackage(bad, "test.zip", db.materials)).errors[0]?.key,
      ).toBe("unsafePath");
    }
    const sample = new Uint8Array(
      await (await samplePackage("valid")).arrayBuffer(),
    );
    sample[130] = sample[130]! ^ 1;
    expect(
      (await parsePackage(new Blob([sample]), "test.zip", db.materials))
        .errors[0]?.key,
    ).toBe("zipError");
    v.document.globalLayers[0]!.materialRef!.materialId = "unknown";
    v.document.globalLayers[2]!.text = "https://invalid.example/private";
    v.document.productLayers[0]!.left = 2000;
    const report = await parsePackage(
      new Blob([JSON.stringify(v.document)]),
      "kit.json",
      db.materials,
    );
    expect(report.errors.map((e) => e.key)).toEqual(
      expect.arrayContaining(["unsafe", "missingAsset", "geometry"]),
    );
  });
  it("rejects null or empty textStyle.backgroundColor, accepts transparent, and normalizes legacy pose & TikTok Shop", async () => {
    const db = seedTemplates(),
      r = db.items[0]!,
      doc = structuredClone(r.online!.document);
    Object.assign(doc.globalLayers[2]!.textStyle!, { backgroundColor: null });
    const nullBg = await parsePackage(
      new Blob([JSON.stringify({ meta: r.meta, document: doc })]),
      "null-bg.json",
      db.materials,
    );
    expect(nullBg.payload).toBeUndefined();
    expect(nullBg.errors).toEqual(
      expect.arrayContaining([expect.objectContaining({ key: "contract" })]),
    );

    doc.globalLayers[2]!.textStyle!.backgroundColor = "transparent";
    const { internalNote: _ignored, ...legacyMeta } = r.meta;
    void _ignored;
    const legacy = await parsePackage(
      new Blob([
        JSON.stringify({
          meta: {
            ...legacyMeta,
            pose: "desk",
            platforms: ["TikTok Shop"],
            internal_note: "Legacy note",
          },
          document: doc,
        }),
      ]),
      "legacy.json",
      db.materials,
    );
    expect(legacy.errors).toEqual([]);
    expect(legacy.payload?.version.pose).toBe("half_body");
    expect(legacy.payload?.meta?.platforms).toEqual(["TikTok"]);
    expect(legacy.payload?.meta?.internalNote).toBe("Legacy note");
  });
});
