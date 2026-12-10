import { describe, it, expect } from "vitest";
import {
  seedAccess,
  applyAccess,
  can,
  agencyPermissions,
} from "../../shared/scenario/admin-access-model";
import { move } from "../../shared/scenario/entitlements";
import { adminRoutes } from "../admin/navigation";
import {
  operationsAlerts,
  audience,
  nextReview,
  workspace,
  library,
  reviewRows,
  canReview,
  latestVoices,
  visible,
} from "./access";
import {
  advance,
  decide,
  duplicate,
  favorite,
  generate,
  orgCredits,
  reservationExpired,
  slot,
  submit,
  type Draft,
} from "./model";
import {
  checkClip,
  sampleClip,
  previewLanguage,
  type PublicFields,
} from "./types";
import {
  changePublic,
  configure,
  savePublic,
  trainPublic,
  testVoice,
  publishable,
} from "./public-model";
import { nextDeadline, quotaKey, resolvePublicPlayback } from "./previews";
const w = { source: "member", org: "C-001", email: "ops.a@demo.local" };
const member = { ...w, email: "zhouyu0@demo.local" },
  ops = "platform-operator-a",
  admin = "platform-admin",
  agency = "agency-li";
const draft: Draft = {
  name: "Morning",
  gender: "male",
  description: "",
  lang: "en",
  authorized: true,
  clip: sampleClip("en"),
};
const now = Date.now();
describe("workspace training", () => {
  it("checks tolerance, size, format, consent and gender before charging", () => {
    const s = seedAccess(),
      clip = sampleClip("en");
    expect([undefined, "zh-CN", "id", "ja"].map(previewLanguage)).toEqual([
      "en",
      "zh",
      "en",
      "ja",
    ]);
    for (const seconds of [29.5, 240.5])
      expect(checkClip({ ...clip, seconds, bytes: 20 * 1024 ** 2 })).toBeNull();
    for (const seconds of [29, 29.49, 240.51, 241, NaN])
      expect(checkClip({ ...clip, seconds })).toBe("fileLength");
    expect(checkClip({ ...clip, bytes: 20 * 1024 ** 2 + 1 })).toBe("fileSize");
    expect(
      checkClip({ ...clip, name: "test.mp4", bytes: 100 * 1024 ** 2 }),
    ).toBeNull();
    expect(
      checkClip({ ...clip, name: "test.mp4", bytes: 100 * 1024 ** 2 + 1 }),
    ).toBe("fileSize");
    expect(checkClip({ ...clip, wave: [8, 8] })).toBe("silent");
    for (const change of [
      { gender: "" as const },
      { authorized: false },
      { clip: { ...clip, name: "x.txt" } },
      { lang: "xx" },
      { name: "A".repeat(41) },
    ])
      expect(submit(s, w, { ...draft, ...change }, "x", now)).toBeTruthy();
    expect(orgCredits(s, w.org)).toBe(1);
  });
  it("rejects invisible and equivalent names without charging twice", () => {
    const s = seedAccess();
    expect(submit(s, w, { ...draft, name: "　\u200B" }, "blank", now)).toBe(
      "missingName",
    );
    expect(submit(s, w, draft, "a", now)).toBeNull();
    expect(
      submit(s, w, { ...draft, name: " ＭＯＲＮ\u200BＩＮＧ " }, "b", now),
    ).toBe("duplicate");
    expect(submit(s, w, draft, "a", now)).toBe("stale");
    expect(s.ledger.filter((x) => x.voiceRequest === "a")).toHaveLength(1);
  });
  it("settles an expired source lot exactly once without creating fresh credit", () => {
    const s = seedAccess();
    const lot = s.lots.find(
      (l) => l.org === w.org && l.kind === slot && l.left,
    )!;
    lot.until = new Date(now).toISOString().slice(0, 10);
    expect(submit(s, w, draft, "expires", now)).toBeNull();
    const tomorrow = now + 86400000;
    expect(reservationExpired(s, "expires", lot.until)).toBe(false);
    expect(
      reservationExpired(
        s,
        "expires",
        new Date(tomorrow).toISOString().slice(0, 10),
      ),
    ).toBe(true);
    expect(
      decide(s, admin, "expires", "reject", "new file", tomorrow),
    ).toBeNull();
    expect(decide(s, w, "expires", "withdraw", "", tomorrow)).toBe("stale");
    expect(lot.left).toBe(0);
    expect(s.ledger[0]).toMatchObject({
      action: "expire",
      reservation: "slot-expires",
      amount: 0,
      before: 0,
      after: 0,
    });
    expect(s.voices.requests[0]?.expiredReturn).toBe(true);
    expect(s.voices.notices[0]?.message).toBe("noticeExpired");
  });
  it("rechecks service and assignment when an open form is committed", () => {
    const s = seedAccess();
    expect(submit(s, w, draft, "a", now)).toBeNull();
    expect(canReview(s, ops, w.org)).toBe(true);
    s.groups[0]!.ids = [];
    expect(decide(s, ops, "a", "approve", "", now)).toBe("forbidden");
    s.lots
      .filter((x) => x.org === w.org && x.kind === "live_duration")
      .forEach((x) => {
        x.left = 0;
      });
    expect(workspace(s, w)?.manage).toBeFalsy();
    expect(decide(s, w, "a", "withdraw", "", now)).toBe("forbidden");
    expect(s.voices.requests[0]?.status).toBe("pending");
    expect(decide(s, admin, "a", "reject", "late", now)).toBeNull();
    expect(orgCredits(s, w.org)).toBe(1);
  });
  it("honors zero and a module-one grant with no fallback", () => {
    const s = seedAccess(),
      zero = { ...w, org: "C-005", email: "owner5@demo.local" };
    expect(submit(s, zero, draft, "a", now)).toBe("noCredit");
    expect(
      move(
        s,
        "platform",
        admin,
        {
          type: "quota",
          to: zero.org,
          action: "grant",
          kind: slot,
          amount: 1,
          expected: 0,
          until: "",
          reason: "test",
        },
        new Date(now).toISOString(),
        "grant",
      ),
    ).toBe("");
    expect(submit(s, zero, draft, "a", now)).toBeNull();
    expect(submit(s, zero, { ...draft, name: "other" }, "b", now)).toBe(
      "noCredit",
    );
    expect(s.ledger[0]).toMatchObject({
      before: 1,
      after: 0,
      voiceRequest: "a",
    });
  });
  it.each(["withdraw", "reject"] as const)(
    "refunds %s once and keeps snapshots on resubmit",
    (action) => {
      const s = seedAccess(),
        by = action === "reject" ? admin : w;
      expect(submit(s, w, draft, "a", now)).toBeNull();
      expect(submit(s, w, { ...draft, name: " MORNING " }, "x", now)).toBe(
        "duplicate",
      );
      expect(decide(s, by, "a", action, "note", now)).toBeNull();
      expect(decide(s, by, "a", action, "note", now)).toBe("stale");
      expect(orgCredits(s, w.org)).toBe(1);
      expect(
        submit(s, w, { ...draft, name: "New", retryId: "a" }, "b", now),
      ).toBeNull();
      expect(submit(s, w, { ...draft, retryId: "a" }, "c", now)).toBe("stale");
      expect(
        latestVoices(s.voices, w.org)
          .filter((r) => r.voice === "a")
          .map((r) => r.name),
      ).toEqual(["New"]);
      expect(s.voices.requests.find((r) => r.id === "a")?.name).toBe("Morning");
      expect(decide(s, w, "b", "withdraw", "", now)).toBeNull();
      expect(decide(s, w, "b", "closeRecord", "", now)).toBeNull();
      expect(duplicate(s, w.org, "New")).toBe(false);
    },
  );
  it("blocks module-one cancellation and rejects stale and self review", () => {
    const s = seedAccess();
    expect(submit(s, { ...w, source: ops }, draft, "a", now)).toBeNull();
    expect(
      applyAccess(s, ops, {
        type: "cancelRequest",
        ...w,
        source: ops,
        id: w.org,
        reservation: "slot-a",
      }).ok,
    ).toBe(false);
    expect(decide(s, ops, "a", "approve", "", now)).toBe("noSelf");
    expect(decide(s, ops, "a", "reject", "bad", now)).toBe("noSelf");
    expect(decide(s, admin, "a", "approve", "internal", now)).toBeNull();
    expect(decide(s, admin, "a", "approve", "", now)).toBe("stale");
    expect(decide(s, w, "a", "withdraw", "", now)).toBe("stale");
    expect(s.voices.requests[0]?.events[1]?.reason).toBeUndefined();
  });
  it("audits an explicit super administrator self-approval", () => {
    const s = seedAccess();
    expect(
      submit(
        s,
        { ...w, source: admin, email: "admin@demo.local" },
        draft,
        "a",
        now,
      ),
    ).toBeNull();
    expect(decide(s, admin, "a", "reject", "x", now)).toBe("noSelf");
    expect(decide(s, admin, "a", "approve", "", now)).toBeNull();
    expect(s.log[0]?.action).toBe("voice_privileged");
  });
  it("routes timeouts to operations, retries the same request and settles once", () => {
    const s = seedAccess();
    submit(s, w, { ...draft, fault: "timeout", lang: "id" }, "a", now);
    decide(s, admin, "a", "approve", "", now);
    const r = s.voices.requests[0]!;
    advance(s, now + 1800);
    expect(r.status).toBe("training");
    advance(s, now + 8000);
    expect(r.status).toBe("exception");
    expect(decide(s, admin, "a", "retry", "", now + 9000)).toBeNull();
    advance(s, now + 14000);
    advance(s, now + 18000);
    expect(r.status).toBe("ready");
    expect(r.retries).toBe(1);
    expect(Object.keys(r.previews)).toEqual(["id", "en"]);
    expect(s.voices.daily).toEqual({});
    expect(s.voices.notices).toHaveLength(1);
    expect(s.ledger.filter((x) => x.voiceRequest === "a")).toHaveLength(1);
    expect(submit(s, w, { ...draft, retryId: "a" }, "b", now)).toBe("stale");
    expect(decide(s, w, "a", "disable", "", now)).toBeNull();
    expect(decide(s, w, "a", "resume", "", now)).toBeNull();
    expect(decide(s, "platform-reviewer", "a", "block", "test", now)).toBe(
      "forbidden",
    );
    expect(decide(s, admin, "a", "block", "copyright", now)).toBeNull();
    expect(decide(s, w, "a", "resume", "", now)).toBe("stale");
    expect(decide(s, admin, "a", "unblock", "cleared", now)).toBeNull();
    expect(orgCredits(s, w.org)).toBe(0);
    expect(s.voices.notices).toHaveLength(3);
  });
  it.each(["fatal", "timeout"] as const)(
    "refunds a final %s failure once",
    (fault) => {
      const s = seedAccess();
      submit(s, w, { ...draft, fault }, "a", now);
      decide(s, admin, "a", "approve", "", now);
      advance(s, now + 6000);
      if (fault === "timeout") {
        expect(orgCredits(s, w.org)).toBe(0);
        expect(decide(s, admin, "a", "fail", " ", now)).toBe("reasonRequired");
        expect(decide(s, admin, "a", "fail", "new clip", now)).toBeNull();
      }
      advance(s, now + 20000);
      expect(decide(s, admin, "a", "fail", "duplicate", now)).toBe("stale");
      expect(orgCredits(s, w.org)).toBe(1);
      expect(s.voices.notices).toHaveLength(1);
      expect(submit(s, w, { ...draft, retryId: "a" }, "b", now)).toBeNull();
    },
  );
});
describe("scope and generation", () => {
  it("enforces member access, agency read-only and live assignments", () => {
    const s = seedAccess();
    expect(workspace(s, member)?.manage).toBe(false);
    expect(submit(s, member, draft, "x", now)).toBe("forbidden");
    expect(agencyPermissions).not.toContain("voices.review");
    expect(can(s, agency, "voices.review")).toBe(false);
    expect(adminRoutes(s, agency)).toContain("voice-review");
    expect(adminRoutes(s, agency)).not.toContain("publicVoices");
    expect(canReview(s, agency, w.org)).toBe(false);
    expect(reviewRows(s, agency, false).some((r) => r.org === "C-011")).toBe(
      false,
    );
    expect(reviewRows(s, ops, true)[0]?.status).toBe("exception");
    expect(reviewRows(s, ops, false).some((r) => r.org === "C-011")).toBe(
      false,
    );
    expect(
      reviewRows(s, "north-manager", false).some((r) => r.org === "C-011"),
    ).toBe(true);
    expect(decide(s, agency, "VT-1124-028", "approve", "", now)).toBe(
      "forbidden",
    );
    expect(generate(s, w, "VT-1123-017", "ja", now)).toBe("forbidden");
    expect(
      submit(
        s,
        { ...w, source: agency, email: "li@demo.local" },
        draft,
        "agency",
        now,
      ),
    ).toBeNull();
    expect(s.voices.requests[0]?.author.agency).toBe("极光代运营");
    s.groups[0]!.ids = [];
    expect(canReview(s, ops, w.org)).toBe(false);
  });
  it("walks the current queue once in order, wraps, and skips handled or invisible requests", () => {
    const s = seedAccess();
    const rows = reviewRows(s, admin, true);
    expect(rows).toHaveLength(3);
    expect(nextReview(rows, rows[0]!.id)).toBe(rows[1]);
    expect(nextReview(rows, rows[1]!.id)).toBe(rows[2]);
    expect(nextReview(rows, rows[2]!.id)).toBe(rows[0]);
    expect(nextReview([rows[0]!], rows[0]!.id)).toBeUndefined();
    expect(nextReview([], rows[0]!.id)).toBeUndefined();
    const subset = reviewRows(s, ops, true);
    expect(subset).not.toContain(rows[1]);
    expect(nextReview(subset, rows[1]!.id)).toBe(subset[0]);
  });
  it("projects exactly the active customers reached through overlapping groups and direct grants", () => {
    const s = seedAccess(),
      v = s.voices.public.find((x) => x.limited)!;
    v.groups = ["beauty", "sg"];
    v.customers = [w.org, "C-011"];
    const projected = () => audience(s, v).map((c) => c.id);
    const before = projected();
    expect(before.filter((x) => x === w.org)).toHaveLength(1);
    expect(before).toContain("C-011");
    for (const c of s.customers)
      expect(visible(s, v, c.id)).toBe(before.includes(c.id));
    s.customers.find((c) => c.id === w.org)!.disabled = true;
    s.customers.find((c) => c.id === "C-011")!.voided = true;
    expect(projected()).not.toContain(w.org);
    expect(projected()).not.toContain("C-011");
    for (const g of s.groups) g.ids = [];
    expect(projected()).toEqual([]);
  });
  it("keeps simulated operational messages internal, scoped and idempotent", () => {
    const s = seedAccess();
    submit(s, w, { ...draft, fault: "fatal" }, "msg", now);
    decide(s, admin, "msg", "approve", "", now);
    advance(s, now + 10000);
    advance(s, now + 15000);
    expect(operationsAlerts(s, agency)).toEqual([]);
    expect(operationsAlerts(s, ops).some(({ r }) => r.org === "C-011")).toBe(
      false,
    );
    expect(
      operationsAlerts(s, admin)
        .filter(({ r }) => r.id === "msg")
        .map(({ event }) => event.kind),
    ).toEqual(["failed", "pending"]);
    expect(s.voices.notices).toHaveLength(1);
  });
  it("keeps preference separate from group and direct visibility", () => {
    const s = seedAccess(),
      v = s.voices.public.find((v) => v.limited)!;
    expect(library(s, w)).toContain(v);
    expect(library(s, w).at(-1)?.languages).not.toContain("en");
    expect(favorite(s, member, v.id)).toBeNull();
    expect(s.voices.favorites[w.org]).toContain(v.id);
    s.groups[0]!.ids = [];
    expect(visible(s, v, w.org)).toBe(false);
    expect(favorite(s, w, v.id)).toBe("forbidden");
    v.customers = [w.org];
    expect(visible(s, v, w.org)).toBe(true);
  });
  it("shares 100 successful first generations and resets at organization midnight", () => {
    const s = seedAccess(),
      at = Date.parse("2026-11-24T15:59:59Z"),
      key = quotaKey(w.org, at, s.customers[0]!.zone),
      id = "VT-1124-031";
    s.voices.daily[key] = 99;
    generate(s, w, id, "id", at, true);
    expect(s.voices.daily[key]).toBe(99);
    expect(generate(s, member, id, "id", at)).toBeNull();
    expect(generate(s, w, id, "id", at)).toBeNull();
    expect(generate(s, w, id, "ms", at)).toBe("limit");
    expect(s.voices.daily[key]).toBe(100);
    expect(generate(s, w, id, "ms", at + 1000)).toBeNull();
    expect(quotaKey("org", at)).toBe("org/2026-11-24");
  });
  it("replays a favorite write without undoing another session's selection", () => {
    const s = seedAccess(),
      v = library(s, w)[0]!;
    for (const user of [w, member])
      expect(favorite(s, user, v.id, true)).toBeNull();
    expect(s.voices.favorites[w.org]!.filter((id) => id === v.id)).toHaveLength(
      1,
    );
    for (const user of [w, member])
      expect(favorite(s, user, v.id, false)).toBeNull();
    expect(s.voices.favorites[w.org]).not.toContain(v.id);
  });
  it("pauses one disabled language, catches up after sleep and keeps the last usable audio", () => {
    const s = seedAccess(),
      data = s.voices,
      v = data.public[0]!,
      option = data.languages.find((o) => o.code === "en")!;
    const previous = structuredClone(v.previews.en!);
    expect(testVoice(s, admin, v.id, "en", undefined, true)).toBeNull();
    expect(testVoice(s, admin, v.id, "en")).toBe("stale");
    const due = v.previews.en!.due!;
    expect(nextDeadline(data)).toBe(due);
    option.enabled = false;
    expect(nextDeadline(data)).toBe(Infinity);
    advance(s, due + 60000);
    expect(v.previews.en).toMatchObject({
      state: "generating",
      failures: 0,
      src: previous.src,
    });
    option.enabled = true;
    advance(s, due + 60000);
    expect(v.previews.en).toMatchObject({
      state: "stopped",
      failures: 5,
      script: previous.script,
      src: previous.src,
    });
    expect(nextDeadline(data)).toBe(Infinity);
    expect(v.status).toBe("ready");
    expect(s.voices.daily).toEqual({});
  });
  it("suspends automatic samples on a blocked voice until an administrator restores it", () => {
    const s = seedAccess();
    submit(s, w, draft, "pause", now);
    decide(s, admin, "pause", "approve", "", now);
    advance(s, now + 4500);
    const v = s.voices.requests[0]!;
    expect(v.previews.en?.state).toBe("generating");
    expect(decide(s, admin, "pause", "block", "rights", now + 4600)).toBeNull();
    advance(s, now + 12000);
    expect(nextDeadline(s.voices)).toBe(Infinity);
    expect(generate(s, w, v.id, "ja", now + 12000)).toBe("stale");
    expect(
      decide(s, admin, "pause", "unblock", "cleared", now + 13000),
    ).toBeNull();
    advance(s, now + 13000);
    expect(v.previews.en?.state).toBe("success");
    expect(s.voices.daily).toEqual({});
  });
  it("does not charge a cached preview after a failed replacement or at the cap", () => {
    const s = seedAccess(),
      id = "VT-1124-031";
    const at = Date.parse("2026-11-24T15:59:59Z");
    expect(quotaKey(w.org, at, "invalid-zone")).toBe(w.org + "/2026-11-24");
    const key = quotaKey(w.org, at, s.customers[0]!.zone);
    expect(generate(s, w, id, "id", at)).toBeNull();
    s.voices.daily[key] = 100;
    expect(testVoice(s, admin, id, "id", undefined, true)).toBeNull();
    advance(s, Date.now() + 30000);
    expect(generate(s, member, id, "id", at)).toBeNull();
    expect(s.voices.daily[key]).toBe(100);
    expect(generate(s, member, id, "ms", at)).toBe("limit");
  });
  it("stops only the failing language after five attempts until manually restarted", () => {
    const s = seedAccess(),
      v = s.voices.public[0]!;
    testVoice(s, admin, v.id, "ja", undefined, true);
    for (let i = 0; i < 9; i++) advance(s, now + 30000);
    expect(v.previews.ja).toMatchObject({ state: "stopped", failures: 5 });
    expect(v.previews.ja?.due).toBeUndefined();
    expect(v.previews.en?.state).toBe("success");
    expect(v.status).toBe("ready");
    expect(testVoice(s, admin, v.id, "ja")).toBeNull();
    advance(s, now + 40000);
    expect(v.previews.ja).toMatchObject({ state: "success", failures: 0 });
  });
});
describe("public voices and dictionaries", () => {
  const trainInput = {
    name: "Joy",
    gender: "female" as const,
    lang: "en",
    clip: sampleClip("en", "video.mp4"),
  };
  const stage2Patch = (
    v: ReturnType<typeof seedAccess>["voices"]["public"][number],
  ): PublicFields => ({
    name: v.name,
    note: "Internal promo note",
    accent: "en_us",
    gender: v.gender,
    lang: v.lang,
    languages: ["en", "id"],
    styles: ["energetic", "crisp"],
    groups: [],
    customers: [],
    limited: false,
    weight: 20,
    clip: v.clip,
    providerId: v.providerId,
  });

  it("trains public voices from clip in stage 1 and completes stage 2 publishing", () => {
    const s = seedAccess();
    expect(trainPublic(s, agency, trainInput, false, now)).toBe("forbidden");
    expect(
      trainPublic(s, admin, { ...trainInput, name: " \u200B " }, false, now),
    ).toBe("missingName");
    expect(
      trainPublic(s, admin, { ...trainInput, clip: undefined }, false, now),
    ).toBe("missingFile");
    expect(trainPublic(s, admin, trainInput, false, now)).toBeNull();
    const v = s.voices.public[0]!;
    expect(v).toMatchObject({
      name: "Joy",
      status: "queued",
      publish: "unpublished",
      accent: "",
      styles: [],
      languages: ["en"],
      note: "",
    });
    expect(s.log[0]?.action).toBe("voice_trainPublic");
    advance(s, now + 1500);
    expect(v.status).toBe("training");
    advance(s, now + 4500);
    expect(v.status).toBe("ready");
    expect(v.providerId).toBeTruthy();
    expect(publishable(v)).toBe(false);
    advance(s, now + 6000);
    expect(publishable(v)).toBe(true);
    expect(v.publish).toBe("unpublished");

    const old = structuredClone(v);
    for (const bad of [
      { languages: ["en", "en"] },
      { styles: ["energetic", "warm", "crisp", "calm"] },
      { accent: "unknown_accent" },
      { note: "N".repeat(201) },
      { limited: true, customers: [w.org, w.org] },
    ])
      expect(
        savePublic(s, admin, { ...stage2Patch(v), ...bad }, old, undefined, false, now + 7000),
      ).toBe("invalidFields");

    expect(
      savePublic(s, admin, stage2Patch(v), old, undefined, false, now + 7000),
    ).toBeNull();
    expect(
      savePublic(s, admin, stage2Patch(v), old, undefined, false, now + 7000),
    ).toBe("stale");
    expect(changePublic(s, admin, old, "remove")).toBe("stale");
    expect(v.accent).toBe("en_us");
    expect(v.previews.id?.state).toBe("generating");
    advance(s, now + 10000);
    expect(v.previews.id?.state).toBe("success");

    expect(changePublic(s, admin, v, "publish")).toBeNull();
    expect(changePublic(s, admin, v, "offline", "")).toBe("reasonRequired");
    expect(changePublic(s, admin, v, "offline", "campaign")).toBeNull();
    expect(changePublic(s, admin, v, "remove")).toBe("stale");

    // Unchecking a language preserves cached audio and diff-only fills newly added ones.
    expect(
      savePublic(
        s,
        admin,
        { ...stage2Patch(v), accent: "", languages: ["en", "ms"] },
        v,
      ),
    ).toBeNull();
    expect(v.accent).toBe("");
    expect(v.previews.id?.state).toBe("success");
    expect(v.previews.ms?.state).toBe("generating");
  });

  it("retries a failed public voice directly or by replacing its source clip", () => {
    const s = seedAccess();
    expect(trainPublic(s, admin, trainInput, true, now)).toBeNull();
    const v = s.voices.public[0]!;
    advance(s, now + 6000);
    expect(v.status).toBe("failed");
    expect(changePublic(s, admin, v, "publish")).toBe("notReady");
    expect(
      savePublic(
        s,
        admin,
        { ...stage2Patch(v), clip: sampleClip("en", "clean-take.wav") },
        v,
        undefined,
        false,
        now + 7000,
      ),
    ).toBeNull();
    expect(v.status).toBe("queued");
    advance(s, now + 15000);
    expect(v.status).toBe("ready");
    expect(publishable(v)).toBe(true);
  });

  it("allows publication with the last usable sample after a failed replacement, but never without audio", () => {
    const s = seedAccess(),
      v = s.voices.public.find(
        (x) => x.publish === "unpublished" && x.status === "ready",
      )!;
    const src = v.previews[v.lang]?.src;
    expect(testVoice(s, admin, v.id, v.lang, undefined, true)).toBeNull();
    advance(s, Date.now() + 10000);
    expect(v.previews[v.lang]).toMatchObject({ src, state: "stopped" });
    expect(publishable(v)).toBe(true);
    delete v.previews[v.lang]!.src;
    expect(publishable(v)).toBe(false);
    expect(changePublic(s, admin, v, "publish")).toBe("notReady");
  });

  it("resolves fallback playback to original language and supports preferred-language sorting", () => {
    const s = seedAccess();
    const sorted = library(s, w, "th");
    expect(sorted[0]?.languages).toContain("th");
    const englishOnly = s.voices.public.find(
      (v) => v.publish === "published" && !v.languages.includes("th"),
    )!;
    expect(sorted).toContain(englishOnly);
    expect(resolvePublicPlayback(englishOnly, "th")).toEqual({
      code: englishOnly.lang,
      fallback: true,
    });
    expect(resolvePublicPlayback(englishOnly, englishOnly.lang)).toEqual({
      code: englishOnly.lang,
      fallback: false,
    });
  });

  it("separates admin audit logs from customer web routines and lightweight custom text tests", () => {
    const s = seedAccess();
    const initialLogCount = s.log.length;
    expect(submit(s, w, draft, "audit-check", now)).toBeNull();
    expect(decide(s, w, "audit-check", "withdraw", "", now + 100)).toBeNull();
    expect(
      decide(s, w, "audit-check", "closeRecord", "", now + 200),
    ).toBeNull();
    const v = s.voices.public[0]!;
    expect(
      testVoice(s, admin, v.id, "en", {
        text: "Quick TTS check",
        speed: 1,
        volume: 100,
      }),
    ).toBeNull();
    expect(s.log).toHaveLength(initialLogCount);

    // Backend management actions ARE audited.
    expect(testVoice(s, admin, v.id, "en")).toBeNull();
    expect(s.log[0]?.action).toBe("voice_regenerate");
  });

  it("preserves a dictionary change when an older form saves after a toggle", () => {
    const s = seedAccess();
    const before = structuredClone(s.voices.languages[0]!);
    expect(
      configure(s, admin, "languages", { ...before, enabled: false }, before),
    ).toBeNull();
    expect(
      configure(s, admin, "languages", { ...before, weight: 95 }, before),
    ).toBe("stale");
    expect(s.voices.languages[0]).toMatchObject({
      enabled: false,
      weight: before.weight,
    });
    expect(submit(s, w, draft, "inactive", now)).toBe("invalidFields");
    expect(orgCredits(s, w.org)).toBe(1);
    expect(trainPublic(s, admin, trainInput, false, now)).toBe("invalidFields");
    expect(s.voices.public[0]?.previews.en?.src).toBeTruthy();
  });

  it("validates enabled languages without requiring P1.5 speed samples and supports accents dictionary", () => {
    const s = seedAccess(),
      o = s.voices.languages[0]!,
      v = s.voices.public[0]!,
      script = v.previews.en!.script;
    expect(configure(s, agency, "languages", o, o)).toBe("forbidden");
    expect(
      configure(s, admin, "languages", { ...o, script: "short" }, o),
    ).toBe("invalidSamples");
    // Empty samples allowed in P1 (P1.5 reserved)
    expect(
      configure(
        s,
        admin,
        "languages",
        { ...o, script: "A new product just arrived.", samples: [] },
        o,
      ),
    ).toBeNull();
    expect(v.previews.en!.script).toBe(script);
    testVoice(s, admin, v.id, "en");
    advance(s, Date.now() + 5000);
    expect(v.previews.en!.script).toBe("A new product just arrived.");
    expect(v.previews.en!.speed).toBeUndefined();
    expect(
      configure(s, admin, "accents", {
        code: "en_in",
        name: { en: "Indian English", zh: "印度英语", ja: "インド英語" },
        enabled: true,
        weight: 10,
        script: "",
        samples: [],
      }),
    ).toBeNull();
    expect(s.voices.accents.some((a) => a.code === "en_in")).toBe(true);
  });
});
