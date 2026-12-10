import { createRequire } from "node:module";
import { readFile } from "node:fs/promises";
import assert from "node:assert/strict";
const { chromium, expect } = createRequire(
  new URL("../../../tests/e2e/package.json", import.meta.url),
)("@playwright/test");
const origin = process.env.E2E_PRODUCT_DEMO_URL ?? "http://localhost:3400";
const browser = await chromium.launch(),
  ctx = await browser.newContext({ viewport: { width: 1440, height: 950 } });
ctx.setDefaultTimeout(9500);
const page = await ctx.newPage(),
  errors = [],
  external = [];
ctx.on("page", listen);
listen(page);
function listen(p) {
  p.on("pageerror", (e) => errors.push(e.message));
}
ctx.on("request", (r) => {
  if (
    /^https?:/.test(r.url()) &&
    new URL(r.url()).origin !== new URL(origin).origin
  )
    external.push(r.url());
});
const go = (p, actor = "platform-admin", locale = "en-US") =>
  p.goto(
    origin +
      "/jsai-demo/" +
      locale +
      "/admin/templates/?presentation=1&as=" +
      actor,
  );
const btn = (root, name) => root.getByRole("button", { name, exact: true });
const modal = () => page.getByRole("dialog").last();
const state = () =>
  page.evaluate(() =>
    JSON.parse(localStorage.getItem("demo.admin.module1.v1")),
  );
const editor = () => page.locator(".tpl-editor");
const savedRow = async () => {
  const id = new URL(page.url()).searchParams.get("editor");
  return (await state()).templates.items.find((r) => r.id === id);
};
try {
  await go(page);
  await expect(page.locator(".tpl-title-link")).toHaveCount(7);
  await page
    .getByRole("button", { name: "Play Harper", exact: true })
    .first()
    .click();
  await expect(
    page.getByRole("button", { name: "Pause Harper", exact: true }).first(),
  ).toBeVisible();
  await btn(page, "Import package").click();
  await btn(modal(), "Invalid SKU and asset path").click();
  await expect(btn(modal(), "Import as draft")).toBeDisabled();
  await expect(modal().getByText(/Remove product identifiers/)).toBeVisible();
  await btn(modal(), "Unknown font sample").click();
  await expect(modal().getByText(/Unknown font replaced/)).toBeVisible();
  await btn(modal(), "Import as draft").click();
  await expect(editor()).toBeVisible();
  await expect
    .poll(() =>
      page.evaluate(
        () =>
          Array.from(document.fonts).filter(
            (f) => f.family.includes("Template") && f.status === "loaded",
          ).length,
      ),
    )
    .toBe(4);
  await page.getByLabel("Sample product language").selectOption("id");
  await page.getByLabel("No price or promotion").check();
  await expect(editor().locator('[title="product_price"]')).toHaveCount(0);
  await page.getByLabel("Safe zone").selectOption("union_9_16");
  await expect(page.locator(".tpl-safe")).toBeVisible();
  await page.getByLabel("No price or promotion").uncheck();
  const host = page.locator('.tpl-hit[title="Host"]'),
    box = await host.boundingBox();
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 3);
  await page.mouse.down();
  await page.mouse.move(
    box.x + box.width / 2 + 25,
    box.y + box.height / 3 + 18,
    { steps: 4 },
  );
  await page.mouse.up();
  const handle = await page.locator(".h-e").boundingBox();
  await page.mouse.move(handle.x + 4, handle.y + 4);
  await page.mouse.down();
  await page.mouse.move(handle.x + 18, handle.y + 4, { steps: 4 });
  await page.mouse.up();
  await btn(editor(), "Save draft").click();
  await expect.poll(async () => (await savedRow()).revision).toBe(2);
  const v = (await savedRow()).draft,
    l = v.document.globalLayers[1];
  assert.notEqual(l.left, 252);
  assert.ok(Math.abs(l.width / l.height - 9 / 16) < 0.001);
  await btn(editor(), "Deselect").click();
  await btn(editor(), "Capture canvas as cover").click();
  await expect
    .poll(async () => (await savedRow()).draft.cover)
    .toMatch(/^asset-/);
  const r = await savedRow(),
    m = (await state()).templates.materials[r.draft.cover];
  assert.deepEqual([m.width, m.height], [1080, 1920]);
  const second = await ctx.newPage();
  await second.goto(page.url());
  await btn(second, "Save draft").click();
  await expect(editor().getByRole("alert")).toContainText("Another editor");
  await btn(editor(), "Save draft").click();
  await expect(editor().getByRole("alert")).toContainText("Another editor");
  await btn(editor(), "Load latest version").click();
  await second.close();
  await editor().getByLabel("More actions").selectOption("export");
  const nextDownload = page.waitForEvent("download");
  await btn(modal(), "Download").click();
  const file = await nextDownload;
  assert.ok(file.suggestedFilename().endsWith(".zip"));
  await expect(modal()).toHaveCount(0);
  await btn(editor(), "Back to library").click();
  await btn(page, "Import package").click();
  await modal()
    .locator("input[type=file]")
    .setInputFiles({
      name: "roundtrip.zip",
      mimeType: "application/zip",
      buffer: await readFile(await file.path()),
    });
  await btn(modal(), "Import as draft").click();
  await expect(editor()).toBeVisible();
  assert.deepEqual((await savedRow()).draft.document, r.draft.document);
  assert.equal((await savedRow()).draft.cover, r.draft.cover);
  await btn(editor(), "Back to library").click();
  await go(page, "platform-operator-a");
  await btn(page, "Extract from a live session").click();
  await modal()
    .getByLabel("Choose a session or paste its ID")
    .fill("LIVE-C011-01");
  await expect(btn(modal(), "Extract draft")).toBeDisabled();
  await modal()
    .getByLabel("Choose a session or paste its ID")
    .fill("LIVE-C001-01");
  await btn(modal(), "Extract draft").click();
  await expect(editor()).toBeVisible();
  const extracted = await savedRow();
  assert.equal(extracted.origin.source_org_id, "C-001");
  await go(page, "platform-observer");
  await expect(page.locator(".tpl-title-link")).toHaveCount(9 + 1);
  await expect(btn(page, "Create blank template")).toHaveCount(0);
  await page.locator(".tpl-title-link").first().click();
  await expect(editor()).toBeVisible();
  await expect(btn(editor(), "Save draft")).toHaveCount(0);
  await go(page);
  const first = page.getByRole("row").filter({ hasText: "TPL-202612-0001" });
  await first.getByRole("combobox").selectOption("metadata");
  await modal()
    .getByRole("combobox", { name: /^Recommended voice/ })
    .selectOption("");
  await modal()
    .getByRole("combobox", { name: /^Recommended host/ })
    .selectOption("PA-202612-002");
  await expect(
    modal().getByRole("combobox", { name: /^Recommended voice/ }),
  ).toHaveValue("PV-202611-001");
  await btn(modal(), "Save listing details").click();
  const assetsPage = await ctx.newPage();
  await assetsPage.goto(
    origin +
      "/jsai-demo/zh-CN/admin/publicVoices/?as=platform-admin&presentation=1",
  );
  await btn(
    assetsPage.getByRole("row").filter({ hasText: "PV-202611-001" }),
    "下架",
  ).click();
  await assetsPage
    .getByRole("dialog")
    .getByRole("textbox")
    .fill("Template availability check");
  await btn(assetsPage.getByRole("dialog"), "下架").click();
  await expect(first).toContainText("Unavailable partner");
  await expect(first.locator(".tpl-status")).toHaveText("Published");
  await assetsPage.goto(
    origin +
      "/jsai-demo/zh-CN/admin/publicAnchors/?as=platform-admin&presentation=1",
  );
  await btn(
    assetsPage.getByRole("row").filter({ hasText: "PA-202612-002" }),
    "下架",
  ).click();
  await assetsPage
    .getByRole("dialog")
    .getByLabel("原因")
    .fill("Template host availability check");
  await btn(assetsPage.getByRole("dialog"), "确认").click();
  await expect(first.locator(".tpl-warn")).toContainText(
    "Recommended host / Recommended voice",
  );
  await assetsPage.goto(
    origin +
      "/jsai-demo/en-US/admin/audit/?as=platform-admin&presentation=1",
  );
  await expect(
    assetsPage.getByRole("row").filter({ hasText: "TPL-202612-0001" }).first(),
  ).toContainText("Update listing details");
  await assetsPage.close();
  await go(page, "agency-manager");
  await expect(page.locator(".tpl-library")).toHaveCount(0);
  await expect(page.locator(".mg-empty")).toBeVisible();
  await go(page, "platform-admin", "ja-JP");
  await expect(btn(page, "空のテンプレートを作成")).toBeVisible();
  const mediaCount = () =>
    page.evaluate(async () => {
      const db = await new Promise((ok, fail) => {
        const req = indexedDB.open("demo.templates.media.v1");
        req.onsuccess = () => ok(req.result);
        req.onerror = () => fail(req.error);
      });
      try {
        return await new Promise((ok, fail) => {
          const request = db.transaction("files").objectStore("files").count();
          request.onsuccess = () => ok(request.result);
          request.onerror = () => fail(request.error);
        });
      } finally {
        db.close();
      }
    });
  assert.ok((await mediaCount()) > 0);
  await page.goto(
    origin + "/jsai-demo/zh-CN/admin/templates/?as=platform-admin",
  );
  await btn(page, "场景").click();
  await btn(modal(), "重置场景").click();
  await btn(modal(), "重置场景").click();
  await expect(page.locator(".tpl-title-link")).toHaveCount(7);
  await expect.poll(mediaCount).toBe(0);
  assert.deepEqual(errors, []);
  assert.deepEqual(external, []);
  console.log(
    "Template editor, audio, capture, package round trip, concurrency, permissions and locales passed.",
  );
} finally {
  await browser.close();
}
