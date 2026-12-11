import { describe, expect, it } from "vitest";
import { seedAccess } from "../../shared/scenario/admin-access-model";
import { adminRoutes, pathFor } from "../admin/navigation";
import { adminLoginTarget } from "../admin/shell-entry";
import { applyTemplate, permitted, visibleSessions } from "./actions";
import {
  availableAnchor,
  gates,
  materialState,
  pairedVoice,
  partners,
  structure,
} from "./validation";
import { wrapLines } from "./render";
import { currentVersion, layers } from "./types";
import {
  align,
  resize,
  snappedMove,
  visibleMove,
  keepOnStage,
} from "./geometry";
import {
  addProduct,
  applyToNewRoom,
  listings,
  switchVisuals,
} from "./application";
import { layerTitle, resolved, sessions } from "./library";
const admin = "platform-admin",
  operator = "platform-operator-a";
describe("template administration", () => {
  it("labels default layers locally and preserves an operator's custom name and package fields", () => {
    const doc = currentVersion(seedAccess().templates.items[0]!).document;
    const price = doc.productLayers.find(
      (l) => l.binding?.kind === "product_price",
    )!;
    const translate = (key: string) =>
      key === "product_price" ? "商品价格" : key;
    expect(layerTitle(price, translate)).toBe("商品价格");
    expect(price.name).toBe("product_price");
    expect(layerTitle({ ...price, name: "限时折扣" }, translate)).toBe(
      "限时折扣",
    );
  });
  it("archives retained customer media once per hash and preserves independent official references", () => {
    const s = seedAccess(),
      src = sessions[2]!,
      before = Object.keys(s.templates.materials).length;
    const extract = () =>
      applyTemplate(s, admin, { op: "extract", org: src.org, session: src.id });
    const id = extract().id!,
      r = s.templates.items.find((x) => x.id === id)!,
      l = r.draft!.document.globalLayers.find(
        (l) => l.needsCustomerAssetReview,
      )!;
    const key = l.materialRef!.materialId,
      stored = s.templates.materials[key]!;
    expect(key).toBe("asset-" + stored.sha256);
    expect(Object.keys(s.templates.materials)).toHaveLength(before + 1);
    extract();
    expect(Object.keys(s.templates.materials)).toHaveLength(before + 1);
  });
  it("routes platform viewers only and rejects read-only or agency commands", () => {
    const s = seedAccess();
    s.people.find((p) => p.id === operator)!.role = "readonly";
    expect(adminRoutes(s, operator)).toContain("templates");
    expect(permitted(s, operator, true)).toBe(false);
    expect(pathFor("templates")).toEqual(["business", "assetMenu"]);
    expect(
      adminLoginTarget(
        s,
        operator,
        "ja-JP",
        new URLSearchParams("returnView=templates"),
      ),
    ).toContain("/admin/templates/");
    expect(adminRoutes(s, "agency-manager")).not.toContain("templates");
    for (const actor of ["agency-manager", operator])
      expect(
        applyTemplate(s, actor, { op: "create", name: "Test" }).error,
      ).toBe("denied");
  });
  it("protects the published document, checks revisions, preserves offline drafts and forbids deleting former listings", () => {
    const s = seedAccess(),
      r = s.templates.items[0]!,
      id = r.id,
      live = structuredClone(r.online!),
      v = structuredClone(live);
    v.pose = "full_body";
    expect(
      applyTemplate(s, admin, {
        op: "save",
        id,
        expected: 1,
        payload: { version: v, materials: [] },
      }).revision,
    ).toBe(2);
    expect(r.online).toEqual(live);
    expect(r.draft!.pose).toBe("full_body");
    expect(
      applyTemplate(s, admin, {
        op: "metadata",
        id,
        expected: 1,
        meta: { ...r.meta, weight: 100 },
      }).error,
    ).toBe("conflictError");
    expect(
      applyTemplate(s, admin, {
        op: "metadata",
        id,
        expected: 2,
        meta: { ...r.meta, weight: 100 },
      }).revision,
    ).toBe(3);
    expect(r.online).toEqual(live);
    applyTemplate(s, admin, { op: "offline", id, expected: 3 });
    expect(r.draft!.pose).toBe("full_body");
    expect(
      applyTemplate(s, admin, { op: "delete", id, expected: 4 }).error,
    ).toBe("invalidState");
    applyTemplate(s, admin, { op: "publish", id, expected: 4, consent: false });
    expect(r.online!.pose).toBe("full_body");
    expect(r.draft).toBeNull();
    expect(r.history).toEqual([live]);
    expect(s.log.slice(0, 4).map((e) => e.action)).toEqual([
      "tpl_publish",
      "tpl_offline",
      "tpl_metadata",
      "tpl_save",
    ]);
  });
  it("relists an unchanged version without creating duplicate history or changing its version ID", () => {
    const s = seedAccess(),
      row = s.templates.items[0]!,
      original = structuredClone(row.online);
    for (let i = 0; i < 2; i++) {
      applyTemplate(s, admin, {
        op: "offline",
        id: row.id,
        expected: row.revision,
      });
      expect(
        applyTemplate(s, admin, {
          op: "publish",
          id: row.id,
          expected: row.revision,
          consent: false,
        }).error,
      ).toBeUndefined();
    }
    expect(row.online).toEqual(original);
    expect(row.history).toHaveLength(0);
  });
  it("can discard a draft or explicitly republish the previous version", () => {
    const s = seedAccess(),
      r = s.templates.items[2]!,
      id = r.id,
      online = structuredClone(r.online);
    expect(
      applyTemplate(s, admin, { op: "discard", id, expected: 1 }).error,
    ).toBeUndefined();
    expect(r.online).toEqual(online);
    expect(r.draft).toBeNull();
    const v = { ...r.online!, pose: "full_body" };
    applyTemplate(s, admin, {
      op: "save",
      id,
      expected: 2,
      payload: { version: v, materials: [] },
    });
    applyTemplate(s, admin, { op: "offline", id, expected: 3 });
    applyTemplate(s, admin, {
      op: "publish",
      id,
      expected: 4,
      original: true,
      consent: false,
    });
    expect(r.online!.pose).toBe(online!.pose);
    expect(r.draft).toBeNull();
  });
  it("checks all seven gates including staged video, geometry, cover and customer consent", () => {
    const s = seedAccess(),
      r = s.templates.items[0]!,
      v = currentVersion(r);
    expect(gates(s, r, v, false)).toEqual(Array(7).fill(true));
    r.meta.names.en = "";
    v.document.globalLayers[1]!.left = 1080;
    s.templates.materials[v.cover]!.height = 270;
    const bg = v.document.globalLayers[0]!;
    bg.type = "video";
    bg.materialRef = { kind: "video", materialId: "glow" };
    Object.assign(v.document.productLayers[0]!, { productId: "specific" });
    r.meta.voice = "PV-202611-012";
    r.origin.source_org_id = "C-001";
    expect(gates(s, r, v, false)).toEqual(Array(7).fill(false));
    expect(gates(s, r, v, true)[6]).toBe(true);
    bg.needsCustomerAssetReview = true;
    expect(gates(s, r, v, true)[6]).toBe(false);
    const video = s.templates.materials.glow!;
    video.state = "processing";
    video.due = Date.now() + 30000;
    expect(gates(s, r, v, true)[3]).toBe(false);
    expect(materialState(video, video.due + 1)).toBe("ready");
  });
  it("rechecks current global availability, copies only valid partners, resets usage and allows deleting the copy", () => {
    const s = seedAccess(),
      r = s.templates.items[0]!,
      a = s.anchors.public[0]!,
      v = s.voices.public[0]!;
    expect(pairedVoice(s, a.id, "")).toBe(v.id);
    a.limited = true;
    v.publish = "offline";
    expect(partners(s, r.meta).invalid).toBe(true);
    expect(r.status).toBe("published");
    expect(pairedVoice(s, a.id, "")).toBe("");
    const { id } = applyTemplate(s, admin, {
      op: "copy",
      id: r.id,
      expected: r.revision,
    });
    const copy = s.templates.items.find((x) => x.id === id)!;
    expect(copy.meta).toMatchObject({
      anchor: "",
      voice: "",
      weight: 0,
      badge: "",
    });
    expect(copy.total).toBe(0);
    expect(copy.code).not.toBe(r.code);
    expect(
      applyTemplate(s, admin, { op: "delete", id: copy.id, expected: 1 }).error,
    ).toBeUndefined();
    expect(s.templates.items).not.toContain(copy);
  });
  it("resolves even pasted IDs through visibleCustomers, cleans source layers and traces extraction", () => {
    const s = seedAccess(),
      src = sessions[0]!;
    expect(visibleSessions(s, operator, "C-011")).toEqual([]);
    expect(visibleSessions(s, admin, "C-011")).toHaveLength(1);
    for (const org of ["C-001", "C-011"])
      expect(
        applyTemplate(s, operator, {
          op: "extract",
          org,
          session: sessions[3]!.id,
        }).error,
      ).toBe("scopeDenied");
    expect(
      applyTemplate(s, operator, {
        op: "extract",
        org: src.org,
        session: sessions[1]!.id,
      }).error,
    ).toBe("portraitOnly");
    const { id } = applyTemplate(s, operator, {
      op: "extract",
      org: src.org,
      session: src.id,
    });
    const r = s.templates.items.find((x) => x.id === id)!;
    const v = currentVersion(r);
    expect(JSON.stringify(v)).not.toMatch(/productId|private-|audio/);
    expect(
      layers(v.document).filter((l) => l.needsCustomerAssetReview),
    ).toHaveLength(2);
    expect(s.log[0]!.after).toContain("source_org_id=C-001");
    expect(s.log[0]!.after).toContain("source_content_id=" + src.id);
    v.cover = "cover1";
    layers(v.document).forEach((l) => {
      l.needsCustomerAssetReview = false;
    });
    expect(
      applyTemplate(s, admin, {
        op: "publish",
        id: r.id,
        expected: r.revision,
        consent: false,
      }).error,
    ).toBe("publishBlocked");
    expect(
      applyTemplate(s, admin, {
        op: "publish",
        id: r.id,
        expected: r.revision,
        consent: true,
      }).error,
    ).toBeUndefined();
    expect(s.log[0]!.after).toContain("consent=true");
  });
});
describe("canvas and customer application contract", () => {
  it("keeps every member of a mixed-size group reachable and centers proportional side-handle resizes", () => {
    const boxes = [
      { left: -90, top: 100, width: 100, height: 65 },
      { left: 950, top: 1820, width: 200, height: 130 },
    ];
    expect(visibleMove(boxes, 900, 900)).toEqual({ dx: 129, dy: 99 });
    expect(visibleMove(boxes, -900, -900)).toEqual({ dx: -9, dy: -164 });
    expect(keepOnStage({ ...boxes[0]!, left: 2000 })).toMatchObject({
      left: 1079,
    });
    const host =
      seedAccess().templates.items[0]!.online!.document.globalLayers[1]!;
    const resized = resize(host, "e", 80, 0, [], true);
    expect(resized.top + resized.height / 2).toBeCloseTo(
      host.top + host.height / 2,
    );
    expect(resized.width / resized.height).toBeCloseTo(9 / 16);
  });
  it("preserves aspect ratio on all eight handles, snaps and aligns in logical pixels", () => {
    const s = seedAccess(),
      doc = s.templates.items[0]!.online!.document,
      l = doc.globalLayers[1]!;
    for (const handle of ["n", "s", "e", "w", "nw", "ne", "sw", "se"]) {
      const b = resize(l, handle, 181, 32);
      expect(b.width / b.height).toBeCloseTo(9 / 16);
    }
    expect(snappedMove(l, -l.left + 6, 0, []).dx).toBe(-l.left);
    expect(
      align(doc, [l, doc.productLayers[0]!], "left").globalLayers[1]!.left,
    ).toBe(48);
    l.top = 1850;
    expect(structure(doc)).toEqual([]);
    l.top = 1920;
    expect(structure(doc)[0]).toMatchObject({ key: "geometry" });
  });
  it("hides empty fields and linked plates, never broadcasts sample text", () => {
    const s = seedAccess(),
      ls = s.templates.items[0]!.online!.document.productLayers,
      price = ls.at(-1)!;
    price.binding!.fallbackText = "$19.99";
    expect(resolved(price, {})).toBeNull();
    expect(resolved(ls[0]!, {})).toBeNull();
    expect(resolved(price, { product_price: "฿800" })).toBe("฿800");
    expect(resolved(price, { product_price: "฿800" }, true)).toBe("$19.99");
    expect(resolved(price, { product_price: "" }, true)).toBeNull();
  });
  it("uses the online track, copies existing and future product layers and preserves customized visuals during switching", () => {
    const s = seedAccess(),
      market = { platform: "Shopee", aspectRatio: "9:16", region: "TH" },
      r = s.templates.items[0]!;
    const bad = listings(s, market).find((x) => x.code.endsWith("0004"))!;
    expect(bad.meta.voice).toBe("");
    const room = applyToNewRoom(s, market, r.id)!;
    expect(room.anchor).toBe(r.meta.anchor);
    expect(r.recent).toBe(341);
    addProduct(room, "A");
    addProduct(room, "B");
    room.products[0]!.custom = true;
    const own = room.products[0]!.layers;
    switchVisuals(room, bad);
    expect(room.products[0]!.layers).toBe(own);
    expect(room.products[1]!.layers[0]!.sourceTemplateId).toBe(bad.id);
    expect(room.voice).toBe(r.meta.voice);
    const snapshot = structuredClone(room);
    s.templates.items[3]!.online!.document.globalLayers.length = 0;
    r.status = "offline";
    expect(room).toEqual(snapshot);
    expect(listings(s, market).some((x) => x.id === r.id)).toBe(false);
  });
  it("supports wildcard all-platform templates, enforces 9:16 replaceable-bg anchors, retains legacy disabled categories and wraps Latin words cleanly", () => {
    const s = seedAccess();
    // 1. Wildcard platforms [] matches existing and future platforms added in System Config
    const created = applyTemplate(s, admin, {
      op: "create",
      name: "Universal Promo",
    });
    expect(created.error).toBeUndefined();
    const tpl = s.templates.items.find((x) => x.id === created.id)!;
    expect(tpl.meta.platforms).toEqual([]);
    const universalOnline = s.templates.items.find(
      (x) => x.code === "TPL-202612-0002",
    )!;
    expect(universalOnline.meta.platforms).toEqual([]);
    expect(
      listings(s, { platform: "Lazada", aspectRatio: "9:16" }).some(
        (x) => x.id === universalOnline.id,
      ),
    ).toBe(true);

    // 2. Recommended anchor must be published, all-customer, 9:16 portrait AND replaceable background (non-scene)
    const sceneAnchor = s.anchors.public.find((a) => a.config.mode === "scene")!;
    sceneAnchor.publish = "published";
    sceneAnchor.limited = false;
    expect(availableAnchor(sceneAnchor)).toBe(false);
    const landscapeAnchor = s.anchors.public.find(
      (a) => a.orientation === "landscape",
    )!;
    landscapeAnchor.publish = "published";
    landscapeAnchor.limited = false;
    expect(availableAnchor(landscapeAnchor)).toBe(false);
    expect(
      applyTemplate(s, admin, {
        op: "metadata",
        id: tpl.id,
        expected: tpl.revision,
        meta: { ...tpl.meta, anchor: sceneAnchor.id },
      }).error,
    ).toBe("gatePartner");
    expect(
      applyTemplate(s, admin, {
        op: "metadata",
        id: tpl.id,
        expected: tpl.revision,
        meta: { ...tpl.meta, internalNote: "仅后台可见设计备注" },
      }).error,
    ).toBeUndefined();
    expect(tpl.meta.internalNote).toBe("仅后台可见设计备注");

    // 3. Disabling an existing category keeps already-published templates publishable, while blocking newly added disabled categories
    const publishedRow = s.templates.items.find(
      (x) => x.code === "TPL-202612-0001",
    )!;
    const boundCat = publishedRow.meta.categories[0]!;
    s.anchors.categories.find((c) => c.code === boundCat)!.enabled = false;
    expect(gates(s, publishedRow, publishedRow.online!, false)[0]).toBe(true);
    expect(
      applyTemplate(s, admin, {
        op: "metadata",
        id: tpl.id,
        expected: tpl.revision,
        meta: { ...tpl.meta, categories: [boundCat] },
      }).error,
    ).toBe("gateInfo");

    // 4. Latin word-boundary wrapping never cuts mid-word unless single word > maxWidth
    const lines = wrapLines(
      "Hydrating glow serum 50ml",
      12,
      (str) => str.length,
      3,
    );
    expect(lines).toEqual(["Hydrating", "glow serum", "50ml"]);
    const truncated = wrapLines(
      "Hydrating glow serum 50ml extra text",
      12,
      (str) => str.length,
      2,
    );
    expect(truncated).toEqual(["Hydrating", "glow serum…"]);
  });
});
