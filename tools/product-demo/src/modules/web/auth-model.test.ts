import { describe, expect, it } from "vitest";
import {
  clock,
  makeChallenge,
  signupPasswordError,
  verifyCode,
} from "./auth-model";

describe("模拟邮箱验证", () => {
  const issued = Date.UTC(2026, 10, 20),
    address = "miao@example.com";
  it("重发冷却和有效期分别计算，冷却时仍可提交旧码", () => {
    const c = makeChallenge(" Miao@Example.com ", issued);
    expect(clock(c, issued + 59000)).toEqual({ ttl: 241, cooldown: 1 });
    expect(verifyCode(c, address, "123456", issued + 59000)).toBe("ok");
    expect(clock(c, issued + 60000).cooldown).toBe(0);
    expect(verifyCode(c, address, "123456", issued + 300000)).toBe("expired");
  });
  it("改邮箱或成功重发后不能再拿旧验证码通过", () => {
    const first = makeChallenge(address, issued),
      next = makeChallenge(address, issued + 60000, 1);
    expect(verifyCode(first, "other@example.com", "123456", issued)).toBe(
      "expired",
    );
    expect(verifyCode(next, address, "123456", issued + 61000)).toBe("wrong");
    expect(verifyCode(next, address, "123457", issued + 61000)).toBe("ok");
  });
  it("第五次仍可以输入正确码；用尽次数以后正确码也不能用", () => {
    const c = { ...makeChallenge(address, issued), attempts: 1 };
    expect(verifyCode(c, address, "123456", issued)).toBe("ok");
    expect(verifyCode(c, address, "999999", issued)).toBe("limit");
    expect(verifyCode({ ...c, attempts: 0 }, address, "123456", issued)).toBe(
      "limit",
    );
  });
  it("新密码与已有账号分开校验，允许范围内的标点", () => {
    expect(signupPasswordError("A+B-_9")).toBe("");
    expect(signupPasswordError("12345")).toBe("shortPwd");
    expect(signupPasswordError("123456!")).toBe("charsPwd");
    expect(signupPasswordError("a".repeat(26))).toBe("longPwd");
  });
});
