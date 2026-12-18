// Drives the real v4 builder in a browser: template picker, page settings, add block, preview, undo, code.
// Run with: npm run test:e2e:v4 (needs Playwright). Quill is served from node_modules because CDNs may be blocked.
const { chromium } = require("playwright");
const http = require("http"), fs = require("fs"), path = require("path"), assert = require("assert");
const root = path.resolve(__dirname, "../..");
const types = { ".html": "text/html", ".js": "text/javascript", ".mjs": "text/javascript", ".css": "text/css", ".json": "application/json", ".svg": "image/svg+xml" };
const server = http.createServer((req, res) => {
  const f = path.join(root, decodeURIComponent(req.url.split("?")[0]));
  if (!f.startsWith(root) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { "content-type": types[path.extname(f)] || "application/octet-stream" }); fs.createReadStream(f).pipe(res);
});
(async () => {
  await new Promise((r) => server.listen(0, r));
  const base = `http://localhost:${server.address().port}/v4/builder/index.html`;
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1400, height: 850 } });
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.route(/cdn\.jsdelivr\.net\/npm\/quill@2\.0\.2\/dist\//, (r) => {
    const f = path.join(root, "node_modules/quill/dist", r.request().url().split("/dist/")[1]);
    fs.existsSync(f) ? r.fulfill({ path: f }) : r.abort();
  });
  await page.route(/(cdnjs|youtube|heiw|cdn\.jsdelivr\.net\/(npm\/bootstrap|gh))/, (r) => r.abort());
  const step = async (name, fn) => { await fn(); console.log("ok -", name); };

  await step("picker shows templates with a thumbnail and a sentence each", async () => {
    await page.goto(base);
    const cards = page.locator(".template-card");
    assert.ok((await cards.count()) >= 8);
    assert.ok((await page.locator(".template-card svg").count()) >= 8);
    assert.equal(await page.locator("button.template-card:disabled").count(), 1);
  });
  await step("choosing a template opens page settings", async () => {
    await page.locator("button.template-card").first().click();
    assert.equal(await page.locator("#form-title").textContent(), "Page settings");
    assert.equal(await page.locator("body.view-picker").count(), 0);
  });
  await step("typing the title updates the preview without losing focus", async () => {
    const title = page.getByLabel("Page title");
    await title.fill("Test page");
    await page.waitForTimeout(700);
    assert.ok(await title.evaluate((e) => e === document.activeElement));
    assert.match(await page.frameLocator("iframe").locator("body").innerText(), /Test page/);
  });
  await step("add block opens the library and adds a section", async () => {
    await page.getByRole("button", { name: /add block/i }).first().click();
    assert.ok((await page.locator(".library-block svg").count()) >= 3);
    await page.locator(".library-block", { hasText: /^Section/ }).first().click();
    assert.equal(await page.locator("#form-title").textContent(), "Section");
  });
  await step("undo removes it and redo brings it back", async () => {
    await page.getByRole("button", { name: "Undo", exact: true }).click();
    assert.equal(await page.locator("#form-title").textContent(), "Page settings");
    await page.getByRole("button", { name: "Redo", exact: true }).click();
    assert.ok(await page.locator(".outline-item", { hasText: "New section" }).count());
  });
  await step("the page survives a reload", async () => {
    await page.reload();
    assert.ok(await page.locator(".outline-item", { hasText: "New section" }).count());
  });
  await step("get code shows checks and clean code", async () => {
    await page.getByRole("button", { name: "Get code" }).click();
    const code = await page.locator("dialog textarea").first().inputValue();
    assert.ok(code.includes("data-base-version") && !code.includes("<!--ytd:"));
  });
  await step("a Programme page has fixed, pre-filled sections and builds the links under the banner", async () => {
    await page.keyboard.press("Escape"); // close the Get code dialog from the step before
    await page.locator("#menu-project summary").click();
    await page.locator("#new-page").click();
    await page.locator("button.template-card", { hasText: "Programme page" }).click();
    assert.equal(await page.locator("#form-title").textContent(), "Page settings");
    assert.equal(await page.locator(".outline-root > li > .outline-item").count(), 12);
    assert.equal(await page.locator(".add-block--page").count(), 0);
    await page.locator(".outline-item", { hasText: "What is the programme format?" }).click();
    assert.equal(await page.getByRole("button", { name: "Remove" }).count(), 0);
    await page.getByRole("button", { name: "Get code" }).click();
    const code = await page.locator("dialog textarea").first().inputValue();
    assert.ok(code.includes("subnav--sticky") && code.includes('<section id="structure">'));
  });
  await step("the Welsh translation view lists sentences, takes Welsh, and builds the Welsh page", async () => {
    await page.keyboard.press("Escape");
    await page.getByRole("button", { name: "Welsh translation" }).click();
    assert.ok((await page.locator(".tr-row").count()) > 10);
    const row = page.locator(".tr-row", { hasText: "Back to Top" }).first();
    await row.locator("textarea").fill("Yn ôl i'r brig");
    assert.ok(await row.evaluate((e) => e.dataset.state === "done"));
    assert.equal(await page.locator(".tr-paste").count(), 0, "there is no bulk paste");
    assert.ok((await page.locator(".tr-grouphead").count()) >= 3, "sentences are grouped by page section");
    assert.equal(await page.locator(".tr-grouphead", { hasText: "Top of the page" }).count(), 1);
    assert.ok(await page.evaluate(() => document.documentElement.scrollHeight <= innerHeight), "the page itself does not scroll or leave empty space below the builder");
    await page.getByRole("button", { name: "Get Welsh code" }).click();
    const cy = await page.locator("dialog textarea").first().inputValue();
    assert.ok(cy.includes('lang="cy"') && cy.includes("Yn ôl i'r brig") && !cy.includes("<!--ytd:"));
    await page.keyboard.press("Escape");
    await page.getByRole("button", { name: "Edit", exact: true }).click();
    assert.equal(await page.locator("#translate").isHidden(), true);
  });
  assert.deepEqual(errors, []);
  await browser.close(); server.close();
})().catch((e) => { console.error(e); process.exit(1); });
