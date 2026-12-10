import assert from "node:assert/strict";
import { createRequire } from "node:module";

const { chromium, expect } = createRequire(
  new URL("../../../tests/e2e/package.json", import.meta.url),
)("@playwright/test");
const origin = process.env.E2E_PRODUCT_DEMO_URL ?? "http://localhost:3400";
const browser = await chromium.launch();
const go = (page, route, locale = "zh-CN", actor = "platform-admin") =>
  page.goto(
    origin +
      "/jsai-demo/" +
      locale +
      "/" +
      route +
      "/?presentation=1&as=" +
      actor,
  );
const button = (root, name) => root.getByRole("button", { name, exact: true });
const combo = (root, name) => root.getByRole("combobox", { name, exact: true });
const menu = (page) => page.locator(".demo-choice-popup:popover-open");
const modal = (page) => page.getByRole("dialog").last();
async function choose(page, control, query, value) {
  await control.click();
  const popup = menu(page);
  const search = popup.getByRole("combobox");
  await expect(search).toBeFocused();
  await search.fill(query);
  await expect(popup.getByRole("option")).toHaveCount(1);
  await search.press("Enter");
  await expect(control).toHaveValue(value);
  await expect(popup).toHaveCount(0);
}
async function checkBounds(page) {
  const b = await menu(page).boundingBox();
  const { width, height } = page.viewportSize();
  assert.ok(
    b &&
      b.x >= 0 &&
      b.y >= 0 &&
      b.x + b.width <= width + 1 &&
      b.y + b.height <= height + 1,
  );
}
try {
  const page = await browser.newPage({
    viewport: { width: 1280, height: 860 },
  });
  await go(page, "admin/words");
  await button(page, "在线检测模拟台").click();
  const dialog = modal(page),
    country = combo(dialog, "国家 / 地区");
  await choose(page, country, "　ｍｙ　", "MY");
  await expect(country).toBeFocused();
  await country.press("ArrowDown");
  const search = menu(page).getByRole("combobox");
  await search.fill("找不到的地区");
  await expect(menu(page).getByRole("status")).toHaveText("没有匹配的选项");
  await search.press("Enter");
  await expect(menu(page)).toBeVisible();
  await search.press("Escape");
  await expect(country).toHaveValue("MY");
  await expect(dialog).toBeVisible();
  await country.click();
  await search.fill("日本");
  await menu(page).getByRole("option").click();
  await expect(country).toHaveValue("JP");
  const platform = combo(dialog, "平台");
  await platform.press("Space");
  await expect(menu(page).getByRole("combobox")).toHaveCount(0);
  await page.keyboard.press("End");
  await page.keyboard.press("Enter");
  await expect(platform).toHaveValue("TikTok");
  await platform.click();
  await page.keyboard.press("Tab");
  await expect(menu(page)).toHaveCount(0);
  await expect(country).toBeFocused();
  await choose(page, combo(dialog, "客户组织"), "c-001", "C-001");
  await page.keyboard.press("Escape");
  await button(page, "新增违禁词").click();
  for (const field of ["词条内容", "建议替换词", "规则来源与备注"]) {
    const element = dialog.getByRole("textbox", { name: field });
    for (const side of ["top", "right", "bottom", "left"]) {
      await expect(element).toHaveCSS("border-" + side + "-style", "solid");
      await expect(element).toHaveCSS("border-" + side + "-width", "1px");
    }
  }
  const required = dialog.getByRole("textbox", { name: "词条内容" });
  assert.ok(await required.evaluate((e) => e.validity.valueMissing));
  await go(page, "admin/templates", "en-US", "platform-operator-a");
  await button(page, "Extract from a live session").click();
  const session = combo(dialog, "Choose a session or paste its ID");
  await session.fill("LIVE-C011-01");
  await expect(button(dialog, "Extract draft")).toBeDisabled();
  await expect(menu(page).getByRole("status")).toHaveText(
    "No matching options",
  );
  await session.fill("c001-01");
  await menu(page).getByRole("option").click();
  await expect(session).toHaveValue("LIVE-C001-01");
  await expect(button(dialog, "Extract draft")).toBeEnabled();
  await go(page, "web/avatars");
  await page.getByRole("button", { name: /选主播与/ }).click();
  const host = combo(page, "选择主播");
  await host.click();
  await menu(page).getByRole("combobox").fill("pa-202612-002");
  await menu(page).getByRole("option").click();
  const confirm = page.getByRole("dialog", { name: "选择主播", exact: true });
  if (await confirm.count()) await button(confirm, "确认").click();
  await expect(host).toHaveValue("PA-202612-002");
  await choose(page, combo(page, "搭配声音"), "pv-202611-002", "PV-202611-002");
  await go(page, "admin/words", "ja-JP");
  await button(page, "原稿を検査").click();
  const japaneseCountry = combo(modal(page), "国・地域");
  await japaneseCountry.click();
  const japaneseSearch = menu(page).getByRole("combobox", {
    name: "名前またはIDで検索",
  });
  await japaneseSearch.fill("日本");
  await japaneseSearch.dispatchEvent("keydown", {
    key: "Enter",
    isComposing: true,
  });
  await expect(menu(page)).toBeVisible();
  await japaneseSearch.press("Enter");
  await expect(japaneseCountry).toHaveValue("JP");
  await page.close();

  const mobile = await browser.newPage({
    viewport: { width: 390, height: 720 },
    hasTouch: true,
    isMobile: true,
    colorScheme: "dark",
    reducedMotion: "reduce",
  });
  await go(mobile, "admin/words");
  await button(mobile, "在线检测模拟台").tap();
  const mobileCountry = combo(modal(mobile), "国家 / 地区");
  await mobileCountry.tap();
  await checkBounds(mobile);
  assert.equal(
    await mobileCountry.evaluate(
      (e) => CSS.supports("selector(:open)") && e.matches(":open"),
    ),
    false,
  );
  await expect(menu(mobile)).toHaveCSS("animation-name", "none");
  await menu(mobile).getByRole("combobox").fill("JP");
  await menu(mobile).getByRole("option").tap();
  await expect(mobileCountry).toHaveValue("JP");
  console.log(
    "Form controls passed · search, selection, form validation, keyboard, touch and viewport bounds",
  );
} finally {
  await browser.close();
}
