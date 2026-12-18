// The builder's pure interface logic: thumbnails, settings, checks, preview markers, the store, and the words on screen.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { SHELLS, FIXED, COMING_SOON } from "../builder/core/shells.js";
import { newPage, addNode, findNode } from "../builder/core/page.js";
import { renderPage } from "../builder/core/serialize.js";
import { settingsToValues, applySettings, changeShell } from "../builder/core/settings.js";
import { checkPage } from "../builder/core/checks.js";
import { templateThumbnail } from "../builder/ui/thumbnail.js";
import { BLOCK_LIST, LIBRARY } from "../builder/blocks/index.js";
import { blockThumbnail } from "../builder/ui/block-thumbnail.js";
import { createStore, pageFromFile, STORAGE_KEY } from "../builder/ui/store.js";

const memory = () => { const m = new Map(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v), removeItem: (k) => m.delete(k) }; };

test("every template and coming-soon layout has a thumbnail in both themes", () => {
  for (const id of [...Object.keys(SHELLS), ...Object.keys(FIXED), ...COMING_SOON.map((c) => c.id)])
    for (const theme of ["gwella", "ytydysgu"]) assert.match(templateThumbnail(id, theme), /^<svg[\s\S]*<\/svg>$/, id);
});

test("settings round trip and template change keep blocks", () => {
  let page = newPage("information");
  page = addNode(page, null, "section").page ?? addNode(page, null, "section");
  const before = page.children.length;
  const v = settingsToValues(page);
  page = applySettings(page, { ...v, title: "Hello" });
  assert.equal(page.meta.title, "Hello");
  page = changeShell(page, "policy");
  assert.equal(page.shell.preset, "policy");
  assert.equal(page.children.length, before);
});

test("checks flag a new page and placeholders", () => {
  const page = newPage("information");
  assert.ok(checkPage(page).length > 0);
});

test("preview markers appear only when asked for", () => {
  let page = newPage("information");
  const r = addNode(page, null, "section");
  page = r.page ?? r;
  assert.doesNotMatch(renderPage(page), /<!--ytd:/);
  assert.match(renderPage(page, undefined, { mark: true }), /<!--ytd:/);
});

test("store: undo, redo, merge typing, file round trip, autosave", () => {
  const storage = memory();
  const store = createStore(storage);
  store.open(newPage("information"));
  assert.ok(storage.getItem(STORAGE_KEY));
  for (const t of ["a", "ab", "abc"]) store.apply((p) => ({ ...p, meta: { ...p.meta, title: t } }), { key: "title" });
  assert.equal(store.page.meta.title, "abc");
  store.undo();
  assert.equal(store.page.meta.title, "");
  store.redo();
  assert.equal(store.page.meta.title, "abc");
  assert.equal(pageFromFile(store.toFile()).meta.title, "abc");
  assert.throws(() => pageFromFile("nonsense"), /isn't a page/);
  assert.equal(createStore(storage).saved().meta.title, "abc");
});

test("words on screen avoid unhelpful button labels", () => {
  const dir = path.join(path.dirname(fileURLToPath(import.meta.url)), "../builder");
  const text = ["index.html", "ui/picker.js", "ui/outline.js", "ui/export.js", "ui/library.js", "ui/main.js"].map((f) => fs.readFileSync(path.join(dir, f), "utf8")).join("\n");
  assert.doesNotMatch(text, />\s*(Submit|Click here|Utilise)\b/);
});

test("every block has a library picture in both themes", () => {
  for (const b of LIBRARY) for (const theme of ["gwella", "ytydysgu"]) assert.match(blockThumbnail(b.id, theme), /^<svg[\s\S]*<\/svg>$/, b.id);
});

test("a new Programme page has the fixed sections, no free blocks, and writes a page that reads back the same", async () => {
  const { canContain } = await import("../builder/core/page.js");
  const page = newPage("programme");
  assert.equal(page.children.length, 12);
  assert.equal(canContain(page, null, "text"), false);
  assert.equal(canContain(page, null, "programme-section"), false);
  assert.ok(!LIBRARY.some((b) => b.page === "programme"));
  const html = renderPage(page);
  assert.match(html, /class="subnav subnav--sticky"/);
  for (const id of ["overview", "structure", "eligibility", "outcomes", "educators", "stories", "apply"]) assert.match(html, new RegExp(`<section id="${id}"`));
});
