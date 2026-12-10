import { describe, expect, it } from "vitest";
import { seedAccess } from "../../shared/scenario/admin-access-model";
import { configVersion, adminAction } from "./training";
import { editStudio } from "./studio-model";
import { sku } from "./rules";
import { migrateAnchors } from "./seed";

const w = { org: "C-001", source: "member", email: "ops.a@demo.local" };
function room() {
  const state = seedAccess(),
    host = state.anchors.public[1]!;
  const products = state.customers
    .find((c) => c.id === w.org)!
    .products.map(sku);
  expect(editStudio(state, w, "", { op: "host", id: host.id })).toBeNull();
  return { state, host, products, scene: state.anchors.studios[w.org]! };
}
describe("live preparation across tabs", () => {
  it("merges changes for different products and rejects an old choice for the same product", () => {
    const { state, host, products, scene } = room(),
      [a, b] = products;
    for (const [key, index] of [
      [a!, 1],
      [b!, 2],
    ] as const) {
      expect(
        editStudio(state, w, host.id, {
          op: "clip",
          product: key,
          clip: host.clips[index]!.id,
        }),
      ).toBeNull();
      expect(
        editStudio(state, w, host.id, {
          op: "include",
          product: key,
          value: false,
        }),
      ).toBeNull();
    }
    expect(scene.excludedProducts).toEqual([a, b]);
    expect(
      editStudio(state, w, host.id, {
        op: "clip",
        product: a!,
        clip: host.common,
      }),
    ).toBe("stale");
    expect(Object.values(scene.map)).toEqual([
      host.clips[1]!.id,
      host.clips[2]!.id,
    ]);
    expect(
      editStudio(state, w, host.id, {
        op: "clip",
        product: a!,
        previous: scene.map[a!],
      }),
    ).toBeNull();
    expect(Object.keys(scene.map)).toEqual([b]);
  });
  it("rechecks scope, current clip availability and the host at the time of writing", () => {
    const { state, host, products, scene } = room(),
      clip = host.clips[1]!;
    clip.status = "offline";
    expect(
      editStudio(state, w, host.id, {
        op: "clip",
        product: products[0]!,
        clip: clip.id,
      }),
    ).toBe("unavailable");
    expect(
      editStudio(state, w, host.id, {
        op: "include",
        product: "missing-sku",
        value: false,
      }),
    ).toBe("unavailable");
    expect(
      editStudio(state, { ...w, org: "C-003" }, host.id, {
        op: "voice",
        id: "",
      }),
    ).toBe("denied");
    expect(
      editStudio(state, w, host.id, { op: "host", id: "CA-001" }),
    ).toBeNull();
    expect(
      editStudio(state, w, host.id, {
        op: "script",
        previous: "",
        value: "old host",
      }),
    ).toBe("stale");
    expect(scene.map).toEqual({});
    expect(state.anchors.studios[w.org]!.script).toBe("");
  });
  it("keeps a newer script, and allows configuring products before the host finishes training", () => {
    const { state, host, products } = room();
    expect(
      editStudio(state, w, host.id, { op: "host", id: "CA-003" }),
    ).toBeNull();
    expect(
      editStudio(state, w, "CA-003", {
        op: "script",
        previous: "",
        value: "new",
      }),
    ).toBeNull();
    expect(
      editStudio(state, w, "CA-003", {
        op: "script",
        previous: "",
        value: "old",
      }),
    ).toBe("stale");
    expect(
      editStudio(state, w, "CA-003", {
        op: "include",
        product: products[0]!,
        value: false,
      }),
    ).toBeNull();
    expect(
      editStudio(state, w, "CA-003", {
        op: "clip",
        product: products[0]!,
        clip: "",
      }),
    ).toBe("unavailable");
  });
});
it("rejects training or parameter changes after another reviewer changes the configuration", () => {
  const s = seedAccess(),
    a = s.anchors.clones.find((x) => x.id === "CA-003")!,
    b = a.batches[0]!,
    id = "platform-admin",
    before = configVersion(a, b);
  expect(
    adminAction(s, id, a.id, b.id, {
      op: "review",
      ids: b.clips,
      approve: true,
    }),
  ).toBeNull();
  expect(
    adminAction(s, id, a.id, b.id, {
      op: "config",
      config: { ...b.config, mode: "green" },
      expected: before,
    }),
  ).toBeNull();
  expect(
    adminAction(s, id, a.id, b.id, {
      op: "train",
      fault: "normal",
      expected: before,
    }),
  ).toBe("stale");
  expect(
    adminAction(s, id, a.id, b.id, {
      op: "config",
      config: { ...b.config, mode: "scene" },
      expected: before,
    }),
  ).toBe("stale");
  expect(b.status).toBe("ready_to_train");
  expect(b.config.mode).toBe("green");
});
it("repairs historical expired refunds and orphan public jobs without duplicating the ledger", () => {
  const s = seedAccess(),
    a = s.anchors.clones.find((x) => x.id === "CA-003")!,
    b = a.batches[0]!,
    clip = s.anchors.public[1]!.clips[1]!;
  const hold = s.ledger.find(
    (r) => r.anchorBatch === b.id && r.action === "reserve",
  )!;
  hold.until = "2001-01-01";
  adminAction(s, "platform-admin", a.id, b.id, {
    op: "review",
    ids: b.clips,
    approve: false,
    reason: "blur",
  });
  adminAction(s, "platform-admin", a.id, b.id, { op: "return" });
  b.slot = "returned";
  const n = s.anchors.notices[0]!;
  n.refunded = true;
  delete n.expired;
  clip.status = "training";
  const length = s.ledger.length;
  migrateAnchors(s, Date.now());
  migrateAnchors(s, Date.now());
  expect([b.slot, n.expired, n.refunded, clip.status, s.ledger.length]).toEqual(
    ["expired", true, false, "failed", length],
  );
});
