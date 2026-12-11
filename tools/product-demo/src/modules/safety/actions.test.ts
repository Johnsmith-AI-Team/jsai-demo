import { upgradeSafety } from "./migrate";
import { describe, expect, it } from "vitest";
import {
  seedAccess,
  agencyPermissions,
} from "../../shared/scenario/admin-access-model";
import { adminRoutes } from "../admin/navigation";
import {
  applySafety,
  canChangeBan,
  history,
  permitted,
  upsertAutoBan,
  visibleBans,
  type Command,
} from "./actions";
import { newWord, type Ban } from "./data";
import { banStatus, durations } from "./inbound";
import { inspectRules, pasteLine, ruleKey, orgError } from "./validation";
import { headers, importRows, readCsv, ruleCells, csv } from "./files";
const now = Date.parse("2026-12-10T10:00:00Z"),
  root = "platform-admin",
  operator = "platform-operator-a";
const setup = () => seedAccess(new Date(now).toISOString());
function run(s: ReturnType<typeof setup>, cmd: Command, id = root, time = now) {
  return applySafety(s, id, cmd, time, () => crypto.randomUUID());
}
it("upgrades old saved roles without widening agency permissions or replacing unrelated edits", () => {
  const data = setup(),
    defaults = setup();
  const manager = data.roles.find((r) => r.id === "admin")!;
  manager.permissions = manager.permissions.filter(
    (p) => p !== "customers.create" && !p.startsWith("safety."),
  );
  const custom = {
    ...manager,
    id: "custom",
    custom: true,
    permissions: ["safety.manage"] as unknown as typeof manager.permissions,
  };
  data.roles.push(custom);
  Reflect.deleteProperty(data, "safety");
  upgradeSafety(data, defaults);
  expect(data.safety.words.length).toBeGreaterThan(0);
  expect(custom.permissions).toEqual(["safety.view", "safety.rules_manage"]);
  expect(manager.permissions).not.toContain("customers.create");
  expect(manager.permissions).not.toContain("safety.global_ban");
  expect(manager.permissions).toContain("safety.ban_manage");
  expect(
    data.roles
      .filter((r) => r.org !== "platform")
      .every((r) => !r.permissions.some((k) => k.startsWith("safety."))),
  ).toBe(true);
});
describe("rules and imports", () => {
  it("uses five normalized dimensions, including disabled records and excluding deleted ones", () => {
    const s = setup();
    const w = {
      ...newWord(),
      text: " NEW　 WORD ",
      platforms: ["TikTok", "Shopee"],
      countries: ["SG", "ID"],
    };
    expect(ruleKey(w)).toBe(
      ruleKey({
        ...w,
        text: "new word",
        platforms: [" shopee", "tiktok", "TikTok"],
        countries: ["id", "sg"],
      }),
    );
    expect(run(s, { type: "saveRule", rule: w }).count).toBe(1);
    const original = s.safety.words[0]!;
    expect(
      run(s, {
        type: "batchRules",
        subject: "words",
        operation: "disable",
        ids: [original.id],
        reason: "review",
      }).count,
    ).toBe(1);
    expect(run(s, { type: "saveRule", rule: w }).error).toBe("duplicate");
    run(s, {
      type: "batchRules",
      subject: "words",
      operation: "delete",
      ids: [original.id],
      reason: "retired",
    });
    expect(run(s, { type: "saveRule", rule: w }).count).toBe(1);
    expect(s.log[1]?.reason).toBe("retired");
    expect(
      run(s, {
        type: "saveRule",
        rule: { ...w, text: "bad loop", replacement: "a bad loop" },
      }).error,
    ).toBe("badReplacement");
  });
  it("retains regex alternation and preflights CSV rows including empty/ALL and disabled languages", () => {
    const s = setup(),
      r = { ...newWord(), text: "demo phrase", note: 'x,"y"\nz' };
    expect(pasteLine("a|b", true)).toEqual(["a|b", ""]);
    expect(pasteLine("a|b")).toEqual(["a", "b"]);
    const h = headers("words"),
      cells = ruleCells(r);
    cells[h.indexOf("platforms")] = " ALL ";
    const table = [h, cells, cells, ruleCells({ ...r, language: "th" })];
    s.voices.languages.find((l) => l.code === "th")!.enabled = false;
    const rows = importRows(s, "words", readCsv(csv(table)));
    expect(rows[0]?.value.note).toBe(r.note);
    expect(inspectRules(s, rows).map((row) => row.issue)).toEqual([
      "",
      "duplicate",
      "badLanguage",
    ]);
    expect(
      run(s, {
        type: "importRules",
        subject: "words",
        rows,
        filename: "sample.csv",
        paste: false,
        confirmed: false,
      }),
    ).toMatchObject({ count: 1, skipped: 1, failed: 1 });
  });
  it("protects workspace vocabularies, quota and managed audit identity", () => {
    const s = setup(),
      w = { org: "C-001", source: operator, email: "ops.a@demo.local" };
    const row = {
      id: "",
      org: w.org,
      kind: "banned" as const,
      text: "first launch",
      detail: "our launch",
    };
    expect(
      run(s, { type: "orgWords", w, operation: "add", rows: [row] }, operator),
    ).toEqual({ count: 1, skipped: 0, failed: 0 });
    expect(s.log[0]).toMatchObject({
      actor: operator,
      target: "C-001",
      org: "platform",
      web: true,
      managed: true,
    });
    expect(
      run(
        s,
        {
          type: "orgWords",
          w,
          operation: "add",
          rows: [{ ...row, kind: "allowed", text: " FIRST LAUNCH " }],
        },
        operator,
      ).error,
    ).toBe("inBanned");
    expect(
      run(
        s,
        {
          type: "orgWords",
          w: { ...w, org: "C-011" },
          operation: "add",
          rows: [row],
        },
        operator,
      ).error,
    ).toBe("denied");
    expect(
      orgError(
        Array.from({ length: 500 }, (_, i) => ({
          ...row,
          id: String(i),
          text: "test" + i,
        })),
        row,
      ),
    ).toBe("quota");
  });
});
describe("permissions, viewer bans and audit", () => {
  it("enforces the four safety permissions on routes, exports and transactions", () => {
    const s = setup(),
      keys = [
        "safety.view",
        "safety.rules_manage",
        "safety.ban_manage",
        "safety.global_ban",
      ] as const;
    for (const [id, expected] of [
      [root, "1111"],
      ["platform-manager", "1110"],
      ["platform-reviewer", "1110"],
      [operator, "1010"],
      ["agency-manager", "0000"],
    ] as const)
      expect(keys.map((k) => Number(permitted(s, id, k))).join("")).toBe(
        expected,
      );
    expect(agencyPermissions.some((k) => k.startsWith("safety."))).toBe(false);
    expect(adminRoutes(s, "agency-manager")).not.toContain("words");
    expect(adminRoutes(s, operator)).toEqual(
      expect.arrayContaining(["words", "bans", "comments"]),
    );
    expect(run(s, { type: "saveRule", rule: newWord() }, operator).error).toBe(
      "denied",
    );
    expect(s.log[0]?.result).toBe("refused");
    // Export follows resource management permission: ban_manage exports bans, rules_manage exports rules
    expect(
      run(s, { type: "export", subject: "bans", ids: [] }, operator).error,
    ).toBeUndefined();
    expect(
      run(s, { type: "export", subject: "words", ids: [] }, operator).error,
    ).toBe("denied");
    expect(
      run(s, { type: "export", subject: "words", ids: [] }, "platform-reviewer")
        .error,
    ).toBeUndefined();
    s.people.find((p) => p.id === operator)!.role = "readonly";
    expect(
      run(s, { type: "export", subject: "bans", ids: [] }, operator).error,
    ).toBe("denied");
  });
  it("keeps customer self-edits out of platform admin audit logs, supports ISO GB/JP/CN countries, and merges concurrent auto-bans", () => {
    const s = setup();
    const memberEmail = s.customers.find((c) => c.id === "C-001")!.members[0]!
      .email;
    const beforeLogCount = s.log.length;
    const selfEdit = run(
      s,
      {
        type: "orgWords",
        w: { org: "C-001", source: "member", email: memberEmail },
        operation: "add",
        rows: [
          {
            id: "",
            org: "C-001",
            kind: "banned",
            text: "self edited phrase",
            detail: "safe phrase",
          },
        ],
      },
      memberEmail,
    );
    expect(selfEdit).toEqual({ count: 1, skipped: 0, failed: 0 });
    expect(s.log).toHaveLength(beforeLogCount);
    expect(s.safety.orgWords[0]?.updatedBy).toBe(memberEmail);

    // ISO GB, JP, CN countries are valid in platform word rules
    expect(
      run(s, {
        type: "saveRule",
        rule: {
          ...newWord(),
          text: "uk market term",
          countries: ["GB", "JP", "CN"],
        },
      }).count,
    ).toBe(1);

    // Concurrent auto-bans for the same viewer & scope merge in place keeping the later expiry
    const first: Ban = {
      id: "auto-1",
      viewer: "race-viewer",
      platform: "TikTok",
      nickname: "",
      scope: "organization",
      org: "C-001",
      room: "",
      duration: "1h",
      at: now,
      expires: now + 3600000,
      by: "system",
      reason: "Rule A",
      evidence: "spam 1",
      ruleId: "F-2",
      source: "automatic",
    };
    const second: Ban = {
      ...first,
      id: "auto-2",
      duration: "24h",
      expires: now + 86400000,
      evidence: "spam 2",
    };
    expect(upsertAutoBan(s.safety, first, now).merged).toBe(false);
    const merged = upsertAutoBan(s.safety, second, now);
    expect(merged.merged).toBe(true);
    expect(merged.ban.expires).toBe(now + 86400000);
    expect(merged.ban.duration).toBe("24h");
    expect(
      s.safety.bans.filter((b) => b.viewer === "race-viewer"),
    ).toHaveLength(1);
  });
  it("redacts out-of-scope history and restricts unassigned staff to read-only global bans", () => {
    const s = setup(),
      b = s.safety.bans[1]!;
    expect(visibleBans(s, operator).some((r) => r.org === "C-011")).toBe(false);
    const timeline = history(s, operator, b, now);
    expect(timeline).toHaveLength(3);
    expect(timeline.filter((r) => !r.record)).toHaveLength(1);
    expect(JSON.stringify(timeline)).not.toContain("C-011");
    expect(
      visibleBans(s, "platform-operator-unassigned").map((b) => b.scope),
    ).toEqual(["global"]);
    expect(canChangeBan(s, operator, s.safety.bans[0]!)).toBe(false);
  });
  it("validates room ownership/end, active customer, duration, duplicates and expiry from overwrite", () => {
    const s = setup(),
      b = {
        ...s.safety.bans[1]!,
        viewer: "NEW",
        ruleId: "",
        reason: "Manual review",
      };
    expect(durations("room")).toEqual(["session", "1h", "24h"]);
    for (const room of ["LIVE-C001-02", "LIVE-C005-01"])
      expect(
        run(s, { type: "ban", ban: { ...b, scope: "room", room } }, operator)
          .error,
      ).toBe("endedRoom");
    expect(run(s, { type: "ban", ban: { ...b, org: "C-009" } }).error).toBe(
      "disabledOrg",
    );
    expect(
      run(s, {
        type: "ban",
        ban: { ...b, scope: "room", duration: "7d", room: "LIVE-C001-01" },
      }).error,
    ).toBe("badDuration");
    expect(run(s, { type: "ban", ban: b }, operator).count).toBe(1);
    const original = s.safety.bans[0]!;
    expect(run(s, { type: "ban", ban: b }, operator).error).toBe("conflict");
    const later = now + 3600000;
    expect(
      run(
        s,
        {
          type: "ban",
          ban: b,
          overwrite: {
            id: original.id,
            at: original.at,
            revision: original.revision,
          },
        },
        operator,
        later,
      ).count,
    ).toBe(1);
    expect(s.safety.bans[0]?.expires).toBe(later + 86400000);
    expect(s.safety.bans.filter((r) => r.viewer === "NEW")).toHaveLength(1);
    expect(banStatus(s.safety, s.safety.bans[0]!, later + 86400000)).toBe(
      "expired",
    );
  });
  it("persists automatic bans independently of rules and releases only authorized selections", () => {
    const s = setup(),
      input = {
        platform: "Shopee",
        language: "en",
        org: "C-001",
        room: "",
        viewer: "new_buyer",
        text: "加Ｖ信",
      };
    expect(run(s, { type: "receive", input }, operator).count).toBe(1);
    expect(run(s, { type: "receive", input }, operator).count).toBe(0);
    expect(s.log[0]).toMatchObject({ actor: "system", reason: "F-2" });
    const b = s.safety.bans[0] as Ban;
    run(s, {
      type: "batchRules",
      subject: "comments",
      operation: "disable",
      ids: ["F-2"],
      reason: "Review",
    });
    expect(banStatus(s.safety, b, now)).toBe("active");
    expect(
      run(s, { type: "release", ids: [b.id], reason: " " }, operator).error,
    ).toBe("releaseReason");
    expect(
      run(
        s,
        {
          type: "release",
          ids: [b.id, "B-1", "B-4"],
          reason: "Confirmed false positive",
        },
        operator,
      ),
    ).toEqual({ count: 1, skipped: 2 });
    expect(banStatus(s.safety, b, now)).toBe("released");
  });
});

describe("transactions from concurrent review sessions", () => {
  it("preserves a newer workspace edit across stale edit and delete attempts", () => {
    const s = setup(),
      w = { org: "C-001", source: operator, email: "ops.a@demo.local" };
    const original = { ...s.safety.orgWords.find((r) => r.org === w.org)! };
    for (const detail of ["revised", "outdated"]) {
      const r = run(
        s,
        {
          type: "orgWords",
          operation: "edit",
          w,
          original,
          rows: [{ ...original, detail }],
        },
        operator,
      );
      expect(detail === "revised" ? r.count : r.error).toBe(
        detail === "revised" ? 1 : "stale",
      );
    }
    expect(
      run(
        s,
        {
          type: "orgWords",
          operation: "delete",
          w,
          original,
          rows: [original],
        },
        operator,
      ).error,
    ).toBe("stale");
    expect(s.safety.orgWords.find((r) => r.id === original.id)?.detail).toBe(
      "revised",
    );
  });
  it("checks each batch version separately even after two writes in one millisecond", () => {
    const s = setup(),
      [a, b] = s.safety.words;
    const versions = { [a!.id]: a!.updated, [b!.id]: b!.updated };
    expect(
      run(s, { type: "saveRule", rule: { ...a!, note: "updated" } }).count,
    ).toBe(1);
    expect(
      run(s, {
        type: "batchRules",
        subject: "words",
        operation: "delete",
        ids: [a!.id, b!.id],
        versions,
        reason: "retire",
      }),
    ).toEqual({ count: 1, skipped: 1 });
    expect(a!.deleted).toBe(false);
    expect(b!.deleted).toBe(true);
  });
  it("keeps released or expired viewers from being re-banned by an old edit", () => {
    const s = setup(),
      original = { ...s.safety.bans[1]! };
    const update: Command = {
      type: "ban",
      ban: original,
      editing: original,
      overwrite: original,
    };
    expect(run(s, update, operator, original.expires!).error).toBe("stale");
    expect(
      run(
        s,
        { type: "release", ids: [original.id], reason: "reviewed" },
        operator,
      ).count,
    ).toBe(1);
    expect(run(s, { ...update, overwrite: undefined }, operator).error).toBe(
      "stale",
    );
    expect(
      s.safety.bans.find((b) => b.id === original.id)?.release,
    ).toBeDefined();
  });
  it("normalizes viewer keys and validates the room and enabled language before recording a hit", () => {
    const s = setup(),
      input = {
        viewer: "  buyer  ",
        platform: "Shopee",
        room: "",
        org: "C-001",
        language: "en",
        text: "加Ｖ信",
      };
    expect(
      run(
        s,
        { type: "receive", input: { ...input, room: "LIVE-C005-01" } },
        operator,
      ).error,
    ).toBe("endedRoom");
    expect(run(s, { type: "receive", input }, operator).count).toBe(1);
    expect(s.safety.bans[0]?.viewer).toBe("buyer");
    expect(
      run(
        s,
        { type: "receive", input: { ...input, viewer: "buyer" } },
        operator,
      ).count,
    ).toBe(0);
    s.voices.languages.find((l) => l.code === "en")!.enabled = false;
    expect(run(s, { type: "receive", input }, operator).error).toBe(
      "badLanguage",
    );
  });
});

it("requires fresh consent for an overwrite or release after a same-millisecond adjustment", () => {
  const s = setup();
  const b = { ...s.safety.bans[1]!, id: "", viewer: "same-instant" };
  run(s, { type: "ban", ban: b }, operator);
  const original = { ...s.safety.bans[0]! };
  const update: Command = {
    type: "ban",
    ban: { ...original, duration: "7d" },
    editing: original,
    overwrite: original,
  };
  expect(run(s, update, operator).count).toBe(1);
  expect(s.safety.bans[0]!.at).toBe(original.at);
  expect(run(s, update, operator).error).toBe("stale");
  expect(
    run(
      s,
      {
        type: "release",
        ids: [original.id],
        reason: "review complete",
        versions: { [original.id]: original.revision! },
      },
      operator,
    ).error,
  ).toBe("stale");
  expect(s.safety.bans.filter((r) => r.viewer === b.viewer)).toHaveLength(1);
});

it("allows the last workspace slot, distinguishes duplicates at quota, and rejects oversized paste atomically", () => {
  const s = setup();
  const w = { org: "C-001", source: operator, email: "ops.a@demo.local" };
  const row = (i: number) => ({
    id: "",
    org: w.org,
    kind: "banned" as const,
    text: "catalogue " + i,
    detail: "",
  });
  s.safety.orgWords = Array.from({ length: 499 }, (_, i) => ({
    ...row(i),
    id: String(i),
  }));
  const paste = (rows: ReturnType<typeof row>[]) =>
    run(s, { type: "orgWords", w, operation: "paste", rows }, operator);
  expect(paste([row(499), row(500), row(0)])).toEqual({
    count: 1,
    skipped: 1,
    failed: 1,
  });
  const auditCount = s.log.length;
  expect(paste(Array.from({ length: 501 }, (_, i) => row(i)))).toEqual({
    error: "rowLimit",
  });
  expect(s.safety.orgWords).toHaveLength(500);
  expect(s.log).toHaveLength(auditCount);
});
