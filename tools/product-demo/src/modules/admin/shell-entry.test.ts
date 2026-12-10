import { describe, expect, it } from "vitest";
import { seedAccess } from "../../shared/scenario/admin-access-model";
import { adminLoginTarget } from "./shell-entry";

describe("模拟后台登录后的页面选择", () => {
  const who = "platform-operator-a";
  it("只恢复新身份有权打开的客户和页面", () => {
    const data = seedAccess();
    const target = (query: string) =>
      adminLoginTarget(data, who, "zh-CN", new URLSearchParams(query));
    const list = `/zh-CN/admin/customers/?as=${who}`;
    expect(target("returnView=customers&customer=C-001")).toBe(
      `${list}&customer=C-001`,
    );
    expect(target("returnView=customers&customer=C-999")).toBe(list);
    expect(target("returnView=staff&org=platform")).toBe(list);
    expect(target("returnView=unknown")).toBe(list);
  });
  it("无权看客户时进首个获准页，没有任何可用页时留在账号恢复流程", () => {
    const data = seedAccess(),
      role = data.roles.find((r) => r.id === "operator")!;
    role.permissions = ["audit.view"];
    const target = () =>
      adminLoginTarget(
        data,
        who,
        "zh-CN",
        new URLSearchParams("returnView=customers"),
      );
    expect(target()).toBe(`/zh-CN/admin/audit/?as=${who}`);
    role.permissions = [];
    expect(target()).toBeNull();
  });
});
