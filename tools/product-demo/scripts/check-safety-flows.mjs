import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";
const { chromium, expect } = createRequire(
  new URL("../../../tests/e2e/package.json", import.meta.url),
)("@playwright/test");
const browser = await chromium.launch();
const origin = process.env.E2E_PRODUCT_DEMO_URL ?? "http://localhost:3400";
const context = await browser.newContext({
  viewport: { width: 1440, height: 950 },
});
const web = await context.newPage(),
  admin = await context.newPage(),
  errors = [];
const button = (p, name) => p.getByRole("button", { name, exact: true });
const dialog = (p) => p.getByRole("dialog").last();
const go = (p, route, query = "", lang = "zh-CN") =>
  p.goto(
    origin + "/jsai-demo/" + lang + "/" + route + "/?presentation=1" + query,
    { waitUntil: "domcontentloaded" },
  );
for (const p of [web, admin]) {
  p.setDefaultTimeout(8000);
  p.setDefaultNavigationTimeout(45000);
  p.on("pageerror", (e) => errors.push(e.message));
  p.on("console", (e) => {
    if (e.type() === "error" && !e.text().includes("Failed to load resource"))
      errors.push(e.text());
  });
}
try {
  await go(web, "web/word-rules");
  await expect(
    web.getByRole("heading", { name: "词汇规则", exact: true }),
  ).toBeVisible();
  const input = web.getByRole("textbox", { name: "词条内容", exact: true });
  const tabs = web.locator(".sf-panel .mc-tabs");
  await input.fill("unfinished banned term");
  await tabs.getByRole("button").last().click();
  await expect(input).toBeEmpty();
  await input.fill("unfinished allowed term");
  await tabs.getByRole("button").first().click();
  await expect(input).toHaveValue("unfinished banned term");
  await input.fill("第一代");
  await expect(web.locator(".sf-compose [role=alert]")).toContainText("允许词");
  await expect(web.locator(".sf-compose button[type=submit]")).toBeDisabled();
  await input.fill("review-only phrase");
  await input.dispatchEvent("compositionstart");
  await input.press("Enter");
  await expect(web.locator(".sf-vocab")).not.toContainText(
    "review-only phrase",
  );
  await input.dispatchEvent("compositionend");
  await input.press("Enter");
  await expect(web.locator(".sf-vocab")).toContainText("review-only phrase");
  const other = await context.newPage();
  await go(other, "web/word-rules");
  const termRow = (p) =>
    p.locator(".sf-vocab > div").filter({ hasText: "review-only phrase" });
  await button(termRow(web), "编辑").click();
  await dialog(web).getByRole("textbox").fill("older draft");
  await button(termRow(other), "编辑").click();
  await dialog(other).getByRole("textbox").fill("newer version");
  await button(dialog(other), "保存").click();
  await expect(button(dialog(web), "保存")).toBeDisabled();
  await expect(dialog(web).getByRole("textbox")).toHaveValue("older draft");
  await button(dialog(web), "载入最新内容").click();
  await expect(dialog(web).getByRole("textbox")).toHaveValue("newer version");
  await button(dialog(web), "保存").click();
  await expect(dialog(web)).toHaveCount(0);
  await other.close();
  await tabs.getByRole("button").first().focus();
  await web.keyboard.press("End");
  await expect(tabs.getByRole("button").last()).toBeFocused();
  await expect(tabs.getByRole("button").last()).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await web.keyboard.press("Home");
  await go(admin, "admin/words", "&as=platform-admin");
  await button(admin, "新增违禁词").click();
  const countryChoice = dialog(admin)
    .locator(".sf-scope-field")
    .filter({ hasText: "国家 / 地区" });
  const trigger = countryChoice.locator("summary");
  await trigger.click();
  await countryChoice.getByRole("searchbox").fill("SG");
  await countryChoice.getByRole("checkbox", { name: /SG/ }).check();
  await admin.keyboard.press("Escape");
  await expect(trigger).toBeFocused();
  await expect(trigger).toContainText("SG");
  await expect(countryChoice.getByRole("searchbox")).toBeHidden();
  await admin.keyboard.press("Escape");
  await button(dialog(admin), "放弃修改").click();
  await button(admin, "在线检测模拟台").click();
  await button(dialog(admin), "越南语声调").click();
  await expect(
    dialog(admin).getByRole("combobox", { name: "直播语种" }),
  ).toHaveValue("vi");
  await expect(
    dialog(admin).getByRole("textbox", { name: "待测话术" }),
  ).toHaveValue(/dứt điểm/);
  await dialog(admin)
    .getByRole("combobox", { name: "客户组织", exact: true })
    .selectOption("C-001");
  await dialog(admin)
    .getByRole("textbox", { name: "待测话术", exact: true })
    .fill("第一代 review-only phrase");
  await button(dialog(admin), "立即检测").click();
  await expect(dialog(admin).locator(".sf-verdict")).not.toHaveCSS(
    "background-color",
    "rgba(0, 0, 0, 0)",
  );
  await expect(dialog(admin).locator("mark[data-exempt]")).toHaveText("第一");
  await expect(dialog(admin).locator("mark:not([data-exempt])")).toHaveText(
    "review-only phrase",
  );
  const details = dialog(admin).locator(".sf-results details").first();
  await details.locator("summary").click();
  await expect(details.getByRole("table")).toContainText("review-only phrase");
  await details.locator("summary").click();
  await button(
    web.locator(".sf-vocab > div").filter({ hasText: "review-only phrase" }),
    "删除",
  ).click();
  await expect(dialog(admin).locator("mark:not([data-exempt])")).toHaveCount(0);
  await admin.keyboard.press("Escape");
  await button(admin, "模板导入").click();
  await button(dialog(admin), "载入含重复与错误行的演示文件").click();
  await expect(dialog(admin).getByRole("status")).toContainText(
    "可新增 1 · 重复跳过 1 · 校验失败 1",
  );
  const [file] = await Promise.all([
    admin.waitForEvent("download"),
    button(dialog(admin), "下载异常与重复明细 CSV").click(),
  ]);
  assert.equal(file.suggestedFilename(), "words-issues.csv");
  await button(dialog(admin), "仅导入合格行").click();
  await expect(dialog(admin)).toHaveCount(0);
  await expect(
    admin.getByRole("row").filter({ hasText: "exclusive promise" }),
  ).toBeVisible();
  for (const kind of ["words", "comments"]) {
    await go(admin, "admin/" + kind, "&as=platform-admin");
    await button(admin, "模板导入").click();
    const [file] = await Promise.all([
      admin.waitForEvent("download"),
      button(dialog(admin), "下载 Excel 模板").click(),
    ]);
    await dialog(admin)
      .locator("input[type=file]")
      .setInputFiles({
        name: file.suggestedFilename(),
        mimeType:
          "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        buffer: await readFile(await file.path()),
      });
    await expect(dialog(admin).getByRole("status")).toContainText(
      kind === "words" ? "可新增 1 · 重复跳过 1" : "可新增 2 · 重复跳过 0",
    );
    await button(dialog(admin), "仅导入合格行").click();
    await expect(dialog(admin)).toHaveCount(0);
  }
  await go(admin, "admin/words", "&as=platform-admin");
  const filters = button(admin, "筛选条件");
  await filters.click();
  await expect(admin.locator(".sf-facets")).toHaveCSS(
    "animation-name",
    "sf-appear",
  );
  await admin
    .locator(".sf-facets")
    .getByRole("combobox", { name: "国家 / 地区" })
    .selectOption("ID");
  await admin
    .locator(".sf-facets")
    .getByRole("combobox", { name: "平台", exact: true })
    .selectOption("Shopee");
  await admin.locator(".sf-filter-toggle").click();
  await expect(admin.locator(".sf-filter-summary")).toContainText("ID");
  const chips = admin.locator(".sf-filter-summary");
  await chips.getByRole("button", { name: /ID/ }).click();
  await expect(chips.getByRole("button")).toHaveCount(1);
  await expect(chips).toContainText("Shopee");
  await button(admin, "重置筛选").click();
  await admin.emulateMedia({ reducedMotion: "reduce" });
  await filters.focus();
  await admin.keyboard.press("Space");
  await expect(admin.locator(".sf-facets")).toHaveCSS("animation-name", "none");
  await admin.keyboard.press("Space");
  await admin.emulateMedia({ reducedMotion: "no-preference" });
  await button(admin, "快捷批量录入").click();
  await dialog(admin)
    .getByRole("combobox", { name: "风险分类" })
    .selectOption("other");
  await dialog(admin)
    .getByRole("textbox", { name: "粘贴内容" })
    .fill(Array.from({ length: 25 }, (_, i) => "page review " + i).join("\n"));
  await button(dialog(admin), "仅导入合格行").click();
  await expect(dialog(admin)).toHaveCount(0);
  const pageCheck = admin.locator(".sf-page-check input");
  const rowCheck = admin.locator(".sf-panel tbody input[type=checkbox]");
  await rowCheck.first().check();
  assert(await pageCheck.evaluate((n) => n.indeterminate));
  await pageCheck.check();
  await expect(admin.locator(".sf-bulk b")).toHaveText("已选 20 条");
  await button(admin, "下一页").click();
  await expect(pageCheck).not.toBeChecked();
  await rowCheck.first().check();
  await expect(admin.locator(".sf-bulk b")).toHaveText("已选 21 条");
  await button(admin, "清空选择").click();
  await expect(admin.locator(".sf-bulk")).toHaveCount(0);
  await admin.locator(".sf-filterbar input[type=search]").fill("page review");
  await expect(admin.locator(".sf-range")).toContainText("1–20");
  await expect(admin.locator(".sf-pager")).toContainText("第 1 / 2 页");
  await go(admin, "admin/comments", "&as=platform-operator-a");
  await expect(button(admin, "新增过滤规则")).toHaveCount(0);
  await button(admin, "在线测试台").click();
  await dialog(admin)
    .getByRole("textbox", { name: "待测弹幕", exact: true })
    .fill("fake refund");
  await button(dialog(admin), "立即检测").click();
  await expect(
    dialog(admin).getByRole("heading", { name: "过滤并自动封禁" }),
  ).toBeVisible();
  await button(dialog(admin), "填写观众与场次").click();
  await expect(dialog(admin).locator(".sf-disclosure summary")).toBeFocused();
  await dialog(admin)
    .getByRole("combobox", { name: "客户组织", exact: true })
    .selectOption("C-001");
  await dialog(admin)
    .getByRole("textbox", { name: "平台观众 ID", exact: true })
    .fill("SP-TEST-REVIEW");
  await dialog(admin)
    .getByRole("textbox", { name: "待测弹幕", exact: true })
    .fill("加Ｖ信");
  await button(dialog(admin), "模拟入站并写入自动封禁").click();
  await expect(
    dialog(admin).getByRole("heading", { name: "命中生效封禁" }),
  ).toBeVisible();
  const expiryContext = await browser.newContext({
    storageState: await context.storageState(),
  });
  const ticking = await expiryContext.newPage();
  await go(ticking, "admin/comments", "&as=platform-operator-a");
  await expect(button(ticking, "在线测试台")).toBeVisible();
  await ticking.clock.install();
  await button(ticking, "在线测试台").click();
  await dialog(ticking).locator("summary").click();
  await dialog(ticking)
    .getByRole("combobox", { name: "客户组织", exact: true })
    .selectOption("C-001");
  await dialog(ticking)
    .getByRole("textbox", { name: "平台观众 ID", exact: true })
    .fill("SP-TEST-REVIEW");
  await dialog(ticking)
    .getByRole("textbox", { name: "待测弹幕", exact: true })
    .fill("加Ｖ信");
  await button(dialog(ticking), "立即检测").click();
  await expect(dialog(ticking).locator(".sf-verdict")).toHaveText(
    "命中生效封禁",
  );
  const remaining = await ticking.evaluate(() => {
    const data = JSON.parse(localStorage.getItem("demo.admin.module1.v1"));
    return (
      data.safety.bans.find((b) => b.viewer === "SP-TEST-REVIEW").expires -
      Date.now()
    );
  });
  await ticking.clock.fastForward(remaining + 50);
  await expect(dialog(ticking).locator(".sf-verdict")).toHaveText(
    "过滤并自动封禁",
  );
  await expiryContext.close();
  await admin.keyboard.press("Escape");
  await button(
    admin.getByRole("row").filter({ hasText: "Contact · LINE / WeChat" }),
    "查看触发封禁",
  ).click();
  await expect(admin).toHaveURL(/admin\/bans\/.*ruleId=F-2/);
  await button(
    admin.getByRole("row").filter({ hasText: "SP-772019" }),
    "查看详情",
  ).click();
  await expect(dialog(admin)).toContainText("其他客户组织（无查看权限）");
  await expect(dialog(admin)).not.toContainText("C-011");
  await admin.keyboard.press("Escape");
  const banRow = admin.getByRole("row").filter({ hasText: "SP-TEST-REVIEW" });
  await button(banRow, "解封").click();
  await dialog(admin)
    .getByRole("textbox", { name: "解封原因", exact: true })
    .fill("Review completed");
  await button(dialog(admin), "解封").click();
  await expect(dialog(admin)).toHaveCount(0);
  await button(admin, "已手动解封").click();
  await expect(banRow).toBeVisible();
  await go(admin, "admin/audit", "&as=platform-admin");
  await expect(
    admin.getByRole("row").filter({ hasText: "规则自动封禁" }),
  ).toBeVisible();
  await go(admin, "admin/bans", "&as=platform-operator-unassigned");
  await expect(button(admin, "手动封禁观众")).toBeDisabled();
  await go(admin, "admin/words", "&as=agency-manager");
  await expect(button(admin, "在线检测模拟台")).toHaveCount(0);
  await expect(
    admin.getByRole("heading", { name: "平台违禁词库" }),
  ).toHaveCount(0);
  for (const locale of ["en-US", "ja-JP"]) {
    await admin.setViewportSize({ width: 390, height: 844 });
    await admin.emulateMedia({ colorScheme: "dark", reducedMotion: "reduce" });
    for (const route of [
      "admin/words",
      "admin/comments",
      "admin/bans",
      "web/word-rules",
    ]) {
      await go(
        admin,
        route,
        route.startsWith("admin/") ? "&as=platform-admin" : "",
        locale,
      );
      await expect(admin.locator(".sf-panel")).toBeVisible();
      assert(
        await admin.evaluate(
          () => document.documentElement.scrollWidth <= window.innerWidth,
        ),
        route + " overflows",
      );
    }
  }
  await go(admin, "admin/words", "&as=platform-admin");
  await admin.setViewportSize({ width: 320, height: 720 });
  await button(admin, "在线检测模拟台").click();
  const drawer = dialog(admin);
  await button(drawer, "英文整词边界").click();
  await button(drawer, "立即检测").click();
  await expect(drawer.locator(".sf-test-outcome")).toBeFocused();
  const runBounds = await button(drawer, "立即检测").boundingBox();
  assert(
    runBounds && runBounds.y >= 0 && runBounds.y + runBounds.height <= 720,
  );
  assert(await drawer.evaluate((n) => n.scrollWidth <= n.clientWidth));
  await admin.keyboard.press("Escape");
  const more = button(admin, "更多操作");
  await more.focus();
  await admin.keyboard.press("Enter");
  const menu = admin.locator(".sf-secondary-list");
  await expect(menu).toBeVisible();
  const bounds = await menu.boundingBox();
  assert(bounds && bounds.x >= 0 && bounds.x + bounds.width <= 320);
  await admin.keyboard.press("Tab");
  await expect(button(menu, "快捷批量录入")).toBeFocused();
  await admin.keyboard.press("Escape");
  await expect(more).toBeFocused();
  await expect(menu).toBeHidden();
  await more.click();
  await button(menu, "模板导入").click();
  await expect(dialog(admin)).toBeVisible();
  await admin.keyboard.press("Escape");
  await expect(more).toBeFocused();
  const languageContext = await browser.newContext({
    storageState: await context.storageState(),
  });
  const testPage = await languageContext.newPage();
  const dictionaryPage = await languageContext.newPage();
  await go(testPage, "admin/comments", "&as=platform-admin");
  await go(dictionaryPage, "admin/voice-settings", "&as=platform-admin");
  await button(testPage, "在线测试台").click();
  const simulator = dialog(testPage);
  const language = simulator.getByRole("combobox", { name: "直播语种" });
  await language.selectOption("en");
  await simulator.getByRole("textbox", { name: "待测弹幕" }).fill("scam");
  await button(simulator, "立即检测").click();
  await expect(simulator.locator(".sf-verdict")).toHaveText("仅过滤");
  // Exercise a changing dictionary in an independent, disposable browser profile.
  for (const disableAll of [false, true]) {
    await dictionaryPage.evaluate((all) => {
      const key = "demo.admin.module1.v1";
      const state = JSON.parse(localStorage.getItem(key));
      for (const lang of state.voices.languages)
        if (all || lang.code === "en") lang.enabled = false;
      localStorage.setItem(key, JSON.stringify(state));
    }, disableAll);
    if (disableAll) {
      await expect(language).toBeDisabled();
      await expect(language).toContainText("暂无已启用的直播语种");
      await expect(button(simulator, "立即检测")).toBeDisabled();
      await expect(simulator.locator(".sf-verdict")).toHaveCount(0);
    } else {
      await expect(language).not.toHaveValue("en");
      await expect(simulator.locator(".sf-verdict")).toHaveAttribute(
        "data-tone",
        "clear",
      );
    }
  }
  await languageContext.close();
  assert.deepEqual(errors, []);
  console.log(
    "Passed safety workspace conflicts, matching, CSV/Excel, pagination and selection, timed bans, scope, audit, keyboard navigation, localized mobile layouts and reduced motion.",
  );
} finally {
  await browser.close();
}
