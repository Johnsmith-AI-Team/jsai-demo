import { describe, expect, it } from "vitest";
import { seedAccess } from "../../shared/scenario/admin-access-model";
import { balance } from "../../shared/scenario/entitlements";
import {
  adminAction,
  advanceAnchors,
  customerAction,
  trainingChecks,
} from "./model";
import {
  libraryGroup,
  makeClip,
  nextPendingClip,
  splitJobs,
  validLimits,
} from "./rules";
import { library, reviewQueue, preflight } from "./access";

const org = "C-001",
  admin = "platform-admin",
  w = { org, source: "member", email: "ops.a@demo.local" };
const credits = (s: ReturnType<typeof seedAccess>) =>
  balance(s, org, "cloned_anchor_slots");
describe("clone review and accounting", () => {
  it("advances inside the open review queue and revisits skipped pending clips", () => {
    const rows = [
      { id: "first", review: "pending" },
      { id: "second", review: "pending" },
      { id: "third", review: "rejected" },
      { id: "last", review: "pending" },
    ] as const;
    expect(nextPendingClip(rows, "second")).toBe("last");
    expect(nextPendingClip(rows, "last")).toBe("first");
    expect(nextPendingClip(rows.slice(1, 3), "second")).toBeUndefined();
    expect(nextPendingClip(rows, "missing")).toBeUndefined();
  });
  it("requires a customer-visible reason and never overwrites a clip reviewed in another tab", () => {
    const s = seedAccess();
    const a = s.anchors.clones.find((item) => item.id === "CA-003")!;
    const b = a.batches[0]!;
    const clip = a.clips.find((item) => item.id === b.clips[0])!;
    const reject = (reason: string) =>
      adminAction(s, admin, a.id, b.id, {
        op: "review",
        ids: [clip.id],
        approve: false,
        reason,
      });
    expect(reject("   ")).toBe("reasonRequired");
    expect(reject("x".repeat(501))).toBe("reasonRequired");
    expect(clip.review).toBe("pending");
    expect(reject("x".repeat(500))).toBeNull();
    expect(
      adminAction(s, admin, a.id, b.id, {
        op: "review",
        ids: [clip.id],
        approve: true,
      }),
    ).toBeTruthy();
    expect(clip.reason).toBe("x".repeat(500));
    expect(b.status).toBe("pending_review");
  });
  it.each([false, true])(
    "retains approvals and charges the next initial submission exactly once (replacement %s)",
    (replace) => {
      const s = seedAccess(),
        a = s.anchors.clones.find((x) => x.id === "CA-003")!,
        b = a.batches[0]!;
      const ids = b.clips,
        last = ids.at(-1)!,
        before = credits(s);
      expect(
        adminAction(s, admin, a.id, b.id, {
          op: "review",
          ids: ids.slice(0, -1),
          approve: true,
        }),
      ).toBeNull();
      expect(
        adminAction(s, admin, a.id, b.id, {
          op: "review",
          ids: [last],
          approve: false,
          reason: "blur",
        }),
      ).toBeNull();
      expect(
        adminAction(s, admin, a.id, b.id, { op: "train", fault: "normal" }),
      ).toBeTruthy();
      expect(adminAction(s, admin, a.id, b.id, { op: "return" })).toBeNull();
      expect(credits(s)).toBe(before + 1);
      expect(adminAction(s, admin, a.id, b.id, { op: "return" })).toBeTruthy();
      expect(s.anchors.notices.filter((n) => n.batch === b.id)).toHaveLength(1);
      expect(
        customerAction(s, w, a.id, { op: "remove", ids: [last] }),
      ).toBeNull();
      if (replace)
        expect(
          customerAction(s, w, a.id, {
            op: "upload",
            clips: [makeClip("new.mp4", 35)],
          }),
        ).toBeNull();
      const cmd = {
        op: "submit" as const,
        ids: a.clips.map((c) => c.id),
        consent: true,
        config: a.config,
      };
      expect(customerAction(s, w, a.id, cmd)).toBeNull();
      expect(a.batches[0]?.status).toBe(
        replace ? "pending_review" : "ready_to_train",
      );
      expect(customerAction(s, w, a.id, cmd)).toBeTruthy();
      expect(credits(s)).toBe(before);
    },
  );
  it("rejects zero credits, missing consent and a short main, then accepts a single main and refunds withdrawal once", () => {
    const s = seedAccess(),
      a = s.anchors.clones.find((x) => x.id === "CA-004")!;
    expect(
      customerAction(s, w, a.id, {
        op: "remove",
        ids: a.clips.filter((c) => c.review === "rejected").map((c) => c.id),
      }),
    ).toBeNull();
    const c = a.clips[0]!,
      cmd = {
        op: "submit" as const,
        ids: [c.id],
        consent: true,
        config: a.config,
      };
    s.lots
      .filter((x) => x.org === org && x.kind === "cloned_anchor_slots")
      .forEach((x) => (x.left = 0));
    expect(customerAction(s, w, a.id, cmd)).toBe("noSlots");
    s.lots.push({
      org,
      from: "platform",
      at: new Date().toISOString(),
      until: "",
      left: 1,
      kind: "cloned_anchor_slots",
    });
    expect(customerAction(s, w, a.id, { ...cmd, consent: false })).toBeTruthy();
    c.seconds = 120;
    expect(customerAction(s, w, a.id, cmd)).toBeTruthy();
    c.seconds = 185;
    c.review = "pending";
    expect(customerAction(s, w, a.id, cmd)).toBeNull();
    expect(credits(s)).toBe(0);
    const withdrawal = { op: "withdraw" as const, batch: a.batches[0]!.id };
    expect(customerAction(s, w, a.id, withdrawal)).toBeNull();
    expect(customerAction(s, w, a.id, withdrawal)).toBeTruthy();
    expect(credits(s)).toBe(1);
  });
  it("retries only failed physical jobs and merges once", () => {
    const s = seedAccess(),
      a = s.anchors.clones.find((x) => x.id === "CA-002")!,
      b = a.batches[0]!;
    const first = structuredClone(b.jobs[0]),
      before = credits(s);
    expect(adminAction(s, admin, a.id, b.id, { op: "retry" })).toBeNull();
    advanceAnchors(s, Date.now() + 10000);
    advanceAnchors(s, Date.now() + 20000);
    expect(b.jobs[0]).toEqual(first);
    expect(b.status).toBe("succeeded");
    expect(credits(s)).toBe(before);
    advanceAnchors(s, Date.now() + 30000);
    expect(s.anchors.notices.filter((n) => n.batch === b.id)).toHaveLength(1);
  });
  it("enforces organization boundaries, self-review and read-only agency access", () => {
    const s = seedAccess(),
      a = s.anchors.clones.find((x) => x.id === "CA-003")!,
      b = a.batches[0]!;
    const cmd = { op: "review" as const, ids: b.clips, approve: true };
    b.author.email = w.email;
    expect(adminAction(s, "platform-operator-a", a.id, b.id, cmd)).toBe(
      "selfReview",
    );
    expect(adminAction(s, "agency-manager", a.id, b.id, cmd)).toBeTruthy();
    expect(
      customerAction(s, { ...w, org: "C-002" }, a.id, {
        op: "remove",
        ids: b.clips,
      }),
    ).toBeTruthy();
    expect(reviewQueue(s, "platform-operator-unassigned")).toHaveLength(0);
    b.author.email = s.people.find((p) => p.id === admin)!.email;
    expect(adminAction(s, admin, a.id, b.id, cmd)).toBeNull();
    expect(s.log[0]?.action).toBe("anchor_privileged");
    expect(trainingChecks(s, a, b)).toHaveLength(8);
  });
});
describe("asset invariants", () => {
  it.each([1, 40, 41, 55, 65, 79, 80, 100])(
    "shares the main input with each balanced job (%i unique clips)",
    (n) => {
      const ids = Array.from({ length: n }, (_, i) => String(i)),
        jobs = splitJobs(ids, "0");
      expect(
        jobs.every((j) => j.inputs.includes("0") && j.inputs.length <= 40),
      ).toBe(true);
      expect(jobs.flatMap((j) => j.clips).sort()).toEqual([...ids].sort());
      const sizes = jobs.map((j) => j.clips.length);
      expect(Math.max(...sizes) - Math.min(...sizes)).toBeLessThanOrEqual(1);
    },
  );
  it("protects the main, isolates copied product mappings and blocks disabled copies", () => {
    const s = seedAccess(),
      a = s.anchors.clones.find((x) => x.id === "CA-001")!;
    expect(
      customerAction(s, w, a.id, { op: "remove", ids: [a.config.main] }),
    ).toBeTruthy();
    expect(
      customerAction(s, w, a.id, { op: "copy", name: "Second host" }),
    ).toBeNull();
    const copy = s.anchors.clones.find((x) => x.name === "Second host")!;
    expect(copy.clips.map((c) => c.products)).toEqual(
      a.clips.map((c) => c.products),
    );
    copy.clips[1]!.products = [];
    expect(a.clips[1]!.products.length).toBeGreaterThan(0);
    expect(
      customerAction(s, w, "CA-005", { op: "copy", name: "Blocked" }),
    ).toBeTruthy();
    expect(
      customerAction(s, w, "CA-005", { op: "toggle", expected: false }),
    ).toBeTruthy();
  });
  it("keeps visible foreign markets, excludes unpublished hosts and blocks unavailable selections", () => {
    const s = seedAccess(),
      hosts = library(s, w);
    expect(hosts.every((x) => x.publish === "published")).toBe(true);
    expect(preflight(s, w, "CA-003")).toBe("waitTraining");
    expect(preflight(s, w, "CA-005")).toBe("unavailable");
    const host = hosts[0]!;
    expect(preflight(s, w, host.id)).toBeNull();
    host.publish = "offline";
    expect(preflight(s, w, host.id)).toBe("unavailable");
    expect(validLimits({ ...s.anchors.limits, train: 101 })).toBe(false);
  });
});

describe("customer library filters", () => {
  it.each([
    ["ready", "ready"],
    ["draft", "draft"],
    ["withdrawn", "draft"],
    ["pending_review", "inProgress"],
    ["ready_to_train", "inProgress"],
    ["training", "inProgress"],
    ["queued", "inProgress"],
    ["rejected", "needsChanges"],
    ["canceled", "needsChanges"],
    ["failed", "needsChanges"],
    ["disabled", "inactive"],
    ["blocked", "inactive"],
  ])("groups %s under %s", (status, expected) => {
    expect(libraryGroup(status)).toBe(expected);
  });
});
