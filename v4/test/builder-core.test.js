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
import { renderPage, renderNode, newContext, assetTags, pageForPlatform } from "../builder/core/serialize.js";
import { resolveDrop, outdent, indent } from "../builder/core/drag.js";
import { importPage } from "../builder/core/import.js";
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

const SUPPORTED = ["about", "directory-tiles", "hub-home", "information", "policy", "resources-full", "resources-minimal"];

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

test("the pathways directory is refused with a reason, not misread", () => {
  const r = imp("directory-pathways.html");
  assert.equal(r.ok, false);
  assert.match(r.reason, /intro layout/);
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
  const r = imp("about.html");
  assert.ok(r.raw.some((x) => x.startsWith("buttons:")), "the About page's button has an icon the template does not give a same-tab button");
  assert.ok(r.blocks.html >= 1);
});

// ---- the model ---------------------------------------------------------------------------------------------------------

test("every block has what the builder needs", () => {
  for (const b of BLOCK_LIST) {
    for (const key of ["id", "label", "description", "group", "placement", "uses", "fields", "defaults", "generateHTML", "match", "parse"]) assert.ok(key in b, `${b.id} lacks ${key}`);
    assert.ok(["content", "internal", "programme"].includes(b.placement), b.id);
    assert.ok(b.accepts === null || b.accepts === "content" || b.accepts.every((id) => BLOCKS[id]), `${b.id} accepts an unknown block`);
    const ids = b.fields.map((f) => f.id);
    for (const k of Object.keys(b.defaults())) assert.ok(ids.includes(k), `${b.id}: default "${k}" has no field`);
  }
  assert.ok(LIBRARY.every((b) => b.placement === "content") && !LIBRARY.some((b) => b.id === "accordion-item"));
});

test("a block only writes classes the release defines (or Bootstrap and Font Awesome do)", () => {
  const have = new Set(contractFor(root).classes);
  const outside = (c) => /^fa-/.test(c) || ["collapse", "accordion-collapse", "visually-hidden"].includes(c);
  const ctx = { ...newContext(), accordion: { id: "a", level: "h3", slugs: new Set() } };
  for (const d of BLOCK_LIST) {
    const v = d.defaults();
    if (d.id === "resource-cards") v.cards = [{ title: "t", url: "u", image: "i", kind: "k", detail: "d", keywords: "" }];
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
  assert.match(html, /Apply<i class="fa-solid fa-up-right-from-square button-icon" aria-hidden="true"><\/i>/);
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
  for (const html of [open]) assert.match(apply(html), /<span class="visually-hidden"> \(opens in a new tab\)<\/span><\/a>/, "the Apply button says it opens in a new tab");
  assert.equal(fact(open), "Open");

  const closed = renderPage(withApply({ status: "closed", nextCohort: "in June 2027." }));
  assert.match(apply(closed), /<h2>[^<]*<\/h2><p>Applications are now closed\. The next cohort is expected to start in June 2027\.<\/p><\/section>/);
  assert.doesNotMatch(apply(closed), /class="btn/);
  assert.equal(fact(closed), "Closed");

  const noCohort = renderPage(withApply({ status: "closed", nextCohort: "  " }));
  assert.match(apply(noCohort), /<p>Applications are now closed\.<\/p><\/section>/);

  const interest = renderPage(withApply({ status: "closed-interest", nextCohort: "in autumn 2027", interestLabel: "Tell me when it opens", interestUrl: "https://example.org/interest" }));
  assert.match(apply(interest), /<p>Applications are now closed\. The next cohort is expected to start in autumn 2027\.<\/p><a href="https:\/\/example\.org\/interest" class="btn btn--sm" target="_blank" rel="noopener noreferrer">Tell me when it opens <i [^>]*aria-hidden="true"><\/i><span class="visually-hidden"> \(opens in a new tab\)<\/span><\/a><\/section>/);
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
