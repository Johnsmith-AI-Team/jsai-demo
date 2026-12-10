import { it, expect } from "vitest";
import { seedAccess } from "../../shared/scenario/admin-access-model";
import { balance } from "../../shared/scenario/entitlements";
import { publicAction } from "./public-model";
import {
  adminAction,
  customerAction,
  advanceAnchors,
  trainingChecks,
} from "./model";
import { makeClip, matchMasks } from "./rules";
import { migrateAnchors } from "./seed";
const id = "platform-admin",
  w = { org: "C-001", source: "member", email: "ops.a@demo.local" };
it("isolates expansion from publication and protects the fallback clip", () => {
  const s = seedAccess(),
    a = s.anchors.public[1]!,
    old = a.common;
  expect(publicAction(s, id, a.id, { op: "clipOffline", clip: old })).toBe(
    "protectCommon",
  );
  expect(
    publicAction(s, id, a.id, {
      op: "append",
      clips: [makeClip("new.mp4", 35)],
      method: "video",
      fault: "normal",
    }),
  ).toBeNull();
  expect(a.ready).toBe("ready");
  expect(a.publish).toBe("published");
  expect(
    publicAction(s, id, a.id, { op: "lip", expected: a.config.commonLip }),
  ).toBe("busyLip");
  advanceAnchors(s, Date.now() + 4000);
  advanceAnchors(s, Date.now() + 8000);
  expect(a.clips.at(-1)?.status).toBe("ready");
  expect(
    publicAction(s, id, a.id, { op: "common", clip: a.clips.at(-1)!.id }),
  ).toBeNull();
  expect(
    publicAction(s, id, a.id, { op: "clipOffline", clip: old }),
  ).toBeNull();
});
it("independently resolves ASR, locks the baseline and charges zero on expansion", () => {
  const s = seedAccess(),
    a = s.anchors.clones.find((x) => x.id === "CA-003")!,
    b = a.batches[0]!;
  expect(
    adminAction(s, id, a.id, b.id, {
      op: "review",
      ids: b.clips,
      approve: true,
    }),
  ).toBeNull();
  expect(trainingChecks(s, a, b)).toEqual(Array(8).fill(true));
  for (const key of ["gender", "main", "mode", "multiFace"] as const) {
    const cfg = structuredClone(b.config);
    Object.assign(b.config, {
      [key]: { gender: "", main: "", mode: "mask", multiFace: true }[key],
    });
    expect(trainingChecks(s, a, b)).toContain(false);
    b.config = cfg;
  }
  b.config.mode = "green";
  b.config.green.spill = 2;
  expect(trainingChecks(s, a, b)[3]).toBe(false);
  b.config.green.spill = 0.5;
  a.config = structuredClone(b.config);
  expect(
    adminAction(s, id, a.id, b.id, { op: "train", fault: "asrError" }),
  ).toBeNull();
  advanceAnchors(s, Date.now() + 4000);
  advanceAnchors(s, Date.now() + 8000);
  expect(b.status).toBe("succeeded");
  expect(a.common).toBe(a.config.main);
  const c = a.clips[0]!;
  expect(c.asr).toBe("error");
  expect(c.status).toBe("ready");
  expect(customerAction(s, w, a.id, { op: "retryAsr", clip: c.id })).toBeNull();
  advanceAnchors(s, Date.now() + 12000);
  expect(c.asr).toBe("done");
  const before = balance(s, w.org, "cloned_anchor_slots"),
    clip = makeClip("added.mp4", 35);
  expect(
    customerAction(s, w, a.id, { op: "upload", clips: [clip] }),
  ).toBeNull();
  expect(
    customerAction(s, w, a.id, {
      op: "submit",
      ids: [clip.id],
      config: { ...a.config, main: clip.id, mode: "scene" },
      consent: true,
    }),
  ).toBeNull();
  expect(a.config.main).toBe(c.id);
  expect(a.config.mode).toBe("green");
  expect(a.batches[0]?.slot).toBe("none");
  expect(balance(s, w.org, "cloned_anchor_slots")).toBe(before);
});
it("reports duplicate and unmatched masks", () => {
  const c = makeClip("main.mp4", 185);
  expect(matchMasks([c], ["MAIN.mp4", "other.mp4"])).toEqual({
    masks: { [c.id]: "MAIN.mp4" },
    unmatched: ["other.mp4"],
  });
  expect(matchMasks([c], ["MAIN.mp4", "main.mp4"]).masks).toEqual({});
});
it("lazily adds anchors once and preserves existing balances, roles and assets", () => {
  const s = seedAccess();
  const old = structuredClone(s.voices),
    credits = balance(s, w.org, "cloned_anchor_slots");
  Reflect.deleteProperty(s, "anchors");
  s.ledger = s.ledger.filter((r) => !r.anchorBatch);
  s.agencies[0]!.permissions.push("anchors.manage");
  migrateAnchors(s, Date.now());
  const rows = s.ledger.length;
  migrateAnchors(s, Date.now());
  expect(s.agencies[0]!.permissions).not.toContain("anchors.manage");
  expect(s.voices).toEqual(old);
  expect(s.ledger.length).toBe(rows);
  expect(balance(s, w.org, "cloned_anchor_slots")).toBe(credits);
});

it("keeps an invalid model unpublished, revalidates the corrected ID, and protects historical publication", () => {
  const s = seedAccess(),
    v = structuredClone(s.anchors.public[0]!);
  v.clips[0]!.model = "bad-ref";
  expect(publicAction(s, id, "", { op: "create", value: v })).toBeNull();
  const a = s.anchors.public[0]!;
  advanceAnchors(s, Date.now() + 4000);
  advanceAnchors(s, Date.now() + 9000);
  expect(a.ready).toBe("failed");
  expect(a.publish).toBe("unpublished");
  expect(publicAction(s, id, a.id, { op: "publish" })).toBe(
    "publishRequirements",
  );
  expect(
    publicAction(s, id, a.id, {
      op: "clipEdit",
      clip: a.clips[0]!.id,
      name: "Intro",
      note: "",
      model: "new-ffid",
    }),
  ).toBeNull();
  expect(publicAction(s, id, a.id, { op: "retry" })).toBeNull();
  advanceAnchors(s, Date.now() + 4000);
  advanceAnchors(s, Date.now() + 9000);
  expect(a.ready).toBe("ready");
  expect(a.publish).toBe("unpublished");
  expect(publicAction(s, id, a.id, { op: "publish" })).toBeNull();
  expect(
    publicAction(s, id, a.id, { op: "offline", reason: "End of campaign" }),
  ).toBeNull();
  expect(publicAction(s, id, a.id, { op: "delete" })).toBe("everPublished");
});
it("refunds a completely failed initial batch once and allows replacing its training baseline", () => {
  const s = seedAccess(),
    a = s.anchors.clones.find((x) => x.id === "CA-003")!,
    b = a.batches[0]!,
    before = balance(s, w.org, "cloned_anchor_slots");
  adminAction(s, id, a.id, b.id, { op: "review", ids: b.clips, approve: true });
  expect(
    adminAction(s, id, a.id, b.id, { op: "train", fault: "fatal" }),
  ).toBeNull();
  advanceAnchors(s, Date.now() + 4000);
  advanceAnchors(s, Date.now() + 9000);
  expect(b.status).toBe("failed");
  expect(a.config.faceFeatureId).toBe("");
  expect(balance(s, w.org, "cloned_anchor_slots")).toBe(before + 1);
  advanceAnchors(s, Date.now() + 12000);
  expect(
    s.ledger.filter((r) => r.anchorBatch === b.id && r.action === "refund"),
  ).toHaveLength(1);
  expect(
    customerAction(s, w, a.id, { op: "remove", ids: [a.config.main] }),
  ).toBeNull();
});
it("preserves playable independent copies after deleting the source and charges their first submission", () => {
  const s = seedAccess(),
    a = s.anchors.clones.find((x) => x.id === "CA-001")!,
    before = balance(s, w.org, "cloned_anchor_slots");
  expect(
    customerAction(s, w, a.id, { op: "copy", name: "Independent" }),
  ).toBeNull();
  const copy = s.anchors.clones[0]!;
  a.live = 0;
  expect(customerAction(s, w, a.id, { op: "delete" })).toBeNull();
  expect(copy.clips.every((c) => c.status === "ready" && !!c.model)).toBe(true);
  expect(copy.clips[1]!.products.length).toBeGreaterThan(0);
  expect(balance(s, w.org, "cloned_anchor_slots")).toBe(before);
  const clip = makeClip("extra.mp4", 35);
  expect(
    customerAction(s, w, copy.id, { op: "upload", clips: [clip] }),
  ).toBeNull();
  expect(
    customerAction(s, w, copy.id, {
      op: "submit",
      ids: [clip.id],
      consent: true,
      config: copy.config,
    }),
  ).toBeNull();
  expect(balance(s, w.org, "cloned_anchor_slots")).toBe(before - 1);
});

it("keeps every failed expansion reachable when two successive public jobs fail", () => {
  const s = seedAccess(),
    host = s.anchors.public[1]!;
  const at = Date.now(),
    before = host.clips.filter((c) => c.status === "ready").length;
  const originalJobs: string[] = [];
  for (const [index, file] of ["welcome.mp4", "closing.mp4"].entries()) {
    const start = at + index * 10000;
    expect(
      publicAction(
        s,
        id,
        host.id,
        {
          op: "append",
          clips: [makeClip("extra-" + file, 35)],
          method: "video",
          fault: "fatal",
        },
        start,
      ),
    ).toBeNull();
    advanceAnchors(s, start + 4000);
    advanceAnchors(s, start + 8000);
    originalJobs.push(host.jobs.at(-1)!.id);
  }
  expect(host.clips.filter((c) => c.status === "failed")).toHaveLength(2);
  expect(publicAction(s, id, host.id, { op: "retry" }, at + 20000)).toBeNull();
  advanceAnchors(s, at + 24000);
  advanceAnchors(s, at + 28000);
  expect(host.clips.filter((c) => c.status === "ready")).toHaveLength(
    before + 2,
  );
  expect(host.jobs.map((j) => j.id)).toEqual(originalJobs);
  expect(host.jobs.map((j) => j.attempts)).toEqual([2, 2]);
  expect(host.clips.some((c) => c.status === "training")).toBe(false);
  expect(host.publish).toBe("published");
});

it("normalizes supplier resource IDs before checking duplicates across entries", () => {
  const s = seedAccess(),
    host = s.anchors.public[1]!;
  const at = Date.now(),
    clip = { ...makeClip("first.mp4", 35), model: "  supplier-01 " };
  expect(
    publicAction(
      s,
      id,
      host.id,
      { op: "append", clips: [clip], method: "model", fault: "normal" },
      at,
    ),
  ).toBeNull();
  advanceAnchors(s, at + 4000);
  advanceAnchors(s, at + 8000);
  expect(
    publicAction(
      s,
      id,
      host.id,
      {
        op: "append",
        clips: [{ ...makeClip("other.mp4", 35), model: "supplier-01" }],
        method: "model",
        fault: "normal",
      },
      at + 10000,
    ),
  ).toBe("modelId");
});

it("refuses to commit media from an expired upload even after another tab released its upload", () => {
  const s = seedAccess(),
    a = s.anchors.clones.find((c) => c.id === "CA-001")!;
  a.uploadLease = { id: "old-lease", until: Date.now() - 50 };
  const cmd = {
    op: "upload" as const,
    lease: "old-lease",
    clips: [makeClip("delayed.mp4", 35)],
  };
  expect(customerAction(s, w, a.id, cmd)).toBe("uploadBusy");
  delete a.uploadLease;
  expect(customerAction(s, w, a.id, cmd)).toBe("uploadBusy");
  expect(a.clips.some((c) => c.file === "delayed.mp4")).toBe(false);
});

it("preserves expired reservations as expired in the batch and notification without adding spendable credit", () => {
  const s = seedAccess(),
    a = s.anchors.clones.find((c) => c.id === "CA-003")!,
    b = a.batches[0]!;
  const held = s.ledger.find(
    (r) => r.anchorBatch === b.id && r.action === "reserve",
  )!;
  held.until = "2001-01-01";
  const before = balance(s, w.org, "cloned_anchor_slots");
  expect(
    adminAction(s, id, a.id, b.id, {
      op: "review",
      ids: b.clips,
      approve: false,
      reason: "blur",
    }),
  ).toBeNull();
  expect(adminAction(s, id, a.id, b.id, { op: "return" })).toBeNull();
  expect(b.slot).toBe("expired");
  expect(s.anchors.notices[0]?.refunded).toBe(false);
  expect(balance(s, w.org, "cloned_anchor_slots")).toBe(before);
  expect(s.ledger.filter((r) => r.reservation === held.id)).toHaveLength(1);
  expect(s.ledger[0]?.action).toBe("expire");
});

it("a stale withdrawal cannot withdraw a replacement batch or refund its reservation", () => {
  const s = seedAccess(),
    a = s.anchors.clones.find((c) => c.id === "CA-003")!,
    first = a.batches[0]!;
  const cmd = { op: "withdraw" as const, batch: first.id };
  expect(customerAction(s, w, a.id, cmd)).toBeNull();
  expect(
    customerAction(s, w, a.id, {
      op: "submit",
      ids: first.clips,
      config: a.config,
      consent: true,
    }),
  ).toBeNull();
  const before = balance(s, w.org, "cloned_anchor_slots");
  expect(customerAction(s, w, a.id, cmd)).toBe("stale");
  expect(a.batches[0]?.slot).toBe("held");
  expect(balance(s, w.org, "cloned_anchor_slots")).toBe(before);
});

it("stale confirmations do not reverse a disable, pin or lip-mode change made by another operator", () => {
  const s = seedAccess(),
    a = s.anchors.clones.find((h) => h.id === "CA-001")!,
    h = s.anchors.public[1]!;
  for (const [op, expected] of [
    ["toggle", a.disabled],
    ["pin", a.pinned],
  ] as const) {
    const cmd = { op, expected };
    expect(customerAction(s, w, a.id, cmd)).toBeNull();
    expect(customerAction(s, w, a.id, cmd)).toBe("stale");
  }
  const lip = { op: "lip" as const, expected: h.config.commonLip };
  expect(publicAction(s, id, h.id, lip)).toBeNull();
  const feature = h.config.faceFeatureId;
  expect(publicAction(s, id, h.id, lip)).toBe("stale");
  expect(h.config.faceFeatureId).toBe(feature);
  const cloneLip = { op: "lip" as const, expected: a.config.commonLip };
  expect(adminAction(s, id, a.id, "", cloneLip)).toBeNull();
  expect(adminAction(s, id, a.id, "", cloneLip)).toBe("stale");
});

it("supports two-stage public anchor creation with auto-derived orientation and allows live lip-sync switching", () => {
  const s = seedAccess();
  // Live public anchor & live clone anchor can switch lip mode (takes effect next show)
  const livePub = s.anchors.public[0]!;
  expect(livePub.live).toBeGreaterThan(0);
  expect(
    publicAction(s, id, livePub.id, {
      op: "lip",
      expected: livePub.config.commonLip,
    }),
  ).toBeNull();
  const liveClone = s.anchors.clones.find((c) => c.id === "CA-001")!;
  expect(liveClone.live).toBeGreaterThan(0);
  expect(
    adminAction(s, id, liveClone.id, "", {
      op: "lip",
      expected: liveClone.config.commonLip,
    }),
  ).toBeNull();

  // Stage 1: minimal video creation without regions/description auto-derives landscape orientation
  const main = { ...makeClip("wide-main.mp4", 185), width: 1920, height: 1080 };
  const draft = structuredClone(s.anchors.public[0]!);
  draft.name = { en: "Kiki", zh: "", ja: "" };
  draft.description = { en: "", zh: "", ja: "" };
  draft.regions = [];
  draft.categories = [];
  draft.styles = [];
  draft.cover = "";
  draft.preview = "";
  draft.method = "video";
  draft.multi = false;
  draft.clips = [main];
  draft.common = main.id;
  draft.config.main = main.id;
  draft.orientation = "portrait";
  expect(publicAction(s, id, "", { op: "create", value: draft })).toBeNull();
  const created = s.anchors.public[0]!;
  expect(created.name).toEqual({ en: "Kiki", zh: "Kiki", ja: "Kiki" });
  expect(created.orientation).toBe("landscape");
  expect(created.publish).toBe("unpublished");

  // Stage 2: edit framingMeta + internalNote + cover/preview (no description required) then publish
  advanceAnchors(s, Date.now() + 4000);
  advanceAnchors(s, Date.now() + 9000);
  expect(created.ready).toBe("ready");
  expect(
    publicAction(s, id, created.id, {
      op: "edit",
      meta: {
        ...created,
        internalNote: "横屏大屏专用",
        framingMeta: {
          framingType: "full_body",
          personBbox: { x: 0.25, y: 0.08, w: 0.5, h: 0.9 },
        },
        regions: ["SG"],
        cover: "host.jpg",
        preview: "preview.mp4",
      },
    }),
  ).toBeNull();
  expect(created.internalNote).toBe("横屏大屏专用");
  expect(created.framingMeta?.framingType).toBe("full_body");
  expect(publicAction(s, id, created.id, { op: "publish" })).toBeNull();
});
