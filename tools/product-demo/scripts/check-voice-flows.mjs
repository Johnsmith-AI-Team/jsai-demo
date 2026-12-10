// Run against the local dev server or a served static export using the repo's existing browser tooling.
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
const { chromium, expect } = createRequire(
  new URL("../../../tests/e2e/package.json", import.meta.url),
)("@playwright/test");
const origin = process.env.E2E_PRODUCT_DEMO_URL || "http://localhost:3400";
const url = (path) => new URL("/jsai-demo/zh-CN/" + path, origin).href;
const sample = fileURLToPath(
  new URL("../public/design/voices/source-zh.wav", import.meta.url),
);
const button = (page, name) => page.getByRole("button", { name, exact: true });
const browser = await chromium.launch();
const errors = [];
try {
  const context = await browser.newContext({
    viewport: { width: 1366, height: 768 },
  });
  context.setDefaultTimeout(12000);
  context.setDefaultNavigationTimeout(45000);
  context.on("page", (page) =>
    page.on("pageerror", (error) => errors.push(error.message)),
  );
  const [web, admin, member] = await Promise.all([
    context.newPage(),
    context.newPage(),
    context.newPage(),
  ]);
  const form = web.getByRole("dialog"),
    dialog = admin.getByRole("dialog");
  // Check the recording store, including files that would be orphaned by failed transactions.
  async function files() {
    return web.evaluate(async () => {
      const dbName = "product-demo.voice-recordings";
      if (!(await indexedDB.databases()).some((db) => db.name === dbName))
        return 0;
      return new Promise((resolve, reject) => {
        const req = indexedDB.open(dbName);
        req.onerror = () => reject(req.error);
        req.onsuccess = () => {
          const db = req.result;
          const count = db.transaction("clips").objectStore("clips").count();
          count.onsuccess = () => resolve(count.result);
          count.onerror = () => reject(count.error);
          db.close();
        };
      });
    });
  }
  await web.goto(
    url(
      "web/?operator=platform-operator-a&workspace=C-001&source=platform-operator-a",
    ),
  );
  await web.getByRole("button", { name: /提交定制声音申请/ }).click();
  await form.getByRole("textbox", { name: /声音名称/ }).fill("海岸导览");
  await form.getByRole("radio", { name: "女声" }).check();
  await form.locator('input[type="file"]').setInputFiles(sample);
  await expect(form.getByTestId("voice-original")).toBeVisible();
  await expect(button(form, "提交审核")).toBeDisabled();
  expect(await files()).toBe(0);
  await form.getByRole("checkbox").check();
  await web.evaluate(() => {
    const original = Storage.prototype.setItem;
    Storage.prototype.setItem = function (key, value) {
      if (key === "demo.admin.module1.v1") {
        Storage.prototype.setItem = original;
        throw new DOMException("test", "QuotaExceededError");
      }
      return original.call(this, key, value);
    };
  });
  await button(form, "提交审核").click();
  await expect(form.getByRole("alert")).toBeVisible();
  expect(await files()).toBe(0);
  await button(form, "提交审核").click();
  await expect(web.getByTestId("voice-detail")).toBeVisible();
  expect(await files()).toBe(1);
  const id = new URL(web.url()).searchParams.get("request");
  await Promise.all([
    admin.goto(url("admin/voice-review/?as=platform-operator-a&request=" + id)),
    member.goto(url("web/voices/?request=" + id)),
  ]);
  await expect(button(admin, "通过并提交训练")).toBeDisabled();
  await expect(member.getByRole("main")).toContainText("官方代运营（平台）");
  await expect(member.getByRole("main")).not.toContainText("运营 A");
  await admin.goto(url("admin/voice-review/?as=platform-admin&request=" + id));
  const source = admin.getByTestId("voice-original");
  await expect(source.getByRole("link")).toHaveAttribute("href", /^blob:/);
  const seek = source.getByRole("slider");
  await seek.press("ArrowRight");
  await expect(seek).toHaveValue("0.1");
  await source.getByRole("button").click();
  await expect(source).toHaveAttribute("data-playing", "true");
  await button(admin, "驳回申请").click();
  await expect(button(dialog, "确认驳回")).toBeDisabled();
  await dialog.getByRole("textbox").fill("请确认录音语种");
  await button(dialog, "确认驳回").click();
  await button(web, "修改并重新提交").click();
  await expect(form.getByRole("checkbox")).not.toBeChecked();
  await form.getByRole("textbox", { name: /声音名称/ }).fill("海岸导览二号");
  await form.getByRole("checkbox").check();
  await button(form, "提交审核").click();
  await expect(web.locator(".v-attempt")).toHaveCount(2);
  expect(await files()).toBe(1);
  await button(web, "撤回申请").click();
  await button(form, "撤回申请").click();
  await expect(web.locator(".v-person")).toContainText("已撤回");
  await admin.goto(url("admin/resources/"));
  await button(admin, "全部变动流水").click();
  await expect(admin.getByRole("main")).toContainText("海岸导览二号");
  console.log(
    "✓ 提交失败回滚、代运营脱敏、禁止自审、原音定位、驳回重提、撤回与流水",
  );
  await admin.goto(url("admin/publicVoices/"));
  await button(admin, "新增公共声音").click();
  const provider = dialog.getByRole("textbox").first();
  await provider.fill("demo_US_1");
  await expect(button(dialog, "保存")).toBeDisabled();
  await provider.fill("demo_review_check");
  await dialog.getByRole("radio", { name: "上传素材训练" }).check();
  await button(dialog, "示例 MP4").click();
  await dialog.getByRole("radio", { name: "录入供应商音色" }).check();
  await expect(provider).toHaveValue("demo_review_check");
  await admin.setViewportSize({ width: 320, height: 760 });
  await admin.emulateMedia({ reducedMotion: "reduce" });
  const sections = dialog.locator(".vm-section-nav button");
  for (const index of [1, 2, 0, 3]) {
    await sections.nth(index).click();
    await expect(sections.nth(index)).toHaveAttribute(
      "aria-current",
      "location",
    );
    await expect(
      dialog.locator("[data-editor-section]").nth(index),
    ).toBeInViewport();
  }
  await dialog.getByRole("radio", { name: "指定客户与客户组" }).check();
  await expect(button(dialog, "保存")).toBeDisabled();
  await dialog.getByRole("checkbox", { name: "东南亚美妆大客组" }).check();
  await expect(sections.last()).toHaveAttribute("aria-current", "location");
  await admin.setViewportSize({ width: 1366, height: 768 });
  await admin.emulateMedia({ reducedMotion: "no-preference" });
  const reach = dialog.locator(".vm-reach");
  const initial = await reach.innerText();
  await dialog.getByRole("searchbox").fill("C-001");
  await dialog.getByRole("checkbox", { name: /星河美妆/ }).check();
  await expect(reach).toHaveText(initial);
  await dialog.getByRole("searchbox").fill("C-011");
  await dialog.getByRole("checkbox", { name: /北辰数码/ }).check();
  await expect(reach).not.toHaveText(initial);
  await button(dialog, "取消").click();
  await button(dialog, "放弃修改").click();
  await expect(dialog).toHaveCount(0);
  console.log("✓ 录入方式切换、供应商去重、客户组与组织可见范围合并");
  await admin.goto(url("admin/voice-review/"));
  await button(admin, "午间选品").click();
  const visited = new Set([admin.url()]);
  for (let i = 0; i < 2; i++) {
    const before = admin.url();
    await button(admin, "下一条待办").click();
    await expect(admin).not.toHaveURL(before);
    visited.add(admin.url());
  }
  expect(visited.size).toBe(3);
  await button(admin, "返回审核列表").click();
  await admin.getByRole("tab").last().click();
  await expect(admin).toHaveURL(/tab=all/);
  await admin.reload({ waitUntil: "domcontentloaded" });
  await expect(admin.getByRole("tab").last()).toHaveAttribute(
    "aria-selected",
    "true",
  );
  await web.locator(".review-launch").click();
  await button(form, "重置场景").click();
  await button(form, "重置场景").click();
  await expect.poll(files).toBe(0);
  console.log("✓ 审核队列遍历、刷新保留页签、场景重置清理上传素材");

  // Some simple static servers answer Range with the entire file and HTTP 200.
  const linear = await context.newPage();
  await linear.route("**/design/voices/*.mp3", (route) =>
    route.fulfill({
      path: fileURLToPath(
        new URL("../public/design/voices/zh.mp3", import.meta.url),
      ),
      contentType: "audio/mpeg",
      status: 200,
    }),
  );
  await linear.goto(url("web/voices/?request=VT-1124-031"));
  const audio = linear.getByTestId("voice-transport").first();
  await audio.locator(".v-disc").click();
  await expect(audio).toHaveAttribute("data-playing", "true");
  await expect(audio.getByRole("slider")).toBeDisabled();
  await expect(audio.getByRole("status")).toContainText("仅支持顺序播放");
  await audio.locator(".v-disc").click();
  await expect(audio).toHaveAttribute("data-playing", "false");
  await web.goto(url("web/voices/"));
  const search = web.getByRole("main").getByRole("searchbox");
  await search.fill("日和");
  await web.getByRole("tab", { name: "公共声音库" }).click();
  await expect(search).toHaveValue("");
  await search.fill("Harper");
  await expect(web.locator(".v-public .v-row")).toHaveCount(1);
  await button(web, "收藏 Harper").click();
  await button(web, "仅看已收藏").click();
  await web.getByRole("tab", { name: "我的定制声音" }).click();
  await expect(search).toHaveValue("日和");
  await web.getByRole("button", { name: /日和.*查看原因/ }).click();
  await expect(
    web
      .getByTestId("voice-detail")
      .getByRole("button", { name: "修改并重新提交" }),
  ).toBeVisible();
  await button(web, "返回我的声音").click();
  await web.getByRole("tab", { name: "公共声音库" }).click();
  await expect(search).toHaveValue("Harper");
  await expect(button(web, "仅看已收藏")).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await button(web, "取消收藏 Harper").click();
  await expect(button(web, "浏览公共声音")).toBeVisible();
  await button(web, "浏览公共声音").click();
  await expect(search).toHaveValue("");
  await admin.goto(url("admin/publicVoices/"));
  await admin.getByRole("button", { name: /^试听异常/ }).click();
  await expect(admin.getByRole("table").locator("tbody tr")).toHaveCount(1);
  await expect(admin.getByRole("table")).toContainText("Rizky");
  await admin.getByRole("button", { name: /^就绪未上架/ }).click();
  await expect(admin.getByRole("combobox", { name: "上架状态" })).toHaveValue(
    "unpublished",
  );
  await admin.goto(url("admin/voice-review/"));
  await admin
    .getByRole("group", { name: "申请状态" })
    .getByRole("button", { name: /待运营处理/ })
    .click();
  await button(admin, "处理首条待办").click();
  await expect(admin.getByTestId("review-detail")).toContainText("午间选品");
  await expect(admin.getByTestId("voice-original")).toBeVisible();
  await admin.goto(url("admin/voice-review/?as=agency-wang"));
  await expect(button(admin, "处理首条待办")).toHaveCount(0);
  await admin.goto(url("admin/voice-settings/?as=platform-admin"));
  await admin.getByRole("main").getByRole("searchbox").fill("zh-CN");
  const dictionaryRow = admin.getByRole("table").locator("tbody tr");
  await expect(dictionaryRow).toHaveCount(1);
  await dictionaryRow.locator("summary").press("Enter");
  await expect(dictionaryRow.locator("details p")).toBeVisible();
  console.log("✓ 跨页签保留筛选、收藏空态、驳回入口、后台快捷筛选与语种文案");
  expect(errors).toEqual([]);
  console.log("✓ 不支持分段读取时可正常播放和暂停，并提示无法跳转");
} finally {
  await browser.close();
}
