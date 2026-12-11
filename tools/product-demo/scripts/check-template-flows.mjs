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
ctx.setDefaultNavigationTimeout(30000);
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
    { waitUntil: "domcontentloaded" },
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
  await expect(page.locator(".tpl-template-card")).toHaveCount(7);
  await btn(page, "Table").click();
  await expect(page).toHaveURL(/layout=table/);
  await expect(
    page.getByRole("table", { name: "Template library" }),
  ).toBeVisible();
  await page.getByLabel("Search by name or code").fill("TPL-202612-0001");
  await btn(page, "Gallery").click();
  await expect(page.locator(".tpl-template-card")).toHaveCount(1);
  await btn(page, "Preview TPL-202612-0001").click();
  await btn(modal(), "Open editor").click();
  const quickText = btn(editor().locator(".tpl-quick-add"), "Text");
  await quickText.click();
  await editor().locator('.tpl-hit[title="Text"]').dblclick();
  await expect(editor().locator("textarea[data-content-edit]")).toBeFocused();
  await editor().locator("textarea[data-content-edit]").fill("Live offer");
  await btn(editor(), "Audience preview").click();
  await expect(editor().locator(".tpl-hit")).toHaveCount(0);
  await page.keyboard.press("Delete");
  await page.keyboard.press("Escape");
  await expect(editor().locator("textarea[data-content-edit]")).toHaveValue(
    "Live offer",
  );
  await btn(editor(), "Back to library").click();
  await btn(modal(), "Confirm").click();
  await expect(page.locator(".tpl-template-card")).toHaveCount(1);
  await btn(page, "Clear filters").click();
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
  await expect(editor().locator('[title="Product price"]')).toHaveCount(0);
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
  await expect(btn(page, "Save draft")).toBeDisabled();
  await page.getByLabel("Safe zone").selectOption("shopee_9_16");
  await second.getByLabel("Safe zone").selectOption("tiktok_9_16");
  await btn(second, "Save draft").click();
  await expect(editor().getByRole("alert")).toContainText("Another editor");
  await expect(btn(editor(), "Save draft")).toBeDisabled();
  await btn(editor(), "Download local edits").click();
  const backup = page.waitForEvent("download");
  await btn(modal(), "Download").click();
  assert.ok((await backup).suggestedFilename().includes("-local-v"));
  await expect(modal()).toHaveCount(0);
  await btn(editor(), "Load latest version").click();
  await btn(modal(), "Confirm").click();
  await expect(page.getByLabel("Safe zone")).toHaveValue("tiktok_9_16");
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
  assert.deepEqual((await savedRow()).draft.document, {
    ...r.draft.document,
    safeZoneProfile: "tiktok_9_16",
  });
  assert.equal((await savedRow()).draft.cover, r.draft.cover);
  await btn(editor(), "Back to library").click();
  await go(page, "platform-operator-a");
  await btn(page, "Extract from a live session").click();
  await modal()
    .getByRole("combobox", {
      name: "Choose a session or paste its ID",
      exact: true,
    })
    .fill("LIVE-C011-01");
  await expect(btn(modal(), "Extract draft")).toBeDisabled();
  await modal()
    .getByRole("combobox", {
      name: "Choose a session or paste its ID",
      exact: true,
    })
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
  await btn(page, "Table").click();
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
  // Check recovery against an isolated scene after reset.
  await go(page);
  let failHost = true;
  await page.route("**/design/templates/host-poses.webp", async (route) => {
    if (failHost) await route.abort();
    else await route.continue();
  });
  const beauty = page.getByRole("article", { name: "TPL-202612-0001" });
  await beauty.locator(".tpl-title-link").click();
  await expect(page.locator(".tpl-stage-error")).toContainText("Host");
  const hasFrame = () =>
    page.locator(".tpl-stage canvas").evaluate((c) => {
      const sample = document.createElement("canvas");
      sample.width = 16;
      sample.height = 24;
      const ctx = sample.getContext("2d");
      ctx.drawImage(c, 0, 0, sample.width, sample.height);
      const pixels = ctx.getImageData(0, 0, sample.width, sample.height).data;
      return (
        pixels[3] === 255 &&
        pixels.some((p, i) => i % 4 === 0 && p !== pixels[0])
      );
    });
  await expect.poll(hasFrame).toBe(true);
  failHost = false;
  await btn(page, "Retry loading media").click();
  await expect(page.locator(".tpl-stage-error")).toHaveCount(0);
  await page.setViewportSize({ width: 390, height: 740 });
  const panes = page.locator(".tpl-pane-nav");
  await expect(panes).toBeVisible();
  assert.ok((await page.locator(".tpl-stage").boundingBox()).width > 200);
  await btn(panes, "Layers").click();
  await btn(page.locator(".tpl-side").first(), "Host").click();
  await btn(panes, "Properties").click();
  await expect(page.getByLabel("Layer name")).toHaveValue("Host");
  await btn(panes, "Canvas").click();
  await btn(page, "Simulation settings").click();
  await page.getByLabel("Sample host").selectOption("half_body");
  await btn(page, "Simulation settings").click();
  await expect(page.getByLabel("Sample host")).toBeHidden();
  await page.setViewportSize({ width: 1440, height: 950 });
  const stage = page.locator(".tpl-stage");
  const hit = stage.locator('[title="Host"]');
  const original = await hit.boundingBox();
  await page.mouse.move(
    original.x + original.width / 2,
    original.y + original.height / 3,
  );
  await page.mouse.down();
  await page.mouse.move(
    original.x + original.width / 2 + 35,
    original.y + original.height / 3 + 20,
    { steps: 3 },
  );
  await expect(stage).toHaveAttribute("data-moving", "true");
  await page.keyboard.press("Escape");
  await page.mouse.up();
  await expect(stage).toHaveAttribute("data-moving", "false");
  assert.deepEqual(await hit.boundingBox(), original);
  await expect(btn(page, "Save draft")).toBeDisabled();
  await btn(page, "Deselect").click();
  await editor().locator(".tpl-upload-fold summary").click();
  const cover = page.getByLabel("Upload 9:16 cover");
  await cover.setInputFiles({
    name: "empty.png",
    mimeType: "image/png",
    buffer: Buffer.alloc(0),
  });
  await expect(editor().getByRole("alert")).toContainText("matching extension");
  await expect(btn(page, "Load latest version")).toHaveCount(0);
  await btn(page, "Dismiss message").click();
  const beforeCapture = await state();
  await page.evaluate(() => {
    const set = Storage.prototype.setItem;
    Storage.prototype.setItem = function (k, v) {
      if (k === "demo.admin.module1.v1") {
        Storage.prototype.setItem = set;
        throw new DOMException("Storage full", "QuotaExceededError");
      }
      return set.call(this, k, v);
    };
  });
  await btn(editor(), "Capture canvas as cover").click();
  await expect(editor().getByRole("alert")).toBeVisible();
  await expect.poll(mediaCount).toBe(0);
  assert.deepEqual(await state(), beforeCapture);
  await btn(editor(), "Capture canvas as cover").click();
  await expect.poll(mediaCount).toBe(1);
  await expect(editor()).toHaveAttribute("aria-busy", "false");
  await page.getByLabel("Safe zone").selectOption("union_9_16");
  await expect(page.locator(".tpl-save-state")).toHaveText("Unsaved changes");
  await page.evaluate(() => history.back());
  await expect(modal()).toContainText("Leave editor");
  await page.keyboard.press("Escape");
  await expect(modal()).toHaveCount(0);
  await expect(page.getByLabel("Safe zone")).toHaveValue("union_9_16");
  await page.evaluate(() => history.back());
  await btn(modal(), "Confirm").click();
  await expect(page.locator(".tpl-library")).toBeVisible();
  await expect(beauty.locator(".tpl-title-link")).toBeFocused();
  await page.emulateMedia({ reducedMotion: "reduce", colorScheme: "dark" });
  const sale = page.getByRole("article", { name: "TPL-202612-0002" });
  await sale.locator(".tpl-title-link").click();
  await expect(btn(page, "Play canvas video")).toBeVisible();
  await expect.poll(hasFrame).toBe(true);
  const pixels = () =>
    stage.locator("canvas").evaluate((c) => c.toDataURL("image/jpeg", 0.25));
  const still = await pixels();
  await page.evaluate(
    () =>
      new Promise((ok) =>
        requestAnimationFrame(() => requestAnimationFrame(ok)),
      ),
  );
  assert.equal(await pixels(), still);
  const expectedCover = await stage
    .locator("canvas")
    .evaluate(async (canvas) => {
      const blob = await new Promise((ok) => canvas.toBlob(ok, "image/png"));
      const hash = await crypto.subtle.digest(
        "SHA-256",
        await blob.arrayBuffer(),
      );
      return Array.from(new Uint8Array(hash), (n) =>
        n.toString(16).padStart(2, "0"),
      ).join("");
    });
  await btn(page, "Play canvas video").click();
  await expect.poll(async () => (await pixels()) !== still).toBe(true);
  await btn(page, "Pause canvas video").click();
  await expect(btn(page, "Play canvas video")).toBeVisible();
  await btn(editor(), "Capture canvas as cover").click();
  await expect
    .poll(
      async () => {
        const row = await savedRow();
        const alert = await editor().getByRole("alert").allTextContents();
        if (alert.length) return alert.join(" ");
        const hash = (await state()).templates.materials[row?.draft?.cover]
          ?.sha256;
        return (
          hash ?? {
            busy: await editor().getAttribute("aria-busy"),
            revision: row?.revision,
          }
        );
      },
      { timeout: 20000 },
    )
    .toBe(expectedCover);
  assert.deepEqual(errors, []);
  assert.deepEqual(external, []);
  console.log(
    "Template editor, audio, capture, package round trip, concurrency, permissions and locales passed.",
  );
} finally {
  await browser.close();
}
