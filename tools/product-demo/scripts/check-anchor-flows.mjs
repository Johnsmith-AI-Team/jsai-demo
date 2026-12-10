// Run against a served static export. Each run gets its own isolated browser context.
import { createRequire } from "node:module";
import assert from "node:assert/strict";
const { chromium, expect } = createRequire(
  new URL("../../../tests/e2e/package.json", import.meta.url),
)("@playwright/test");
const origin = process.env.E2E_PRODUCT_DEMO_URL ?? "http://localhost:3400";
const browser = await chromium.launch();
const context = await browser.newContext({
  viewport: { width: 1440, height: 1000 },
});
const admin = await context.newPage(),
  web = await context.newPage(),
  errors = [];
context.setDefaultTimeout(6500);
context.setDefaultNavigationTimeout(30000);
for (const p of [admin, web]) {
  p.on("pageerror", (e) => errors.push(e.message));
  p.on("console", (m) => {
    if (m.type() === "error" && !/Failed to load resource/.test(m.text()))
      errors.push(m.text());
  });
}
const btn = (p, name) => p.getByRole("button", { name, exact: true });
const dlg = (p) => p.getByRole("dialog").last();
const store = (p) =>
  p.evaluate(() => JSON.parse(localStorage.getItem("demo.admin.module1.v1")));
const go = (p, path, query = "", locale = "zh-CN") =>
  p.goto(
    origin +
      "/jsai-demo/" +
      locale +
      "/" +
      path +
      "/?presentation=1" +
      (path.startsWith("admin") && !query.includes("as=")
        ? "&as=platform-admin"
        : "") +
      query,
    { waitUntil: "domcontentloaded" },
  );
const home = "web/avatars",
  pub = "admin/publicAnchors",
  reviews = "admin/cloneReview";
async function confirm(p) {
  await btn(dlg(p), "确认").click();
  await expect(dlg(p)).not.toBeVisible();
}
async function submitSelection() {
  await btn(web, "下一步").click();
  await btn(web, "下一步").click();
  await web.getByLabel(/我确认已获得/).check();
  await btn(web, "提交审核").click();
}
async function createPublic(method, multi, name) {
  await go(admin, pub);
  await btn(admin, "新增公共主播").click();
  const d = dlg(admin);
  await d
    .getByRole("combobox", { name: "片段模式", exact: true })
    .selectOption(multi ? "multi" : "single");
  await d
    .getByRole("combobox", { name: "入库方式", exact: true })
    .selectOption(method);
  await d
    .getByRole("group", { name: "主播名称", exact: true })
    .getByRole("textbox")
    .first()
    .fill(name);
  await d
    .getByRole("group", { name: "主播简介", exact: true })
    .getByRole("textbox")
    .first()
    .fill("Presenter for product demonstrations.");
  await btn(d, "使用示例封面和试看").click();
  if (method === "video") {
    await btn(d, "示例主视频 · 185 秒").click();
    await d
      .getByRole("combobox", { name: "训练参数", exact: true })
      .selectOption("green");
    await btn(d, "测试抠绿预览").click();
    await expect(d.locator(".an-compare figure")).toHaveCount(2);
    await d.getByLabel("预览场景背景").check();
  } else if (multi) {
    await d.getByLabel("商汤任务 ID").fill(name);
    await btn(d, "按任务拉取片段").click();
  } else {
    await btn(d, "添加片段").click();
    await d.getByLabel("商汤模型 / 资源 ID").fill(name);
  }
  await btn(d, "保存").click();
  await expect(admin.getByRole("heading", { name, exact: true })).toBeVisible();
  await expect(btn(admin, "上架")).toBeEnabled({ timeout: 12000 });
  await expect(
    admin.locator("main").getByText("未上架", { exact: true }),
  ).toBeVisible();
  return new URL(admin.url()).searchParams.get("anchor");
}
try {
  const first = await createPublic("model", false, "Studio-A");
  await btn(admin, "升级为多片段").click();
  await btn(admin, "上架").click();
  await btn(admin, "追加扩充片段").click();
  await btn(dlg(admin), "不合格示例 · 120 秒").click();
  await btn(dlg(admin), "保存").click();
  await expect(dlg(admin)).not.toBeVisible();
  let h = (await store(admin)).anchors.public.find((h) => h.id === first);
  assert.equal(h.publish, "published");
  assert.equal(h.ready, "ready");
  assert.equal(h.clips.at(-1).status, "training");
  await expect(btn(admin, "单条下架")).toHaveCount(2, { timeout: 13000 });
  await btn(admin, "单条下架").first().click();
  assert.equal(
    (await store(admin)).anchors.public.find((h) => h.id === first).clips[0]
      .status,
    "ready",
  );
  await btn(admin, "单条下架").last().click();
  await createPublic("model", true, "Studio-Task");
  await createPublic("video", false, "Studio-Green");
  console.log(
    "Public model, task import, green training, publication and expansion passed",
  );
  await go(web, home);
  await btn(web, "选主播与播前检查").click();
  await web
    .getByRole("combobox", { name: "选择主播", exact: true })
    .selectOption("CA-003");
  await btn(web, "模拟开播检查").click();
  await expect(
    web.getByRole("status").filter({ hasText: "训练完成后才能开播" }),
  ).toBeVisible();
  const product = dlg(web).getByRole("checkbox").last();
  await product.click();
  await expect(product).not.toBeChecked();
  await expect(dlg(web).getByRole("combobox").last()).toBeDisabled();
  await go(admin, reviews, "&batch=AB-003");
  const rows = admin.locator("article.an-clip");
  for (let i = 0; i < 3; i++) await btn(rows.nth(i), "通过").click();
  await btn(rows.last(), "驳回").click();
  await dlg(admin).getByLabel("原因").fill("Motion blur");
  await confirm(admin);
  await btn(admin, "完成审核并退回修改").click();
  await confirm(admin);
  await go(web, home, "&anchor=CA-003");
  await expect(web.getByText(/本批 1 条驳回，3 条已通过/)).toBeVisible();
  const rejected = web.getByRole("row").filter({ hasText: "Motion blur" });
  await btn(rejected, "删除片段").click();
  await confirm(web);
  await btn(web, "重新提交审核").click();
  await submitSelection();
  await expect(web.locator("main")).toContainText("审核通过，待提训");
  const b = (await store(web)).anchors.clones.find((a) => a.id === "CA-003")
    .batches[0];
  await go(admin, reviews, "&batch=" + b.id);
  await admin.getByLabel("模拟训练结果").selectOption("asrError");
  await btn(admin, "提交商汤训练").click();
  await confirm(admin);
  await expect(web.locator("main")).toContainText("训练成功", {
    timeout: 13000,
  });
  await btn(web, "重新提取话术").first().click();
  await expect(btn(web, "复制话术").first()).toBeVisible({ timeout: 7500 });
  await expect(
    btn(web.getByRole("row").filter({ hasText: "studio-main" }), "删除片段"),
  ).toBeDisabled();
  await btn(web, "通知").click();
  await expect(web.getByText(/已完成 3 条片段训练/)).toBeVisible();
  await web.getByText(/已完成 3 条片段训练/).click();
  await expect(web).toHaveURL(/anchor=CA-003/);
  console.log(
    "Partial return, consent, reserved slots, ASR, notifications and live preflight passed",
  );
  await go(admin, reviews, "&batch=AB-002");
  const before = (await store(admin)).anchors.clones.find(
    (a) => a.id === "CA-002",
  ).batches[0];
  await btn(admin, "仅重试失败子批次").click();
  await expect(admin.locator(".an-heading")).toContainText("训练成功", {
    timeout: 13000,
  });
  const after = (await store(admin)).anchors.clones.find(
    (a) => a.id === "CA-002",
  ).batches[0];
  assert.deepEqual(after.jobs[0], before.jobs[0]);
  assert.equal(after.jobs[1].attempts, 2);
  await go(web, home, "&anchor=CA-001");
  await btn(web, "按文件名自动匹配 SKU").click();
  await confirm(web);
  await go(web, home);
  await btn(web, "更多操作 Lumière · Maya").click();
  await btn(dlg(web), "复制为新复刻主播").click();
  await dlg(web).getByLabel("主播名称").fill("Independent");
  await btn(dlg(web), "保存").click();
  await expect(web.getByRole("heading", { name: "Independent" })).toBeVisible();
  await go(web, home);
  await btn(web, "更多操作 Lumière · Liv").click();
  await expect(btn(dlg(web), "复制为新复刻主播")).toBeDisabled();
  await go(admin, reviews, "&as=agency-li&batch=AB-003");
  await expect(btn(admin, "通过")).toHaveCount(0);
  await expect(admin.locator("nav").getByText("公共主播库")).toHaveCount(0);
  for (const lang of ["en-US", "ja-JP"]) {
    await go(web, home, "", lang);
    await expect(web.locator(".an-card").first()).toBeVisible();
    assert.ok(!(await web.locator("main").innerText()).includes("anchor."));
  }
  console.log(
    "Failed-job retry, independent copy, agency scope and locales passed",
  );
  await go(admin, "admin/voice-settings");
  await admin.getByRole("tab", { name: "复刻主播默认限额" }).click();
  await admin.getByLabel("累计最多训练片段数", { exact: true }).fill("45");
  await admin.getByLabel("限额调整原因").fill("Market pilot");
  await btn(admin, "保存复刻限额").click();
  await expect
    .poll(async () => (await store(admin)).anchors.limits.train)
    .toBe(45);
  await go(admin, "admin/customers", "&customer=C-001&tab=capability");
  await admin
    .getByRole("combobox", { name: "复刻主播限额配置" })
    .selectOption("custom");
  await admin.getByLabel("累计最多训练片段数", { exact: true }).fill("80");
  await admin.getByLabel("限额调整原因").fill("Campaign capacity");
  await btn(admin, "保存复刻限额").click();
  await expect
    .poll(async () => (await store(admin)).anchors.overrides["C-001"]?.train)
    .toBe(80);
  await go(
    web,
    home,
    "&operator=platform-operator-a&workspace=C-001&source=platform-operator-a",
  );
  await btn(web, "创建复刻主播").click();
  await dlg(web).getByLabel("主播名称").fill("Batch-55");
  await btn(dlg(web), "保存").click();
  await expect(web.locator(".an-meters")).toContainText("0 / 80");
  await btn(web, "上传视频片段").click();
  await btn(dlg(web), "批量示例 · 55 条").click();
  await btn(web, "提交训练").click();
  await submitSelection();
  await expect
    .poll(async () => (await store(web)).anchors.clones[0].batches.length)
    .toBe(1);
  const big = (await store(web)).anchors.clones[0];
  await expect(web.locator("main")).toContainText("官方代运营（平台）");
  await go(
    admin,
    reviews,
    "&as=platform-operator-a&batch=" + big.batches[0].id,
  );
  await expect(admin.locator("main")).toContainText("不能审核本人提交的申请");
  await expect(btn(admin, "通过")).toHaveCount(0);
  await go(admin, reviews, "&batch=" + big.batches[0].id);
  await btn(admin, "全选").click();
  await btn(admin, "通过").first().click();
  await expect(admin.locator(".an-checklist li")).toHaveCount(8);
  await admin.getByRole("combobox", { name: "性别" }).selectOption("female");
  await admin.getByRole("combobox", { name: "训练参数" }).selectOption("mask");
  await btn(admin, "示例蒙版（含未匹配项）").click();
  await expect(admin.locator(".an-columns")).toContainText(
    "unmatched-mask.mp4",
  );
  await expect(btn(admin, "提交商汤训练")).toBeDisabled();
  await admin.getByRole("combobox", { name: "训练参数" }).selectOption("scene");
  await btn(admin, "应用参数").click();
  await admin.getByLabel("模拟训练结果").selectOption("timeout");
  await btn(admin, "提交商汤训练").click();
  await confirm(admin);
  await expect(btn(admin, "仅重试失败子批次")).toBeVisible({ timeout: 15000 });
  const split = (await store(admin)).anchors.clones[0].batches[0].jobs;
  assert.deepEqual(
    split.map((j) => j.clips.length),
    [28, 27],
  );
  await btn(admin, "仅重试失败子批次").click();
  await expect(admin.locator(".an-heading")).toContainText("训练成功", {
    timeout: 15000,
  });
  await go(web, home);
  await btn(web, "选主播与播前检查").click();
  async function switchHost(id) {
    await web.getByRole("combobox", { name: "选择主播" }).selectOption(id);
    const d = web.getByRole("dialog", { name: "选择主播", exact: true });
    if (await d.count()) await btn(d, "确认").click();
  }
  await switchHost("PA-202612-002");
  await expect(web.getByRole("combobox", { name: "搭配声音" })).toHaveValue(
    "PV-202611-001",
  );
  await web
    .getByRole("combobox", { name: "搭配声音" })
    .selectOption("PV-202611-002");
  await expect(web.getByText(/主播与声音性别不同/)).toBeVisible();
  await btn(web, "切回推荐搭配").click();
  await go(admin, "admin/publicVoices");
  const vr = admin.getByRole("row").filter({ hasText: "PV-202611-001" });
  await btn(vr, "下架").click();
  await dlg(admin).getByRole("textbox").fill("Voice retirement");
  await btn(dlg(admin), "下架").click();
  await expect(web.getByRole("combobox", { name: "搭配声音" })).toHaveValue("");
  await go(admin, pub);
  await expect(
    admin.getByRole("row").filter({ hasText: "PA-202612-002" }),
  ).toContainText("默认声音已下架");
  const row = admin.getByRole("row").filter({ hasText: "PA-202612-002" });
  await btn(row, "下架").click();
  await dlg(admin).getByLabel("原因").fill("Catalogue refresh");
  await confirm(admin);
  await btn(web, "模拟开播检查").click();
  await expect(
    web.getByRole("status").filter({ hasText: "所选主播或片段不可用" }),
  ).toBeVisible();
  await switchHost("CA-001");
  await btn(web, "模拟开播检查").click();
  await expect(
    web.getByRole("status").filter({ hasText: "校验通过" }),
  ).toBeVisible();
  await go(admin, reviews, "&tab=register");
  const maya = admin.getByRole("row").filter({ hasText: "CA-001" });
  await btn(maya, "切换口型").click();
  await btn(dlg(admin), "确认").click();
  await expect(dlg(admin)).toBeVisible();
  await btn(dlg(admin), "取消").click();
  await expect(dlg(admin)).not.toBeVisible();
  await btn(maya, "平台强制禁用").click();
  await dlg(admin).getByLabel("原因").fill("Compliance review");
  await confirm(admin);
  await expect(
    web.getByRole("status").filter({ hasText: "所选主播或片段不可用" }),
  ).toBeVisible();
  await btn(maya, "解除禁用").click();
  await dlg(admin).getByLabel("原因").fill("Review complete");
  await confirm(admin);
  await expect(
    web.getByRole("status").filter({ hasText: "校验通过" }),
  ).toBeVisible();
  const audit = (await store(admin)).log;
  assert.ok(
    [
      "anchor_limits",
      "anchor_override",
      "anchor_block",
      "anchor_unblock",
    ].every((action) => audit.some((e) => e.action === action)),
  );
  await go(admin, reviews, "&as=platform-operator-unassigned");
  await expect(admin.getByText("AB-003", { exact: true })).toHaveCount(0);
  await go(
    web,
    home,
    "&tab=public&operator=platform-operator-a&source=platform-operator-a&workspace=C-003",
  );
  await expect(
    web.getByRole("button", { name: "Ayu", exact: true }).first(),
  ).toBeVisible();
  await expect(
    web.getByRole("button", { name: "Niran", exact: true }),
  ).toHaveCount(0);
  await go(
    web,
    home,
    "&tab=public&operator=platform-operator-a&source=platform-operator-a&workspace=C-001",
  );
  await expect(
    web.getByRole("button", { name: "Niran", exact: true }).first(),
  ).toBeVisible();
  await go(web, home, "", "ja-JP");
  await web.setViewportSize({ width: 390, height: 844 });
  await web.emulateMedia({ colorScheme: "dark" });
  await expect(web.locator("html")).toHaveClass(/dark/);
  await expect(web.locator(".an-card").first()).toBeVisible();
  assert.ok(
    await web.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  );
  console.log(
    "Limits, 55-clip submission, mask checks, voice withdrawal, blocking, audit and narrow layout passed",
  );
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
