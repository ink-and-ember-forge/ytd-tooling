// The Welsh layer: sentence splitting, tags, finding every piece of text, and writing the Welsh copy.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { parseHTML } from "linkedom";
import { sentences, checkTags, scan, translateRoot, ATTRIBUTES } from "../builder/translate/segments.js";
import { analyse, bySection, keyOf, setWelsh, setWhole, welshForPlatform, welshPageHtml } from "../builder/translate/translate.js";
import { TERMS } from "../builder/translate/terms.js";
import { newPage, addNode } from "../builder/core/page.js";
import { renderPage } from "../builder/core/serialize.js";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const releases = JSON.parse(fs.readFileSync(path.join(root, "releases.json"), "utf8"));
const parse = (html) => parseHTML(`<!doctype html><html><body><div id="r">${html}</div></body></html>`).document.getElementById("r");
const container = (html) => parse(html).firstElementChild;

test("sentences split at full stops, but not after abbreviations or inside a link", () => {
  assert.deepEqual(sentences("One. Two! Three?"), ["One.", "Two!", "Three?"]);
  assert.deepEqual(sentences("Ask Dr. Jones, e.g. today. Then go."), ["Ask Dr. Jones, e.g. today.", "Then go."]);
  assert.deepEqual(sentences("Version 3.5 is out. Read <1>this. And that.</1> Done."), ["Version 3.5 is out.", "Read <1>this. And that.</1> Done."]);
  assert.deepEqual(sentences("No full stop here"), ["No full stop here"]);
});

test("a Welsh sentence must keep the English sentence's tags, in order", () => {
  assert.equal(checkTags("Read <1>this</1> now.", "Darllenwch <1>hwn</1> nawr."), null);
  assert.match(checkTags("Read <1>this</1> now.", "Darllenwch hwn nawr."), /missing/);
  assert.match(checkTags("Read <1>this</1> now.", "Darllenwch <1>hwn</1> <2>nawr</2>."), /does not have/);
  assert.match(checkTags("A <1>b <2>c</2></1>.", "A <1>b <2>c</1></2>."), /order/);
});

test("scan finds words, screen reader text, attributes and the date, and keeps icons out of the text", () => {
  const c = container('<div id="page-container"><p>Read the <a href="#">policy <i class="fa-solid x"></i><span class="visually-hidden"> (opens in a new tab)</span></a> now.</p><img src="x" alt="A cat"><p class="timestamp">Webpage last updated on <span class="timestamp__date">1 May</span>.</p></div>');
  const units = scan(c);
  const sources = units.map((u) => (u.type === "run" ? u.parts : [u.source])).flat();
  assert.deepEqual(sources, ["Read the <1>policy</1> now.", "(opens in a new tab)", "A cat", "Webpage last updated on <1/>.", "1 May"]);
});

test("translating puts the Welsh in, lets tags move, and leaves English where there is no Welsh", () => {
  const c = container('<div id="page-container"><p>Read the <a href="#x">policy</a> first. Then rest.</p></div>');
  const cy = { "Read the <1>policy</1> first.": "Darllenwch y <1>polisi</1> yn gyntaf.", "Then rest.": "Yna gorffwyswch <1>x</1>." };
  const rows = translateRoot(c, (s) => cy[s]);
  assert.deepEqual(rows.map((r) => r.state), ["done", "problem"]); // the second Welsh sentence invents a tag
  assert.equal(c.getAttribute("lang"), "cy");
  assert.equal(c.innerHTML, '<p>Darllenwch y <a href="#x">polisi</a> yn gyntaf. Then rest.</p>');
  const moved = container('<div id="page-container"><p>Go to the <a href="#x">page</a> and <strong>read</strong> it.</p></div>');
  translateRoot(moved, () => "Darllenwch ef a <2>mynd</2> i'r <1>dudalen</1>.".replace("<2>mynd</2>", "<2>x</2>"));
  assert.match(moved.innerHTML, /<a href="#x">tudalen|dudalen<\/a>/);
});

test("a page's Welsh survives being written and read: attributes, hidden text and icons come through", () => {
  const c = container('<div id="page-container"><a href="#" aria-label="Open the doc">Doc <i class="fa-solid fa-x"></i><span class="visually-hidden"> (opens in a new tab)</span></a></div>');
  const cy = { Doc: "Dogfen", "Open the doc": "Agor y ddogfen", "(opens in a new tab)": "(yn agor mewn tab newydd)" };
  translateRoot(c, (s) => cy[s]);
  assert.equal(c.innerHTML, '<a href="#" aria-label="Agor y ddogfen">Dogfen <i class="fa-solid fa-x"></i><span class="visually-hidden"> (yn agor mewn tab newydd)</span></a>');
});

// Every piece of text the template can write must be found. Swap every letter for x (keeping tags): if any other letter is left in
// a text node or a translatable attribute, something was missed.
const lettersOutsideX = (root) => {
  const bad = [];
  const walk = (el) => {
    for (const [name] of ATTRIBUTES) {
      const v = el.getAttribute?.(name);
      if (v && /[^\Wx_\d]/u.test(v.replace(/[^\p{L}]/gu, "").replace(/x/g, ""))) bad.push(`@${name}="${v}"`);
    }
    for (const n of el.childNodes) {
      if (n.nodeType === 3 && /\p{L}/u.test(n.nodeValue.replace(/x/g, ""))) bad.push(JSON.stringify(n.nodeValue.trim().slice(0, 50)));
      if (n.nodeType === 1 && !["SCRIPT", "STYLE", "SVG"].includes(n.tagName.toUpperCase())) walk(n);
    }
  };
  walk(root);
  return bad;
};
const toX = (s) => s.replace(/(<\/?\d+\/?>)|(\p{L})/gu, (m, tag) => (tag ? tag : "x"));

test("every piece of text on every template and every test page is found", () => {
  const pages = [];
  for (const file of fs.readdirSync(path.join(root, "pages")).filter((f) => f.endsWith(".html"))) {
    pages.push([file, parseHTML(fs.readFileSync(path.join(root, "pages", file), "utf8")).document.getElementById("page-container")]);
  }
  for (const preset of ["information", "about", "programme"]) {
    let p = newPage(preset);
    p.meta.title = "A title";
    if (preset !== "programme") for (const t of ["section", "accordion", "resource-cards", "buttons", "media-text", "image-text", "hero-text"]) p = addNode(p, null, t).page;
    pages.push([`new ${preset}`, container(renderPage(p))]);
  }
  for (const [name, c] of pages) {
    c.querySelector("[data-ytd-footer]")?.remove(); // the shared footer brings its own Welsh
    c.querySelectorAll(".card[data-filter]").forEach((card) => card.removeAttribute("data-filter")); // left out on purpose: no built page searches cards
    translateRoot(c, toX);
    assert.deepEqual(lettersOutsideX(c), [], `${name}: text that was not found`);
  }
});

test("the Welsh page of a project: translations are kept on the page and the same English shares one Welsh", () => {
  let page = newPage("information");
  page.meta.title = "Hello world";
  page = addNode(page, null, "section").page;
  let a = analyse(page, { parse });
  assert.ok(a.missing >= 1 && a.done >= 1, "the agreed wording (contents heading and so on) is filled in already; the page's own words are not");
  const before = a.done;
  page = setWelsh(page, "Hello world", "Helo fyd");
  a = analyse(page, { parse });
  assert.ok(a.done > before);
  assert.match(welshPageHtml(page, { parse }), /<h1 id="header-h1">Helo fyd<\/h1>/);
  assert.match(welshForPlatform(page, releases, { parse }), /lang="cy"/);
  assert.equal(setWelsh(page, "Hello world", "  ").translations.memory["hello world"], undefined);
  assert.equal(setWhole(page, "x", true).translations.whole.x, true);
});

test("a phrase is listed once, whatever its capitals, and its Welsh is used wherever it appears", () => {
  let page = newPage("information");
  page = addNode(page, null, "section", { values: { title: "Same words" } }).page;
  page = addNode(page, null, "section", { values: { title: "same WORDS" } }).page;
  page = addNode(page, null, "section", { values: { title: "Other" } }).page;
  let a = analyse(page, { parse });
  assert.equal(a.rows.filter((r) => keyOf(r.source) === "same words").length, 1, "one row for both headings");
  const row = a.rows.find((r) => keyOf(r.source) === "same words");
  assert.equal(row.count >= 2, true);
  assert.deepEqual(row.variants, ["same WORDS"]);
  page = setWelsh(page, "Same words", "Yr un geiriau");
  const html = welshPageHtml(page, { parse });
  assert.equal((html.match(/Yr un geiriau/g) ?? []).length >= 2, true, "both headings and the contents-list links use it");
  // an older save that kept the Welsh under the exact English still works
  const old = { ...page, translations: { memory: { "Other": "Arall" }, whole: {} } };
  assert.match(welshPageHtml(old, { parse }), /Arall/);
});

test("rows are grouped by the part of the page they are in, each phrase in the first part it appears", () => {
  let page = newPage("information");
  page.meta.title = "Top title";
  page = addNode(page, null, "section", { values: { title: "First part" } }).page;
  page = addNode(page, null, "section", { values: { title: "Second part" } }).page;
  const groups = bySection(analyse(page, { parse }).rows);
  const labels = groups.map((g) => g.label);
  assert.equal(labels[0], "Top of the page");
  assert.ok(labels.includes("First part") && labels.includes("Second part") && labels.includes("Bottom of the page"));
  assert.ok(labels.indexOf("First part") < labels.indexOf("Second part"));
  const bottom = groups.find((g) => g.label === "Bottom of the page");
  assert.ok(bottom.rows.some((r) => r.source.startsWith("Webpage last updated")));
  // the same phrase is not listed twice across groups (a section heading sits in its own section, not at the contents list)
  const all = groups.flatMap((g) => g.rows.map((r) => keyOf(r.source)));
  assert.equal(new Set(all).size, all.length);
});

test("the terms list has no duplicates, ignoring capitals", () => {
  const seen = new Set();
  for (const t of TERMS) {
    const key = keyOf(t.en);
    assert.ok(!seen.has(key), key);
    seen.add(key);
  }
});

test("in an action list, each button is its own phrase and the hidden heading shares the heading's Welsh", () => {
  let page = newPage("information");
  page = addNode(page, null, "action-list").page;
  const { rows } = analyse(page, { parse });
  const sources = rows.map((r) => r.source);
  assert.ok(sources.includes("Start") && sources.includes("Read the guide"));
  assert.equal(sources.filter((s) => /First task/.test(s)).length, 1);
  assert.ok(!sources.some((s) => /<\d+>Start/.test(s)));

  page = setWelsh(page, "First task", "Tasg gyntaf");
  page = setWelsh(page, "Start", "Dechrau");
  assert.match(welshPageHtml(page, { parse }), /Dechrau<span class="visually-hidden">: Tasg gyntaf<\/span>/);
});

test("each part of a cohort is its own phrase, so Date: and Location: are translated once", () => {
  let page = newPage("programme");
  const uid = page.children.find((n) => n.type === "programme-apply").uid;
  const cohorts = [{ name: "Cohort 10", date: "4 March 2027", location: "Cardiff" }, { name: "Cohort 11", date: "5 May 2027", location: "Online" }];
  page = { ...page, children: page.children.map((n) => (n.uid === uid ? { ...n, values: { ...n.values, cohorts } } : n)) };
  const sources = analyse(page, { parse }).rows.map((r) => r.source);
  assert.equal(sources.filter((s) => s === "Date:").length, 1);
  assert.equal(sources.filter((s) => s === "Location:").length, 1);
  assert.ok(sources.includes("Cohort 11") && sources.includes("5 May 2027"));
  page = setWelsh(setWelsh(page, "Date:", "Dyddiad:"), "4 March 2027", "4 Mawrth 2027");
  assert.match(welshPageHtml(page, { parse }), /<strong>Dyddiad: <\/strong>4 Mawrth 2027<br>/);
});

test("a reference marker is one tag to the translator, and the words around it survive", () => {
  const root = parseHTML(`<div id="page-container"><p>It matters.<sup class="ref"><a class="ref__link" href="#ref-1"><span class="visually-hidden">Reference </span>1</a></sup> It does.</p></div>`).document.querySelector("#page-container");
  const rows = translateRoot(root, (en) => ({ "It matters.<1/>": "Mae o bwys.<1/>", Reference: "Cyfeirnod" })[en]);
  assert.ok(rows.some((r) => r.source === "It does."));
  assert.ok(root.innerHTML.includes("Mae o bwys.<sup") && root.innerHTML.includes("Cyfeirnod"));
});
