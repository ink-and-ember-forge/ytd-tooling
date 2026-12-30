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

  const clickup = [];
  await page.route(/clickup\.com/, (r) => { clickup.push(r.request().url()); r.fulfill({ body: "", contentType: r.request().resourceType() === "script" ? "text/javascript" : "text/html" }); });
  await step("Suggest an improvement opens the ClickUp form, on both builder screens", async () => {
    for (const address of [base, base.replace("index.html", "footer.html")]) {
      await page.goto(address);
      const button = page.locator(".topbar-actions").getByRole("button", { name: "Suggest an improvement" });
      await button.waitFor();
      const before = clickup.length;
      assert.equal(await page.locator(".feedback-dialog").count(), 0, "nothing is loaded before it is opened");
      await button.click();
      assert.match(await page.locator(".feedback-dialog[open] iframe").getAttribute("src"), /^https:\/\/forms\.clickup\.com\//);
      await page.waitForTimeout(200);
      assert.ok(clickup.length > before);
      await page.keyboard.press("Escape");
      assert.ok(await page.locator(".feedback-dialog").isHidden());
    }
  });

  await step("picker shows templates with a thumbnail and a sentence each", async () => {
    await page.goto(base);
    const cards = page.locator(".template-card");
    await cards.first().waitFor();
    assert.ok((await cards.count()) >= 8);
    assert.ok((await page.locator(".template-card svg").count()) >= 8);
    assert.equal(await page.locator("button.template-card:disabled").count(), 0, "every template is built");
  });
  await step("choosing a template opens page settings", async () => {
    await page.locator("button.template-card").first().click();
    assert.equal(await page.locator("#form-title").textContent(), "Page settings");
    assert.equal(await page.locator("body.view-picker").count(), 0);
  });
  await step("typing waits for a pause before the preview redraws (once), and does not lose focus", async () => {
    const title = page.getByLabel("Page title");
    await page.waitForTimeout(800); // let the first drawing of the preview finish loading, so it is not counted
    const mark = () => page.evaluate(() => { window.__draws = 0; if (!window.__drawCounter) { window.__drawCounter = true; document.querySelector(".preview-frame").addEventListener("load", () => window.__draws++); } });
    await mark();
    await title.click();
    await page.keyboard.type("Test page", { delay: 120 }); // a steady stream of keys, each under a second apart
    await page.waitForTimeout(600);
    assert.equal(await page.evaluate(() => window.__draws), 0, "the preview does not redraw while keys are still arriving");
    assert.equal(await page.locator(".preview-pending").isVisible(), true, "and says it is waiting");
    assert.doesNotMatch(await page.frameLocator("iframe").locator("body").innerText(), /Test page/);
    await page.waitForTimeout(1300); // 1.5 seconds after the last key
    assert.equal(await page.evaluate(() => window.__draws), 1, "after the pause it redraws once");
    assert.equal(await page.locator(".preview-pending").isVisible(), false);
    assert.ok(await title.evaluate((e) => e === document.activeElement));
    assert.match(await page.frameLocator("iframe").locator("body").innerText(), /Test page/);
  });
  await step("automatic updates can be turned off: the preview then changes only when Refresh preview is pressed", async () => {
    const auto = page.getByLabel("Update automatically");
    const mark = () => page.evaluate(() => { window.__draws = 0; if (!window.__drawCounter) { window.__drawCounter = true; document.querySelector(".preview-frame").addEventListener("load", () => window.__draws++); } });
    assert.equal(await auto.isChecked(), true);
    assert.equal(await page.locator(".preview-reload").isVisible(), false);
    await auto.uncheck();
    assert.equal(await page.locator(".preview-reload").isVisible(), true);
    await mark();
    await page.getByLabel("Page title").fill("Changed while paused");
    await page.waitForTimeout(2200);
    assert.equal(await page.evaluate(() => window.__draws), 0, "nothing redraws by itself");
    assert.equal(await page.locator(".preview-pending").textContent(), "Changes not shown yet");
    assert.doesNotMatch(await page.frameLocator("iframe").locator("body").innerText(), /Changed while paused/);
    await page.getByRole("button", { name: "Refresh preview" }).click();
    await page.waitForTimeout(600);
    assert.equal(await page.evaluate(() => window.__draws), 1);
    assert.match(await page.frameLocator("iframe").locator("body").innerText(), /Changed while paused/);
    assert.equal(await page.locator(".preview-pending").isVisible(), false);
    // pending changes are drawn when the tick box comes back on, and the choice is remembered
    await page.getByLabel("Page title").fill("Back on");
    await auto.check();
    await page.waitForTimeout(700);
    assert.match(await page.frameLocator("iframe").locator("body").innerText(), /Back on/);
    assert.equal(await page.locator(".preview-reload").isVisible(), false);
    await page.getByLabel("Page title").fill("Test page");
    await page.waitForTimeout(2200);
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
    await page.locator(".outline-item", { hasText: "New section" }).first().waitFor();
  });
  await step("get code shows checks and clean code", async () => {
    await page.getByRole("button", { name: "Get code" }).click();
    const code = await page.locator("dialog.export textarea").first().inputValue();
    assert.ok(code.includes("data-base-version") && !code.includes("<!--ytd:"));
  });
  await step("resource cards have a new-tab tick box and a file size; Picture with text can show a video; the code uses the one new-tab link", async () => {
    await page.keyboard.press("Escape"); // close the Get code dialog
    const code = async () => {
      await page.getByRole("button", { name: "Get code" }).click();
      const text = await page.locator("dialog.export textarea").first().inputValue();
      await page.keyboard.press("Escape");
      return text;
    };
    await page.locator(".outline-item", { hasText: "New section" }).click();
    await page.getByRole("button", { name: /add block/i }).last().click();
    await page.locator(".library-block", { hasText: /^Resource cards/ }).first().click();
    assert.equal(await page.getByLabel("Open in a new tab").count(), 1, "the card has the tick box");
    assert.equal(await page.getByLabel("File size (optional)").count(), 1);
    assert.doesNotMatch(await code(), /card__title"[^>]*target/, "a card stays in the same tab until it is ticked");
    await page.getByLabel("File size (optional)").fill("PDF, 584KB");
    await page.getByLabel("Open in a new tab").check();
    const withCard = await code();
    assert.match(withCard, /<a [^>]*class="stretched-link card__title"[^>]*target="_blank"/);
    assert.match(withCard, /<strong>Card title<span class="visually-hidden"> \(opens in a new tab\)<\/span><i [^>]*button-icon[^>]*><\/i><\/strong><span class="file-size">\(PDF, 584KB\)<\/span>/);
    assert.doesNotMatch(withCard, /aria-label="Card title"/);
    assert.doesNotMatch(withCard, /<span><\/span>/, "no empty detail span");

    await page.locator(".outline-item", { hasText: "New section" }).click();
    await page.getByRole("button", { name: /add block/i }).last().click();
    await page.locator(".library-block", { hasText: /^Picture with text/ }).first().click();
    assert.equal(await page.getByLabel("Video title").isVisible(), false, "no video, no video title box");
    await page.getByLabel("YouTube video address (optional)").fill("https://www.youtube.com/watch?v=abc123XYZ_-");
    assert.equal(await page.getByLabel("Video title").isVisible(), true);
    await page.getByLabel("Video title").fill("Welcome to the programme");
    const withVideo = await code();
    assert.match(withVideo, /<div class="image-text-section"><iframe [^>]*src="https:\/\/www\.youtube\.com\/embed\/abc123XYZ_-"[^>]*title="Welcome to the programme"/);
  });
  await step("an Action list can be added, given rows, switched to buttons under the text, and exported", async () => {
    await page.locator(".outline-item", { hasText: "New section" }).click();
    await page.getByRole("button", { name: /add block/i }).last().click();
    await page.locator(".library-block", { hasText: /^Action list/ }).first().click();
    await page.getByLabel("Buttons on wide screens").selectOption("below");
    await page.locator(".outline-item", { hasText: "First task" }).click();
    await page.getByLabel("Heading", { exact: true }).fill("Assess yourself");
    await page.getByRole("button", { name: "Get code" }).click();
    const code = await page.locator("dialog.export textarea").first().inputValue();
    await page.keyboard.press("Escape");
    assert.match(code, /<div class="action-list action-list--below">/);
    assert.match(code, /<h3>Assess yourself<\/h3>/);
    assert.match(code, />Start<span class="visually-hidden">: Assess yourself<\/span><\/a>/);
  });

  await step("Navigation cards show the fields for their style and icon type; a compass can be added", async () => {
    await page.locator(".outline-item", { hasText: "New section" }).click();
    await page.getByRole("button", { name: /add block/i }).last().click();
    await page.locator(".library-block", { hasText: /^Navigation cards/ }).first().click();
    const shown = (label) => page.getByLabel(label).first().isVisible();
    assert.ok((await shown("Picture web address")) && !(await shown("Font Awesome icon name")));
    await page.getByLabel("Icon type").first().selectOption("fa");
    assert.ok(!(await shown("Picture web address")) && (await shown("Font Awesome icon name")));
    await page.getByLabel("Card style").selectOption("heading");
    assert.ok((await shown("Title")) && !(await shown("Button text")));
    assert.ok(await shown("Font Awesome icon name"), "the icon choice is kept when the style changes");
    await page.locator(".outline-item", { hasText: "New section" }).click();
    await page.getByRole("button", { name: /add block/i }).last().click();
    await page.locator(".library-block", { hasText: /^Behaviour compass/ }).first().click();
    assert.ok(await page.getByLabel("Compass icon web address").isVisible());
  });

  await step("References: moving one moves the [1] markers; the video block has its fields", async () => {
    const add = async (name) => {
      await page.locator(".outline-item", { hasText: "New section" }).click();
      await page.getByRole("button", { name: /add block/i }).last().click();
      await page.locator(".library-block", { hasText: name }).first().click();
    };
    await add(/^Video/);
    assert.ok(await page.getByLabel("YouTube video address").isVisible());
    await add(/^Text/);
    const editor = page.locator("#form .ql-editor, #form textarea").first();
    await editor.fill("Kindness helps.[1]");
    await add(/^References/);
    await page.getByRole("button", { name: "+ Add reference" }).click();
    await page.getByLabel("Title").nth(1).fill("Second source");
    await page.locator("#form").getByRole("button", { name: "Down", exact: true }).first().click();
    await page.frameLocator(".preview-frame").locator('a.ref__link[href="#ref-2"]').waitFor({ state: "attached" });
  });

  await step("Table: cells are chosen in the grid and typed below; rows can be added; Quotes can go on any page", async () => {
    const add = async (name) => {
      await page.locator(".outline-item", { hasText: "New section" }).click();
      await page.getByRole("button", { name: /add block/i }).last().click();
      await page.locator(".library-block", { hasText: name }).first().click();
    };
    await add(/^Table/);
    await page.getByRole("button", { name: /^Row 1, column 2/ }).click();
    await page.locator("#form .table-field .ql-editor, #form .table-field textarea").first().fill("Yes");
    await page.frameLocator(".preview-frame").locator("td.table-yes", { hasText: "Yes" }).waitFor({ state: "attached" });
    const before = await page.locator("#form .table-cell").count();
    await page.getByRole("button", { name: "Add row" }).click();
    assert.equal(await page.locator("#form .table-cell").count(), before + 2);
    await page.getByLabel("Two rows of headings").check();
    assert.ok(await page.getByRole("button", { name: /^Second heading row, column 1/ }).isVisible());
    await add(/^Quotes/);
    assert.ok(await page.getByRole("button", { name: "+ Add a quote" }).first().isVisible());
  });

  await step("Icon tabs can be added; the preview shows one panel, and choosing a tab changes it", async () => {
    await page.locator(".outline-item", { hasText: "New section" }).click();
    await page.getByRole("button", { name: /add block/i }).last().click();
    await page.locator(".library-block", { hasText: /^Icon tabs/ }).first().click();
    assert.ok(await page.getByRole("button", { name: "+ Add tab" }).isVisible());
    await page.frameLocator(".preview-frame").locator(".icon-tabs__tab").first().waitFor({ state: "attached" });
  });

  await step("Picture cards can be added and show in the preview", async () => {
    await page.locator(".outline-item", { hasText: "New section" }).click();
    await page.getByRole("button", { name: /add block/i }).last().click();
    await page.locator(".library-block", { hasText: /^Picture cards/ }).first().click();
    assert.ok(await page.getByRole("button", { name: "+ Add card" }).isVisible());
    await page.frameLocator(".preview-frame").locator(".card-grid .card__body").first().waitFor({ state: "attached" });
  });

  await step("Navigation tiles can be added, filled in and reordered, and show in the preview", async () => {
    await page.locator(".outline-item", { hasText: "New section" }).click();
    await page.getByRole("button", { name: /add block/i }).last().click();
    await page.locator(".library-block", { hasText: /^Navigation tiles/ }).first().click();
    await page.getByLabel("Name", { exact: true }).first().fill("First hub");
    await page.locator(".list-item").first().getByRole("button", { name: "Down", exact: true }).click();
    assert.equal(await page.getByLabel("Name", { exact: true }).nth(1).inputValue(), "First hub");
    await page.getByRole("button", { name: "+ Add tile" }).click();
    assert.equal(await page.getByLabel("Name", { exact: true }).count(), 4);
    await page.getByLabel("Tiles across").selectOption("2");
    await page.frameLocator(".preview-frame").locator('.card-grid--tiles[style="--columns: 2;"] .card--tile').nth(3).waitFor({ state: "attached" });
  });

  await step("a tiles directory starts with tiles, offers only its blocks, keeps the last tiles block, and can open with the title beside a picture", async () => {
    await page.locator("#menu-project summary").click();
    await page.locator("#new-page").click();
    await page.locator("button.template-card", { hasText: "Directory page: tiles" }).click();
    await page.getByLabel("Page title").fill("Employer training");
    await page.getByLabel("Under the page header").selectOption("intro");
    await page.getByLabel("Picture web address").fill("picture.png");
    await page.locator(".settings .ql-editor").first().fill("Choose your organisation.");
    await page.frameLocator(".preview-frame").locator(".media-text--intro h1", { hasText: "Employer training" }).waitFor({ state: "attached" });
    await page.locator(".outline-item", { hasText: "Navigation tiles" }).click();
    assert.ok(await page.locator(".outline-tools").getByRole("button", { name: "Remove" }).isDisabled());
    await page.getByRole("button", { name: /add block/i }).last().click();
    assert.equal(await page.locator(".library-block").count(), 4);
    await page.keyboard.press("Escape");
    await page.getByRole("button", { name: "Get code" }).click();
    const code = await page.locator("dialog.export textarea").first().inputValue();
    assert.ok(code.includes("media-text--intro") && code.includes("<p>Choose your organisation.</p>"), code);
    assert.equal(code.split("<h1").length, 2);
    await page.keyboard.press("Escape");
  });

  await step("a Programme page has fixed, pre-filled sections and builds the links under the banner", async () => {
    await page.keyboard.press("Escape"); // close the Get code dialog from the step before
    await page.locator("#menu-project summary").click();
    await page.locator("#new-page").click();
    await page.locator("button.template-card", { hasText: "Programme page" }).click();
    assert.equal(await page.locator("#form-title").textContent(), "Page settings");
    assert.equal(await page.locator(".outline-root > li > .outline-head > .outline-item").count(), 12);
    assert.equal(await page.locator(".add-block--page").count(), 0);
    await page.locator(".outline-item", { hasText: "What is the programme format?" }).click();
    assert.equal(await page.getByRole("button", { name: "Remove" }).count(), 0);
    await page.getByRole("button", { name: "Get code" }).click();
    const code = await page.locator("dialog.export textarea").first().inputValue();
    assert.ok(code.includes("subnav--sticky") && code.includes('<section id="structure">'));
    assert.ok(code.includes("<strong>Open</strong>"), "applications start open");
    await page.keyboard.press("Escape");
    // Applications closed: the open-only fields go away, the closed ones appear, and the Applications fact at the top follows
    await page.locator(".outline-item", { hasText: "How do I apply?" }).click();
    assert.ok(await page.getByLabel("Web address of the application form").isVisible());
    assert.equal(await page.getByLabel("The next cohort is expected to start", { exact: false }).isVisible(), false);
    await page.waitForTimeout(600); // a key pressed in the last half second still counts as typing; the Escape above was one
    await page.getByLabel("Applications are").selectOption("closed-interest");
    await page.waitForTimeout(900);
    assert.match(await page.frameLocator("iframe").locator("body").innerText(), /Applications are now closed/, "choosing from a list shows in the preview straight away, without the typing pause");
    assert.equal(await page.getByLabel("Web address of the application form").isVisible(), false);
    await page.getByLabel("The next cohort is expected to start", { exact: false }).fill("in June 2027");
    await page.getByLabel("Web address for expressing interest").fill("https://example.org/interest");
    await page.getByRole("button", { name: "Get code" }).click();
    const closedCode = await page.locator("dialog.export textarea").first().inputValue();
    assert.ok(closedCode.includes("<p>Applications are now closed. The next cohort is expected to start in June 2027.</p>"));
    assert.ok(closedCode.includes('href="https://example.org/interest"') && closedCode.includes("Express your interest"));
    assert.ok(closedCode.includes("<strong>Closed</strong>") && !closedCode.includes("<strong>Open</strong>"), "the Applications fact follows");
  });
  await step("the Welsh translation view lists sentences, takes Welsh, and builds the Welsh page", async () => {
    await page.keyboard.press("Escape");
    await page.getByRole("button", { name: "Welsh translation" }).click();
    assert.ok(await page.locator(".tr-empty").isVisible(), "a page with no Welsh shows no list until asked");
    assert.equal(await page.locator(".tr-row:visible").count(), 0);
    await page.getByRole("button", { name: "All sentences" }).click();
    await page.getByRole("button", { name: "Open all sections" }).click();
    assert.ok((await page.locator(".tr-row").count()) > 10);
    const row = page.locator(".tr-row", { hasText: "Back to Top" }).first();
    await row.locator("textarea").fill("Yn ôl i'r brig");
    assert.ok(await row.evaluate((e) => e.dataset.state === "done"));
    assert.equal(await page.locator(".tr-paste").count(), 0, "there is no bulk paste");
    assert.ok((await page.locator(".tr-grouphead").count()) >= 3, "sentences are grouped by page section");
    assert.equal(await page.locator(".tr-grouphead", { hasText: "Top of the page" }).count(), 1);
    assert.ok(await page.evaluate(() => document.documentElement.scrollHeight <= innerHeight), "the page itself does not scroll or leave empty space below the builder");
    await page.getByRole("button", { name: "Get Welsh code" }).click();
    const cy = await page.locator("dialog.export textarea").first().inputValue();
    assert.ok(cy.includes('lang="cy"') && cy.includes("Yn ôl i'r brig") && !cy.includes("<!--ytd:"));
    await page.keyboard.press("Escape");
    await page.getByRole("button", { name: "Edit", exact: true }).click();
    assert.equal(await page.locator("#translate").isHidden(), true);
  });
  await step("blocks can be dragged in the outline: re-order, into and out of a section, onto a closed section", async () => {
    await page.locator("#menu-project summary").click();
    await page.locator("#new-page").click();
    await page.locator("button.template-card").first().click();
    const addTop = async (name) => { await page.getByRole("button", { name: /^\+ add block$/i }).last().click(); await page.locator(".library-block", { hasText: name }).first().click(); };
    for (let i = 0; i < 3; i++) await addTop(/^Section/);
    const order = () => page.locator(".outline-root > .outline-block").evaluateAll((els) => els.map((e) => e.dataset.uid));
    const [a, b, c] = await order();
    assert.ok(await page.locator(".outline-root > .outline-block").first().evaluate((e) => getComputedStyle(e).borderLeftWidth !== "0px"), "each block is drawn as its own card");
    const grip = (uid) => page.locator(`li[data-uid="${uid}"] > .outline-head .outline-grip`);
    const head = (uid) => page.locator(`li[data-uid="${uid}"] > .outline-head`);
    // re-order: drag the last section above the first
    await grip(c).dragTo(head(a), { targetPosition: { x: 80, y: 4 } });
    assert.deepEqual(await order(), [c, a, b]);
    // put a text block in the first section, then drag it into the last one
    await page.locator(`li[data-uid="${c}"] > .outline-children > .outline-add .add-block`).click();
    await page.locator(".library-block", { hasText: /^Text/ }).first().click();
    const inner = await page.locator(`li[data-uid="${c}"] .outline-block`).first().getAttribute("data-uid");
    await grip(inner).dragTo(page.locator(`li[data-uid="${b}"] > .outline-children .add-block`));
    assert.equal(await page.locator(`li[data-uid="${b}"] .outline-block`).count(), 1);
    assert.equal(await page.locator(`li[data-uid="${c}"] .outline-block`).count(), 0);
    // a block carries what is inside it: drag section b (holding the text) above c
    await grip(b).dragTo(head(c), { targetPosition: { x: 80, y: 4 } });
    assert.deepEqual(await order(), [b, c, a]);
    assert.equal(await page.locator(`li[data-uid="${b}"] .outline-block`).count(), 1);
    // a closed section: fold it shut, drop onto it, it opens with the block inside
    await page.locator(`li[data-uid="${a}"] > .outline-head .outline-toggle`).click();
    assert.ok(await page.locator(`li[data-uid="${a}"]`).evaluate((e) => e.classList.contains("is-collapsed")));
    await grip(inner).dragTo(head(a));
    assert.equal(await page.locator(`li[data-uid="${a}"] .outline-block`).count(), 1);
    assert.equal(await page.locator(`li[data-uid="${a}"]`).evaluate((e) => e.classList.contains("is-collapsed")), false);
    // a block that can't go there is refused: a section can't be dropped inside a section
    await grip(c).dragTo(page.locator(`li[data-uid="${a}"] > .outline-children .add-block`));
    assert.deepEqual(await order(), [b, c, a]);
    // the keyboard does the same: move out, then back into the block above
    await page.locator(`li[data-uid="${a}"] .outline-block .outline-item`).click();
    await page.getByRole("button", { name: "Move out", exact: true }).click();
    assert.equal(await page.locator(".outline-root > .outline-block").count(), 4);
    await page.locator("#undo").click();
    assert.equal(await page.locator(`li[data-uid="${a}"] .outline-block`).count(), 1);
  });
  await step("the preview shows a real screen width scaled to fit, and can open in its own window", async () => {
    await page.keyboard.press("Escape");
    const frameBox = () => page.locator(".preview-frame").evaluate((e) => ({ w: e.style.width, t: e.style.transform, pane: e.closest(".preview-scroll").clientWidth }));
    let f = await frameBox();
    assert.equal(f.w, "1200px", "Desktop is laid out at a real desktop width");
    assert.match(f.t, /scale\(/, "and shrunk to fit the pane");
    assert.match(await page.locator(".preview-note").innerText(), /1200px wide screen, shown at \d+%/);
    await page.getByRole("button", { name: "Real size" }).click();
    f = await frameBox();
    assert.equal(f.t, "", "real size is not scaled");
    await page.getByRole("button", { name: "Real size" }).click();
    await page.getByRole("button", { name: "Phone", exact: true }).click();
    assert.equal((await frameBox()).w, "375px");
    await page.getByRole("button", { name: "Desktop", exact: true }).click();
    // its own window: the form gets the room and the window follows the edits
    await page.locator(".outline-settings").click();
    const [pop] = await Promise.all([page.waitForEvent("popup"), page.locator(".preview-popout").click()]);
    await pop.frameLocator("iframe").locator(".public-site-header").waitFor();
    assert.equal(await page.locator("#popout-bar").isVisible(), true);
    assert.equal(await page.locator("#preview").isHidden(), true);
    await page.getByLabel("Page title").fill("Window test");
    await pop.frameLocator("iframe").getByRole("heading", { name: "Window test" }).first().waitFor();
    await page.locator("#popout-back").click();
    await page.waitForFunction(() => document.querySelector("#popout-bar").hidden);
    assert.equal(pop.isClosed(), true);
    assert.equal(await page.locator("#preview").isVisible(), true);
    await page.frameLocator("iframe").getByRole("heading", { name: "Window test" }).first().waitFor();
  });
  await step("a live page's code can be pasted in, reviewed part by part, and opened to edit", async () => {
    const live = fs.readFileSync(path.join(root, "v4/pages/programme.html"), "utf8");
    const openDialog = async () => {
      await page.locator("#menu-project summary").click();
      await page.locator("#import-code-open").click();
      assert.equal(await page.locator("#import-page").isVisible(), true);
    };
    const read = async (code) => {
      await page.locator("#import-code").fill(code);
      await page.getByRole("button", { name: "Read the page" }).click();
    };
    // nothing, and something that is not a page
    await openDialog();
    await read("   ");
    assert.match(await page.locator("#import-page .import-error").innerText(), /Paste the page's code first/);
    await read("<p>Not a page</p>");
    assert.match(await page.locator("#import-page .import-error").innerText(), /could not find the page/);
    // a clean Programme page comes back identical, with nothing to decide
    await read(live);
    assert.match(await page.locator("#import-page .import-review").innerText(), /comes back identical/);
    assert.equal(await page.locator("#import-page .import-problem").count(), 0);
    assert.match(await page.locator("#import-page .import-review").innerText(), /replaces the page you are working on/);
    await page.getByRole("button", { name: "Open the page" }).click();
    assert.equal(await page.locator("#import-page").isVisible(), false);
    assert.equal(await page.locator(".outline-root > li > .outline-head > .outline-item").count(), 12);
    assert.equal(await page.getByLabel("Page title").inputValue(), "Emerging Leaders");
    // a part that does not fit: the template's version is the starting choice, and the other choices are there
    await openDialog();
    await read(live.replace('class="btn btn--sm"', 'class="btn btn--sm" data-track="yes"'));
    assert.equal(await page.locator("#import-page .import-problem").count(), 1);
    assert.equal(await page.getByLabel("Use the template's version").isChecked(), true);
    assert.equal(await page.getByLabel("Keep it as it is (Custom code)").isChecked(), false);
    assert.equal(await page.getByLabel("Start this section blank").count(), 1, "a fixed section can be left blank");
    await page.getByLabel("Keep it as it is (Custom code)").check();
    await page.getByRole("button", { name: "Open the page" }).click();
    await page.getByRole("button", { name: "Get code" }).click();
    assert.ok((await page.locator("dialog.export textarea").first().inputValue()).includes('data-track="yes"'), "kept exactly as it was");
    await page.keyboard.press("Escape");
    // a layout the builder does not have yet is turned away with a reason
    await openDialog();
    await read('<div id="page-container" data-theme="gwella"><div class="media-text media-text--intro"></div><div class="main-grid main-grid--wide"><section class="filters"></section></div></div>');
    assert.match(await page.locator("#import-page .import-error").innerText(), /pathways directory/);
    await page.keyboard.press("Escape");
  });
  await step("a Welsh page can be pasted in: its sentences are paired, and an English edit afterwards is pointed out", async () => {
    await page.getByRole("button", { name: "Welsh translation" }).click();
    const row = page.locator(".tr-row", { hasText: "Back to Top" }).first();
    await row.locator("textarea").fill("Yn ôl i'r brig");
    await page.getByRole("button", { name: "Get Welsh code" }).click();
    const cy = await page.locator("dialog.export textarea").first().inputValue();
    await page.keyboard.press("Escape");
    await page.locator("#tr-bring summary").click();
    await page.getByRole("button", { name: "Import the Welsh page…" }).click();
    assert.match(await page.locator("#import-welsh").innerText(), /takes the Welsh page to be an accurate translation/);
    await page.locator("#import-welsh-code").fill("   ");
    await page.getByRole("button", { name: "Read the Welsh page" }).click();
    assert.match(await page.locator("#import-welsh .import-error").innerText(), /Paste the Welsh page's code first/);
    await page.locator("#import-welsh-code").fill(cy);
    await page.getByRole("button", { name: "Read the Welsh page" }).click();
    assert.match(await page.locator("#import-welsh .import-review").innerText(), /have their Welsh from the Welsh page/);
    await page.getByRole("button", { name: "Use this Welsh" }).click();
    assert.equal(await page.locator("#import-welsh").isVisible(), false);
    assert.equal(await page.locator(".tr-review").isHidden(), true, "nothing is edited yet, so nothing needs checking");
    // edit the English, then look again
    await page.getByRole("button", { name: "Edit", exact: true }).click();
    await page.getByLabel("Page title").fill("Emerging Leaders and Managers");
    await page.waitForTimeout(700);
    await page.getByRole("button", { name: "Welsh translation" }).click();
    assert.equal(await page.locator(".tr-review").isVisible(), true);
    assert.match(await page.locator(".tr-review").innerText(), /Welsh to check/);
    assert.ok((await page.locator(".tr-review ins").count()) >= 1 && (await page.locator(".tr-review del").count()) === 0, "the new words are marked");
    await page.locator(".tr-review textarea").first().fill("Arweinwyr a Rheolwyr Newydd");
    await page.getByRole("button", { name: "The Welsh is right for the new English" }).first().click();
    assert.equal(await page.locator(".tr-review").isHidden(), true);
    await page.getByRole("button", { name: "Edit", exact: true }).click();
  });
  await step("the Welsh page can be pasted with the English when a page is opened, so the Welsh is kept with the page as it was imported", async () => {
    const live = fs.readFileSync(path.join(root, "v4/pages/programme.html"), "utf8");
    const welsh = live.replace("Learn. Empower. Aspire. Deliver.", "Dysgu. Grymuso. Dyheu. Cyflawni.").replace("<h1>Emerging Leaders", "<h1>Arweinwyr Newydd");
    await page.locator("#menu-project summary").click();
    await page.locator("#import-code-open").click();
    await page.locator("#import-code").fill(live);
    await page.locator("#import-page-welsh").fill("<p>not a page</p>");
    await page.getByRole("button", { name: "Read the page" }).click();
    assert.match(await page.locator("#import-page .import-error").innerText(), /could not find the Welsh page/);
    await page.locator("#import-page-welsh").fill(welsh);
    await page.getByRole("button", { name: "Read the page" }).click();
    assert.match(await page.locator("#import-page .import-welsh-result").innerText(), /have their Welsh from the Welsh page/);
    await page.getByRole("button", { name: "Open the page" }).click();
    await page.getByRole("button", { name: "Welsh translation" }).click();
    assert.equal(await page.locator(".tr-nowelsh").count(), 0, "Welsh has been imported, so there is no note asking for it");
    const row = page.locator(".tr-row", { hasText: "Empower." }).first();
    assert.equal(await row.locator("textarea").inputValue(), "Grymuso.");
    assert.equal(await page.locator(".tr-review").isHidden(), true);
    // editing the English afterwards points the Welsh out
    await page.getByRole("button", { name: "Edit", exact: true }).click();
    await page.getByLabel("Page title").fill("Arweinwyr Newydd Cymru");
    await page.getByLabel("Page title").fill("Emerging Leaders Wales");
    await page.waitForTimeout(700);
    await page.getByRole("button", { name: "Welsh translation" }).click();
    assert.equal(await page.locator(".tr-review textarea").first().inputValue(), "Arweinwyr Newydd");
    // a page opened without Welsh says so in the Welsh view
    await page.getByRole("button", { name: "Edit", exact: true }).click();
    await page.locator("#menu-project summary").click();
    await page.locator("#import-code-open").click();
    await page.locator("#import-code").fill(live);
    await page.locator("#import-page-welsh").fill("");
    await page.getByRole("button", { name: "Read the page" }).click();
    await page.getByRole("button", { name: "Open the page" }).click();
    await page.getByRole("button", { name: "Welsh translation" }).click();
    assert.equal(await page.locator(".tr-nowelsh").count(), 1);
    await page.getByRole("button", { name: "Edit", exact: true }).click();
  });

  await step("every supported template's page can be opened from its code, and anything that would be left out is listed", async () => {
    const names = { about: "About page", "directory-tiles": "Directory page: tiles", "directory-tiles-intro": "Directory page: tiles", "hub-home": "Hub home page", information: "Information page", policy: "Policies and guidance page", "resources-full": "Information page" };
    const openWith = async (code) => {
      await page.locator("#menu-project summary").click();
      await page.getByRole("button", { name: /open a page from its code/i }).click();
      await page.locator("#import-code").fill(code);
      await page.getByRole("button", { name: "Read the page" }).click();
    };
    const codeOf = (name) => fs.readFileSync(path.join(root, `v4/pages/${name}.html`), "utf8").match(/<div id="page-container"[\s\S]*(?=<details class="mock-tag")/)[0];
    for (const [name, template] of Object.entries(names)) {
      await openWith(codeOf(name));
      await page.locator(".import-review", { hasText: `"${template}" template` }).waitFor();
      assert.equal(await page.locator(".import-lost").isVisible(), false, name);
      await page.getByRole("button", { name: "Open the page" }).click();
    }
    await openWith(codeOf("information").replace('<div class="content-body">', '<p>Stray words</p><div class="content-body">'));
    await page.locator(".import-lost", { hasText: "Stray words" }).waitFor();
    await page.getByRole("button", { name: "Back" }).click();
    await page.keyboard.press("Escape");
  });

  await step("a pathways directory: add and fill in a programme, and the page's own filters work", async () => {
    await page.locator("#menu-project summary").click();
    await page.locator("#new-page").click();
    await page.locator("button.template-card", { hasText: "Directory page: pathways" }).click();
    await page.getByLabel("Page title").fill("Find your pathway");
    const win = page.locator("dialog.programme-window");
    await page.getByRole("button", { name: "+ Add a programme" }).click();
    await win.waitFor();
    assert.match(await win.locator(".programme-window-missing").innerText(), /Still to add: a description, a picture/);
    await win.getByLabel("Title").fill("Second programme");
    await page.frameLocator("dialog.programme-window iframe").getByRole("heading", { name: "Second programme" }).waitFor();
    await page.keyboard.press("Escape");
    assert.equal(await win.isVisible(), false);
    await page.waitForFunction(() => document.activeElement?.id === "edit-programme", null, { timeout: 3000 }); // the close event follows the window

    // unfinished programmes stop the code, by name, and the list opens the window
    await page.getByRole("button", { name: "Get code" }).click();
    const exporting = page.locator("dialog.export");
    assert.match(await exporting.innerText(), /can't get the code yet/);
    assert.equal(await exporting.locator("textarea").isVisible(), false);
    assert.equal(await exporting.getByRole("button", { name: "Copy the code" }).isVisible(), false);
    await exporting.getByRole("button", { name: /"New programme" still needs/ }).click();
    await win.waitFor();
    const fill = async (title) => {
      await win.getByLabel("Title").fill(title);
      await win.getByLabel("Description").fill("What the programme is.");
      await win.getByLabel("Picture web address").fill("picture.jpg");
      await win.getByLabel("Web address of the programme's page").fill("https://example.org/p");
      await win.getByLabel("Who it is for").fill("All staff");
      for (const group of ["Staff groups", "Organisations"]) await win.getByRole("group", { name: group }).getByRole("button", { name: "Select all" }).click();
      await win.getByLabel("Duration").fill("6 months");
      await win.getByLabel("Delivery").selectOption("Hybrid");
      await win.getByLabel("Who can apply").fill("Open to all");
      await win.getByLabel("Applications", { exact: true }).selectOption("open");
      assert.equal(await win.getByLabel("Closing date").isVisible(), false);
      assert.equal(await win.locator(".programme-window-missing").innerText(), "Everything needed is filled in.");
    };
    await fill("First programme");

    // the framework mapping: optional, stages in one run, secondaries take away only
    const stage = (group, name) => win.getByRole("group", { name: group }).getByRole("button", { name, exact: true });
    assert.equal(await win.getByRole("group", { name: "Primary stage" }).isVisible(), false, "the mapping is on the second page");
    await win.getByRole("button", { name: "Map to the framework" }).click();
    assert.equal(await win.getByLabel("Title").isVisible(), false);
    assert.equal(await win.getByRole("button", { name: "Done" }).isVisible(), true, "and can be left");
    await stage("Primary stage", "Stage 2").click();
    assert.ok(await stage("Secondary stages (up to two)", "Stage 4").isDisabled());
    await win.getByRole("button", { name: "Performance and delivery" }).focus();
    await page.keyboard.press("Enter");
    for (const c of ["Provide clear purpose, vision and deliverables", "Manage and measure performance"]) await win.getByRole("checkbox", { name: `${c}: Stage 2` }).check();
    await stage("Secondary stages (up to two)", "Stage 3").click();
    assert.ok(await stage("Secondary stages (up to two)", "Stage 4").isEnabled());
    assert.match(await win.locator(".mapping-grid").innerText(), /Performance and delivery\s+2 of 3\s+2 of 3/);
    await win.getByRole("checkbox", { name: "Manage and measure performance: Stage 3" }).uncheck();
    assert.ok(await win.getByRole("checkbox", { name: "Provide clear purpose, vision and deliverables: Stage 3" }).isDisabled(), "the last one stays");
    assert.equal(await win.getByRole("checkbox", { name: "Manage conflict and sensitive conversations: Stage 3" }).count(), 0, "not in the primary stage");
    await page.frameLocator("dialog.programme-window iframe").getByText("Also Stage 3").waitFor();
    await win.getByRole("button", { name: "Back to details" }).click();
    await win.getByLabel("Duration").fill("7 months"); // typing afterwards does not lose the mapping
    await win.getByRole("button", { name: "Map to the framework" }).click();
    assert.equal(await stage("Primary stage", "Stage 2").getAttribute("aria-pressed"), "true");
    page.once("dialog", (d) => d.dismiss());
    await stage("Primary stage", "Stage 1").click();
    assert.equal(await stage("Secondary stages (up to two)", "Stage 3").getAttribute("aria-pressed"), "true", "kept when the warning is refused");
    await win.getByRole("button", { name: "Done" }).click();
    await page.locator("#outline button.outline-item", { hasText: "Second programme" }).click();
    await page.getByRole("button", { name: "Edit programme" }).click();
    await fill("Second programme");
    await win.getByLabel("Provider").selectOption("non-nhs");
    // an unmapped programme does not hold the code back (FRAMEWORK_REQUIRED is off for now)
    await win.getByRole("button", { name: "Done" }).click();
    await page.getByRole("button", { name: "Get code" }).click();
    assert.ok((await page.locator("dialog.export textarea").first().inputValue()).includes("Second programme"));
    assert.match(await exporting.innerText(), /no framework stage and competencies yet/);
    await page.keyboard.press("Escape");
    await page.getByRole("button", { name: "Edit programme" }).click();
    await win.waitFor();
    // it fits a small laptop screen: Done and what is missing stay in view, and the form scrolls
    await page.setViewportSize({ width: 1280, height: 640 });
    const doneBox = await win.getByRole("button", { name: "Done" }).boundingBox();
    assert.ok(doneBox.y + doneBox.height <= 640);
    await win.getByRole("button", { name: "Done" }).click();
    await page.getByRole("button", { name: "Get code" }).click();
    const code = await page.locator("dialog.export textarea").first().inputValue();
    assert.ok(code.includes('data-stage-primary="2"') && code.includes('data-competencies-stage-3="performance-1"') && code.includes("data-framework hidden"));
    assert.ok(code.includes('data-non-nhs-provider="true"') && code.includes('data-closes="open"') && code.includes("allied-health-professional"));
    await page.keyboard.press("Escape");

    // the exported page itself, with the script that ships
    const live = await browser.newPage({ viewport: { width: 1100, height: 800 } });
    live.on("pageerror", (e) => errors.push(e.message));
    await live.route(/(cdnjs|cdn\.jsdelivr\.net)/, (r) => r.abort());
    await live.clock.setFixedTime(new Date("2026-12-24T12:00:00Z"));
    await live.goto(base.replace("builder/index.html", "pages/directory-pathways.html"));
    const shown = () => live.locator(".card--pathway:visible h3").allTextContents();
    assert.deepEqual(await shown(), ["3D Programme", "Emerging Leaders", "Medical leadership", "Autumn cohort (closed example)"], "closed last, not NHS hidden");
    assert.equal(await live.locator("[data-closed]:visible").count(), 1);
    await live.getByLabel("Include offers from non-NHS providers").check();
    assert.equal((await shown()).length, 5);
    await live.getByLabel("Your staff group").selectOption("dental");
    assert.ok(!(await shown()).includes("3D Programme") && !(await shown()).includes("Medical leadership"));
    await live.getByLabel("Your organisation").selectOption("swansea-bay-uhb");
    assert.equal((await shown()).length, 3);
    // the filters are kept in the address, and a link to it opens filtered
    assert.match(live.url(), /staff-group=dental&organisation=swansea-bay-uhb/);
    await live.goto(live.url() + "&framework=on");
    assert.equal(await live.getByLabel("Your organisation").inputValue(), "swansea-bay-uhb");
    assert.equal((await shown()).length, 3);
    const across = () => live.locator(".card-grid--pathways").first().evaluate((g) => getComputedStyle(g).gridTemplateColumns.split(" ").length);
    assert.equal(await across(), 2);
    await live.getByRole("button", { name: "Hide filters" }).focus();
    await live.keyboard.press("Enter");
    assert.equal(await across(), 3);
    assert.match(await live.locator(".pathways__still").innerText(), /Still filtering by: Dental, Swansea Bay UHB, Include offers/);
    await live.getByRole("button", { name: "Show filters" }).click();
    assert.equal(await live.locator(".pathways__still").isVisible(), false);
    await live.getByRole("button", { name: "Clear filters" }).click();
    assert.equal((await shown()).length, 4);
    assert.equal(new URL(live.url()).search, "?framework=on");
    await live.setViewportSize({ width: 375, height: 800 });
    assert.equal(await across(), 1);
    // on a phone the filters start closed, behind one button that says how many apply, and the intro picture is gone
    const opener = live.getByRole("button", { name: /^Filters/ });
    await live.getByLabel("Your staff group").waitFor({ state: "hidden" }); // the page reacts to the new width a moment later
    assert.equal(await live.locator(".media-text--intro img").isVisible(), false);
    await opener.click();
    await live.getByLabel("Your staff group").selectOption("dental");
    assert.match(await opener.innerText(), /Filters\s+\(1\)/);
    const done = live.getByRole("button", { name: /^Show programmes/ });
    assert.match(await done.innerText(), /\(2\)/);
    await done.click();
    assert.equal(await live.getByLabel("Your staff group").isVisible(), false);
    assert.match(await live.locator(".pathways__still").innerText(), /Dental/);
    assert.equal(await live.locator(".pathways__status").innerText(), "Programmes shown: 2");
    await live.locator(".pathways__still").getByRole("button", { name: "Clear" }).click();
    assert.equal(await opener.innerText().then((t) => t.trim()), "Filters");
    assert.equal((await shown()).length, 4);
    await live.close();
  });

  await step("the framework: hidden until ?framework=on, then stages, what to develop, ordering and links all work", async () => {
    const url = base.replace("builder/index.html", "pages/directory-pathways.html");
    const open = async (query, size = { width: 1200, height: 900 }) => {
      const live = await browser.newPage({ viewport: size });
      live.on("pageerror", (e) => errors.push(e.message));
      await live.route(/(cdnjs|cdn\.jsdelivr\.net)/, (r) => r.abort());
      await live.goto(url + query);
      await live.locator(".pathways__filters:not([hidden])").waitFor();
      return live;
    };
    const titles = (live, grid = 0) => live.locator(".card-grid--pathways").nth(grid).locator(".card--pathway:visible h3").allTextContents();
    const heading = (live) => live.locator(".pathways__results h2:visible").allTextContents();

    const off = await open("?stage=3&develop=teams");
    assert.equal(await off.locator("[data-framework]:visible").count(), 0, "nothing shows without the switch");
    assert.equal((await titles(off)).length, 4, "and the framework filters are ignored");
    assert.equal(await off.getByRole("button", { name: "Stage 3" }).count(), 0, "nor read out");
    await off.close();

    const live = await open("?framework=on&other=1");
    assert.equal(await live.locator(".card__stages:visible").count(), 4);
    assert.deepEqual(await heading(live), ["Complete structured learning"]);
    // a stage: main-stage programmes first, then those for which it is an extra stage
    await live.getByRole("button", { name: "Stage 3", exact: true }).focus();
    await live.keyboard.press("Enter");
    assert.deepEqual(await heading(live), ["Best fit for Stage 3", "Also suitable"]);
    assert.deepEqual(await titles(live, 0), ["Medical leadership"]);
    assert.deepEqual(await titles(live, 1), ["3D Programme"]);
    assert.match(live.url(), /framework=on&other=1&stage=3$/);
    // an extra stage lists only its own competencies
    const third = live.locator(".card--pathway", { hasText: "3D Programme" });
    await third.getByText("See competencies").click();
    assert.equal(await third.getByText("Provide clear purpose, vision and deliverables").isVisible(), false);
    assert.equal(await third.getByText("Manage conflict and sensitive conversations").isVisible(), true);
    await live.getByRole("button", { name: "Any stage" }).click();
    assert.equal(await third.getByText("Provide clear purpose, vision and deliverables").isVisible(), true);

    // what to develop: any choice matches, most matches first, coverage counted
    await live.locator('input[data-develop="teams"]').check();
    await live.locator('input[data-develop="performance"]').check();
    assert.deepEqual(await titles(live), ["3D Programme", "Emerging Leaders", "Medical leadership", "Autumn cohort (closed example)"]);
    assert.equal(await third.locator(".card__covers").innerText(), "Covers 1 of your 2");
    assert.match(await third.locator(".card__domains").innerText(), /^Performance and delivery: 2 of 3/);
    assert.equal(await third.locator(".card__more").innerText(), "+ 1 more domains");
    // competencies ticked inside a domain count instead of the domain
    const perf = live.locator(".pathways__domain", { has: live.locator('input[data-develop="performance"]') });
    await perf.locator("summary").click();
    for (const id of ["performance-2", "performance-3"]) await live.locator(`input[data-develop="${id}"]`).check();
    assert.equal(await third.locator(".card__covers").innerText(), "Covers 1 of your 3");
    assert.deepEqual(await titles(live), ["Autumn cohort (closed example)", "3D Programme", "Emerging Leaders"], "two matches beat one, even when closed");
    assert.match(live.url(), /develop=teams%2Cperformance%2Cperformance-2%2Cperformance-3/);
    const shared = await open(new URL(live.url()).search);
    assert.deepEqual(await titles(shared), await titles(live), "the link brings the same view");
    await shared.close();
    await live.locator("[data-clear-filters]:visible").first().click();
    assert.equal(await live.locator(".card__coverage:visible").count(), 0);
    assert.doesNotMatch(live.url(), /develop=/);
    // nothing matches
    await live.getByRole("button", { name: "Stage 4" }).click();
    await live.locator('input[data-develop="teams"]').check();
    assert.equal(await live.locator(".pathways__none").isVisible(), true);
    await live.close();

    // phone: the development list folds behind its own button
    const phone = await open("?framework=on", { width: 375, height: 800 });
    await phone.locator("[data-filters-open]").click();
    assert.equal(await phone.locator(".pathways__develop-list").isVisible(), false);
    await phone.getByRole("button", { name: "Choose what to develop (0 chosen)" }).click();
    await phone.locator('input[data-develop="teams"]').check();
    await phone.getByRole("button", { name: "Choose what to develop (1 chosen)" }).waitFor();
    assert.ok(await phone.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), "nothing runs off the side");
    await phone.close();
  });

  await step("an organisation hub: fill in the top, remove and restore a section, and the live page holds up at every width", async () => {
    await page.locator("#menu-project summary").click();
    await page.locator("#new-page").click();
    await page.locator("button.template-card", { hasText: "Organisation hub" }).click();
    await page.getByLabel("Organisation name").fill("CTMUHB");
    await page.locator("#outline button.outline-item", { hasText: "All opportunities section" }).click();
    await page.getByRole("button", { name: "Remove", exact: true }).click();
    await page.getByRole("button", { name: "+ Add the All opportunities section" }).click();
    await page.locator("#outline button.outline-item", { hasText: "New programme" }).click();
    await page.getByRole("button", { name: "Edit programme" }).click();
    const win = page.locator("dialog.programme-window");
    assert.equal(await win.getByRole("group", { name: "Staff groups" }).count(), 0, "a hub has no staff group fields");
    assert.equal(await win.getByLabel("Provider").count(), 0);
    await win.getByLabel("Applications", { exact: true }).selectOption("later");
    await win.getByLabel("When they open").fill("Nominations start Spring 2027");
    await win.getByRole("button", { name: "Done" }).click();
    await page.getByRole("button", { name: "Get code" }).click();
    const code = await page.locator("dialog.export textarea").first().inputValue();
    assert.ok(code.includes("About CTMUHB") && code.includes("Nominations start Spring 2027") && code.indexOf('id="opportunities"') < code.indexOf('id="contact"'));
    await page.keyboard.press("Escape");

    const live = await browser.newPage({ viewport: { width: 1200, height: 800 } });
    live.on("pageerror", (e) => errors.push(e.message));
    await live.route(/(cdnjs|cdn\.jsdelivr\.net)/, (r) => r.abort());
    await live.clock.setFixedTime(new Date("2026-12-29T12:00:00Z"));
    await live.goto(base.replace("builder/index.html", "pages/organisation-hub.html"));
    assert.deepEqual(await live.locator(".card--pathway h3").allTextContents(), ["Ignite: Managers Induction", "Inspire", "Ignite: Manager Essentials"], "closed goes last");
    assert.equal(await live.locator("[data-closed]:visible").count(), 1);
    assert.deepEqual(await live.locator("#page-container h1, #page-container h2, #page-container h3").evaluateAll((all) => all.map((h) => h.tagName)), ["H1", "H2", "H3", "H3", "H3", "H2", "H2"]);
    // closed with no date: it says so and goes to the end, like one whose date has passed
    const closedNow = await browser.newPage();
    closedNow.on("pageerror", (e) => errors.push(e.message));
    await closedNow.route(/(cdnjs|cdn\.jsdelivr\.net)/, (r) => r.abort());
    await closedNow.route(/organisation-hub\.html/, async (route) => {
      const response = await route.fetch();
      await route.fulfill({ response, body: (await response.text()).replace('data-closes="open"', 'data-closes="closed"') });
    });
    await closedNow.goto(base.replace("builder/index.html", "pages/organisation-hub.html"));
    assert.equal((await closedNow.locator(".card--pathway h3").allTextContents())[0], "Inspire");
    await closedNow.close();
    // 1, 2, 3 and 7 cards: centred rows of up to three, every card the same width, one column on a phone
    for (const theme of ["gwella", "ytydysgu"]) {
      for (const count of [1, 2, 3, 7]) {
        const measured = {};
        for (const width of [1200, 375]) {
          await live.setViewportSize({ width, height: 800 });
          measured[width] = await live.evaluate(({ count, theme }) => {
            document.querySelector("#page-container").dataset.theme = theme;
            const grid = document.querySelector(".card-grid--hub");
            const first = grid.querySelector(".card");
            grid.replaceChildren(...Array.from({ length: count }, () => first.cloneNode(true)));
            const g = grid.getBoundingClientRect();
            const boxes = [...grid.children].map((c) => c.getBoundingClientRect());
            const rows = [...new Set(boxes.map((b) => Math.round(b.top)))].map((top) => boxes.filter((b) => Math.round(b.top) === top));
            return { perRow: rows.map((r) => r.length), widths: [...new Set(boxes.map((b) => Math.round(b.width)))], offCentre: Math.max(...rows.map((r) => Math.abs(r[0].left - g.left - (g.right - r[r.length - 1].right)))), overflow: document.documentElement.scrollWidth - window.innerWidth, band: getComputedStyle(document.querySelector(".hub-programmes")).backgroundColor };
          }, { count, theme });
        }
        assert.deepEqual(measured[1200].perRow, { 1: [1], 2: [2], 3: [3], 7: [3, 3, 1] }[count]);
        assert.deepEqual(measured[375].perRow, Array(count).fill(1));
        for (const m of Object.values(measured)) {
          assert.equal(m.widths.length, 1);
          assert.ok(m.offCentre < 2 && m.overflow === 0);
          assert.equal(m.band, theme === "gwella" ? "rgb(250, 243, 247)" : "rgb(243, 246, 251)");
        }
      }
    }
    // the sticky bar does not cover the heading it jumps to, and works by keyboard
    await live.setViewportSize({ width: 1200, height: 600 });
    for (const [name, id] of [["Programmes", "programmes"], ["Contact", "contact"], ["Opportunities", "opportunities"]]) {
      await live.locator(".subnav--sticky").getByRole("link", { name, exact: true }).focus();
      await live.keyboard.press("Enter");
      // scrolling is smooth: wait until the page has stopped moving
      await live.waitForFunction(() => new Promise((done) => { const y = window.scrollY; setTimeout(() => done(window.scrollY === y), 250); }), null, { timeout: 5000 });
      const gap = await live.evaluate((id) => document.querySelector(`#${id} h2`).getBoundingClientRect().top - document.querySelector(".subnav--sticky").getBoundingClientRect().bottom, id);
      assert.ok(gap >= -1, `${name}: the heading is ${gap}px under the bar`);
    }
    await live.close();
  });
  await step("the homepage: fill it in, add up to four programmes, remove and restore Recent, and past dates are hidden on the live page", async () => {
    await page.locator("#menu-project summary").click();
    await page.locator("#new-page").click();
    await page.locator("button.template-card", { hasText: "Homepage" }).click();
    await page.getByLabel("Page title").fill("Start your journey");
    await page.getByLabel("First button: words").fill("Find a pathway");
    await page.locator("#outline button.outline-item", { hasText: "Recent section" }).click();
    await page.getByRole("button", { name: "Remove", exact: true }).click();
    await page.getByRole("button", { name: "+ Add the Recent section" }).click();
    assert.deepEqual(await page.locator("#outline .outline-root .outline-kind").allTextContents(), ["Link band", "Link band", "Open programmes", "Recent section"]);
    await page.locator("#outline button.outline-item", { hasText: "Open programmes" }).click();
    const add = page.getByRole("button", { name: "+ Add a programme" });
    for (let i = 0; i < 3; i++) await add.click();
    assert.equal(await add.isDisabled(), true, "no more than four");
    await page.getByLabel("Title", { exact: true }).first().fill("Past one");
    await page.getByLabel("Closing date").first().fill("2026-01-31");
    assert.equal(await page.getByLabel("Closing date").count(), 4, "a new programme asks for a closing date");
    await page.getByRole("button", { name: "Get code" }).click();
    const code = await page.locator("dialog.export textarea").first().inputValue();
    await page.keyboard.press("Escape");
    assert.ok(code.includes("Find a pathway") && code.includes('data-closes="2026-01-31"'));

    const live = await browser.newPage({ viewport: { width: 1280, height: 800 } });
    live.on("pageerror", (e) => errors.push(e.message));
    await live.route(/(cdnjs|cdn\.jsdelivr\.net)/, (r) => r.abort());
    await live.clock.setFixedTime(new Date("2027-05-10T12:00:00Z"));
    const url = base.replace("builder/index.html", "pages/homepage.html");
    await live.goto(url);
    const shown = () => live.locator(".home-programme:visible h3").allTextContents();
    assert.deepEqual(await shown(), ["Emerging Leaders"], "a past date hides its card");
    const offCentre = await live.evaluate(() => { const g = document.querySelector(".home-programmes__grid").getBoundingClientRect(); const c = document.querySelector(".home-programme:not([hidden])").getBoundingClientRect(); return Math.abs(c.left - g.left - (g.right - c.right)); });
    assert.ok(offCentre < 2, "one card sits in the middle");
    await live.clock.setFixedTime(new Date("2027-06-01T12:00:00Z"));
    await live.reload();
    assert.equal(await live.locator(".home-programmes").isVisible(), false, "with none left the band hides");
    await live.clock.setFixedTime(new Date("2026-12-29T12:00:00Z"));
    for (const width of [1280, 900, 768, 390]) {
      await live.setViewportSize({ width, height: 800 });
      await live.reload();
      assert.equal(await live.evaluate(() => document.documentElement.scrollWidth - innerWidth), 0, `no sideways scroll at ${width}`);
      const columns = await live.locator(".home-links__grid").first().evaluate((g) => getComputedStyle(g).gridTemplateColumns.split(" ").length);
      assert.equal(columns, width > 992 ? 4 : width > 768 ? 2 : 1);
    }
    // the whole card is one link, and keyboard focus outlines the card
    await live.locator(".home-card h3 a").first().focus();
    await live.keyboard.press("Tab");
    await live.keyboard.press("Shift+Tab");
    assert.equal(await live.locator(".home-card").first().evaluate((c) => getComputedStyle(c).outlineStyle), "solid");
    await live.close();
  });
  await step("the shared footer: edit it, copy the file, and pages show what is in the file, in Welsh under /cy/", async () => {
    await page.locator('[data-theme-choice="gwella"]').click();
    await page.getByRole("link", { name: "Edit the footer" }).click();
    await page.locator("#footer-tree .fl-row").first().waitFor();
    assert.equal(await page.locator("#footer-tree input[type=text]").count(), 2, "links are one line each until opened: only the two headings have boxes");
    await page.locator("#footer-tree .fl-row").first().click();
    await page.getByLabel("Words", { exact: true }).fill("A new link");
    await page.getByLabel("Web address", { exact: true }).fill("/new-link");
    await page.frameLocator(".footer-look").getByRole("link", { name: "A new link" }).waitFor();
    await page.reload();
    await page.locator(".footer-note", { hasText: "not published yet" }).waitFor(); // changes are kept
    await page.context().grantPermissions(["clipboard-read", "clipboard-write"]);
    await page.getByRole("button", { name: "Copy the footer file" }).click();
    assert.equal(JSON.parse(await page.evaluate(() => navigator.clipboard.readText())).groups[0].links[0].url, "/new-link");
    await page.getByRole("button", { name: "Welsh", exact: true }).click();
    await page.getByLabel("Welsh words").first().fill("Dolen newydd");
    await page.frameLocator(".footer-look").getByRole("link", { name: "Dolen newydd" }).waitFor();
    await page.getByRole("button", { name: "English", exact: true }).click();
    await page.getByRole("button", { name: "+ Add a link" }).first().click();
    assert.equal(await page.getByLabel("Words", { exact: true }).evaluate((e) => e === document.activeElement), true, "a new link opens ready to type");
    await page.getByRole("button", { name: /^Remove:/ }).click();
    page.once("dialog", (d) => d.accept());
    await page.getByRole("button", { name: "Drop my changes" }).click();
    await page.locator(".footer-note").waitFor({ state: "hidden" });
    await page.getByRole("link", { name: "Page builder" }).click();

    const live = await browser.newPage({ viewport: { width: 1280, height: 800 } });
    live.on("pageerror", (e) => errors.push(e.message));
    await live.route(/(cdnjs|cdn\.jsdelivr\.net)/, (r) => r.abort());
    const file = JSON.parse(fs.readFileSync(path.join(root, "v4/footer/gwella.json"), "utf8"));
    file.bar[0] = { ...file.bar[0], label: "Changed on GitHub", labelCy: "Wedi newid" };
    await live.route(/footer\/gwella\.json/, (r) => r.fulfill({ json: file }));
    await live.goto(base.replace("builder/index.html", "pages/homepage.html"));
    await live.getByRole("link", { name: "Changed on GitHub" }).waitFor();
    for (const width of [1280, 390]) {
      await live.setViewportSize({ width, height: 800 });
      assert.equal(await live.evaluate(() => document.documentElement.scrollWidth - innerWidth), 0, `no sideways scroll at ${width}`);
    }
    // a live page under /cy/ takes the Welsh
    const html = fs.readFileSync(path.join(root, "v4/pages/homepage.html"), "utf8");
    await live.route(/\/cy\/v4\/pages\/homepage\.html/, (r) => r.fulfill({ body: html, contentType: "text/html" }));
    await live.route(/\/cy\/v4\/(dist|assets|footer)\//, (r) => r.continue({ url: r.request().url().replace("/cy/", "/") }));
    await live.route(/\/cy\/v4\/footer\/gwella\.json/, (r) => r.fulfill({ json: file }));
    await live.goto(base.replace("v4/builder/index.html", "cy/v4/pages/homepage.html"));
    await live.getByRole("link", { name: "Wedi newid" }).waitFor();
    // if the file can't be read, the copy in the page stays
    await live.route(/footer\/gwella\.json/, (r) => r.abort());
    await live.goto(base.replace("builder/index.html", "pages/homepage.html"));
    await live.waitForTimeout(500);
    assert.equal(await live.getByRole("link", { name: "About", exact: true }).count(), 1);
    await live.close();
  });
  await step("profession guidance: a profession added in the builder is searchable in the preview", async () => {
    await page.goto(base);
    await page.locator(".template-card:visible, #get-code:visible").first().waitFor(); // the picker, or the page kept from before
    if (await page.locator("#get-code").isVisible()) await page.locator("#new-page").evaluate((b) => b.click()); // in a closed menu
    await page.locator("button.template-card", { hasText: "Profession guidance page" }).click();
    await page.getByRole("button", { name: /^\+ Add profession inside|^\+ Add block inside/ }).first().click();
    await page.locator(".library").getByRole("button", { name: /A profession's name/ }).click();
    await page.getByLabel("Profession name").fill("Art Therapist");
    const frame = page.frameLocator("iframe.preview-frame");
    await frame.locator("#art-therapist").waitFor();
    await frame.locator("#search-input").fill("art ther");
    await frame.getByRole("option", { name: "Art Therapist" }).click();
    await frame.locator("#search-results-box #art-therapist-result").waitFor();
    await page.locator(".outline-item", { hasText: "New profession group" }).click();
    await page.getByLabel("Other words that find this group").fill("nurses, nurse");
    await frame.locator('.roles__group[data-filter="nurses, nurse"]').waitFor();
    await frame.locator("#search-input").fill("nurs");
    await frame.getByRole("option", { name: "New profession group" }).waitFor();
  });
  await step("profession guidance: groups and professions are searched by the words on the page, so a Welsh copy searches in Welsh", async () => {
    const cy = await browser.newPage({ viewport: { width: 390, height: 800 } });
    cy.on("pageerror", (e) => errors.push(e.message));
    await cy.route(/(cdnjs|cdn\.jsdelivr\.net)/, (r) => r.abort());
    const html = fs.readFileSync(path.join(root, "v4/pages/profession-guidance.html"), "utf8")
      .replace(">Podiatrist</span>", ">Podiatrydd</span>").replace("<h2>Dental Professions</h2>", "<h2>Proffesiynau Deintyddol</h2>")
      .replace(">No matching professions</p>", ">Dim proffesiynau yn cyfateb</p>");
    await cy.route(/pages\/profession-guidance\.html/, (r) => r.fulfill({ body: html, contentType: "text/html" }));
    await cy.goto(base.replace("builder/index.html", "pages/profession-guidance.html"));
    const input = cy.locator("#search-input"), options = () => cy.locator("#suggestion-results li").allTextContents();
    await input.fill("podiatr");
    assert.deepEqual(await options(), ["Podiatrydd"]);
    await input.fill("deintydd");
    assert.deepEqual(await options(), ["Proffesiynau Deintyddol"]);
    await input.press("Enter");
    assert.equal(await cy.locator("#search-results-box h2").textContent(), "Proffesiynau Deintyddol");
    assert.equal(await cy.locator("#content-container").isHidden(), true);
    await input.fill("zzz");
    assert.deepEqual(await options(), ["Dim proffesiynau yn cyfateb"]);
    assert.equal(await cy.locator("#content-container").isVisible(), true);
    await cy.close();
  });
  await step("Explain this code: click the preview to see the HTML and CSS, switch a style off, and the page is not changed", async () => {
    const context = await browser.newContext({ viewport: { width: 1500, height: 950 } });
    const x = await context.newPage();
    x.on("pageerror", (e) => errors.push(e.message));
    await x.goto(base);
    await x.route(/(cdnjs|youtube|heiw|jsdelivr)/, (r) => r.abort());
    await x.evaluate(async () => {
      const { newPage, addNode } = await import("./core/page.js");
      let page = newPage("information");
      page.meta.title = "A title";
      for (const type of ["section", "resource-cards"]) page = addNode(page, null, type).page;
      const { createStore } = await import("./ui/store.js");
      createStore().open(page);
    });
    await x.reload();
    await x.locator("#menu-project summary").click();
    await x.locator("#explain-open").click();
    const dialog = x.locator("#explain");
    const inside = x.frameLocator("#explain iframe");
    await inside.locator(".card--link .card__body").click();
    await dialog.locator(".explain-trail").getByRole("button", { name: "div.card", exact: true }).click();
    await dialog.locator(".css-selector", { hasText: ".card--link:hover" }).waitFor();
    const note = dialog.locator(".explain-note");
    assert.match(await note.innerText(), /What it is \(HTML\)[\s\S]*How it looks \(CSS\)[\s\S]*What it does/);
    assert.doesNotMatch(await note.innerText(), /\bnull\b|undefined/);
    assert.ok((await dialog.locator(".code-line.is-picked").count()) >= 1);
    const card = inside.locator(".card--link").first();
    const corner = () => card.evaluate((e) => getComputedStyle(e).borderTopLeftRadius);
    assert.equal(await corner(), "10px");
    await dialog.locator(".css-line", { hasText: "border-radius: var(--card-radius)" }).locator("input").uncheck();
    await x.waitForFunction(() => !!document.querySelector("#explain .css-line.is-off"));
    assert.equal(await corner(), "0px");
    await dialog.getByRole("button", { name: "Show it hovered" }).click();
    await x.waitForTimeout(500);
    assert.notEqual(await card.evaluate((e) => getComputedStyle(e).transform), "none");
    await x.screenshot({ path: process.env.EXPLAIN_SHOT ?? "/dev/null", type: "png" });
    await dialog.getByRole("button", { name: /Put everything back/ }).click();
    await x.waitForTimeout(300);
    assert.equal(await corner(), "10px");
    await dialog.locator(".code-line button.code-tag", { hasText: /^a$/ }).first().click();
    await x.waitForTimeout(400);
    assert.match(await dialog.locator(".explain-note").innerText(), /^<a>[\s\S]*A link[\s\S]*How it looks/);
    await dialog.locator(".explain-close").click();
    assert.ok(await x.locator("#undo").isDisabled());
    await context.close();
  });
  await step("on a new day it asks whether to carry on, offers a copy, and does not ask again that day", async () => {
    const context = await browser.newContext({ viewport: { width: 1400, height: 850 }, acceptDownloads: true });
    const w = await context.newPage();
    w.on("pageerror", (e) => errors.push(e.message));
    await w.route(/(cdnjs|youtube|heiw|jsdelivr)/, (r) => r.abort());
    await w.goto(base);
    const yesterday = () => w.evaluate(async () => {
      const { newPage } = await import("./core/page.js");
      const page = newPage("information");
      page.meta.title = "Kept page";
      localStorage.setItem("ytd-v4-builder:project", JSON.stringify({ app: "ytd-v4-builder", schema: 1, savedAt: Date.now() - 36 * 3600 * 1000, page }));
    });
    await yesterday();
    await w.reload();
    const ask = w.locator("#welcome");
    assert.match(await ask.innerText(), /You were working on “Kept page”\. You last had it open on/);
    const [download] = await Promise.all([w.waitForEvent("download"), ask.getByRole("button", { name: "Save a copy to a file" }).click()]);
    assert.equal(download.suggestedFilename(), "kept-page.page.json");
    await w.reload(); // not answered yet, so it asks again
    await ask.getByRole("button", { name: "Carry on" }).click();
    assert.equal(await w.locator("#form-title").textContent(), "Page settings");
    await w.reload();
    await w.locator("#form-title").waitFor();
    assert.equal(await ask.count(), 0);
    await yesterday();
    await w.reload();
    await ask.getByRole("button", { name: "Start a new page" }).click();
    await w.locator('[data-act="cancel"]').click(); // the old page is still there to go back to
    assert.equal(await w.getByLabel("Page title").inputValue(), "Kept page");
    await context.close();
  });
  await step("All sentences: sections start closed, and standard wording and translated sentences can be hidden", async () => {
    const context = await browser.newContext({ viewport: { width: 1400, height: 900 } });
    const f = await context.newPage();
    f.on("pageerror", (e) => errors.push(e.message));
    await f.route(/(cdnjs|youtube|heiw|jsdelivr)/, (r) => r.abort());
    await f.goto(base);
    await f.locator('[data-template="information"]').click();
    await f.getByLabel("Page title").fill("Filter me");
    await f.getByRole("button", { name: "Welsh translation" }).click();
    await f.getByRole("button", { name: "All sentences" }).click();
    const seen = () => f.locator(".tr-row:visible").count();
    assert.equal(await seen(), 0);
    const first = f.locator(".tr-grouptoggle:visible").first();
    await first.click();
    assert.equal(await first.getAttribute("aria-expanded"), "true");
    assert.ok(await seen());
    await f.getByRole("button", { name: "Open all sections" }).click();
    const all = await seen();
    await f.getByLabel("Hide standard wording").check();
    assert.ok((await seen()) < all);
    assert.equal(await f.locator(".tr-row:visible .tr-badge", { hasText: "Standard wording" }).count(), 0);
    await f.getByLabel("Hide sentences that have Welsh").check();
    const row = f.locator(".tr-row:visible", { hasText: "Filter me" });
    await row.locator("textarea").fill("Hidlo fi");
    assert.equal(await row.count(), 1, "a row stays while its Welsh is typed");
    await f.getByLabel("Hide sentences that have Welsh").uncheck();
    await f.getByLabel("Hide sentences that have Welsh").check();
    assert.equal(await row.count(), 0);
    await f.getByRole("button", { name: "Close all sections" }).click();
    assert.equal(await seen(), 0);
    await f.screenshot({ path: process.env.FILTER_SHOT ?? "/dev/null", type: "png" });
    await context.close();
  });
  await step("the Welsh round trip: set a Welsh link, download the document, upload it filled in, and undo in one step", async () => {
    const context = await browser.newContext({ viewport: { width: 1400, height: 850 }, acceptDownloads: true });
    const tr = await context.newPage();
    tr.on("pageerror", (e) => errors.push(e.message));
    await tr.route(/(cdnjs|youtube|heiw|jsdelivr)/, (r) => r.abort());
    await tr.goto(base);
    await tr.evaluate(async () => {
      const { newPage, addNode } = await import("./core/page.js");
      let page = newPage("information");
      const added = addNode(page, null, "text");
      page = added.page ?? added;
      const find = (nodes) => nodes.find((n) => n.type === "text") ?? nodes.map((n) => find(n.children ?? [])).find(Boolean);
      find(page.children).values.html = '<p>Read the <a href="https://example.org/guide.docx">guide</a> today.</p>';
      const { createStore } = await import("./ui/store.js");
      createStore().open(page);
    });
    await tr.reload();
    await tr.getByRole("button", { name: "Welsh translation" }).click();
    await tr.getByRole("button", { name: "All sentences" }).click();
    await tr.getByRole("button", { name: "Open all sections" }).click();
    const row = tr.locator(".tr-row", { hasText: "Read the" });
    const rows = await tr.locator(".tr-row").count();
    // the Link control: closed to begin with, opened and filled from the keyboard
    assert.equal(await row.locator(".tr-link input").isVisible(), false);
    await row.locator(".tr-link summary").focus();
    await tr.keyboard.press("Enter");
    await row.getByLabel("Welsh address (optional)").fill("https://example.org/canllaw.docx");
    assert.match(await row.locator(".tr-link summary").innerText(), /Welsh link set/);
    assert.equal(await tr.locator(".tr-row").count(), rows);

    await tr.locator("#tr-download summary").click();
    const [download] = await Promise.all([tr.waitForEvent("download"), tr.locator("#tr-download-missing").click()]);
    assert.match(download.suggestedFilename(), /for-translation\.docx$/);
    const bytes = [...fs.readFileSync(await download.path())];
    // fill in the Welsh column, as a translator would
    const filled = await tr.evaluate(async (input) => {
      const { readDocx, docx, table, paragraph } = await import("./translate/docx.js");
      const read = await readDocx(new Uint8Array(input));
      const rows = read.tables[0].filter((r) => r.length === 2);
      return [...docx(table([7500, 7500], rows.map((r, i) => ({ cells: [r[0], i ? `CY ${r[0].split("\n").pop()}` : r[1]].map((t) => paragraph(t)) }))))];
    }, bytes);
    await tr.locator("#tr-bring summary").click();
    await tr.locator("#tr-upload").click();
    await tr.locator("#upload-welsh-file").setInputFiles({ name: "back.docx", mimeType: "application/vnd.openxmlformats-officedocument.wordprocessingml.document", buffer: Buffer.from(filled) });
    await tr.getByRole("button", { name: "Use this Welsh" }).click();
    assert.match(await tr.locator(".tr-summary").innerText(), /^(\d+) of \1 done/);
    await tr.getByRole("button", { name: "To check" }).click();
    assert.equal(await tr.locator(".tr-row:visible").count(), 0);
    assert.match(await tr.locator(".tr-empty").innerText(), /Nothing needs attention/);
    await tr.locator("#undo").click();
    assert.match(await tr.locator(".tr-summary").innerText(), /^[0-9]+ of/);
    assert.doesNotMatch(await tr.locator(".tr-summary").innerText(), /^(\d+) of \1 done/);
    assert.ok(!(await tr.locator("#translate").innerText()).includes("null"));
    await tr.locator("#redo").click();
    await tr.frameLocator("#preview iframe").getByText("CY Read the").waitFor();
    await tr.locator("#tr-bring summary").click();
    await tr.locator("#tr-upload").click();
    await tr.locator("#upload-welsh-file").setInputFiles({ name: "wrong.docx", mimeType: "application/octet-stream", buffer: Buffer.from("not a document") });
    await tr.locator("#upload-welsh .import-error").waitFor();
    assert.match(await tr.locator("#upload-welsh .import-error").innerText(), /could not read that file/);
    await tr.keyboard.press("Escape");
    await tr.screenshot({ path: process.env.SHOT ?? "/dev/null", type: "png" });
    await context.close();
  });
  assert.deepEqual(errors, []);
  await browser.close(); server.close();
})().catch((e) => { console.error(e); process.exit(1); });
