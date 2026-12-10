// Exercise the clip viewer against a local or published static export.
import { createRequire } from "node:module";
const { chromium, expect } = createRequire(
  new URL("../../../tests/e2e/package.json", import.meta.url),
)("@playwright/test");
const base = new URL(
  process.env.E2E_PRODUCT_DEMO_BASE ?? "http://localhost:3400/jsai-demo/",
);
const url = (as = "platform-admin") =>
  new URL("zh-CN/admin/cloneReview/?batch=AB-003&as=" + as, base).href;
const browser = await chromium.launch();
const context = await browser.newContext({
  viewport: { width: 390, height: 844 },
});
const page = await context.newPage();
const errors = [];
context.on("page", (p) => p.on("pageerror", (e) => errors.push(e.message)));
page.on("pageerror", (e) => errors.push(e.message));
const button = (root, name) => root.getByRole("button", { name, exact: true });
const viewer = page.locator('dialog[data-panel="anchor-clip-review"]');
const heading = (name) => viewer.getByRole("heading", { name, exact: true });
const open = (name) => button(page, "试看 " + name).click();
const read = () =>
  page.evaluate(() =>
    JSON.parse(
      localStorage.getItem("demo.admin.module1.v1"),
    ).anchors.clones.find((a) => a.id === "CA-003"),
  );
try {
  await page.goto(url(), { waitUntil: "domcontentloaded" });
  await button(page, "仅看待审").click();
  await open("studio-main");
  await expect(button(viewer, "上一条")).toBeDisabled();
  await viewer.getByLabel("原声").uncheck();
  await button(viewer, "播放下一条").click();
  await expect(heading("clip-1")).toBeVisible();
  await expect(button(viewer, "暂停")).toBeVisible();
  await expect(viewer.getByLabel("原声")).not.toBeChecked();
  await viewer.getByLabel("连续播放").check();
  await viewer.getByRole("slider").press("End");
  await expect(heading("clip-2")).toBeVisible();
  await viewer.getByRole("slider").press("End");
  await expect(heading("clip-3")).toBeVisible();
  await expect(button(viewer, "播放下一条")).toBeDisabled();
  await viewer.getByRole("slider").press("End");
  await expect(button(viewer, "播放")).toBeVisible();
  await expect(page.locator(".an-review-progress")).toContainText("还有 4 条片段待审");

  await button(viewer, "通过并进入下一条").click();
  await expect(heading("studio-main")).toBeVisible();
  await button(viewer, "驳回").click();
  const reject = page.getByRole("dialog", { name: "驳回", exact: true });
  await expect(reject.getByText(/客户可见/)).toBeVisible();
  await reject.getByRole("textbox").fill("   ");
  await expect(button(reject, "确认")).toBeDisabled();
  await reject
    .getByRole("textbox")
    .fill("00:12 出现未遮挡的路人，请重新拍摄。");
  await button(reject, "确认").click();
  await expect(heading("clip-1")).toBeVisible();
  expect((await read()).clips[0].reason).toBe(
    "00:12 出现未遮挡的路人，请重新拍摄。",
  );
  await button(viewer, "通过并进入下一条").click();
  await expect(heading("clip-2")).toBeVisible();
  await button(viewer, "通过并完成").click();
  await expect(viewer).toHaveCount(0);
  expect((await read()).batches[0].status).toBe("pending_review");
  await expect(button(page, "完成审核并退回修改")).toBeEnabled();
  await page.reload({ waitUntil: "domcontentloaded" });
  await open("studio-main");
  await expect(viewer).toContainText("00:12 出现未遮挡的路人，请重新拍摄。");
  await expect(button(viewer, "驳回")).toHaveCount(0);
  await page.keyboard.press("Escape");
  await expect(viewer).toHaveCount(0);
  console.log(
    "连续播放、跳过后回到待审片段、必填驳回原因、审核收尾及刷新保留通过。",
  );

  const fresh = await browser.newContext({
    viewport: { width: 320, height: 670 },
  });
  const p = await fresh.newPage();
  p.on("pageerror", (e) => errors.push(e.message));
  await p.goto(url(), { waitUntil: "domcontentloaded" });
  await p.getByRole("searchbox", { name: "搜索", exact: true }).fill("clip-1");
  await button(p, "试看 clip-1").click();
  const d = p.locator('dialog[data-panel="anchor-clip-review"]');
  await expect(d.getByRole("status")).toContainText("1 / 1");
  await expect(button(d, "播放下一条")).toBeDisabled();
  await expect(button(d, "通过并完成")).toBeEnabled();
  expect(await d.evaluate((el) => el.scrollWidth <= el.clientWidth + 1)).toBe(
    true,
  );
  const box = await d.boundingBox();
  expect(box?.x).toBe(0);
  expect(box?.width).toBe(320);
  await button(d, "驳回").click();
  const other = await fresh.newPage();
  await other.goto(url(), { waitUntil: "domcontentloaded" });
  await button(
    other.locator(".an-clip").filter({ has: button(other, "试看 clip-1") }),
    "通过",
  ).click();
  await expect(
    p.getByRole("dialog", { name: "驳回", exact: true }),
  ).toHaveCount(0);
  await expect(d).toContainText("审核通过");
  await expect(button(d, "通过并完成")).toHaveCount(0);
  await p.goto(url("agency-li"), { waitUntil: "domcontentloaded" });
  await button(p, "试看 studio-main").click();
  await expect(button(d, "驳回")).toHaveCount(0);
  await expect(d.getByRole("button", { name: /通过/ })).toHaveCount(0);
  await button(d, "播放下一条").click();
  await expect(
    d.getByRole("heading", { name: "clip-1", exact: true }),
  ).toBeVisible();
  await fresh.close();
  expect(errors).toEqual([]);
  console.log("筛选队列、320px、跨标签页并发审核及代理商只读播放通过。");
} finally {
  await browser.close();
}
