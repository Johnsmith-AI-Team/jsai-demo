// Exercise two tabs sharing the same local demo data, including keyboard-only use.
import assert from "node:assert/strict";
import { createRequire } from "node:module";
const { chromium, expect } = createRequire(
  new URL("../../../tests/e2e/package.json", import.meta.url),
)("@playwright/test");
const origin = process.env.E2E_PRODUCT_DEMO_URL ?? "http://localhost:3400";
const browser = await chromium.launch();
const context = await browser.newContext({
  viewport: { width: 1360, height: 900 },
});
context.setDefaultTimeout(10000);
const errors = [];
context.on("page", (page) =>
  page.on("pageerror", (error) => errors.push(error.message)),
);
const first = await context.newPage(),
  second = await context.newPage(),
  mobile = await context.newPage();
const btn = (page, name) => page.getByRole("button", { name, exact: true });
const dialog = (page) => page.getByRole("dialog").last();
const go = (page, path, query = "") =>
  page.goto(
    origin +
      "/jsai-demo/zh-CN/" +
      path +
      "/?presentation=1" +
      (path.startsWith("admin") ? "&as=platform-admin" : "") +
      query,
  );
async function limits(page) {
  await go(page, "admin/voice-settings");
  await page.getByRole("tab", { name: "复刻主播默认限额" }).click();
}
const trainLimit = (page) =>
  page.getByLabel("累计最多训练片段数", { exact: true });
const wizard = mobile.locator('dialog[data-panel="anchor-wizard"]');
try {
  for (const page of [first, second]) await limits(page);
  await trainLimit(first).fill("");
  await expect(trainLimit(first)).toHaveValue("");
  await expect(btn(first, "保存复刻限额")).toBeDisabled();
  await trainLimit(first).fill("58");
  await first.getByLabel("限额调整原因").fill("First draft");
  await trainLimit(second).fill("60");
  await second.getByLabel("限额调整原因").fill("Updated capacity");
  await btn(second, "保存复刻限额").click();
  await expect(
    first.getByRole("alert").filter({ hasText: "其他窗口" }),
  ).toBeVisible();
  await expect(trainLimit(first)).toHaveValue("58");
  await expect(btn(first, "保存复刻限额")).toBeDisabled();
  await btn(first, "载入最新设置").click();
  await expect(trainLimit(first)).toHaveValue("60");
  console.log(
    "Shared limits keep an unsaved draft and require an explicit reload.",
  );

  for (const page of [first, second])
    await go(page, "admin/cloneReview", "&batch=AB-003");
  await first
    .getByRole("combobox", { name: "训练参数", exact: true })
    .selectOption("green");
  await second
    .getByRole("combobox", { name: "性别", exact: true })
    .selectOption("male");
  await btn(second, "应用参数").click();
  await expect(
    first.getByRole("alert").filter({ hasText: "其他窗口" }),
  ).toBeVisible();
  await expect(btn(first, "应用参数")).toBeDisabled();
  await btn(first, "载入最新设置").click();
  await expect(
    first.getByRole("combobox", { name: "性别", exact: true }),
  ).toHaveValue("male");
  await btn(first, "全选").click();
  await first.locator(".an-columns").getByRole("searchbox").fill("clip-1");
  await btn(first, "通过").first().click();
  const liveClips = () =>
    first.evaluate(() =>
      JSON.parse(localStorage.getItem("demo.admin.module1.v1"))
        .anchors.clones.find((c) => c.id === "CA-003")
        .clips.map((c) => [c.file, c.review]),
    );
  await expect
    .poll(async () =>
      (await liveClips()).filter(([, r]) => r === "approved").map(([f]) => f),
    )
    .toEqual(["clip-1.mp4"]);
  console.log(
    "Concurrent training edits flag conflicts, and a filtered approval changes only the visible clip.",
  );

  await mobile.setViewportSize({ width: 390, height: 844 });
  await mobile.emulateMedia({ colorScheme: "dark", reducedMotion: "reduce" });
  await go(mobile, "web/avatars");
  await btn(mobile, "创建复刻主播").click();
  await dialog(mobile).getByLabel("主播名称").fill("Mobile rehearsal");
  await btn(dialog(mobile), "保存").click();
  await btn(mobile, "上传视频片段").click();
  await dialog(mobile)
    .locator('input[type="file"]')
    .setInputFiles({
      name: "invalid.txt",
      mimeType: "text/plain",
      buffer: Buffer.from("invalid video"),
    });
  await expect(dialog(mobile).getByRole("alert")).toContainText("MP4");
  await btn(dialog(mobile), "批量示例 · 55 条").click();
  await btn(mobile, "提交训练").click();
  await expect(wizard.getByRole("checkbox")).toHaveCount(55);
  for (const width of [390, 320]) {
    await mobile.setViewportSize({ width, height: 844 });
    const geometry = await wizard.evaluate((d) => {
      const list = d.querySelector(".an-step-body"),
        footer = d.querySelector(".an-wizard-footer").getBoundingClientRect();
      return {
        scrollable: list.scrollHeight > list.clientHeight,
        visible: footer.bottom <= innerHeight + 1 && footer.top > 0,
        fits:
          d.scrollWidth <= innerWidth + 1 &&
          document.documentElement.scrollWidth <= innerWidth + 1,
      };
    });
    assert.deepEqual(
      geometry,
      { scrollable: true, visible: true, fits: true },
      "Wizard geometry at " + width,
    );
  }
  await expect(wizard.locator(".an-step-body")).toHaveCSS(
    "animation-name",
    "none",
  );
  await btn(wizard, "取消全选").click();
  await expect(btn(wizard, "下一步")).toBeDisabled();
  await btn(wizard, "全选").click();
  await btn(wizard, "下一步").focus();
  await mobile.keyboard.press("Enter");
  await expect(
    wizard.getByRole("heading", { name: "确认拍摄环境" }),
  ).toBeFocused();
  await expect(wizard.locator('[aria-current="step"]')).toHaveCount(1);
  await mobile.keyboard.press("Escape");
  const discard = mobile.getByRole("dialog", {
    name: "放弃本次提训填写？",
    exact: true,
  });
  await expect(discard).toBeVisible();
  await btn(discard, "取消").click();
  await expect(discard).toHaveCount(0);
  await expect(
    wizard.getByRole("heading", { name: "确认拍摄环境" }),
  ).toBeFocused();
  await mobile.emulateMedia({ reducedMotion: "no-preference" });
  await btn(wizard, "上一步").click();
  await expect(wizard.locator(".an-step-body")).toHaveCSS(
    "animation-name",
    "anchor-enter",
  );
  await btn(wizard, "下一步").click();
  await mobile.keyboard.press("Escape");
  await btn(discard, "确认").click();
  await expect(wizard).toHaveCount(0);
  await expect(btn(mobile, "提交训练")).toBeFocused();
  await btn(mobile, "提交训练").click();
  await expect(wizard.getByRole("checkbox")).toHaveCount(55);
  await expect(
    wizard.getByRole("heading", { name: "确认本次提交片段" }),
  ).toBeVisible();
  console.log(
    "55-clip wizard passed at 320px and 390px, including fixed actions, selection, keyboard focus, discard and reduced motion.",
  );
  const anchor = new URL(mobile.url()).searchParams.get("anchor");
  assert.ok(anchor);
  await go(second, "web/avatars", "&anchor=" + encodeURIComponent(anchor));
  await btn(
    second.getByRole("row").filter({ hasText: "studio-55" }),
    "删除片段",
  ).click();
  await btn(dialog(second), "确认").click();
  await expect(wizard.getByRole("checkbox")).toHaveCount(54);
  await expect(btn(wizard, "下一步")).toBeDisabled();
  await btn(wizard, "确认剩余片段").click();
  await expect(btn(wizard, "下一步")).toBeEnabled();
  console.log(
    "Invalid uploads release the upload lock, and removed selections can be reconciled without closing the wizard.",
  );
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
