import { describe, it, expect } from "vitest";
import {
  applyOrganization as act,
  initialOrganizations,
  people,
  clockStart as now,
  isOwner,
} from "./organization-model";

describe("客户组织与成员样例", () => {
  const lin = people["customer-owner"]!,
    zhou = people["customer-member"]!,
    xu = people["customer-invitee"]!;
  it("邮箱、期限和成员状态都决定邀请能否接受，重复处理不添加成员", () => {
    const org = initialOrganizations()[0]!;
    expect(act(org, zhou, { kind: "join" }, now).ok).toBe(false);
    expect(act(org, xu, { kind: "join" }, org.invites[0]!.expires).ok).toBe(
      false,
    );
    expect(
      act(
        org,
        lin,
        { kind: "invite", email: " XUZHOU@DEMO.LOCAL ", days: 7 },
        now,
      ).ok,
    ).toBe(false);
    const joined = act(org, xu, { kind: "join" }, now);
    if (!joined.ok) throw Error("Expected valid invitation");
    expect(joined.organization.members).toHaveLength(org.members.length + 1);
    expect(joined.organization.invites).toHaveLength(0);
    expect(act(joined.organization, xu, { kind: "join" }, now).ok).toBe(false);
    const revoked = act(org, lin, { kind: "revoke", email: xu.email }, now);
    if (!revoked.ok) throw Error("Expected revocation");
    expect(act(revoked.organization, xu, { kind: "join" }, now).ok).toBe(false);
  });
  it("只有有效接任人能确认；交接后原负责人及其未接受邀请失去管理效力", () => {
    const [org, other] = initialOrganizations();
    expect(isOwner(other!, lin.email)).toBe(false);
    expect(act(org!, lin, { kind: "disable", email: lin.email }, now).ok).toBe(
      false,
    );
    const offered = act(org!, lin, { kind: "offer", email: zhou.email }, now);
    if (!offered.ok) throw Error("Expected offer");
    expect(isOwner(offered.organization, lin.email)).toBe(true);
    expect(
      act(offered.organization, lin, { kind: "acceptOffer" }, now).ok,
    ).toBe(false);
    const disabled = act(
      offered.organization,
      lin,
      { kind: "disable", email: zhou.email },
      now,
    );
    if (!disabled.ok) throw Error("Expected deactivation");
    expect(
      act(disabled.organization, zhou, { kind: "acceptOffer" }, now).ok,
    ).toBe(false);
    const accepted = act(
      offered.organization,
      zhou,
      { kind: "acceptOffer" },
      now,
    );
    if (!accepted.ok) throw Error("Expected successor");
    const next = accepted.organization;
    expect(isOwner(next, zhou.email)).toBe(true);
    expect(next.members).toEqual(org!.members);
    expect(
      act(next, lin, { kind: "restore", email: "zhangyang@demo.local" }, now)
        .ok,
    ).toBe(false);
    expect(act(next, xu, { kind: "join" }, now).ok).toBe(false);
    expect(next.history[0]).toMatchObject({
      actor: zhou,
      wasOwner: false,
      before: lin.name,
      after: zhou.name,
    });
  });
});
