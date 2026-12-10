import { describe, expect, it } from "vitest";
import {
  adminIdentities,
  applyAccess,
  can,
  canOperate,
  changePermission,
  defaultAdminIdentity,
  previewBatch,
  roleChoices,
  recordRejection,
  scopeIds,
  scopedLog,
  seedAccess,
  visibleCustomers,
  workspaceChoices,
  type AccessData,
  type Command,
} from "./admin-access-model";
import {
  balance,
  movementVersion,
  settleExpiries,
  dateFrom,
  expiry,
  kinds,
  lots,
  service,
  serviceStates,
  startBlock,
  today,
  type Movement,
} from "./entitlements";
const admin = "platform-admin",
  ops = "platform-operator-a",
  agency = "agency-aurora",
  manager = "agency-manager",
  li = "agency-li";
function apply(s: AccessData, cmd: Command, actor = admin) {
  const r = applyAccess(s, actor, cmd);
  if (!r.ok) throw Error(r.error);
  return r.data;
}
const later = (days: number) =>
  dateFrom(new Date().toISOString(), days).slice(0, 10);
const quota: Movement = {
  type: "quota",
  to: "C-006",
  kind: "live_duration",
  amount: 90,
  until: later(22),
  action: "grant",
  expected: 0,
  reason: "contract",
};
describe("Customer lifecycle", () => {
  it("revokes a fixed owner link before issuing its replacement", () => {
    let data = seedAccess();
    const org = data.customers.find((c) => c.id === "C-007")!;
    const invite = org.invite!;
    const reissue = { type: "resendOwner", id: org.id, email: invite.email } as const;
    expect(applyAccess(data, admin, reissue).ok).toBe(false);
    const revoke = { type: "revokeOwnerInvite", id: org.id, expected: org } as const;
    expect(applyAccess(data, ops, revoke).ok).toBe(false);
    data = apply(data, revoke);
    expect(applyAccess(data, "guest", { type: "accept", ...invite }).ok).toBe(false);
    data = apply(data, reissue);
    const replacement = data.customers.find((c) => c.id === org.id)!.invite!;
    expect(replacement.email).toBe(invite.email);
    expect(replacement.token).not.toBe(invite.token);
    expect(applyAccess(data, admin, revoke)).toMatchObject({ ok: false, error: "stale" });
    expect(applyAccess(data, "guest", { type: "accept", ...replacement }).ok).toBe(true);
  });
  it("shows six states without treating an exhausted add-on as expired", () => {
    const s = seedAccess();
    expect(new Set(s.customers.map((c) => service(s, c)))).toEqual(
      new Set(serviceStates),
    );
    expect(service(s, s.customers[0]!)).toBe("activeService");
    expect(service(s, s.customers[1]!)).toBe("soonService");
    expect(service(s, s.customers[2]!)).toBe("ended");
    expect(service(s, s.customers[3]!)).toBe("ended");
  });
  it("requires both core resources and re-evaluates restoration and expiry", () => {
    let s = apply(seedAccess(), quota);
    const c = s.customers[5]!;
    expect(service(s, c)).toBe("unopened");
    s = apply(s, { ...quota, kind: "live_concurrency", amount: 2, until: "" });
    expect(service(s, s.customers[5]!)).toBe("activeService");
    expect(service(s, s.customers[5]!, later(15))).toBe("soonService");
    expect(service(s, s.customers[5]!, later(23))).toBe("ended");
    s = apply(s, { type: "disable", id: c.id, reason: "pause" });
    expect(service(s, s.customers[5]!)).toBe("disabled");
    s = apply(s, { type: "restore", id: c.id, reason: "resume" });
    expect(service(s, s.customers[5]!)).toBe("activeService");
    expect(balance(s, "platform", "live_duration")).toBe(0);
  });
  it("prepares but never starts before activation, invalidating superseded invites", () => {
    let s = seedAccess();
    const id = "C-007",
      original = s.customers[6]!.invite!,
      email = "admin@demo.local";
    s = apply(s, { type: "disable", id, reason: "pause" });
    s = apply(s, { type: "restore", id, reason: "ok" });
    expect(service(s, s.customers[6]!)).toBe("pending");
    s = apply(s, {
      type: "prepare",
      id,
      source: admin,
      email,
      name: "product",
    });
    expect(
      applyAccess(s, admin, { type: "start", id, source: admin, email }),
    ).toMatchObject({ ok: false, error: "pendingBlock" });
    s = apply(s, { type: "replaceOwner", id, email: "boss@example.org" });
    expect(applyAccess(s, "guest", { type: "accept", ...original }).ok).toBe(
      false,
    );
    const invite = s.customers[6]!.invite!;
    expect(
      applyAccess(s, "guest", { type: "accept", token: invite.token, email })
        .ok,
    ).toBe(false);
    s = apply(s, { type: "accept", ...invite }, "guest");
    expect(service(s, s.customers[6]!)).toBe("unopened");
    expect(applyAccess(s, admin, { type: "void", id, reason: "no" }).ok).toBe(
      false,
    );
    expect(JSON.stringify(s.log)).not.toContain(invite.token);
  });
  it("voids unused grants and drops the pending link", () => {
    let s = apply(seedAccess(), { ...quota, to: "C-007" });
    s = apply(s, { type: "void", id: "C-007", reason: "wrong" });
    expect(s.customers[6]!.invite).toBeUndefined();
    expect(balance(s, "C-007", "live_duration")).toBe(0);
    expect(scopeIds(s, admin)).not.toContain("C-007");
  });
  it("changes owner immediately for members and after acceptance for others", () => {
    const s = seedAccess(),
      c = s.customers[0]!,
      cmd = {
        type: "handover" as const,
        id: c.id,
        email: c.members[1]!.email,
        reason: "lost",
        ticket: "SR-1",
        existing: true,
      };
    const a = apply(s, cmd);
    expect(a.customers[0]!.members.map((m) => m.owner)).toEqual([false, true]);
    const b = apply(s, { ...cmd, email: "new@demo.local", existing: false });
    expect(b.customers[0]!.members[0]!.owner).toBe(true);
    const d = apply(b, { type: "accept", ...b.customers[0]!.invite! }, "other");
    expect(d.customers[0]!.members.map((m) => m.owner)).toEqual([
      false,
      false,
      true,
    ]);
  });
});
describe("Assignments and identity boundaries", () => {
  it("uses the union of explicit customers and groups, independent of membership", () => {
    let s = seedAccess();
    const g = s.groups[0]!;
    expect(scopeIds(s, ops)).not.toContain("C-011");
    expect(canOperate(s, admin, "C-011")).toBe(false);
    s = apply(s, {
      type: "group",
      expected: g,
      group: { ...g, ids: [...g.ids, "C-011"] },
    });
    expect(scopeIds(s, ops)).toContain("C-011");
    s = apply(s, {
      type: "deleteGroup",
      group: s.groups[0]!,
      expected: s.groups[0]!,
    });
    expect(scopeIds(s, ops)).toEqual(["C-003"]);
    expect(
      workspaceChoices(s, "ops.a@demo.local")
        .filter((x) => x.customer.id === "C-001")
        .map((x) => x.source),
    ).toEqual(["member"]);
    expect(scopedLog(s, ops)).toHaveLength(0);
  });
  it("protects the last admin and clears assignments on restart", () => {
    let s = seedAccess();
    for (const id of [admin, manager])
      expect(applyAccess(s, admin, { type: "stop", id })).toMatchObject({
        ok: false,
        error: "lastAdmin",
      });
    s = apply(s, { type: "stop", id: "platform-manager" });
    s = apply(s, { type: "restart", id: "platform-manager" });
    expect(scopeIds(s, "platform-manager")).toEqual([]);
    expect(can(s, "platform-manager", "staff")).toBe(false);
    expect(s.people[1]?.role).toBe("operator");
  });
  it("previews exact pairs, preserves successes and limits retries to failures", () => {
    const s = seedAccess(),
      pairs = [ops, "platform-operator-b"].flatMap((staff) =>
        ["C-004", "C-006", "C-009"].map((target) => ({
          staff,
          target,
          group: false,
        })),
      );
    const rows = previewBatch(s, admin, pairs, true);
    const after = apply(s, { type: "batch", rows, add: true });
    expect(after.log.filter((e) => e.result === "failure")).toHaveLength(2);
    expect(scopeIds(after, ops)).toContain("C-006");
    expect(scopeIds(after, ops)).not.toContain("C-009");
    expect(
      applyAccess(after, admin, { type: "batch", rows, add: true }),
    ).toMatchObject({ ok: false, error: "stale" });
    const restored = apply(after, {
      type: "restore",
      id: "C-009",
      reason: "ok",
    });
    const retry = previewBatch(
      restored,
      admin,
      rows.filter((x) => x.state === "disabledBlock"),
      true,
    );
    expect(retry).toHaveLength(2);
    expect(retry.every((x) => x.state === "changed")).toBe(true);
  });
  it("links view permissions and rejects escalation, stale edits and in-use role deletion", () => {
    const s = seedAccess(),
      r = s.roles.find((x) => x.id === "operator")!;
    const perms = changePermission([], "customers.edit", true);
    expect(perms).toContain("customers.view");
    expect(changePermission(perms, "customers.view", false)).toEqual([]);
    const changed = apply(s, {
      type: "role",
      expected: r,
      role: { ...r, permissions: perms },
    });
    expect(canOperate(changed, ops, "C-001")).toBe(false);
    expect(
      applyAccess(changed, admin, { type: "role", expected: r, role: r }),
    ).toMatchObject({ ok: false, error: "stale" });
    expect(
      applyAccess(s, admin, {
        type: "role",
        expected: r,
        role: { ...r, permissions: ["customers.edit"] },
      }).ok,
    ).toBe(false);
    expect(
      applyAccess(s, "platform-manager", {
        type: "role",
        expected: r,
        role: { ...r, permissions: ["staff.view", "staff.global_disable"] },
      }).ok,
    ).toBe(false);
    expect(
      applyAccess(s, admin, { type: "deleteRole", role: r, expected: r }).ok,
    ).toBe(false);
  });
  it("retains a customer's own access on suspension, blocks it on global disable", () => {
    const s = seedAccess();
    expect(
      workspaceChoices(apply(s, { type: "stop", id: ops }), "ops.a@demo.local"),
    ).toHaveLength(1);
    expect(
      workspaceChoices(
        apply(s, { type: "globalDisable", id: ops }),
        "ops.a@demo.local",
      ),
    ).toHaveLength(0);
  });
  it("enforces single-agency exclusivity and does not leak or auto-restore withdrawn assignments", () => {
    let s = seedAccess();
    const a = s.agencies[0]!,
      other = s.agencies[1]!;
    expect(
      applyAccess(s, admin, {
        type: "agency",
        expected: other,
        agency: { ...other, ids: [...other.ids, "C-001"] },
      }),
    ).toMatchObject({ ok: false, error: "boundCustomer" });
    s = apply(s, {
      type: "agency",
      expected: a,
      agency: { ...a, ids: a.ids.slice(1) },
    });
    const nextOther = s.agencies[1]!;
    s = apply(s, {
      type: "agency",
      expected: nextOther,
      agency: { ...nextOther, ids: [...nextOther.ids, "C-001"] },
    });
    expect(scopeIds(s, li)).toEqual(["C-002"]);
    expect(scopeIds(s, "north-manager")).toContain("C-001");
    s = apply(s, {
      type: "agency",
      expected: s.agencies[1],
      agency: { ...s.agencies[1]!, ids: nextOther.ids },
    });
    s = apply(s, {
      type: "agency",
      expected: s.agencies[0],
      agency: { ...s.agencies[0]!, ids: a.ids },
    });
    expect(scopeIds(s, li)).not.toContain("C-001");
    s = apply(s, {
      type: "agency",
      expected: s.agencies[0],
      agency: { ...s.agencies[0]!, consoleAccess: false },
    });
    expect(visibleCustomers(s, li)).toEqual([]);
    s = apply(s, {
      type: "agency",
      expected: s.agencies[0],
      agency: { ...s.agencies[0]!, consoleAccess: true, enabled: false },
    });
    expect(visibleCustomers(s, li)).toEqual([]);
    expect(roleChoices(s, manager, other.id)).toHaveLength(0);
  });
  it("requires a manager to accept before enabling an agency", () => {
    let s = seedAccess();
    const a = {
      ...s.agencies[0]!,
      id: "new",
      name: "Agency",
      enabled: false,
      ids: [],
    };
    s = apply(s, {
      type: "agency",
      agency: a,
      manager: { name: "Staff", email: "staff@example.org" },
    });
    const cmd = {
      type: "agency" as const,
      expected: a,
      agency: { ...a, enabled: true },
    };
    expect(applyAccess(s, admin, cmd)).toMatchObject({
      ok: false,
      error: "needManager",
    });
    const invited = s.people.at(-1)!;
    s = apply(s, { type: "accept", ...invited.invite! }, invited.id);
    s = apply(s, cmd);
    expect(can(s, invited.id, "staff")).toBe(true);
  });
});
describe("Quota accounting", () => {
  it("charges one simulated minute to the earliest customer lot and releases a reservation once", () => {
    const s = seedAccess(),
      who = { source: admin, email: "admin@demo.local", id: "C-001" };
    const live = apply(s, { ...who, type: "start" });
    expect(live.ledger[0]).toMatchObject({
      from: agency,
      action: "consume",
      amount: -1,
    });
    expect(balance(live, agency, "live_duration")).toBe(
      balance(s, agency, "live_duration"),
    );
    const reserved = apply(live, { ...who, type: "requestVoice" });
    const cancel = {
      ...who,
      type: "cancelRequest" as const,
      reservation: reserved.ledger[0]!.id,
    };
    const returned = apply(reserved, cancel);
    expect(balance(returned, who.id, "custom_voice_slots")).toBe(
      balance(s, who.id, "custom_voice_slots"),
    );
    expect(applyAccess(returned, admin, cancel).ok).toBe(false);
    const lot = lots(s, who.id, "custom_voice_slots")[0]!;
    lot.until = later(1);
    const timed = apply(s, { ...who, type: "requestVoice" });
    const expired = applyAccess(
      timed,
      admin,
      { ...cancel, reservation: timed.ledger[0]!.id },
      dateFrom(new Date().toISOString(), 2),
    );
    expect(expired.ok && expired.data.ledger[0]?.action).toBe("expire");
  });

  it.each(kinds)(
    "allocates and returns %s only from the agency lot",
    (kind) => {
      const s = seedAccess(),
        before = balance(s, agency, kind);
      const cmd: Movement = {
        ...quota,
        action: "allocate",
        to: "C-002",
        amount: 1,
        kind,
        until: kind === "live_duration" ? later(30) : "",
      };
      const next = apply(s, cmd, manager);
      expect(balance(next, agency, kind)).toBe(before - 1);
      expect(
        applyAccess(next, manager, {
          ...cmd,
          action: "reclaim",
          amount: 2,
          expected: 1,
        }).ok,
      ).toBe(false);
      const after = apply(
        next,
        { ...cmd, action: "reclaim", expected: 1 },
        manager,
      );
      expect(balance(after, agency, kind)).toBe(before);
      expect(balance(after, cmd.to, kind)).toBe(balance(s, cmd.to, kind));
    },
  );
  it("guards source expiry, overdrafts, repeated requests and concurrent streams", () => {
    const s = seedAccess(),
      cmd = { ...quota, action: "allocate" as const, to: "C-002" };
    expect(applyAccess(s, manager, { ...cmd, until: later(61) })).toMatchObject(
      { ok: false, error: "tooLate" },
    );
    expect(applyAccess(s, manager, { ...cmd, amount: 9000 })).toMatchObject({
      ok: false,
      error: "overdraft",
    });
    const next = applyAccess(
      s,
      manager,
      cmd,
      new Date().toISOString(),
      "request",
    );
    if (!next.ok) throw Error(next.error);
    expect(
      applyAccess(next.data, manager, cmd, new Date().toISOString(), "request"),
    ).toEqual(next);
    expect(expiry(next.data, cmd.to, cmd.kind)).toBe(later(4));
    expect(lots(next.data, cmd.to, cmd.kind)[0]!.until > today()).toBe(true);
    const lowered = apply(s, {
      ...quota,
      action: "adjust",
      to: "C-001",
      kind: "live_concurrency",
      amount: 0,
      expected: 3,
      until: "",
    });
    expect(lowered.customers[0]!.live).toBe(2);
    expect(startBlock(lowered, lowered.customers[0]!)).toBe("capacityBlock");
  });
});

describe("Confirmation and recovery boundaries", () => {
  it("does not void pending organizations with existing work", () => {
    const id = "C-007";
    const s = apply(seedAccess(), {
      type: "prepare",
      id,
      name: "draft",
      source: admin,
      email: "admin@demo.local",
    });
    expect(
      applyAccess(s, admin, { type: "void", id, reason: "wrong customer" }).ok,
    ).toBe(false);
    expect(s.customers.find((c) => c.id === id)?.products).toHaveLength(1);
  });
  it("settles expiring lots once and preserves permanent balances", () => {
    const s = seedAccess(),
      to = "C-006",
      kind = "custom_voice_slots";
    s.lots = s.lots.filter((l) => l.org !== to);
    for (const until of [today(), today(), ""])
      s.lots.push({
        from: "platform",
        org: to,
        at: new Date().toISOString(),
        kind,
        left: 4,
        until,
      });
    const next = settleExpiries(s, later(1));
    expect(balance(s, to, kind)).toBe(12);
    expect(balance(next, to, kind)).toBe(4);
    const expired = next.ledger.filter(
      (l) => l.action === "expire" && l.to === to,
    );
    expect(expired.map((l) => [l.before, l.after])).toEqual([
      [12, 8],
      [8, 4],
    ]);
    expect(
      next.log.filter((e) => expired.some((row) => row.id === e.id)),
    ).toHaveLength(2);
    expect(settleExpiries(next, later(1))).toBe(next);
  });
  it("rejects a stale confirmation even if a replaced grant has the same balance", () => {
    const s = seedAccess(),
      kind = "live_duration",
      to = "C-002";
    const expectedLots = movementVersion(s, agency, to, kind);
    const before = balance(s, agency, kind);
    lots(s, agency, kind)[0]!.until = later(50);
    expect(balance(s, agency, kind)).toBe(before);
    expect(
      applyAccess(s, manager, {
        ...quota,
        to,
        action: "allocate",
        expectedLots,
      }),
    ).toMatchObject({ ok: false, error: "quotaChanged" });
  });
  it("rejects unsafe amounts and does not store sensitive free text in either log", () => {
    const s = seedAccess();
    for (const amount of [
      0,
      -1,
      1.1,
      Number.MAX_SAFE_INTEGER + 1,
      Infinity,
      NaN,
    ])
      expect(applyAccess(s, admin, { ...quota, amount }).ok).toBe(false);
    const next = apply(s, {
      ...quota,
      reason:
        "paperwork user@example.net password=secret42 https://demo.local/admin/login/?invite=secret11",
    });
    for (const row of [next.log[0]!, next.ledger[0]!]) {
      expect(row.reason).toContain("paperwork");
      expect(row.reason).not.toMatch(/user@|secret42|secret11/);
    }
  });
  it("blocks duplicate pairs and makes a committed batch safe to replay", () => {
    const s = seedAccess(),
      rows = previewBatch(
        s,
        admin,
        [{ staff: ops, target: "C-006", group: false }],
        true,
      );
    const cmd = { type: "batch" as const, rows, add: true };
    expect(applyAccess(s, admin, { ...cmd, rows: [...rows, ...rows] }).ok).toBe(
      false,
    );
    const at = new Date().toISOString(),
      r = applyAccess(s, admin, cmd, at, "batch-1");
    if (!r.ok) throw Error(r.error);
    expect(applyAccess(r.data, admin, cmd, at, "batch-1")).toEqual(r);
  });
  it("checks which staff are affected and protects stale service expiry updates", () => {
    const s = seedAccess(),
      role = s.roles.find((r) => r.id === "operator")!,
      c = s.customers[0]!;
    expect(
      applyAccess(s, admin, {
        type: "role",
        role,
        expected: role,
        expectedMembers: [],
      }),
    ).toMatchObject({ ok: false, error: "roleChanged" });
    const cmd: Command = {
      type: "serviceExpiry",
      id: c.id,
      reason: "renewal",
      expected: c.serviceExpiresAt ?? "",
      until: later(90),
    };
    const next = apply(s, cmd);
    expect(applyAccess(next, admin, cmd)).toMatchObject({
      ok: false,
      error: "stale",
    });
    expect(
      applyAccess(next, admin, {
        type: "disable",
        id: c.id,
        expected: c,
        reason: "pause",
      }),
    ).toMatchObject({ ok: false, error: "stale" });
  });
  it("expires an invitation exactly at the deadline, never reusing a consumed token", () => {
    const s = seedAccess(),
      invite = s.customers[6]!.invite!,
      cmd = { type: "accept" as const, ...invite };
    expect(applyAccess(s, "guest", cmd, invite.expires)).toMatchObject({
      ok: false,
      error: "invalidInvite",
    });
    expect(applyAccess(apply(s, cmd, "guest"), "guest", cmd)).toMatchObject({
      ok: false,
      error: "invalidInvite",
    });
  });
});

describe("Review trail", () => {
  it("keeps the denial separate from business data and never logs the submitted payload", () => {
    const s = seedAccess(),
      at = new Date().toISOString();
    const cmd: Command = {
      type: "disable",
      id: "C-011",
      reason: "secret@example.org",
    };
    const next = recordRejection(s, ops, cmd, "denied", at, "denied-1");
    expect(next.customers).toBe(s.customers);
    expect(next.ledger).toBe(s.ledger);
    expect(next.log[0]).toMatchObject({
      result: "refused",
      actor: ops,
      org: "platform",
    });
    expect(JSON.stringify(next.log[0])).not.toMatch(/C-011|secret@/);
    expect(scopedLog(next, manager).some((e) => e.id === "denied-1")).toBe(
      false,
    );
    expect(recordRejection(next, ops, cmd, "denied", at, "denied-1")).toBe(
      next,
    );
  });
  it("validates system config, allows minimal customer creation, channel agency creation, super editing admin role, and excludes frontend prepare from admin audit", () => {
    let s = seedAccess();
    // System config validation & update
    expect(
      applyAccess(s, admin, {
        type: "systemConfig",
        reason: "bad range",
        config: {
          ...s.systemConfig,
          channels: [{ ...s.systemConfig.channels[0]!, maxReplyChars: 5 }],
        },
      }),
    ).toMatchObject({ ok: false, error: "invalidFields" });
    s = apply(s, {
      type: "systemConfig",
      reason: "add domain",
      config: {
        ...s.systemConfig,
        enterpriseDomains: ["johnsmith.ai", "corp.example"],
      },
    });
    expect(s.systemConfig.enterpriseDomains).toContain("corp.example");

    // Minimal customer creation (only org name + owner email required; countries/langs optional)
    const minimal = apply(s, {
      type: "create",
      email: "minimal@example.org",
      groups: [],
      agency: "",
      assign: false,
      profile: {
        name: "Minimal Corp",
        country: "",
        countries: [],
        lang: "",
        langs: [],
        zone: "UTC",
        industry: "",
        currency: "",
        note: "",
      },
    });
    expect(minimal.customers[0]).toMatchObject({
      name: "Minimal Corp",
      country: "",
      countries: [],
      zone: "UTC",
    });

    // Channel-tier agency can create a customer locked to its own org
    const byAgency = apply(
      s,
      {
        type: "create",
        email: "channel-client@example.org",
        groups: [],
        agency: "agency-north",
        assign: false,
        profile: {
          name: "Channel Client",
          country: "",
          countries: ["SG", "TH"],
          lang: "",
          langs: ["en", "th"],
          zone: "UTC",
          industry: "",
          currency: "",
          note: "",
        },
      },
      manager,
    );
    const createdId = byAgency.customers[0]!.id;
    expect(byAgency.agencies.find((a) => a.id === agency)!.ids).toContain(
      createdId,
    );
    expect(
      byAgency.agencies.find((a) => a.id === "agency-north")!.ids,
    ).not.toContain(createdId);

    // Super admin can edit built-in admin role; platform manager cannot
    const adminRole = s.roles.find((r) => r.id === "admin")!;
    expect(
      applyAccess(s, "platform-manager", {
        type: "role",
        expected: adminRole,
        role: {
          ...adminRole,
          permissions: adminRole.permissions.filter((k) => k !== "audit.view"),
        },
      }),
    ).toMatchObject({ ok: false, error: "denied" });
    const editedAdmin = apply(s, {
      type: "role",
      expected: adminRole,
      role: {
        ...adminRole,
        permissions: adminRole.permissions.filter((k) => k !== "audit.view"),
      },
    });
    expect(
      editedAdmin.roles.find((r) => r.id === "admin")!.permissions,
    ).not.toContain("audit.view");

    // Admin audit excludes frontend ordinary prepare edits
    const prepared = apply(
      s,
      {
        type: "prepare",
        id: "C-001",
        source: "member",
        email: "ops.a@demo.local",
        name: "Serum X",
        script: "Test",
      },
      "member",
    );
    expect(scopedLog(prepared, admin).some((e) => e.action === "prepare")).toBe(
      false,
    );
  });
});

describe("Multi-identity console and unified onboarding rules", () => {
  it("resolves multi-identity console accounts and prefers last org then platform", () => {
    const s = seedAccess();
    expect(adminIdentities(s, "platform-admin")).toHaveLength(1);
    const dual = adminIdentities(s, "platform-dual");
    expect(dual.map((x) => x.id)).toEqual(["platform-dual", "agency-dual"]);
    expect(defaultAdminIdentity(s, "dual@demo.local")?.id).toBe(
      "platform-dual",
    );
    expect(defaultAdminIdentity(s, "dual@demo.local", agency)?.id).toBe(
      "agency-dual",
    );
    const paused = apply(s, { type: "stop", id: "platform-dual" });
    expect(adminIdentities(paused, "dual@demo.local").map((x) => x.id)).toEqual(
      ["agency-dual"],
    );
    expect(defaultAdminIdentity(paused, "dual@demo.local", "platform")?.id).toBe(
      "agency-dual",
    );
  });

  it("auto-creates a fixed My Workspace org on first-time staff or owner invite acceptance", () => {
    const s = seedAccess();
    const invitedStaff = s.people.find((p) => p.id === "platform-invited")!;
    const afterStaff = apply(
      s,
      { type: "accept", ...invitedStaff.invite! },
      invitedStaff.id,
    );
    const personal = afterStaff.customers.find(
      (c) =>
        c.name === "My Workspace" &&
        c.origin === "self" &&
        c.members.some((m) => m.email === invitedStaff.email && m.owner),
    );
    expect(personal).toBeDefined();
    expect(service(afterStaff, personal!)).toBe("unopened");
    // Accepting a second customer invite does not create duplicate My Workspace spaces.
    const withSecond = apply(afterStaff, {
      type: "replaceOwner",
      id: "C-007",
      email: invitedStaff.email,
    });
    const afterSecond = apply(
      withSecond,
      { type: "accept", ...withSecond.customers[6]!.invite! },
      "guest",
    );
    expect(
      afterSecond.customers.filter(
        (c) =>
          c.name === "My Workspace" &&
          c.members.some((m) => m.email === invitedStaff.email),
      ),
    ).toHaveLength(1);
  });

  it("requires matching email to decline console invites and blocks in-place resend of active invites", () => {
    const s = seedAccess();
    const invitedStaff = s.people.find((p) => p.id === "platform-invited")!;
    expect(
      applyAccess(s, admin, { type: "resend", id: invitedStaff.id }),
    ).toMatchObject({ ok: false, error: "inviteActive" });
    expect(
      applyAccess(s, "invitee", {
        type: "decline",
        token: invitedStaff.invite!.token,
        email: "wrong@demo.local",
      }),
    ).toMatchObject({ ok: false, error: "emailMismatch" });
    const declined = apply(
      s,
      {
        type: "decline",
        token: invitedStaff.invite!.token,
        email: invitedStaff.email,
      },
      "invitee",
    );
    expect(
      declined.people.find((p) => p.id === invitedStaff.id)?.status,
    ).toBe("revoked");
    // After revocation, sending a fresh invitation succeeds.
    const reinvited = apply(declined, {
      type: "resend",
      id: invitedStaff.id,
    });
    expect(
      reinvited.people.find((p) => p.id === invitedStaff.id)?.status,
    ).toBe("invited");
  });

  it("updates shared personal nickname across organizations and validates format", () => {
    const s = seedAccess();
    expect(
      applyAccess(s, "platform-dual", {
        type: "accountProfile",
        name: "Bad😀Name",
      }),
    ).toMatchObject({ ok: false, error: "invalidFields" });
    const updated = apply(
      s,
      { type: "accountProfile", name: "林双双", passwordChanged: true },
      "platform-dual",
    );
    expect(
      updated.people
        .filter((p) => p.email === "dual@demo.local")
        .every((p) => p.name === "林双双"),
    ).toBe(true);
    expect(updated.log[0]?.after).toContain("passwordUpdated");
  });
});
