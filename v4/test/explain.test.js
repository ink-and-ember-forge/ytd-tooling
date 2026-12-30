// "Explain this code": every tag and setting a page can have is explained, the blocks with a walk-through explain every
// class they write, and the words follow the style guide.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { explainPage, explainTarget, listBlocks, tagNote, attributeNote, classNote } from "../builder/explain/engine.js";
import { TAGS, ATTRIBUTES, FAMILIES, SOME, CLASSES, BLOCK_NOTES, INTRO } from "../builder/explain/words.js";
import { parseCss, selectorParts, writeCss, beaten, specificity } from "../builder/explain/css.js";
import { PROPERTIES, propertyNote, INTERACTIONS } from "../builder/explain/styles.js";
import { newPage, addNode } from "../builder/core/page.js";

const pages = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../pages");
const sample = () => {
  let p = newPage("information");
  p.meta.title = "A title";
  for (const t of ["section", "accordion", "buttons"]) p = addNode(p, null, t).page;
  return p;
};

test("every tag and setting on the test pages has a note", () => {
  const missing = new Set();
  for (const file of fs.readdirSync(pages).filter((f) => f.endsWith(".html"))) {
    const html = fs.readFileSync(path.join(pages, file), "utf8").split('id="page-container"')[1] ?? "";
    for (const m of html.replace(/<script[\s\S]*?<\/script>/g, "").matchAll(/<([a-z][\w-]*)((?:\s+[^\s=>/]+(?:="[^"]*")?)*)/g)) {
      if (!TAGS[m[1]]) missing.add(`<${m[1]}>`);
      for (const a of m[2].matchAll(/\s+([^\s=>/]+)(?:="[^"]*")?/g)) if (!attributeNote(a[1])) missing.add(a[1]);
    }
  }
  assert.deepEqual([...missing], []);
});

test("the blocks with a walk-through explain every class they write, and the page frame does too", () => {
  const page = sample();
  for (const uid of ["page", ...listBlocks(page).map((b) => b.uid)]) {
    const target = explainTarget(page, uid);
    assert.ok(target.note, target.label);
    const classes = target.lines.flatMap((l) => (l.pieces ?? []).filter((p) => p.kind === "val" && p.name === "class").flatMap((p) => p.text.slice(1, -1).split(/\s+/)));
    assert.deepEqual(classes.filter((c) => c && !classNote(c)), [], target.label);
    for (const l of target.lines) if (l.tag) assert.ok(tagNote(l.tag).what);
  }
});

test("the whole page shows each block as one line, and a block shows its own items", () => {
  const page = sample();
  assert.deepEqual(explainTarget(page).lines.filter((l) => l.kind === "block").map((l) => l.text), ["Section: New section", "Accordion", "Buttons"]);
  const accordion = listBlocks(page).find((b) => b.type === "accordion");
  const target = explainTarget(page, accordion.uid);
  assert.equal(target.lines.filter((l) => l.tag === "button" && l.kind === "open").length, 2);
  assert.equal(explainPage(page).elements.filter((e) => e.uid === accordion.uid && e.classes.includes("accordion-item")).length, 2);
});

test("the words are short and have no em dashes", () => {
  const entries = [...Object.values(TAGS), ...Object.values(ATTRIBUTES), ...Object.values(SOME), ...Object.values(CLASSES), ...FAMILIES.map((f) => f[1]), ...Object.values(BLOCK_NOTES), INTRO, ...INTERACTIONS.map(({ when, what, by }) => ({ when, what, by })), ...Object.values(PROPERTIES).map((what) => ({ what }))];
  for (const text of entries.flatMap((e) => Object.values(e))) {
    assert.ok(!text.includes("—"), text);
    for (const sentence of text.split(/(?<=[.?!])\s+/)) assert.ok(sentence.split(/\s+/).length <= 30, sentence);
  }
});

const sheet = fs.readFileSync(path.join(pages, "../dist/ytd-template.css"), "utf8");

test("every style setting in the central style code has a note", () => {
  const rules = parseCss(sheet);
  assert.ok(rules.length > 300);
  const missing = new Set(rules.flatMap((r) => r.declarations.map((d) => d.prop)).filter((p) => !p.startsWith("--") && !PROPERTIES[p]));
  assert.deepEqual([...missing], []);
  assert.match(propertyNote("--card-radius"), /named value/);
});

test("style rules are read with their nesting and screen widths, and one setting can be switched off", () => {
  const css = `/* a { } */ .a { color: red; &:hover .b { text-decoration: none !important } @media (max-width: 9px) { margin: 0; } }`;
  const rules = parseCss(css);
  assert.deepEqual(rules.map((r) => [r.selector, r.media, r.declarations.map((d) => d.prop)]), [[".a", [], ["color"]], [".a:hover .b", [], ["text-decoration"]], [".a", ["(max-width: 9px)"], ["margin"]]]);
  const without = writeCss(css, rules, new Set(["0:0"]));
  assert.equal(parseCss(without).length, 2);
  assert.match(writeCss(css, rules, new Set(), "hover"), /\.a\[data-ex-state\] \.b\{text-decoration:none!important\}/);
  const [part] = selectorParts(".a:hover .b");
  assert.deepEqual([part.state, part.plain, part.anchor], ["hover", ".a .b", ".a"]);
  assert.equal(selectorParts(".card--link:hover")[0].anchor, null);
  assert.equal(selectorParts(".x::before")[0].part, "before");
});

test("the stronger rule wins, and the other setting is marked as beaten", () => {
  assert.ok(specificity("#page-container .a") > specificity(".a.b.c"));
  const lost = beaten([
    { key: "1", prop: "color", important: false, weight: 100, order: 2 },
    { key: "2", prop: "color", important: false, weight: 200, order: 1 },
  ]);
  assert.deepEqual([...lost], ["1"]);
});
