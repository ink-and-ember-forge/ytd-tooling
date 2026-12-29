// The page builder's core: the page model, the blocks, the serializer and the lossless importer. All of it is pure, so it runs here in Node.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { parseHTML } from "linkedom";
import { BLOCKS, BLOCK_LIST, LIBRARY } from "../builder/blocks/index.js";
import { SHELLS } from "../builder/core/shells.js";
import { newPage, addNode, moveNode, removeNode, duplicateNode, updateValues, canContain, findNode, walk } from "../builder/core/page.js";
import { numberChanges, renumberPage } from "../builder/core/refs.js";
import { renderPage, renderNode, newContext, assetTags, pageForPlatform } from "../builder/core/serialize.js";
import { resolveDrop, outdent, indent } from "../builder/core/drag.js";
import { importPage } from "../builder/core/import.js";
import { importWelsh } from "../builder/translate/diff.js";
import { canonical, canonicalSelf } from "../builder/core/dom.js";
import { VENDOR } from "../builder/core/vendor.js";
import { contractFor } from "../scripts/lib/contract.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = (rel) => fs.readFileSync(path.join(root, rel), "utf8");
const releases = JSON.parse(read("releases.json"));
const parse = (html) => parseHTML(`<!doctype html><html><body><div id="r">${html}</div></body></html>`).document.getElementById("r");
const containerOf = (file) => parseHTML(read(`pages/${file}`)).document.getElementById("page-container");
const imp = (file) => importPage(containerOf(file), { parse });

// ---- the importer never changes a page --------------------------------------------------------------------------------

const SUPPORTED = ["about", "directory-pathways", "directory-tiles", "directory-tiles-intro", "homepage", "hub-home", "information", "organisation-hub", "policy", "profession-guidance", "resources-full", "resources-minimal"];

for (const name of SUPPORTED) {
  test(`${name}: opening the test page and exporting it again gives the same page`, () => {
    const r = imp(`${name}.html`);
    assert.ok(r.ok, r.reason);
    assert.equal(r.same, true);
    // and what the builder writes is what it reads: write it, read it again, get the same model
    const again = importPage(parse(renderPage(r.page)).firstElementChild, { parse });
    assert.deepEqual(again.page, r.page);
  });
}

test("information: every part of the page is a block from the library, nothing falls back to custom code", () => {
  const r = imp("information.html");
  assert.deepEqual(r.raw, []);
  assert.equal(r.blocks.html, undefined);
  assert.deepEqual(r.blocks, { section: 5, "hero-text": 1, "media-text": 2, accordion: 2, "accordion-item": 6, text: 3, "resource-cards": 4, buttons: 1, "image-text": 1 });
});

test("the old pathways page, with its own filters, is refused with a reason, not misread", () => {
  const container = parse('<div id="page-container" data-theme="gwella" data-base-version="4"><div class="media-text media-text--intro"><div class="media-text__body"><h1 id="header-h1">Find your pathway</h1></div></div><div class="main-grid main-grid--wide"><div class="content-column"><div class="content-body"><section class="filters"></section></div></div></div></div>').firstElementChild;
  const r = importPage(container, { parse });
  assert.equal(r.ok, false);
  assert.match(r.reason, /old filters of the pathways directory/);
});

test("the Programme page imports with no custom code and comes back identical", () => {
  const r = imp("programme.html");
  assert.equal(r.ok, true);
  assert.deepEqual(r.raw, []);
  // The builder writes the date inside <span class="timestamp__date">, as every other template does (the test page does not), so the
  // two differ by that one tag. What matters is that the page it reads back is stable.
  const again = importPage(parse(renderPage(r.page)).firstElementChild, { parse });
  assert.equal(again.ok && again.same, true);
  assert.deepEqual(again.page.children, r.page.children);
  assert.equal(r.page.shell.fixed, true);
  assert.equal(r.page.children.length, 12);
  assert.equal(r.page.programme.level, "Foundation Stage");
});

test("a block the importer can't reproduce exactly is kept as custom code, with the reason", () => {
  const container = containerOf("about.html");
  container.querySelector(".btn-group .btn").setAttribute("data-track", "yes"); // an attribute the builder has no field for
  const r = importPage(container, { parse });
  assert.ok(r.raw.some((x) => x.startsWith("buttons:")), "an attribute the builder has no field for would be lost, so the block is kept as it is");
  assert.ok(r.blocks.html >= 1);
});

// ---- the model ---------------------------------------------------------------------------------------------------------

test("every block has what the builder needs", () => {
  for (const b of BLOCK_LIST) {
    for (const key of ["id", "label", "description", "group", "placement", "uses", "fields", "defaults", "generateHTML", "match", "parse"]) assert.ok(key in b, `${b.id} lacks ${key}`);
    assert.ok(["content", "internal", "programme", "pathways", "hub", "home", "role"].includes(b.placement), b.id);
    assert.ok(b.accepts === null || b.accepts === "content" || b.accepts.every((id) => BLOCKS[id]), `${b.id} accepts an unknown block`);
    const ids = b.fields.map((f) => f.id);
    for (const k of Object.keys(b.defaults())) assert.ok(ids.includes(k), `${b.id}: default "${k}" has no field`);
  }
  assert.ok(LIBRARY.every((b) => b.placement === "content") && !LIBRARY.some((b) => b.id === "accordion-item"));
});

test("a block only writes classes the release defines (or Bootstrap and Font Awesome do)", () => {
  const have = new Set(contractFor(root).classes);
  const outside = (c) => /^fa-/.test(c) || ["collapse", "accordion-collapse", "visually-hidden"].includes(c);
  const ctx = { ...newContext(), accordion: { id: "a", level: "h3", slugs: new Set() }, actionList: { level: "h3" } };
  for (const d of BLOCK_LIST) {
    const v = d.defaults();
    if (d.id === "action-item") v.items = [{ label: "x", url: "https://example.org", newTab: true, outline: true }];
    if (d.id === "resource-cards") v.cards = [{ title: "t", url: "u", newTab: true, image: "i", kind: "k", fileSize: "PDF, 1KB", detail: "d", keywords: "" }];
    if (d.id === "image-text") v.video = "https://www.youtube.com/watch?v=abc123XYZ_-";
    if (d.id === "buttons") v.items = [{ label: "x", url: "https://example.org", newTab: true, outline: true }];
    const html = renderNode({ uid: 1, type: d.id, values: v, children: [] }, ctx);
    parse(html).querySelectorAll("*").forEach((e) =>
      e.classList.forEach((c) => assert.ok(have.has(c) || outside(c), `${d.id} writes .${c}, which the CSS does not define`)),
    );
  }
});

test("every shell is a page the serializer can write", () => {
  for (const preset of Object.keys(SHELLS)) {
    const p = newPage(preset);
    const html = renderPage(p);
    assert.match(html, /^<div id="page-container" data-theme="gwella" data-base-version="4">/);
    assert.equal((html.match(/id="header-h1"/g) || []).length, 1);
  }
});

test("a page can be built by adding blocks, and the contents list follows its sections", () => {
  let p = newPage("information");
  p = updateValues({ ...p, meta: { ...p.meta, title: "My page" } }, 0, {}); // no-op on a missing uid is harmless
  let r = addNode(p, null, "section", { values: { title: "First part" } });
  p = r.page;
  const sec = r.uid;
  p = addNode(p, null, "section", { values: { title: "Hidden part", inContents: false } }).page;
  p = addNode(p, null, "section", { values: { title: "Third", tocLabel: "Short name" } }).page;
  p = addNode(p, sec, "text", { values: { html: "<p>Hello</p>" } }).page;
  const html = renderPage(p);
  assert.match(html, /<li><a href="#first-part" class="toc-link">First part<\/a><\/li>/);
  assert.match(html, /<li><a href="#third" class="toc-link">Short name<\/a><\/li>/);
  assert.doesNotMatch(html, /href="#hidden-part"/);
  assert.match(html, /<section id="hidden-part"><h2>Hidden part<\/h2><\/section>/);
  assert.match(html, /<section id="first-part"><h2>First part<\/h2><p>Hello<\/p><\/section>/);
});

test("a page with no sections has no contents list", () => {
  assert.match(renderPage(newPage("information")), /class="main-grid standard-container no-toc"/);
});

test("ids stay unique: two sections or accordion items with the same title", () => {
  let p = newPage("information");
  p = addNode(p, null, "section", { values: { title: "Same" } }).page;
  p = addNode(p, null, "section", { values: { title: "Same" } }).page;
  const acc = addNode(p, null, "accordion");
  p = acc.page;
  p = addNode(p, acc.uid, "accordion-item", { values: { title: "Q" } }).page;
  p = addNode(p, acc.uid, "accordion-item", { values: { title: "Q" } }).page;
  const html = renderPage(p);
  assert.match(html, /<section id="same">/);
  assert.match(html, /<section id="same-2">/);
  assert.match(html, /id="accordion-h-q"/);
  assert.match(html, /id="accordion-h-q-2"/);
  const ids = [...html.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]);
  assert.equal(new Set(ids).size, ids.length, "an id appears twice");
});

test("blocks go only where they belong", () => {
  let p = newPage("information");
  assert.equal(canContain(p, null, "accordion-item"), false); // only inside an accordion
  assert.equal(canContain(p, null, "section"), true);
  const acc = addNode(p, null, "accordion");
  p = acc.page;
  assert.equal(canContain(p, acc.uid, "text"), false); // an accordion holds items, not loose blocks
  assert.equal(canContain(p, acc.uid, "accordion-item"), true);
  assert.throws(() => addNode(p, acc.uid, "text"), /can't go there/);
  const item = addNode(p, acc.uid, "accordion-item");
  assert.equal(canContain(item.page, item.uid, "resource-cards"), true);
  const media = addNode(item.page, null, "media-text");
  assert.equal(canContain(media.page, media.uid, "buttons"), true);
  assert.equal(canContain(media.page, media.uid, "text"), false);
});

test("moving, duplicating and removing leave the old page alone", () => {
  let p = newPage("information");
  const a = addNode(p, null, "section", { values: { title: "A" } });
  const b = addNode(a.page, null, "section", { values: { title: "B" } });
  const t = addNode(b.page, a.uid, "text", { values: { html: "<p>x</p>" } });
  p = t.page;
  const before = JSON.stringify(p);

  const moved = moveNode(p, t.uid, b.uid, 0);
  assert.equal(findNode(moved, t.uid).parent.uid, b.uid);
  assert.throws(() => moveNode(p, a.uid, a.uid, 0), /inside itself/);
  assert.throws(() => moveNode(p, b.uid, a.uid, 0), /can't go there/); // sections are top level only
  assert.equal(canContain(p, a.uid, "section"), false);
  const dup = duplicateNode(p, a.uid);
  const uids = [...walk(dup.page.children)].map(([n]) => n.uid);
  assert.equal(new Set(uids).size, uids.length);
  assert.equal(dup.page.children.length, 3);
  assert.equal(dup.page.children[1].values.title, "A"); // right after the original
  assert.equal(removeNode(p, a.uid).children.length, 1);
  assert.equal(JSON.stringify(p), before, "the original page changed");
});

// ---- the output ----------------------------------------------------------------------------------------------------------

test("the platform paste: floating loads @4 with no hash, a pinned version carries its hash", () => {
  const floating = assetTags("4", releases);
  assert.match(floating.head, /ytd-tooling@4\/v4\/dist\/ytd-template\.css" rel="stylesheet" crossorigin="anonymous"/);
  assert.doesNotMatch(floating.head.split("\n")[0], /integrity/);
  const version = Object.keys(releases).at(-1); // whichever release is listed, so this does not change with each version
  const dots = version.replace(/\./g, "\\.");
  const pinned = assetTags(version, releases);
  assert.match(pinned.head, new RegExp(`ytd-tooling@v${dots}/v4/dist/ytd-template\\.css" rel="stylesheet" integrity="${releases[version].css.replace(/[+/]/g, "\\$&")}"`));
  assert.match(pinned.scriptsAfter, new RegExp(`ytd-tooling@v${dots}/v4/dist/ytd-template\\.js`));
  assert.throws(() => assetTags("9", releases), /No 9\.x\.x release/);
  assert.throws(() => assetTags("4.9.9", releases), /No release 4\.9\.9/);
  const p = newPage("policy");
  const out = pageForPlatform(p, releases);
  assert.ok(out.indexOf(VENDOR.bootstrapJs.url) < out.indexOf('<div id="page-container"'), "Bootstrap's script comes before the page");
  assert.ok(out.endsWith(floating.scriptsAfter));
  assert.equal((out.match(/bootstrap\.bundle/g) || []).length, 1, "Bootstrap's script must load once");
  assert.doesNotMatch(out, /mock-|mockup|noindex/);
});

test("the libraries a page loads are the ones the test pages load", () => {
  const html = read("pages/about.html");
  for (const v of Object.values(VENDOR)) assert.ok(html.includes(v.url) && html.includes(v.integrity), `${v.url} differs from the test pages`);
});

test("canonical() ignores layout but not content", () => {
  const a = parse('<p class="x" id="y">Hello <b>there</b></p>\n  <img src="a" alt="" />');
  const b = parse('<p id="y" class="x">\n  Hello <b>there</b>\n</p><img alt="" src="a">');
  assert.equal(canonical(a), canonical(b));
  assert.notEqual(canonical(parse("<p>a&rsquo;</p>")), canonical(parse("<p>a'</p>")));
  assert.equal(canonical(parse("<p>a&rsquo;</p>")), canonical(parse("<p>a’</p>")));
  assert.equal(canonicalSelf(a.firstElementChild), '<p class="x" id="y">Hello <b>there</b></p>');
});

test("drag and drop: where a block may land, and where it may not", () => {
  let p = newPage("information");
  const add = (parent, type) => { const r = addNode(p, parent, type); p = r.page; return r.uid; };
  const s1 = add(null, "section"), s2 = add(null, "section"), t = add(s1, "text");
  // before / after / inside
  assert.deepEqual(resolveDrop(p, s2, { uid: s1, zone: "before" }), { parentUid: null, index: 0 });
  assert.deepEqual(resolveDrop(p, t, { uid: s2, zone: "end" }), { parentUid: s2, index: 0 });
  assert.deepEqual(resolveDrop(p, t, { uid: null, zone: "end" }), { parentUid: null, index: 2 });
  // no change = no drop; into itself = no drop; a section can't go inside a section
  assert.equal(resolveDrop(p, s1, { uid: s2, zone: "before" }), null);
  assert.equal(resolveDrop(p, s1, { uid: s1, zone: "start" }), null);
  assert.equal(resolveDrop(p, s2, { uid: s1, zone: "end" }), null);
  // the answer is exactly what moveNode accepts, and the block brings its children
  const d = resolveDrop(p, s1, { uid: s2, zone: "after" });
  const moved = moveNode(p, s1, d.parentUid, d.index);
  assert.deepEqual(moved.children.map((n) => n.uid), [s2, s1]);
  assert.equal(findNode(moved, t).parent.uid, s1);
  // keyboard moves
  assert.deepEqual(outdent(p, t), { parentUid: null, index: 1 });
  assert.equal(outdent(p, s1), null);
  assert.equal(indent(p, s1), null);
  // a fixed layout has no free blocks
  const prog = newPage("programme");
  const first = prog.children[0].uid;
  assert.equal(resolveDrop(prog, first, { uid: prog.children[1].uid, zone: "after" }), null);
});

test("the CMS draws the breadcrumb: a page never writes one, and an old page that has one opens without it", () => {
  const html = read("pages/about.html");
  assert.ok(!html.includes("breadcrumb-nav"), "the test pages have no breadcrumb");
  const old = html.replace('<div id="page-container" data-theme="gwella" data-base-version="4">', '$&<nav aria-label="breadcrumb" id="breadcrumb-nav"><ol id="breadcrumb-nav__list"><li><a href="/">Home</a></li><li>About</li></ol></nav>');
  assert.ok(old.includes("breadcrumb-nav"), "the test set up an old page");
  const r = importPage(parseHTML(old).document.getElementById("page-container"), { parse });
  assert.equal(r.ok, true);
  assert.equal(r.same, true, "the page is read as if the breadcrumb was never there");
  assert.ok(!renderPage(r.page).includes("breadcrumb"), "and is written without it");
});

test("the Programme hero is written the way the template's own markup is: no gaps after icons, the info icon hidden from screen readers", () => {
  const html = renderPage(imp("programme.html").page);
  assert.doesNotMatch(html, /<\/i> <span>/, "no space between an icon and its text");
  assert.doesNotMatch(html, /<i class="fa-solid fa-circle-info"><\/i>/, "every info icon has aria-hidden");
  assert.match(html, /<i class="fa-solid fa-circle-info" aria-hidden="true"><\/i>/);
  assert.match(html, /<span class="timestamp__date">/, "the date keeps its span, so it can be styled later");
  assert.match(html, /<\/i><span>Back to Top<\/span>/);
});

test("a quote can be a YouTube video: it comes back as a quote, not Custom code, and watch and share addresses become embed addresses", async () => {
  const { videoAddress } = await import("../builder/blocks/programme.js");
  assert.equal(videoAddress("https://www.youtube.com/watch?v=8z7ZEk9GPYg"), "https://www.youtube.com/embed/8z7ZEk9GPYg");
  assert.equal(videoAddress("https://youtu.be/8z7ZEk9GPYg?si=abc"), "https://www.youtube.com/embed/8z7ZEk9GPYg");
  assert.equal(videoAddress("https://youtube.com/embed/8z7ZEk9GPYg?si=abc"), "https://youtube.com/embed/8z7ZEk9GPYg?si=abc");
  const page = imp("programme.html").page;
  const quotes = page.children.find((n) => n.type === "programme-quotes");
  quotes.children.push({ uid: 9000, type: "quote", values: { role: "Consultant Plastic Surgeon", video: "https://youtube.com/embed/8z7ZEk9GPYg?si=abc", text: "" }, children: [] });
  const html = renderPage(page);
  assert.match(html, /<figure><figcaption>Consultant Plastic Surgeon<\/figcaption><div class="media-text__media"> <iframe [^>]*src="https:\/\/youtube\.com\/embed\/8z7ZEk9GPYg\?si=abc" title="Video: Consultant Plastic Surgeon"><\/iframe><\/div><\/figure>/);
  const again = importPage(parse(html).firstElementChild, { parse });
  assert.deepEqual(again.raw, [], "nothing falls back to Custom code");
  assert.equal(again.same, true);
  const q = again.page.children.find((n) => n.type === "programme-quotes").children.at(-1);
  assert.equal(q.values.video, "https://youtube.com/embed/8z7ZEk9GPYg?si=abc");
  assert.equal(q.values.role, "Consultant Plastic Surgeon");
});

test("a button that opens in a new tab has one gap before its icon (the icon's own margin), not a space as well; Font Awesome is 7.0.1 everywhere", () => {
  const html = BLOCKS.buttons.generateHTML({ align: "", items: [{ label: "Apply", url: "https://x.org", newTab: true, outline: false }] });
  assert.match(html, /Apply<span class="visually-hidden"> \(opens in a new tab\)<\/span><i class="fa-solid fa-up-right-from-square button-icon" aria-hidden="true"><\/i>/);
  assert.doesNotMatch(html, /\s<i /);
  assert.ok(VENDOR.fontAwesomeCss.url.includes("/7.0.1/"));
  const tags = assetTags("4", JSON.parse(read("releases.json"))).head;
  assert.match(tags, /font-awesome\/7\.0\.1\/[^>]*referrerpolicy="no-referrer"/);
  for (const f of fs.readdirSync(path.join(root, "pages"))) assert.ok(!read(`pages/${f}`).includes("font-awesome/7.0.0"), `${f} still loads 7.0.0`);
});

test("every icon the builder writes is hidden from screen readers", () => {
  const rendered = renderPage(imp("programme.html").page) + renderPage(imp("resources-full.html").page);
  const icons = rendered.match(/<i [^>]*>/g) ?? [];
  assert.ok(icons.length > 10, "the test found icons to check");
  for (const i of icons) assert.match(i, /aria-hidden="true"/, i);
  for (const f of fs.readdirSync(path.join(root, "pages"))) for (const i of read(`pages/${f}`).match(/<i [^>]*>/g) ?? []) assert.match(i, /aria-hidden="true"/, `${f}: ${i}`);
});

test("How to apply can be open, closed, or closed with an expression of interest button; each writes its own markup, comes back as the same block, and sets the Applications fact", async () => {
  const { checkPage } = await import("../builder/core/checks.js");
  const base = imp("programme.html").page;
  const withApply = (values) => ({ ...base, children: base.children.map((n) => (n.type === "programme-apply" ? { ...n, values: { ...n.values, ...values } } : n)) });
  const apply = (html) => html.match(/<section id="apply">.*?<\/section>/s)[0];
  const fact = (html) => html.match(/<span>Applications<strong>(.*?)<\/strong>/)[1];
  const reread = (html) => importPage(parse(html).firstElementChild, { parse });

  const open = renderPage(withApply({ status: "open" }));
  assert.match(apply(open), /class="btn btn--sm"/);
  for (const html of [open]) assert.match(apply(html), /<span class="visually-hidden"> \(opens in a new tab\)<\/span><i [^>]*><\/i><\/a>/, "the Apply button says it opens in a new tab, then shows the icon");
  assert.equal(fact(open), "Open");

  const closed = renderPage(withApply({ status: "closed", nextCohort: "in June 2027." }));
  assert.match(apply(closed), /<h2>[^<]*<\/h2><p>Applications are now closed\. The next cohort is expected to start in June 2027\.<\/p><\/section>/);
  assert.doesNotMatch(apply(closed), /class="btn/);
  assert.equal(fact(closed), "Closed");

  const noCohort = renderPage(withApply({ status: "closed", nextCohort: "  " }));
  assert.match(apply(noCohort), /<p>Applications are now closed\.<\/p><\/section>/);

  const interest = renderPage(withApply({ status: "closed-interest", nextCohort: "in autumn 2027", interestLabel: "Tell me when it opens", interestUrl: "https://example.org/interest" }));
  assert.match(apply(interest), /<p>Applications are now closed\. The next cohort is expected to start in autumn 2027\.<\/p><a href="https:\/\/example\.org\/interest" class="btn btn--sm" target="_blank" rel="noopener noreferrer">Tell me when it opens<span class="visually-hidden"> \(opens in a new tab\)<\/span><i [^>]*aria-hidden="true"><\/i><\/a><\/section>/);
  assert.equal(fact(interest), "Closed");

  for (const [html, status, cohort] of [[open, "open", ""], [closed, "closed", "in June 2027"], [noCohort, "closed", ""], [interest, "closed-interest", "in autumn 2027"]]) {
    const r = reread(html);
    assert.deepEqual(r.raw, [], `${status}: nothing falls back to Custom code`);
    assert.equal(r.same, true, `${status}: comes back identical`);
    const v = r.page.children.find((n) => n.type === "programme-apply").values;
    assert.equal(v.status, status);
    assert.equal(v.nextCohort, cohort);
  }
  assert.equal(reread(interest).page.children.find((n) => n.type === "programme-apply").values.interestUrl, "https://example.org/interest");

  // The checks look at the button that is on the page, not the hidden ones.
  const says = (page, re) => checkPage(page).some((c) => re.test(c.message));
  assert.ok(says(withApply({ status: "open", buttonUrl: "#placeholder" }), /Apply now|button/));
  assert.ok(!says(withApply({ status: "closed", buttonUrl: "#placeholder", body: "<p>[Say how to apply.]</p>" }), /button|square brackets/), "a closed page is not asked about the hidden Apply button or text");
  assert.ok(says(withApply({ status: "closed-interest", interestUrl: "#placeholder" }), /Express your interest/));
  assert.ok(!says(withApply({ status: "closed-interest", interestUrl: "https://example.org" }), /Express your interest/));
});

// ---- one new-tab link structure, resource cards, video beside text ---------------------------------------------------------

const NEW_TAB = '<span class="visually-hidden"> (opens in a new tab)</span><i class="fa-solid fa-up-right-from-square button-icon" aria-hidden="true"></i>';
// Put markup into a real page (so it has its main area), then open that page the way the importer does.
const roundTrip = (html) => {
  const { page } = addNode(newPage("information"), null, "html", { values: { html: "<p>MARK</p>" } });
  const r = importPage(parse(renderPage(page).replace("<p>MARK</p>", html)).firstElementChild, { parse });
  assert.ok(r.ok, r.reason);
  return r;
};

test("every link that opens in a new tab is written one way: text, hidden notice, icon, no spaces, no aria-label; rel depends on the host", () => {
  const cases = {
    button: [BLOCKS.buttons.generateHTML({ align: "", items: [{ label: "Go", url: "https://x.org", newTab: true, outline: false }] }), "noopener noreferrer"],
    "button on our own host": [BLOCKS.buttons.generateHTML({ align: "", items: [{ label: "Go", url: "https://ytydysgu.heiw.wales/x.pdf", newTab: true, outline: false }] }), "noopener"],
    "card, relative address": [BLOCKS["resource-cards"].generateHTML({ variant: "", cards: [{ title: "Go", url: "/x.pdf", newTab: true, image: "", kind: "PDF", fileSize: "", detail: "", keywords: "" }] }), "noopener"],
    "card, other site": [BLOCKS["resource-cards"].generateHTML({ variant: "", cards: [{ title: "Go", url: "https://example.org/x.pdf", newTab: true, image: "", kind: "PDF", fileSize: "", detail: "", keywords: "" }] }), "noopener noreferrer"],
    "framework link": [[...renderPage(imp("programme.html").page).matchAll(/<div class="info-callout.*?<\/div>/g)].map((m) => m[0].replace(/Leadership and Management Framework/g, "Go")).join(""), "noopener"], // the test page still has the #placeholder address
  };
  for (const [name, [html, rel]] of Object.entries(cases)) {
    const links = html.match(/<a [^>]*target="_blank"[^>]*>.*?<\/a>/g) ?? [];
    assert.ok(links.length, name);
    for (const a of links) {
      assert.ok(a.includes(`rel="${rel}"`), `${name}: ${a}`);
      assert.doesNotMatch(a, /aria-label/, `${name}: an aria-label would replace the visible text and the notice`);
      assert.ok(a.includes(`Go${NEW_TAB}</`), `${name}: ${a}`);
    }
  }
  assert.match(BLOCKS.buttons.generateHTML({ align: "", items: [{ label: "Go", url: "/a", newTab: false, outline: false }] }), /<a class="btn" href="\/a">Go<\/a>/);
});

test("which addresses are our own: relative links and ytydysgu.heiw.wales say noopener, everything else also says noreferrer", async () => {
  const { isLocal } = await import("../builder/blocks/util.js");
  for (const u of ["/page", "page.html", "../page", "#section", "", "#placeholder", "https://ytydysgu.heiw.wales/x", "https://www.ytydysgu.heiw.wales/x"]) assert.equal(isLocal(u), true, u);
  for (const u of ["https://example.org", "https://leadershipportal.heiw.wales/x", "https://nhs.wales", "mailto:a@b.org", "https://notytydysgu.heiw.wales", "//example.org/x"]) assert.equal(isLocal(u), false, u);
});

test("a link typed into a rich text box has no space before its icon", async () => {
  const { tidyTypedLinks } = await import("../builder/blocks/util.js");
  const typed = 'See <a href="https://x.org" rel="noopener noreferrer" target="_blank">the guide <span class="visually-hidden"> (opens in a new tab)</span><i class="fa-solid fa-up-right-from-square button-icon" aria-hidden="true"></i></a>.';
  assert.equal(tidyTypedLinks(typed), `See <a href="https://x.org" rel="noopener noreferrer" target="_blank">the guide${NEW_TAB}</a>.`);
  assert.equal(tidyTypedLinks("<p>No links, and  spaces.</p>"), "<p>No links, and  spaces.</p>");
  // the editor's own clean-up (shared with the v3 builder) is the source of that space: prove it, so this tidy-up is still needed
  const { DOMParser } = await import("linkedom");
  globalThis.DOMParser = DOMParser;
  const { cleanQuillHTML } = await import("../../src/lib/richtext.js");
  const cleaned = cleanQuillHTML('<p>See <a href="https://x.org" rel="noopener noreferrer" target="_blank">the guide</a></p>');
  assert.match(cleaned, /the guide <span class="visually-hidden">/);
  assert.equal(tidyTypedLinks(cleaned).replace(/<i aria-hidden="true" class="([^"]*)">/, '<i class="$1" aria-hidden="true">'), `<p>See <a href="https://x.org" rel="noopener noreferrer" target="_blank">the guide${NEW_TAB}</a></p>`); // (linkedom writes the icon's attributes in the other order)
  delete globalThis.DOMParser;
});

const CARD_NEW = `<div class="card-grid"><div class="card card--link" data-filter="all wales flexible working policy publication long read"><img alt="" class="card__img" src="IMAGE"><div class="card__body"><a class="stretched-link card__title" href="URL" rel="noopener noreferrer" target="_blank"><strong>All Wales Flexible Working Policy${NEW_TAB}</strong><span class="file-size">(PDF, 584KB)</span></a><p class="card__meta"><strong>Publication</strong><span>Long Read</span></p></div></div></div>`;

test("resource cards: a card opens in a new tab only when told to, and can show a file size", () => {
  const r = roundTrip(CARD_NEW);
  assert.equal(r.same, true);
  assert.deepEqual(r.raw, []);
  assert.equal(r.page.children[0].type, "resource-cards");
  const card = r.page.children[0].values.cards[0];
  assert.deepEqual({ title: card.title, url: card.url, newTab: card.newTab, kind: card.kind, fileSize: card.fileSize, detail: card.detail }, { title: "All Wales Flexible Working Policy", url: "URL", newTab: true, kind: "Publication", fileSize: "PDF, 584KB", detail: "Long Read" });
  assert.equal(card.keywords, "all wales flexible working policy publication long read");

  const spec = BLOCKS["resource-cards"].fields.find((f) => f.id === "cards").item;
  assert.deepEqual(spec.filter((f) => ["newTab", "fileSize"].includes(f.id)).map((f) => [f.id, f.type, f.label]), [["newTab", "checkbox", "Open in a new tab"], ["fileSize", "text", "File size (optional)"]]);

  // same tab: no notice, icon, target or rel. No detail: no second span. No file size: no file-size span.
  const plain = BLOCKS["resource-cards"].generateHTML({ variant: "", cards: [{ ...card, newTab: false, fileSize: "", detail: "" }] });
  assert.doesNotMatch(plain, /target|rel=|visually-hidden|<i |file-size|<span>/);
  assert.match(plain, /<p class="card__meta"><strong>Publication<\/strong><\/p>/);
  // the file size may be typed with or without its brackets
  for (const typed of ["PDF, 584KB", "(PDF, 584KB)"]) assert.match(BLOCKS["resource-cards"].generateHTML({ variant: "", cards: [{ ...card, fileSize: typed }] }), /<span class="file-size">\(PDF, 584KB\)<\/span>/);
});

test("pages made with the old card, button and framework-link markup still open as blocks, and are written the new way", () => {
  const oldCard = '<div class="card-grid"><div class="card card--link" data-filter="a guide pdf"><img src="i.png" alt="" class="card__img" /><div class="card__body"><a href="g.pdf" class="stretched-link card__title" aria-label="A guide"><strong>A guide <i class="fa-solid fa-up-right-from-square" aria-hidden="true"></i></strong></a><p class="card__meta"><strong>PDF</strong><span></span></p></div></div></div>';
  const oldButtons = '<div class="btn-group"><a class="btn" href="https://x.org" target="_blank" rel="noopener">Apply <i class="fa-solid fa-up-right-from-square button-icon" aria-hidden="true"></i><span class="visually-hidden"> (opens in a new tab)</span></a><a class="btn" href="#y">Plain<i class="fa-solid fa-up-right-from-square button-icon" aria-hidden="true"></i></a></div>';
  for (const [name, html, type] of [["card", oldCard, "resource-cards"], ["buttons", oldButtons, "buttons"]]) {
    const r = roundTrip(html);
    assert.deepEqual(r.raw, [], name);
    assert.equal(r.same, true, name);
    assert.equal(r.page.children[0].type, type, name);
  }
  const card = roundTrip(oldCard).page.children[0].values.cards[0];
  assert.equal(card.title, "A guide");
  assert.equal(card.newTab, false, "the old card had no target, so it stays in the same tab");
  const items = roundTrip(oldButtons).page.children[0].values.items;
  assert.deepEqual(items.map((b) => [b.label, b.newTab]), [["Apply", true], ["Plain", false]]);
  assert.match(renderPage(roundTrip(oldButtons).page), new RegExp(`Apply${NEW_TAB.replace(/[()/.]/g, "\\$&")}</a>`));
  // every page in the library of test pages still opens with no custom code that it did not have before
  for (const name of SUPPORTED) assert.ok(imp(`${name}.html`).same, name);
  // the changes that must stay changes: a missing target is not a tidy-up
  assert.ok(roundTrip('<div class="btn-group"><a class="btn" href="#y" target="_blank" data-x="1">Go</a></div>').raw.length >= 1, "an attribute with no field is still not lost");
});

const VIDEO_NEW = '<div class="image-text-section"><iframe allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share" allowfullscreen="" frameborder="0" referrerpolicy="strict-origin-when-cross-origin" src="https://www.youtube.com/embed/VIDEO_ID" title="TITLE"></iframe><div><p>Text</p></div></div>';

test("Picture with text can show a YouTube video instead of a picture, and comes back as the same block", () => {
  const r = roundTrip(VIDEO_NEW);
  assert.equal(r.same, true);
  assert.deepEqual(r.raw, []);
  const node = r.page.children[0];
  assert.equal(node.type, "image-text");
  assert.deepEqual({ video: node.values.video, videoTitle: node.values.videoTitle, body: node.values.body }, { video: "https://www.youtube.com/embed/VIDEO_ID", videoTitle: "TITLE", body: "<p>Text</p>" });
  assert.equal(importPage(parse(renderPage(r.page)).firstElementChild, { parse }).ok, true);

  const def = BLOCKS["image-text"];
  const labels = Object.fromEntries(def.fields.map((f) => [f.id, f.label]));
  assert.equal(labels.video, "YouTube video address (optional)");
  assert.equal(labels.videoTitle, "Video title");
  const withVideo = { ...node.values };
  assert.ok(!def.fields.find((f) => f.id === "image").showIf(withVideo), "the picture box goes while a video is set");
  assert.ok(def.fields.find((f) => f.id === "videoTitle").showIf(withVideo));
  assert.ok(!def.fields.find((f) => f.id === "videoTitle").showIf({ ...withVideo, video: "" }), "no video, no video title");

  // watch and share addresses become the embed address; no video means the picture, exactly as before
  for (const addr of ["https://www.youtube.com/watch?v=abc123XYZ_-", "https://youtu.be/abc123XYZ_-"]) assert.match(def.generateHTML({ ...withVideo, video: addr }), /src="https:\/\/www\.youtube\.com\/embed\/abc123XYZ_-"/);
  assert.equal(def.generateHTML({ image: { src: "a.png", alt: "A" }, video: "", videoTitle: "", body: "<p>x</p>" }), '<div class="image-text-section"><img src="a.png" alt="A" style="width:100%" /><div><p>x</p></div></div>');
  const oldPicture = roundTrip('<div class="image-text-section"><img src="a.png" alt="A" style="width:100%" /><div><p>x</p></div></div>');
  assert.equal(oldPicture.same, true);
  assert.deepEqual(oldPicture.page.children[0].values.image, { src: "a.png", alt: "A" });
});

test("a video with no title is flagged, and a video needs no picture", async () => {
  const { checkPage } = await import("../builder/core/checks.js");
  const r = roundTrip(VIDEO_NEW);
  const problems = (page) => checkPage(page).map((x) => x.message ?? x.text ?? String(x));
  const patch = (values) => ({ ...r.page, children: r.page.children.map((n) => ({ ...n, values: { ...n.values, ...values } })) });
  assert.ok(!problems(patch({})).some((m) => /Picture with text: it has no picture/.test(m)), "a video needs no picture");
  assert.ok(problems(patch({ videoTitle: "" })).some((m) => /video has no title/i.test(m)));
  assert.ok(problems(patch({ video: "", image: { src: "", alt: "" } })).some((m) => /Picture with text: it has no picture/.test(m)), "with no video, no picture is still flagged");
  assert.ok(!problems(patch({ video: "", image: { src: "a.png", alt: "" }, videoTitle: "" })).some((m) => /Picture with text/.test(m)));
});

// ---- opening a page from its code: what to do with each part that does not fit --------------------------------------------

test("parts that do not fit are listed with a reason, and each can be kept as code, used as the template's block, or left out", () => {
  const withTrack = () => {
    const c = containerOf("about.html");
    c.querySelector(".btn-group .btn").setAttribute("data-track", "yes"); // an attribute the template has no field for
    return c;
  };
  const kept = importPage(withTrack(), { parse });
  assert.deepEqual(kept.problems.map((p) => [p.id, p.kind]), [["p1", "lossy"]]);
  const lossy = kept.problems[0];
  assert.deepEqual({ label: lossy.label, choice: lossy.choice, leave: lossy.leave }, { label: "Buttons", choice: "custom", leave: "remove" });
  assert.ok(lossy.before.includes("data-track") && !lossy.after.includes("data-track"), "before and after show what would change");
  assert.ok(kept.raw.length >= 1 && renderPage(kept.page).includes('data-track="yes"'), "kept as code, exactly");

  const template = importPage(withTrack(), { parse, choices: { p1: "template" } });
  assert.ok(!template.raw.some((x) => x.startsWith("buttons")));
  assert.ok(!renderPage(template.page).includes("data-track"));
  assert.ok(JSON.stringify(template.page.children).includes('"type":"buttons"'));
  assert.equal(template.problems.length, 1, "the section around the button is not flagged again for the same difference");

  const left = importPage(withTrack(), { parse, choices: { p1: "leave" } });
  assert.ok(!renderPage(left.page).includes("btn-group"), "left out");
});

test("a fixed section of the Programme page that does not fit can be left blank, never missing; a part inside a section is left out", () => {
  const sectionCount = imp("programme.html").page.children.length;
  const apply = () => {
    const c = containerOf("programme.html");
    c.querySelector("#apply a.btn").setAttribute("data-track", "yes");
    return c;
  };
  const base = importPage(apply(), { parse });
  assert.deepEqual(base.problems.map((p) => [p.kind, p.block, p.leave]), [["lossy", "programme-apply", "blank"]]);
  const blank = importPage(apply(), { parse, choices: { p1: "leave" } });
  assert.equal(blank.page.children.length, sectionCount, "the layout still has every section");
  const node = blank.page.children.find((n) => n.type === "programme-apply");
  assert.deepEqual(node.values, BLOCKS["programme-apply"].defaults(), "the template's blank section");
  const used = importPage(apply(), { parse, choices: { p1: "template" } });
  assert.notDeepEqual(used.page.children.find((n) => n.type === "programme-apply").values, BLOCKS["programme-apply"].defaults());

  // the quotes section reads its own quotes, so a quote that does not fit makes that whole section the part to decide about
  const quotes = () => {
    const c = containerOf("programme.html");
    c.querySelector("#stories figure").setAttribute("data-track", "yes");
    return c;
  };
  assert.deepEqual(importPage(quotes(), { parse }).problems.map((p) => [p.kind, p.block, p.leave]), [["lossy", "programme-quotes", "blank"]]);
  const blankQuotes = importPage(quotes(), { parse, choices: { p1: "leave" } }).page.children.find((n) => n.type === "programme-quotes");
  assert.equal(blankQuotes.children.length, BLOCKS["programme-quotes"].starter().length, "the template's own starting quotes");
});

test("something the template has no block for is kept as code or left out", () => {
  const withAside = () => {
    const c = containerOf("programme.html");
    c.querySelector(".standard-container--narrow").insertAdjacentHTML("afterbegin", '<aside class="note">A note.</aside>');
    return c;
  };
  const kept = importPage(withAside(), { parse });
  assert.deepEqual(kept.problems.map((p) => [p.kind, p.choice, p.tag]), [["unreadable", "custom", '<aside class="note">']]);
  assert.ok(renderPage(kept.page).includes("A note."));
  const left = importPage(withAside(), { parse, choices: { p1: "leave" } });
  assert.ok(!renderPage(left.page).includes("A note."));
  assert.equal(importPage(containerOf("programme.html"), { parse }).problems.length, 0, "a clean page lists nothing");
});

// Narrow screens show the column in the order it is written, so the order in the code is the order people see and hear (WCAG 1.3.2, 2.4.3).
test("the contents list is written after the title and At a glance, and before the body", () => {
  const { page } = imp("information.html");
  const column = parse(renderPage(page)).querySelector(".content-column");
  assert.deepEqual([...column.children].map((e) => e.id || e.className), ["header-h1", "at-a-glance", "table-of-contents", "content-body"]);
});

test("a Welsh page with the contents list still before the column pairs with the English page", () => {
  const { page } = imp("information.html");
  const html = renderPage(page);
  const nav = html.match(/<nav id="table-of-contents".*?<\/nav>\n/s)[0];
  const old = html.replace(nav, "").replace('<div class="content-column">', `${nav}<div class="content-column">`);
  const welsh = parse(old.replace(/>([A-Z][^<>]{2,})</g, ">Cy $1<")).querySelector("#page-container");
  const { report } = importWelsh(page, welsh, { parse });
  assert.deepEqual([report.noWelsh, report.noEnglish], [[], []]);
});

// ---- Action list ------------------------------------------------------------------------------------------------------

function withActionList(layout = "", level = "h3") {
  let p = newPage("information");
  p = { ...p, meta: { ...p.meta, title: "Tools" } };
  const list = addNode(p, null, "action-list", { values: { layout, level } });
  return { page: list.page, uid: list.uid };
}

test("an action list starts with two rows, and each button carries its row heading for screen readers", () => {
  let { page } = withActionList();
  const rows = page.children[0].children;
  assert.equal(rows.length, 2);
  page = updateValues(page, rows[0].uid, { title: "Assess yourself", items: [{ label: "Watch the video", url: "https://example.org", newTab: true, outline: false }] });
  const html = renderPage(page);
  assert.match(html, />Watch the video<span class="visually-hidden">: Assess yourself<\/span><span class="visually-hidden"> \(opens in a new tab\)<\/span><i /);
  assert.doesNotMatch(html, /<a[^>]*aria-label/);
});

test("an action list is read back as it was written, in both layouts and heading levels", () => {
  for (const [layout, level] of [["", "h3"], ["below", "h4"]]) {
    const html = renderPage(withActionList(layout, level).page);
    const r = importPage(parse(html).querySelector("#page-container"), { parse });
    assert.equal(r.same, true);
    assert.deepEqual(r.raw, []);
    assert.deepEqual(r.page.children[0].values, { layout, level });
    assert.equal(r.page.children[0].children[0].values.items[0].label, "Start");
    assert.equal(renderPage(r.page), html);
  }
});

// ---- navigation cards, compass, cohorts, quotes -----------------------------------------------------------------------

const hubImport = (inner) => importPage(parse(`<div id="page-container" data-theme="gwella" data-base-version="4"><div class="main-grid main-grid--wide standard-container no-toc"><div class="content-column"><h1 id="header-h1">Hub</h1><div class="content-body">${inner}<p class="timestamp">Webpage last updated on <span class="timestamp__date">today</span>.</p></div></div></div><button class="back-to-top" aria-label="Back to top"><i class="fa-solid fa-circle-chevron-up" aria-hidden="true"></i><span>Back to Top</span></button></div>`).querySelector("#page-container"), { parse });
const writeRead = (page) => {
  const html = renderPage(page);
  const r = importPage(parse(html).querySelector("#page-container"), { parse });
  assert.equal(r.same, true);
  assert.deepEqual(r.raw, []);
  assert.equal(renderPage(r.page), html);
  return { html, page: r.page };
};

test("a heading card from a live page opens as a block, and its link now wraps the heading", () => {
  const r = hubImport(`<div class="card-grid card-grid--numbered"><div class="card card--accent card--tint card--link card--numbered"><a class="stretched-link" href="/retention/recognition-and-reward" aria-label="Recognition and Reward"></a><h3>Recognition and Reward</h3><div class="card__icon card__icon--plain"><img src="https://example.org/Icon%20-%20Recognition.png" alt="" /></div></div></div>`);
  assert.deepEqual(r.raw, []);
  assert.equal(r.page.children[0].type, "nav-cards");
  assert.match(renderPage(r.page), /<h3><a class="stretched-link" href="\/retention\/recognition-and-reward">Recognition and Reward<\/a><\/h3>/);
});

test("a button card from a live page opens as a block, unchanged", () => {
  const r = hubImport(`<div class="card-grid card-grid--3"><div class="card card--accent card--tint card--action"><div class="card__icon"><img src="https://example.org/bulb.png" alt="" /></div><p class="card__text">Learn what compassionate leadership means</p><a class="btn btn--block btn--sm" href="/compassionate-leadership/what-is">Understand it</a></div></div>`);
  assert.deepEqual(r.raw, []);
  assert.equal(r.same, true);
  assert.equal(r.page.children[0].values.cards[0].buttonLabel, "Understand it");
});

test("a typed number is part of the heading link; a blank one writes nothing", () => {
  let p = addNode(newPage("hub-home"), null, "nav-cards", { values: { style: "heading" } });
  const cards = p.page.children[0].values.cards.map((c, i) => ({ ...c, number: i ? "" : "1.", title: "Agree direction", newTab: !i }));
  const { html } = writeRead(updateValues(p.page, p.uid, { cards }));
  assert.match(html, /target="_blank" rel="noopener"><span class="card__number">1\.<\/span> Agree direction<span class="visually-hidden">/);
  assert.equal(html.match(/card__number/g).length, 1);
});

test("the compass is read back as written, four cards in reading order", () => {
  const { html } = writeRead(addNode(newPage("information"), null, "compass", { values: { icon: "c.png" } }).page);
  assert.deepEqual([...html.matchAll(/compass__card--(\w+)/g)].map((m) => m[1]), ["attending", "understanding", "empathising", "helping"]);
});

test("How to apply lists cohorts under the button, and writes nothing for an empty list", () => {
  let page = newPage("programme");
  const uid = page.children.find((n) => n.type === "programme-apply").uid;
  assert.doesNotMatch(renderPage(page), /class="cohorts"|The next programme cohorts/);
  page = updateValues(page, uid, { cohorts: [{ name: "Cohort 10", date: "4 March 2027", location: "Cardiff" }, { name: "Cohort 11", date: "", location: "Online" }] });
  const { html, page: back } = writeRead(page);
  assert.match(html, /<\/a><p>The next programme cohorts[^<]*<\/p><ul class="cohorts"><li><strong>Cohort 10<\/strong><span><strong>Date: <\/strong>4 March 2027<br \/><strong>Location: <\/strong>Cardiff<\/span><\/li>/);
  assert.deepEqual(back.children.find((n) => n.type === "programme-apply").values.cohorts[1], { name: "Cohort 11", date: "", location: "Online" });
});

test("a quote can have paragraphs, with one opening and one closing mark; one paragraph is written as before", () => {
  let page = newPage("programme");
  const section = page.children.find((n) => n.type === "programme-quotes");
  page = updateValues(page, section.children[0].uid, { text: "First.\n\nMiddle.\nLast." });
  page = updateValues(page, section.children[1].uid, { text: "Only one." });
  const { html } = writeRead(page);
  assert.ok(html.includes('<blockquote><p>"First.</p><p>Middle.</p><p>Last."</p></blockquote>'));
  assert.ok(html.includes('<blockquote><p>"Only one."</p></blockquote>'));
});

test("a card's icon is a picture or a Font Awesome icon, never both", () => {
  const p = addNode(newPage("hub-home"), null, "nav-cards");
  const [a, b, c] = p.page.children[0].values.cards;
  const cards = [{ ...a, iconType: "picture", icon: "a.png", faIcon: "heart" }, { ...b, iconType: "fa", icon: "b.png", faIcon: "book-open" }, { ...c, iconType: "fa", faIcon: '<i class="fa-solid fa-users"></i>' }];
  const { html } = writeRead(updateValues(p.page, p.uid, { cards }));
  assert.ok(html.includes('<img src="a.png" alt="" />') && !html.includes("fa-heart") && !html.includes("b.png"));
  assert.ok(html.includes('<i class="fa-solid fa-book-open" aria-hidden="true"></i>') && html.includes("fa-solid fa-users"));
});

test("a typed [1] becomes a link to the reference, and comes back as [1] when the page is read", () => {
  let page = addNode(newPage("information"), null, "text", { values: { html: '<h3>Why [1]</h3><p>It matters.[2] So does this [1], [1] and [9].</p><p><a href="x">see [1]</a></p>' } }).page;
  const refs = { title: "A study", url: "https://example.com/a", source: "2020" };
  page = addNode(page, null, "references", { values: { items: [refs, { title: "B", url: "https://example.com/b", source: "" }] } }).page;
  const { html } = writeRead(page);
  assert.equal((html.match(/class="ref__link"/g) ?? []).length, 3);
  assert.equal((html.match(/id="ref-1-from"/g) ?? []).length, 1);
  assert.ok(html.includes("<h3>Why [1]</h3>") && html.includes("[9]") && html.includes(">see [1]</a>"));
  assert.equal((html.match(/class="references__back"/g) ?? []).length, 2);
});

test("moving or removing a reference moves the markers; editing one does not", () => {
  const [a, b, c] = ["a", "b", "c"].map((t) => ({ title: t, url: "#", source: "" }));
  assert.equal(numberChanges([a, b], [{ ...a, title: "a2" }, b]), null);
  assert.equal(numberChanges([a, b], [a, b, c]), null);
  assert.deepEqual(numberChanges([a, b, c], [b, a, c]), { 1: 2, 2: 1, 3: 3 });
  let page = addNode(newPage("information"), null, "text", { values: { html: "<p>x[1] y[2] z[3]</p>" } }).page;
  page = renumberPage(page, numberChanges([a, b, c], [c, a]));
  assert.equal(page.children[0].values.html, "<p>x[2] y[?] z[1]</p>");
});

test("a video on its own is read as a Video block, keeping what the page wrote", () => {
  const p = addNode(newPage("information"), null, "video", { values: { video: "https://www.youtube.com/embed/abc", title: "Make the pledge" } }).page;
  const { html } = writeRead(p);
  assert.ok(html.includes('title="Video: Make the pledge"') && html.includes('<div class="media-text__media"><iframe'));
});

test("a table with two heading rows, row headings and Yes and No cells comes back as a Table block", () => {
  const p = addNode(newPage("information"), null, "table", { values: { twoRows: true, spanFirst: true, rowHeadings: true, cells: { head: ["Feature", "Public", "Holder"], sub: ["", "Free", "Staff"], body: [["Access", "Yes", "No"], ["More", "<ul><li>One</li></ul>", ""]] } } }).page;
  const { html, page } = writeRead(p);
  assert.ok(html.includes('rowspan="2">Feature</th>') && html.includes('<th scope="row">Access</th><td class="table-yes">Yes</td><td class="table-no">No</td>'));
  assert.equal((html.match(/scope="col"/g) ?? []).length, 5);
  assert.deepEqual(page.children[0].values.cells, p.children[0].values.cells);
});

test("quotes go on any page, side by side, and a blank label writes nothing", () => {
  const p = addNode(newPage("information"), null, "quotes").page;
  const uid = p.children[0].children[1].uid;
  const { html, page } = writeRead(updateValues(p, uid, { role: "" }));
  assert.ok(html.includes('<div class="quotes quotes--grid"><figure><figcaption>Topic</figcaption>') && html.includes("<figure><blockquote>") && !html.includes("<figcaption></figcaption>"));
  assert.equal(page.children[0].type, "quotes");
});

test("icon tabs come back as a block, keeping their ids, and two sets get different ids", () => {
  let p = addNode(newPage("information"), null, "icon-tabs").page;
  p = addNode(p, null, "icon-tabs", { values: { label: "Communication", tabs: [{ title: "Meet", iconType: "fa", icon: "", faIcon: "users", heading: "Focus", body: "<ul><li>One</li></ul>", image: "p.png" }] } }).page;
  const { html, page } = writeRead(p);
  assert.ok(html.includes('id="tabs-tab-1"') && html.includes('id="communication-tab-1"'));
  assert.ok(!/onclick|\shidden[\s=>]/.test(html.slice(html.indexOf("icon-tabs"), html.indexOf('class="timestamp"'))));
  assert.equal(page.children[1].values.tabs[0].heading, "Focus");
});

test("the code in the central reference for tables, quotes and icon tabs is read as blocks", () => {
  const doc = fs.readFileSync(new URL("../docs/central-reference.md", import.meta.url), "utf8");
  const samples = [...doc.slice(doc.indexOf("## Tables, quotes"), doc.indexOf("## References and video")).matchAll(/```html\n([\s\S]*?)\n```/g)].map((m) => m[1]);
  assert.equal(samples.length, 3);
  const [table, quotes, tabs] = samples;
  for (const [type, code] of [["table", table], ["quotes", quotes], ["icon-tabs", tabs]]) {
    const r = hubImport(code);
    assert.deepEqual(r.raw, [], type);
    assert.equal(r.page.children[0].type, type);
  }
});

test("picture cards from a converted page are read as a block, with a card that has no heading or no picture", () => {
  const r = hubImport(`<div class="card-grid card-grid--3"><div class="card card--accent card--tint"><div class="card__icon card__icon--plain"><img src="map.png" alt="" /></div><div class="card__body"><h3>Understand where you are now</h3><ul><li>One</li></ul></div></div><div class="card card--accent card--tint"><div class="card__body"><p>No picture, no heading, <a href="x">a link</a>.</p></div></div></div>`);
  assert.deepEqual(r.raw, []);
  assert.deepEqual(r.problems, []);
  assert.equal(r.page.children[0].type, "info-cards");
  assert.equal(r.page.children[0].values.cards[1].heading, "");
});

test("picture cards and navigation cards are not taken for each other", () => {
  for (const type of ["info-cards", "nav-cards", "resource-cards"]) {
    const { page } = writeRead(addNode(newPage("hub-home"), null, type).page);
    assert.equal(page.children[0].type, type);
  }
});

test("directory tiles open as a Navigation tiles block, with no custom code, and come back unchanged", () => {
  const r = imp("directory-tiles.html");
  assert.deepEqual(r.raw, []);
  assert.deepEqual(r.problems, []);
  assert.equal(r.blocks["nav-tiles"], 1);
  assert.equal(r.same, true);
});

test("navigation tiles: two or three across; the label is the name, except on a tile that opens in a new tab", () => {
  const tiles = [
    { name: "Women's health", logo: "a.png", url: "/bcuhb", newTab: false },
    { name: "Away", logo: "b.png", url: "https://example.org", newTab: true },
  ];
  const html = renderNode({ uid: 1, type: "nav-tiles", values: { columns: "2", tiles }, children: [] }, newContext());
  assert.match(html, /style="--columns: 2;"/);
  const [same, away] = parse(html).querySelectorAll("a");
  assert.equal(same.getAttribute("aria-label"), "Women's health");
  assert.equal(same.getAttribute("target"), null);
  assert.equal(away.getAttribute("aria-label"), null, "a label would hide the new-tab notice from screen readers");
  assert.equal(away.getAttribute("rel"), "noopener noreferrer");
  assert.equal(away.querySelector(".card__title .visually-hidden").textContent, " (opens in a new tab)");
  const def = BLOCKS["nav-tiles"];
  assert.deepEqual(def.parse(parse(html).firstElementChild).values, { columns: "2", tiles });
});

test("navigation tiles: a tile whose label says something else is not rewritten without asking", () => {
  const container = containerOf("directory-tiles.html");
  container.querySelector(".card--tile").setAttribute("aria-label", "Something else");
  const r = importPage(container, { parse });
  assert.equal(r.problems[0]?.block, "nav-tiles");
  assert.equal(r.problems[0]?.kind, "lossy");
});

test("navigation tiles: a missing name, logo or web address is flagged", async () => {
  const { checkPage } = await import("../builder/core/checks.js");
  const tiles = [{ name: "", logo: "", url: "#placeholder", newTab: false }, { name: "Fine", logo: "a.png", url: "/bcuhb", newTab: false }];
  const start = newPage("directory-tiles");
  const page = updateValues(start, start.children[0].uid, { tiles });
  const found = checkPage(page).map((c) => c.message).filter((m) => m.startsWith("Navigation tiles:"));
  assert.deepEqual(found, ["Navigation tiles: tile 1 has no name yet.", "Navigation tiles: tile 1 has no logo web address yet.", "Navigation tiles: tile 1 has no real web address yet."]);
});

test("tiles directory with title beside picture: reads into the fields, writes one h1 above the grid, and switching top keeps everything", async () => {
  const { settingsToValues, applySettings } = await import("../builder/core/settings.js");
  const r = imp("directory-tiles-intro.html");
  assert.deepEqual(r.raw, []);
  assert.equal(r.same, true);
  assert.equal(r.page.shell.preset, "directory-tiles");
  assert.equal(r.page.shell.top, "intro");
  assert.equal(r.page.meta.title, "Employer-specific training");
  assert.match(r.page.intro.html, /^<p>Find the training.*<\/p><p>Choose.*<\/p>$/);
  assert.equal(parse(renderPage(r.page)).querySelectorAll("h1").length, 1);
  const onBanner = applySettings(r.page, { ...settingsToValues(r.page), top: "banner" });
  const html = renderPage(onBanner);
  assert.ok(!html.includes("media-text--intro"));
  assert.equal(parse(html).querySelectorAll("h1").length, 1);
  assert.deepEqual(onBanner.children, r.page.children);
  assert.deepEqual(applySettings(onBanner, { ...settingsToValues(onBanner), top: "intro" }).intro, r.page.intro);
});

test("an intro the template would write differently is refused, not changed", () => {
  const container = containerOf("directory-tiles-intro.html");
  container.querySelector(".media-text__media img").setAttribute("alt", "A ward");
  const r = importPage(container, { parse });
  assert.equal(r.ok, false);
  assert.match(r.reason, /differently/);
});

test("a tiles directory offers only its own blocks, starts with tiles, and keeps at least one tiles block", async () => {
  const { canAdd, canRemove } = await import("../builder/core/page.js");
  const { changeShell } = await import("../builder/core/settings.js");
  const { checkPage } = await import("../builder/core/checks.js");
  const start = newPage("directory-tiles");
  assert.deepEqual(start.children.map((n) => n.type), ["nav-tiles"]);
  const { page, uid } = addNode(start, null, "section");
  assert.deepEqual(LIBRARY.filter((b) => canAdd(page, null, b.id)).map((b) => b.id).sort(), ["image-text", "nav-tiles", "section", "text"]);
  assert.deepEqual(LIBRARY.filter((b) => canAdd(page, uid, b.id)).map((b) => b.id).sort(), ["image-text", "nav-tiles", "text"]);
  assert.throws(() => addNode(page, null, "buttons"));
  const only = page.children[0].uid;
  assert.equal(canRemove(page, only), false);
  assert.equal(canRemove(page, uid), true);
  assert.equal(canRemove(addNode(page, uid, "nav-tiles").page, only), true);
  const inside = moveNode(page, only, uid, 0);
  assert.equal(canRemove(inside, uid), false, "not along with the section it is in");

  // blocks already on a page that moves to this template stay, and are listed
  const moved = changeShell(addNode(newPage("information"), null, "buttons").page, "directory-tiles");
  assert.deepEqual(moved.children.map((n) => n.type), ["buttons", "nav-tiles"]);
  const said = checkPage(moved).map((c) => c.message);
  assert.ok(said.some((m) => /^Buttons?.*does not use this block/.test(m)), said.join("\n"));
  assert.ok(checkPage({ ...moved, children: [] }).some((c) => /needs at least one Navigation tiles block/.test(c.message)));
  assert.ok(checkPage({ ...start, shell: { ...start.shell, top: "intro" } }).some((c) => c.message === "The picture beside the title has no web address yet."));
});

test("every supported test page opens with nothing left out, and words outside the blocks that would be dropped are listed", () => {
  for (const name of [...SUPPORTED, "programme"]) assert.deepEqual(imp(`${name}.html`).lost, [], name);
  for (const where of [".content-column", ".main-grid", "header.header"]) {
    const container = containerOf("information.html");
    container.querySelector(where).insertAdjacentHTML("beforeend", "<p>Stray words</p>");
    assert.deepEqual(importPage(container, { parse }).lost, ["Stray", "words"], where);
  }
});

test("pathways: the page imports as programmes with no custom code, and every field comes back", () => {
  const r = imp("directory-pathways.html");
  assert.deepEqual(r.raw, []);
  assert.deepEqual(r.lost, []);
  assert.equal(r.same, true);
  assert.equal(r.page.shell.preset, "directory-pathways");
  assert.deepEqual(r.blocks, { pathway: 5 });
  const v = r.page.children[0].values;
  assert.deepEqual([v.title, v.duration, v.delivery, v.closes, v.applications, v.provider], ["3D Programme", "9 months", "Hybrid", "2027-05-04", "date", "nhs"]);
  assert.ok(v.staffGroups.includes("doctors") && v.organisations.length === 15);
  assert.equal(r.page.children[1].values.applications, "open");
  assert.equal(r.page.children[3].values.provider, "non-nhs");
  const html = renderPage(r.page);
  assert.match(html, /<strong>Applications close 4 May 2027<\/strong>/);
  assert.match(html, /data-closed hidden/);
  assert.equal(parse(html).querySelectorAll("h1").length, 1);
});

test("pathways: a fixed layout where only programmes are added, moved, copied and removed", async () => {
  const { canAdd, isLocked, duplicateNode } = await import("../builder/core/page.js");
  const { checkPage } = await import("../builder/core/checks.js");
  let page = newPage("directory-pathways");
  assert.deepEqual(page.children.map((n) => n.type), ["pathway"]);
  assert.ok(canAdd(page, null, "pathway"));
  assert.ok(!canAdd(page, null, "text") && !canAdd(page, null, "section"));
  assert.ok(!canAdd(newPage("programme"), null, "programme-section"), "the Programme page's sections are set");
  assert.ok(!canAdd(newPage("information"), null, "pathway"));
  assert.equal(isLocked(page, page.children[0], null), false);
  page = duplicateNode(page, page.children[0].uid).page;
  page = removeNode(page, page.children[0].uid);
  assert.equal(page.children.length, 1);
  assert.match(checkPage(page).map((c) => c.message).join("\n"), /"New programme" still needs a description, a picture, .*a staff group, an organisation, a closing date/);
});

test("pathways: applications can open later, and an empty fact is not written", () => {
  const def = BLOCKS.pathway;
  const html = def.generateHTML({ ...def.defaults(), applications: "later", opensText: "Nominations start Spring 2027" });
  assert.match(html, /data-closes="later"/);
  assert.match(html, /fa-hourglass-start" aria-hidden="true"><\/i> <strong>Nominations start Spring 2027/);
  assert.equal(html.match(/<li/g).length, 1);
  const { values } = def.parse(parse(`<div>${html}</div>`).querySelector(".card"));
  assert.deepEqual([values.applications, values.opensText, values.audience], ["later", "Nominations start Spring 2027", ""]);
});

test("organisation hub: fixed sections, programmes in the band, and only the opportunities section can go and come back", async () => {
  const { canAdd, isLocked, isOptional, duplicateNode, addNode } = await import("../builder/core/page.js");
  const { checkPage } = await import("../builder/core/checks.js");
  let page = newPage("organisation-hub");
  assert.deepEqual(page.children.map((n) => n.type), ["hub-programmes", "hub-opportunities", "hub-contact"]);
  const [programmes, opportunities, contact] = page.children;
  assert.ok(page.children.every((n) => isLocked(page, n, null)));
  assert.ok(isOptional(page, "hub-opportunities") && !isOptional(page, "hub-contact"));
  assert.ok(canAdd(page, programmes.uid, "pathway") && !canAdd(page, programmes.uid, "text"));
  assert.ok(canAdd(page, contact.uid, "text") && !canAdd(page, contact.uid, "video"));
  assert.ok(!canAdd(page, null, "hub-opportunities") && !canAdd(page, null, "pathway"));
  page = duplicateNode(page, programmes.children[0].uid).page;
  assert.equal(page.children[0].children.length, 2);
  page = removeNode(page, opportunities.uid);
  assert.ok(!renderPage(page).includes('href="#opportunities"'));
  assert.ok(canAdd(page, null, "hub-opportunities"));
  page = addNode(page, null, "hub-opportunities", { index: 1 }).page;
  const messages = checkPage(page).map((c) => c.message).join("\n");
  assert.match(messages, /logo is missing/);
  assert.match(messages, /still needs a description/);
  assert.match(messages, /has no real web address/);
  assert.ok(!/staff group|organisation,|who can apply/.test(messages));
});

test("organisation hub: the page reads back from its own code, with and without the opportunities section", () => {
  for (const count of [0, 1, 7]) {
    let page = newPage("organisation-hub", { theme: "ytydysgu" });
    const [programmes, opportunities] = page.children;
    page = { ...page, meta: { title: "CTMUHB's Leadership Hub", updated: "[date]" }, hub: { name: "CTMUHB", logo: { src: "logo.svg", alt: "CTMUHB logo" }, intro: "<p>One.</p><p>Two.</p>", about: "https://example.org/about", image: { src: "photo.jpg", alt: "Two colleagues" } } };
    page.children = [{ ...programmes, children: Array.from({ length: count }, (_, i) => ({ ...programmes.children[0], uid: 100 + i, values: { ...programmes.children[0].values, title: `Programme ${i}`, applications: "later", opensText: "Spring 2027" } })) }, ...page.children.slice(count === 1 ? 2 : 1)];
    const html = renderPage(page);
    const r = importPage(parse(html).querySelector("#page-container"), { parse });
    assert.equal(r.ok, true, r.reason);
    assert.deepEqual(r.raw, []);
    assert.deepEqual(r.lost, []);
    assert.equal(r.same, true);
    assert.equal(renderPage(r.page), html);
    assert.deepEqual([r.page.shell.preset, r.page.hub.name, r.page.children[0].children.length], ["organisation-hub", "CTMUHB", count]);
  }
});

test("pathways: an unfinished programme stops publishing and is named; a hub only warns", async () => {
  const { stopsPublishing, missingFromProgramme } = await import("../builder/core/checks.js");
  const example = imp("directory-pathways.html").page; // its links are placeholders, which count as unfinished
  const page = { ...example, children: example.children.map((n) => ({ ...n, values: { ...n.values, url: "https://example.org/p" } })) };
  assert.deepEqual(stopsPublishing(page), []);
  const [first] = page.children;
  const broken = { ...page, children: [{ ...first, values: { ...first.values, description: "", closes: "" } }] };
  const [stop] = stopsPublishing(broken);
  assert.equal(stop.where, first.uid);
  assert.match(stop.message, /"3D Programme" still needs a description, a closing date/);
  assert.deepEqual(stopsPublishing(newPage("organisation-hub")), []);
  assert.ok(missingFromProgramme({ ...BLOCKS.pathway.defaults() }, { hub: true }).every((m) => !/staff group|organisation|who can apply/.test(m)));
});

test("pathways: applications can be closed with no new date, and that is complete", async () => {
  const { missingFromProgramme } = await import("../builder/core/checks.js");
  const def = BLOCKS.pathway;
  const html = def.generateHTML({ ...def.defaults(), applications: "closed", closes: "2027-03-14" });
  assert.match(html, /data-closes="closed"/);
  assert.match(html, /<li><i class="fa-solid fa-circle-xmark" aria-hidden="true"><\/i> <strong>Applications closed<\/strong><\/li>/);
  assert.ok(!html.includes("14 March"), "a date left over from before is not written");
  assert.equal(def.parse(parse(`<div>${html}</div>`).querySelector(".card")).values.applications, "closed");
  assert.ok(missingFromProgramme({ ...def.defaults(), applications: "closed" }).every((m) => !/date|applications open/.test(m)));
});

test("framework: stages make one unbroken run, secondaries only take away, and none is left empty", async () => {
  const { mapping, canToggleSecondary, COMPETENCIES, AREAS, isMapped } = await import("../builder/core/framework.js");
  assert.equal(COMPETENCIES.length, 27);
  assert.equal(new Set(COMPETENCIES).size, 27);
  assert.equal(AREAS.flatMap((a) => a.domains).length, 9);
  const v = { stagePrimary: "2", stageSecondary: ["4", "1"], competencies: ["performance-3", "performance-1", "made-up"], dropped: { 1: ["performance-1"] } };
  assert.deepEqual(mapping(v), { primary: "2", secondary: ["1"], competencies: ["performance-1", "performance-3"], stages: { 1: ["performance-3"] } });
  assert.deepEqual(mapping({ ...v, dropped: { 1: ["performance-1", "performance-3"] } }).stages[1], ["performance-1", "performance-3"]);
  assert.ok(canToggleSecondary("2", [], "3") && canToggleSecondary("2", [], "1") && !canToggleSecondary("2", [], "4"));
  assert.ok(canToggleSecondary("0", ["1"], "2"));
  assert.ok(!canToggleSecondary("0", ["1", "2"], "1"), "the middle of a run can't come out");
  assert.ok(!canToggleSecondary("2", ["1", "3"], "4"), "two secondaries at most");
  assert.ok(isMapped(v) && !isMapped({ stagePrimary: "2", competencies: [] }) && !isMapped({}));
});

test("framework: the card keeps the mapping in its code, hidden, and reads it back", () => {
  const def = BLOCKS.pathway;
  const plain = def.generateHTML(def.defaults());
  assert.ok(!/data-stage|data-competencies|card__stage/.test(plain));
  const html = def.generateHTML({ ...def.defaults(), stagePrimary: "2", stageSecondary: ["3"], competencies: ["performance-1", "performance-3"], dropped: { 3: ["performance-1"] } });
  assert.match(html, /data-stage-primary="2" data-stage-secondary="3" data-competencies="performance-1 performance-3" data-competencies-stage-3="performance-3"/);
  assert.match(html, /<p class="card__stages" data-framework hidden><span class="card__stage">Stage 2<\/span> <span class="card__stage card__stage--also">Also Stage 3<\/span><\/p><h3>/);
  const { values } = def.parse(parse(`<div>${html}</div>`).querySelector(".card"));
  assert.deepEqual([values.stagePrimary, values.stageSecondary, values.competencies, values.dropped], ["2", ["3"], ["performance-1", "performance-3"], { 3: ["performance-1"] }]);
  assert.equal(def.generateHTML(values), html);
});

test("framework: mapping is optional for now; when required it stops the directory and never a hub", async () => {
  const { checkPage, stopsPublishing } = await import("../builder/core/checks.js");
  const page = imp("directory-pathways.html").page;
  const done = page.children.map((n) => ({ ...n, values: { ...n.values, url: "https://example.org/p" } }));
  assert.deepEqual(stopsPublishing({ ...page, children: done }), []);
  const unmapped = done.map((n) => ({ ...n, values: { ...n.values, competencies: [] } }));
  assert.deepEqual(stopsPublishing({ ...page, children: unmapped }), [], "optional for now");
  assert.equal(checkPage({ ...page, children: unmapped }).filter((c) => /no framework stage/.test(c.message)).length, 1);
  const stops = stopsPublishing({ ...page, children: unmapped }, { framework: true });
  assert.equal(stops.length, 5);
  assert.match(stops[0].message, /still needs a framework stage and competencies/);
  let hub = newPage("organisation-hub");
  const programmes = hub.children.find((n) => n.type === "hub-programmes");
  hub = addNode(hub, programmes.uid, "pathway", { values: BLOCKS.pathway.defaults() }).page;
  assert.deepEqual(stopsPublishing(hub, { framework: true }), []);
  assert.equal(checkPage(hub).filter((c) => /no framework stage/.test(c.message)).length, 1);
});

test("framework: the directory writes its framework parts hidden, keeps them on import, and every word is translatable", async () => {
  const { renderPage } = await import("../builder/core/serialize.js");
  const { analyse } = await import("../builder/translate/translate.js");
  let page = newPage("directory-pathways");
  page = addNode(page, null, "pathway", { values: { ...BLOCKS.pathway.defaults(), title: "One", stagePrimary: "2", competencies: ["teams-1", "quality-2"] } }).page;
  const html = renderPage(page);
  for (const part of ['class="pathways__stages" data-framework hidden', 'class="pathways__develop" data-framework hidden', 'class="card__framework" data-framework hidden', "Best fit for Fundamentals", "Also suitable", "<summary>See competencies</summary>"]) assert.ok(html.includes(part), part);
  const back = importPage(parse(html).querySelector("#page-container"), { parse });
  assert.ok(!back.page.children.some((n) => n.type === "raw-html"), "no custom code");
  assert.equal(renderPage(back.page), html);
  const words = JSON.stringify(analyse(page, { parse }));
  for (const wanted of ["Best fit for Stage 3", "Also suitable", "See competencies", "Any stage", "Choose what to develop", "more domains", "of your", "Build engagement"]) assert.ok(words.includes(wanted), wanted);
});

// ---- homepage ----------------------------------------------------------------------------------------------------------

const homeProgramme = (over) => ({ ...BLOCKS["home-programmes"].defaults().programmes[0], ...over });
const withProgrammes = (list) => {
  const page = newPage("homepage");
  return { ...page, meta: { ...page.meta, title: "Home" }, children: page.children.map((n) => (n.type === "home-programmes" ? { ...n, values: { ...n.values, programmes: list } } : n)) };
};
const homeReadBack = (page) => {
  const html = renderPage(page);
  const r = importPage(parse(html).querySelector("#page-container"), { parse });
  assert.equal(r.ok, true, r.reason);
  assert.deepEqual([r.raw, r.lost, r.same], [[], [], true]);
  assert.equal(renderPage(r.page), html);
  return { html, page: r.page };
};

test("homepage: a new page has its sections in order, one h1, then h2 and h3", () => {
  const page = newPage("homepage");
  assert.deepEqual(page.children.map((n) => n.type), ["home-links", "home-links", "home-programmes", "home-recent"]);
  const html = renderPage(page);
  const levels = [...parse(html).querySelectorAll("h1, h2, h3, h4")].map((h) => Number(h.tagName[1]));
  assert.equal(levels.filter((l) => l === 1).length, 1);
  levels.forEach((l, i) => assert.ok(i === 0 || l - levels[i - 1] <= 1, `a heading level is skipped at ${i}`));
  assert.doesNotMatch(html, /timestamp|breadcrumb|table-of-contents| style=|<script/);
  assert.equal((renderPage(page).match(/home-links__media/g) || []).length, 2, "each link band has its picture once");
});

test("homepage: every choice reads back from the exported code, with and without the recent section", () => {
  const list = [
    homeProgramme({ title: "A", note: "(staff only)", description: "d", audience: "All", applications: "date", closes: "2027-05-04", newTab: true, url: "https://example.org/a", image: { src: "a.jpg", alt: "A" } }),
    homeProgramme({ title: "B", applications: "open" }),
    homeProgramme({ title: "C", applications: "later", opensText: "Spring 2027" }),
    homeProgramme({ title: "D", applications: "closed" }),
  ];
  let page = withProgrammes(list);
  page.home = { ...page.home, intro: "Words & more", image: { src: "p.png", alt: "People" } };
  const back = homeReadBack(page);
  assert.deepEqual(back.page.children.find((n) => n.type === "home-programmes").values.programmes, list);
  assert.match(back.html, /<h2>Learn about <strong>leadership and management<\/strong><\/h2>/);
  assert.equal(back.page.children[0].values.title, "Learn about *leadership and management*");
  const recent = page.children.find((n) => n.type === "home-recent");
  homeReadBack(removeNode(page, recent.uid));
});

test("homepage: closed and later programmes are hidden, and so is the band when none are left", () => {
  const cards = (html) => [...parse(html).querySelectorAll(".home-programme")].map((c) => c.hasAttribute("hidden"));
  const mixed = renderPage(withProgrammes([homeProgramme({ applications: "open" }), homeProgramme({ applications: "later" }), homeProgramme({ applications: "closed" })]));
  assert.deepEqual(cards(mixed), [false, true, true]);
  assert.equal(parse(mixed).querySelector(".home-programmes").hasAttribute("hidden"), false);
  const none = renderPage(withProgrammes([homeProgramme({ applications: "closed" })]));
  assert.equal(parse(none).querySelector(".home-programmes").hasAttribute("hidden"), true);
});

test("homepage: only the recent section can be removed, and it goes back where it was", async () => {
  const { canRemove, isLocked, isOptional, putBackAt } = await import("../builder/core/page.js");
  const page = newPage("homepage");
  assert.deepEqual(page.children.filter((n) => isOptional(page, n.type)).map((n) => n.type), ["home-recent"]);
  assert.ok(page.children.every((n) => isLocked(page, n, null)));
  const recent = page.children[3];
  assert.ok(canRemove(page, recent.uid));
  const without = removeNode(page, recent.uid);
  assert.equal(putBackAt(without, "home-recent"), 3);
});

test("homepage: Before you publish flags placeholder links, missing pictures and no closing information", async () => {
  const { checkPage } = await import("../builder/core/checks.js");
  const said = checkPage(withProgrammes([homeProgramme({ url: "#" }), homeProgramme({ title: "Old", applications: "date", closes: "2020-01-01" })])).map((c) => c.message).join("\n");
  assert.match(said, /"New programme" has no real web address/);
  assert.match(said, /"New programme" needs a closing date/);
  assert.match(said, /"Old" is not shown, because its closing date has passed/);
  assert.match(said, /picture at the top has no web address/);
});

// ---- shared footer -----------------------------------------------------------------------------------------------------
const footerFile = (theme) => JSON.parse(fs.readFileSync(new URL(`../footer/${theme}.json`, import.meta.url), "utf8"));

test("footer: the files are complete in shape, so a slip made on GitHub is caught", async () => {
  const { normaliseFooter } = await import("../builder/core/footer.js");
  for (const theme of ["gwella", "ytydysgu"]) assert.deepEqual(footerFile(theme), normaliseFooter(footerFile(theme)), theme);
});

test("footer: the builder and the page script write the same footer, in both languages", async () => {
  const { renderFooter } = await import("../builder/core/footer.js");
  const source = fs.readFileSync(new URL("../src/js/67-footer.js", import.meta.url), "utf8");
  const footerHtml = new Function("ready", `${source}; return footerHtml;`)(() => {});
  const data = footerFile("gwella");
  data.titleCy = "Parhewch <â> *thaith*";
  data.groups[0].links[0] = { label: 'Say "hello" & more', labelCy: "Helo", url: "https://example.org/a?b=1&c=2", urlCy: "https://example.org/cy", newTab: true };
  data.groups[0].links[1] = { label: "Bad", labelCy: "", url: "javascript:alert(1)", urlCy: "", newTab: false };
  data.bar[0] = { label: "Own", labelCy: "", url: "/about", urlCy: "", newTab: true };
  for (const lang of ["en", "cy"]) assert.equal(footerHtml(data, lang), renderFooter(data, lang), lang);
  assert.doesNotMatch(renderFooter(data), /javascript:/);
});

test("footer: a new page carries it, it can be turned off, and it reads back from the code", async () => {
  const { setFooters } = await import("../builder/core/footer.js");
  setFooters({ gwella: footerFile("gwella") });
  for (const preset of ["information", "homepage"]) {
    const page = newPage(preset);
    const html = renderPage(page);
    assert.equal(parse(html).querySelectorAll("#page-container > [data-ytd-footer] .site-footer__bar").length, 1, preset);
    const back = importPage(parse(html).firstElementChild, { parse });
    assert.equal(back.page.footer, true, preset);
    assert.equal(renderPage(back.page), html, preset);
    const without = renderPage({ ...page, footer: false });
    assert.doesNotMatch(without, /site-footer/);
    assert.equal(importPage(parse(without).firstElementChild, { parse }).page.footer, false, preset);
  }
  setFooters({});
});

test("footer: a saved Homepage with the old sections opens with the footer instead", async () => {
  const { upgrade } = await import("../builder/ui/store.js");
  const page = newPage("homepage");
  const old = { ...page, footer: undefined, children: [...page.children, { uid: 90, type: "home-journey", values: {} }, { uid: 91, type: "home-bar", values: {} }] };
  assert.deepEqual(upgrade(old).children, page.children);
  assert.equal(upgrade(old).footer, true);
});

test("footer: it is left out of the Welsh list and the Welsh page shows the Welsh footer", async () => {
  const { setFooters } = await import("../builder/core/footer.js");
  const { analyse, welshPageHtml } = await import("../builder/translate/translate.js");
  const data = footerFile("gwella");
  data.bar[0].labelCy = "Amdanom ni";
  setFooters({ gwella: data });
  const page = newPage("homepage");
  assert.ok(analyse(page, { parse }).rows.every((r) => r.source !== "About"));
  assert.match(welshPageHtml(page, { parse }), />Amdanom ni<\/a>/);
  setFooters({});
});

// ---- profession guidance ------------------------------------------------------------------------------------------------

const referenceRoles = () => importPage(parse(fs.readFileSync(new URL("./fixtures/supervision-role.html", import.meta.url), "utf8")).firstElementChild, { parse });

test("profession guidance: the hand-written page imports with its words, links and anchor ids", () => {
  const r = referenceRoles();
  assert.ok(r.ok, r.reason);
  assert.deepEqual(r.lost, []);
  assert.equal(r.page.footer, true);
  assert.equal(r.page.children.length, 18);
  const roles = r.page.children.flatMap((g) => g.children.filter((n) => n.type === "role"));
  assert.equal(roles.length, 35);
  assert.deepEqual(roles.filter((n) => !n.values.search).map((n) => n.values.id), ["practitioner-psychologist"]);
  assert.equal(r.page.children[0].values.linkName, "Allied Health Professionals");
  assert.ok(roles.some((n) => n.values.id === "dietitian"));
  assert.ok(r.page.children.some((g) => g.values.id === "nursing-section"));
});

test("profession guidance: what is written reads back as the same blocks, with no inline script or style", () => {
  const { page } = referenceRoles();
  const html = renderPage(page);
  assert.ok(!/<script|<style| style=/.test(html));
  assert.equal((html.match(/class="pdf-size"/g) || []).length, 15);
  const again = importPage(parse(html).firstElementChild, { parse });
  assert.ok(again.ok && again.same, again.reason);
  assert.deepEqual(again.raw, []);
  assert.deepEqual(again.page, page);
});

test("profession guidance: a new profession gets a panel and is searchable; the group links come from the blocks", () => {
  let page = newPage("role-guidance");
  page = updateValues(page, page.children[0].uid, { title: "Dental Professions" });
  const added = addNode(page, page.children[0].uid, "role", { values: { title: "Art Therapist" } });
  const html = renderPage(added.page);
  assert.match(html, /<a href="#dental-professions-section">Dental Professions<\/a>/);
  assert.match(html, /id="art-therapist".*data-searchable/);
  assert.ok(canContain(added.page, added.page.children[0].uid, "text"));
  const worded = updateValues(added.page, added.page.children[0].uid, { searchWords: "dentists, teeth" });
  assert.match(renderPage(worded), /data-filter="dentists, teeth"/);
  const read = importPage(parse(renderPage(worded)).firstElementChild, { parse });
  assert.equal(read.page.children[0].values.searchWords, "dentists, teeth");
  assert.ok(!canContain(added.page, null, "role"));
});
