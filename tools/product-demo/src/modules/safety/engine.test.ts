import { promptGuardTerms, resolveLiveReply } from "./live-reply";
import { describe, expect, it } from "vitest";
import { newComment, newWord, seedSafety } from "./data";
import {
  detect,
  matcher,
  normalize,
  regexError,
  replacementConflicts,
  termError,
} from "./engine";
import { decide } from "./inbound";
const now = Date.parse("2026-12-10T12:00:00Z");
const ctx = { platform: "TikTok", country: "ID", language: "id", org: "C-001" };
describe("outbound matching", () => {
  it("maps symbols, spacing and NFC compositions back to original UTF-16 spans", () => {
    const raw =
      "𠮷🤍 Best\t  Ever! ＃１ １００％ natural glass class ass 1100% #12.";
    const match = matcher(raw);
    for (const [key, expected] of [
      ["best ever", "Best\t  Ever"],
      ["100%", "１００％"],
      ["#1", "＃１"],
      ["ass", "ass"],
    ]) {
      const spans = match(key!, "whole_word");
      expect(spans.map((s) => raw.slice(s.start, s.end))).toEqual([expected]);
    }
    expect(match("bestever", "contains")).toEqual([]);
    expect(matcher("Best\nEver")("best ever", "whole_word")).toEqual([]);
    const vi = "trị dứt điểm".normalize("NFD");
    const text = "🤍 " + vi + " tri dut diem";
    const spans = matcher(text)("trị dứt điểm", "whole_word");
    expect(spans.map((s) => text.slice(s.start, s.end))).toEqual([vi]);
    expect(normalize("Ｖị")).toBe("vị");
  });
  it("preserves regex whitespace, case insensitive width-mapped original spans", () => {
    expect(matcher("加Ｖ信")("加.{0,4}(微|v|vx)", "regex")).toEqual([
      { start: 0, end: 2 },
    ]);
    expect(matcher("a \t b")(String.raw`a \t b`, "regex")).toHaveLength(1);
  });
  it.each([".*", "a*", "^$", "(|test)"])("rejects empty regex %s", (p) =>
    expect(regexError(p)).toBe("emptyRegex"),
  );
  it.each(["(a+)+", String.raw`(ab)\1`])("rejects risky regex %s", (p) =>
    expect(regexError(p)).toBe("unsafeRegex"),
  );
  it("rejects incomplete and oversized patterns", () => {
    expect(regexError("[abc")).toBe("invalidRegex");
    expect(regexError("x".repeat(201))).toBe("lengthRegex");
  });
  it("scopes exact and covering allowances and never exempts organization rules", () => {
    const s = seedSafety(now);
    s.orgWords.push({
      org: "C-001",
      kind: "banned",
      id: "extra",
      text: "第一",
      detail: "一款",
    });
    const r = detect(
      s,
      ctx,
      "第一代 Best   Ever! CompetitorXx CompetitorX 去年的双十一",
    );
    expect(r.exemptCount).toBe(2);
    expect(r.highlights.map((h) => h.matched_text)).toEqual([
      "第一",
      "CompetitorX",
      "去年的双十一",
    ]);
    expect(r.highlights[0]?.can_add_whitelist).toBe(false);
    expect(
      detect(s, { ...ctx, org: "C-002" }, "第一代 best ever").exemptCount,
    ).toBe(0);
  });
  it("prefers the most specific dimensions and keeps regex provenance through mergers", () => {
    const s = seedSafety(now);
    const result = () => detect(s, ctx, "WhatsApp").highlights[0]!;
    expect(result().suggested_replacement).toBe("Chat di TikTok");
    s.words.push({ ...newWord(), id: "RE", text: "Whats.pp", mode: "regex" });
    expect(result().has_regex_hit).toBe(true);
    s.orgWords.push({
      id: "B",
      org: "C-001",
      kind: "banned",
      text: "WhatsApp",
      detail: "our store",
    });
    expect(result()).toMatchObject({
      hit_count: 4,
      suggested_replacement: "our store",
      primary_source_type: "org_banned",
    });
    expect(detect(s, ctx, "WhatsApp").preview).toBe("WhatsApp");
  });
  it("uses a replacement then the most recent update to break ties", () => {
    const s = seedSafety(now);
    s.words = [0, 1, 2].map((i) => ({
      ...newWord(),
      id: String(i),
      text: "phrase",
      updated: i,
      replacement: ["old", "new", ""][i]!,
    }));
    expect(detect(s, ctx, "phrase").preview).toBe("new");
    expect(
      replacementConflicts(
        { ...newWord(), text: "other", replacement: "phrase" },
        s.words,
      ),
    ).toHaveLength(3);
  });
  it("uses contains behavior for non-Latin workspace terms and honors dimensions", () => {
    const s = seedSafety(now);
    s.orgWords.push({
      id: "th",
      org: ctx.org,
      kind: "banned",
      text: "ที่สุด",
      detail: "",
    });
    expect(detect(s, ctx, "ดีที่สุด").highlights).toHaveLength(1);
    expect(detect(s, ctx, "guaranteed cure").highlights).toHaveLength(0);
  });
});
it("rechecks replacements, enforces the 1000ms rewrite ceiling, supports fallback pool rotation, and fails closed without a snapshot", () => {
  const s = seedSafety(now);
  expect(resolveLiveReply(s, ctx, "100% natural")).toEqual({
    decision: "replyReplaced",
    text: "up to natural",
  });
  expect(
    resolveLiveReply(s, ctx, "加Ｖ信", { text: "Welcome", elapsedMs: 1000 })
      .decision,
  ).toBe("replyRewritten");
  expect(
    resolveLiveReply(s, ctx, "加Ｖ信", { text: "Welcome", elapsedMs: 1001 })
      .decision,
  ).toBe("replyDropped");
  expect(
    resolveLiveReply(s, ctx, "加Ｖ信", { text: "WhatsApp", elapsedMs: 1 })
      .decision,
  ).toBe("replyDropped");
  expect(resolveLiveReply(null, ctx, "Welcome").decision).toBe("replyDropped");
  const fb0 = resolveLiveReply(
    s,
    ctx,
    "加Ｖ信",
    { text: "Welcome", elapsedMs: 1001 },
    { fallbackMode: "pool", fallbackIndex: 0 },
  );
  const fb1 = resolveLiveReply(
    s,
    ctx,
    "加Ｖ信",
    { text: "Welcome", elapsedMs: 1001 },
    { fallbackMode: "pool", fallbackIndex: 1 },
  );
  expect(fb0.decision).toBe("replyFallback");
  expect(fb1.decision).toBe("replyFallback");
  expect(fb0.text).toBeTruthy();
  expect(fb1.text).not.toBe(fb0.text);
  const guard = promptGuardTerms(s, ctx, 10);
  expect(guard).toContain("CompetitorX");
  expect(guard).toContain("WhatsApp");
  expect(guard).not.toContain("best ever");
});
it("strips zero-width and soft-hyphen characters while mapping exact original UTF-16 spans", () => {
  const s = seedSafety(now);
  const obfuscated = "Ask W\u200Bh\u200Ba\u200Bt\u200Bs\u200BA\u200Bp\u200Bp or 加\u200BＶ\uFEFF信 now";
  const res = detect(s, ctx, obfuscated);
  expect(res.highlights.map((h) => h.matched_text)).toEqual([
    "W\u200Bh\u200Ba\u200Bt\u200Bs\u200BA\u200Bp\u200Bp",
    "加\u200BＶ",
  ]);
  expect(res.preview).toContain("Chat di TikTok");
  expect(
    decide(
      s,
      {
        platform: "Shopee",
        language: "en",
        org: "C-001",
        room: "LIVE-C001-01",
        viewer: "new",
        text: "W\u200Bh\u200Ba\u200Bt\u200Bs\u200B\u00ADapp",
      },
      now,
    ).action,
  ).toBe("filterOnly");
  expect(termError("\u200B\uFEFF")).toBe("invalidTerm");
});
describe("inbound decisions", () => {
  const input = {
    ...ctx,
    platform: "Shopee",
    language: "en",
    room: "LIVE-C001-01",
    viewer: "new",
    text: "",
  };
  it("checks platform+viewer and active scope before comment rules", () => {
    const s = seedSafety(now);
    expect(
      decide(s, { ...input, viewer: "SP-772019", text: "fake refund" }, now),
    ).toMatchObject({ action: "banHit", matches: [] });
    expect(
      decide(s, { ...input, viewer: "SP-772019", org: "C-011" }, now).action,
    ).toBe("pass");
    expect(
      decide(s, { ...input, viewer: "TT-88392014", platform: "TikTok" }, now)
        .action,
    ).toBe("banHit");
  });
  it("folds full width, honors exactness and arbitrates strictly without manual priority", () => {
    const s = seedSafety(now),
      run = (text: string) => decide(s, { ...input, text }, now);
    expect(run("ＷｈａｔｓＡｐｐ").action).toBe("filterOnly");
    expect(run("加Ｖ信").winner?.id).toBe("F-2");
    expect(run("  ＳＣＡＭ  ").winner?.id).toBe("F-3");
    expect(run("not scam").action).toBe("pass");
    // Auto-ban ("Fake refund", F-5) overrides filter-only ("Refund", F-4).
    expect(run("fake refund").matches.map((x) => x.rule.id)).toEqual([
      "F-5",
      "F-4",
    ]);
    // Stricter ban scope/duration (organization 24h, F-2) overrides room session ban (F-5).
    expect(run("fake refund 加Ｖ信").winner?.id).toBe("F-2");
    // Among identical filter-only rules, more specific platform/language wins, then newer update.
    s.comments.push({
      ...newComment(),
      id: "specific-refund",
      name: "Shopee Refund",
      text: "refund",
      platforms: ["Shopee"],
      language: "en",
      updated: now - 1000,
    });
    expect(run("refund").winner?.id).toBe("specific-refund");
    s.comments.push({
      ...s.comments.at(-1)!,
      id: "newer-specific",
      updated: now + 1,
    });
    expect(run("refund").winner?.id).toBe("newer-specific");
    // Even a newer filter-only rule can never suppress an auto-ban rule.
    expect(run("fake refund").winner?.id).toBe("F-5");
  });
});

describe("overlap, normalization and regex boundaries", () => {
  it("keeps partial and chained overlaps intact and replaces adjacent full spans", () => {
    const s = seedSafety(now);
    s.orgWords = [];
    s.words = ["甲乙", "乙丙", "丙丁", "优惠"].map((text, i) => ({
      ...newWord(),
      id: String(i),
      text,
      mode: "contains",
      replacement: "折扣",
    }));
    const r = detect(s, ctx, "甲乙丙丁优惠");
    expect(r.highlights.map((h) => h.matched_text)).toEqual([
      "甲乙丙丁",
      "优惠",
    ]);
    expect(r.preview).toBe("甲乙丙丁折扣");
    expect(resolveLiveReply(s, ctx, "甲乙丙丁优惠").decision).toBe(
      "replyDropped",
    );
    s.words.push({
      ...newWord(),
      id: "complete",
      text: "甲乙丙丁",
      replacement: "推荐",
    });
    expect(resolveLiveReply(s, ctx, "甲乙丙丁优惠").text).toBe("推荐折扣");
    s.words[1]!.replacement = "";
    expect(
      resolveLiveReply(s, ctx, "甲乙丙丁优惠", { text: "新品", elapsedMs: 1 })
        .decision,
    ).toBe("replyRewritten");
    expect(matcher("哈哈哈")("哈哈", "contains")).toEqual([
      { start: 0, end: 2 },
      { start: 1, end: 3 },
    ]);
  });
  it("preserves combining marks and whole-word boundaries after width and case expansion", () => {
    const text = "xİx xİ  Ａ\u0301t";
    expect(
      matcher(text)("xİ", "whole_word").map((s) => text.slice(s.start, s.end)),
    ).toEqual(["xİ"]);
    expect(matcher("İ")("i", "contains")).toEqual([]);
    expect(
      matcher(text)("át", "whole_word").map((s) => text.slice(s.start, s.end)),
    ).toEqual(["Ａ\u0301t"]);
    expect(matcher("🤍你好")("你好", "regex")).toEqual([{ start: 2, end: 4 }]);
  });
  it("distinguishes literal punctuation from operators and rejects zero-width boundaries", () => {
    expect(regexError(String.raw`([+])+`)).toBe("");
    expect(regexError(String.raw`(\+)+`)).toBe("");
    expect(regexError(String.raw`((ab+)c)+`)).toBe("unsafeRegex");
    expect(regexError(String.raw`\b`)).toBe("emptyRegex");
  });
});

it("checks the trimmed source length and treats a Latin case expansion as a single letter", () => {
  expect(termError("İ")).toBe("invalidTerm");
  expect(termError("a" + " ".repeat(100) + "b")).toBe("invalidTerm");
  expect(termError("第一")).toBe("");
});
