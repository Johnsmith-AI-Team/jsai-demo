import { describe, expect, it } from "vitest";
import { scenarioHref } from "./scenario-model";
import {
  seedAccess,
  visibleCustomers,
  applyAccess,
} from "./admin-access-model";
import { balance, dateFrom } from "./entitlements";
import scenarios from "../data/scenarios.json";
import type { DemoScenario } from "../data/demo-types";

const scenarioList = scenarios as DemoScenario[];

describe("产品样例场景规则", () => {
  it("运营可见范围合并客户组和单独分工，未分工时为空", () => {
    const data = seedAccess();
    expect(
      visibleCustomers(data, "platform-operator-a").map((c) => c.id),
    ).toEqual(["C-001", "C-002", "C-003", "C-008"]);
    expect(visibleCustomers(data, "platform-operator-unassigned")).toHaveLength(
      0,
    );
    expect(visibleCustomers(data, "platform-operator-b")).toHaveLength(5);
  });
  it("二级分配拒绝零、非整数和超额数量，并扣减来源组织可用余额", () => {
    const data = seedAccess(),
      org = "agency-aurora",
      amountBefore = balance(data, org, "live_duration");
    const allocate = (amount: number) =>
      applyAccess(data, "agency-manager", {
        type: "quota",
        action: "allocate",
        to: "C-002",
        kind: "live_duration",
        amount,
        expected: 0,
        until: dateFrom(new Date().toISOString(), 5).slice(0, 10),
        reason: "Demo",
      });
    for (const invalid of [0, 1.5, amountBefore + 1])
      expect(allocate(invalid).ok).toBe(false);
    const result = allocate(2000);
    expect(result.ok && balance(result.data, org, "live_duration")).toBe(
      amountBefore - 2000,
    );
  });
  it("场景地址保留语言和场景编号", () => {
    expect(scenarioHref(scenarioList[0]!, "en-US")).toBe(
      "/jsai-demo/en-US/web/login/?scenario=WEB-AUTH-SUCCESS-01",
    );
  });
});
