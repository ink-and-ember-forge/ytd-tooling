// The Welsh baseline ("what the Welsh was written for") and importing a Welsh page.
import { test } from "node:test";
import assert from "node:assert/strict";
import { parseHTML } from "linkedom";
import { align, wordDiff, checkWelsh, confirmWelsh, dismissRemoved, importWelsh, likeness, occurrences, syncBaseline } from "../builder/translate/diff.js";
import { setWelsh, translationsOf, welshPageHtml, analyse } from "../builder/translate/translate.js";
import { newPage, addNode, updateValues, removeNode } from "../builder/core/page.js";

const parse = (html) => parseHTML(`<!doctype html><html><body><div id="r">${html}</div></body></html>`).document.getElementById("r");
const opts = { parse };

function build() {
  let page = newPage("information");
  page.meta.title = "Leaders";
  const s = addNode(page, null, "section", { values: { title: "About us" } });
  const t = addNode(s.page, s.uid, "text", { values: { html: "<p>We help leaders. We run courses. Join us today.</p>" } });
  return { page: t.page, section: s.uid, text: t.uid };
}
const edit = (page, uid, html) => updateValues(page, uid, { html });
const welsh = (page, pairs) => pairs.reduce((p, [en, cy]) => setWelsh(p, en, cy), page);

test("sentences are listed with the block they belong to and their place in it", () => {
  const { page, text } = build();
  const rows = occurrences(page, opts).filter((r) => r.uid === String(text));
  assert.deepEqual(rows.map((r) => [r.at, r.source]), [[0, "We help leaders."], [1, "We run courses."], [2, "Join us today."]]);
});

test("sentences are found again by exact words, then by closest wording, then by place", () => {
  assert.deepEqual(align(["a b c d.", "x y."], ["x y.", "a b c d."]).same.sort(), [[0, 1], [1, 0]].sort());
  const near = align(["We help new leaders grow."], ["We help leaders."]);
  assert.deepEqual(near.changed, [[0, 0]]);
  const place = align(["Completely different words here."], ["Nothing alike at all."]);
  assert.deepEqual(place.changed, [[0, 0]], "one rewritten in its own place is still that sentence");
  const added = align(["One.", "Two.", "Three."], ["One.", "Three."]);
  assert.deepEqual([added.added, added.gone], [[1], []]);
  assert.ok(likeness("We help leaders.", "We help new leaders.") > likeness("We help leaders.", "Join us today."));
});

test("a sentence edited after its Welsh was written is pointed out, with the old English, the new English and the Welsh", () => {
  let { page, text } = build();
  page = welsh(page, [["We help leaders.", "Rydym yn helpu arweinwyr."], ["We run courses.", "Rydym yn cynnal cyrsiau."], ["Join us today.", "Ymunwch heddiw."]]);
  page = syncBaseline(page, opts);
  assert.equal(checkWelsh(page, opts).changed.length, 0, "nothing is edited yet");
  page = edit(page, text, "<p>We help new leaders. We run courses. Join us today.</p>");
  const check = checkWelsh(page, opts);
  assert.equal(check.changed.length, 1);
  assert.deepEqual([check.changed[0].was, check.changed[0].now, check.changed[0].welsh], ["We help leaders.", "We help new leaders.", "Rydym yn helpu arweinwyr."]);
  // saying the Welsh is still right writes it for the new English, and the item goes
  page = confirmWelsh(page, check.changed[0], check.changed[0].welsh, opts);
  assert.equal(checkWelsh(page, opts).changed.length, 0);
  assert.match(welshPageHtml(page, { parse }), /Rydym yn helpu arweinwyr\./);
  // and a later edit of that sentence is pointed out again
  page = edit(page, text, "<p>We help new leaders grow. We run courses. Join us today.</p>");
  assert.equal(checkWelsh(page, opts).changed[0].was, "We help new leaders.");
});

test("typing Welsh for a new sentence also records it, so a later edit to it is pointed out", () => {
  let { page, text } = build();
  page = syncBaseline(welsh(page, [["We help leaders.", "Rydym yn helpu arweinwyr."], ["We run courses.", "Cyrsiau."], ["Join us today.", "Ymunwch heddiw."]]), opts);
  page = edit(page, text, "<p>We help leaders. We run courses. Join us today. Call us.</p>");
  page = syncBaseline(setWelsh(page, "Call us.", "Ffoniwch ni."), opts);
  page = edit(page, text, "<p>We help leaders. We run courses. Join us today. Phone us now.</p>");
  const c = checkWelsh(page, opts);
  assert.deepEqual(c.changed.map((x) => [x.was, x.now]), [["Call us.", "Phone us now."]]);
});

test("English that has gone is listed with its Welsh until it is dismissed; moving it to another block is not losing it", () => {
  let { page, text, section } = build();
  page = syncBaseline(welsh(page, [["We help leaders.", "Rydym yn helpu arweinwyr."], ["We run courses.", "Rydym yn cynnal cyrsiau."], ["Join us today.", "Ymunwch heddiw."]]), opts);
  let gone = edit(page, text, "<p>We help leaders. Join us today.</p>");
  const check = checkWelsh(gone, opts);
  assert.deepEqual(check.removed.map((r) => [r.was, r.welsh]), [["We run courses.", "Rydym yn cynnal cyrsiau."]]);
  assert.equal(checkWelsh(dismissRemoved(gone, check.removed[0]), opts).removed.length, 0);
  // the sentence moved to another block: its Welsh is still used there, so nothing is lost
  let moved = edit(page, text, "<p>We help leaders. Join us today.</p>");
  moved = addNode(moved, section, "text", { values: { html: "<p>We run courses.</p>" } }).page;
  const c2 = checkWelsh(moved, opts);
  assert.equal(c2.removed.length, 0);
  // a deleted block lists everything it had
  const deleted = removeNode(page, text);
  assert.equal(checkWelsh(deleted, opts).removed.length, 3);
});

test("the same edit in two places (a heading and the link to it) is one thing to check", () => {
  let { page, section } = build();
  page = syncBaseline(welsh(page, [["About us", "Amdanom ni"]]), opts);
  page = updateValues(page, section, { title: "About our team" });
  const c = checkWelsh(page, opts);
  const item = c.changed.find((x) => x.was === "About us");
  assert.ok(item && item.count >= 2, "heading and contents link are listed once, counted twice");
  const done = confirmWelsh(page, item, "Amdanom ein tîm", opts);
  assert.equal(checkWelsh(done, opts).changed.length, 0);
});

// ---- importing a Welsh page ----

const pageCode = (page, change = (h) => h) => change(parse(welshHtml(page)).querySelector("#page-container"));
function welshHtml(page) {
  return welshPageHtml(page, { parse });
}

test("a Welsh page is read against the English page: each sentence gets its Welsh, and the baseline is recorded", () => {
  const { page } = build();
  const cy = welsh(page, [["Leaders", "Arweinwyr"], ["About us", "Amdanom ni"], ["We help leaders.", "Rydym yn helpu arweinwyr."], ["We run courses.", "Rydym yn cynnal cyrsiau."], ["Join us today.", "Ymunwch heddiw."]]);
  const result = importWelsh(page, parse(welshHtml(cy)).querySelector("#page-container"), opts);
  assert.ok(!result.error, result.error);
  assert.match(welshPageHtml(result.page, { parse }), /Rydym yn cynnal cyrsiau\./);
  assert.equal(result.report.noWelsh.length + result.report.noEnglish.length, 0);
  assert.equal(analyse(result.page, opts).missing, 0);
  assert.equal(checkWelsh(result.page, opts).changed.length, 0);
  assert.ok(Object.keys(translationsOf(result.page).baseline).length > 0);
});

test("a paragraph whose Welsh has a different number of sentences is kept as one piece, and said so", () => {
  const { page } = build();
  const holder = parse(welshHtml(page)).querySelector("#page-container");
  const p = [...holder.querySelectorAll("p")].find((x) => x.textContent.startsWith("We help"));
  p.textContent = "Rydym yn helpu arweinwyr a chynnal cyrsiau. Ymunwch heddiw.";
  const result = importWelsh(page, holder, opts);
  assert.equal(result.report.kept, 1);
  assert.equal(translationsOf(result.page).whole["We help leaders. We run courses. Join us today."], true);
  assert.match(welshPageHtml(result.page, { parse }), /Rydym yn helpu arweinwyr a chynnal cyrsiau\. Ymunwch heddiw\./);
});

test("a Welsh page with something missing or extra pairs what it can and lists the rest", () => {
  const { page } = build();
  const holder = parse(welshHtml(page)).querySelector("#page-container");
  const p = [...holder.querySelectorAll("p")].find((x) => x.textContent.startsWith("We help"));
  p.insertAdjacentHTML("afterend", "<p>Paragraff ychwanegol yn unig yn Gymraeg.</p>");
  const result = importWelsh(page, holder, opts);
  assert.ok(!result.error);
  assert.deepEqual(result.report.noEnglish, ["Paragraff ychwanegol yn unig yn Gymraeg."]);
  assert.equal(result.report.noWelsh.length, 0);
});

test("a page that is not the Welsh version of the page gets an error, not a guess", () => {
  const { page } = build();
  const result = importWelsh(page, parse("<div id=\"page-container\"><table><tr><td>x y</td></tr></table></div>").querySelector("#page-container"), opts);
  assert.match(result.error, /could not match anything/);
});

test("one English sentence with two different Welsh in the page keeps the first and lists the clash", () => {
  let { page, section } = build();
  page = addNode(page, section, "text", { values: { html: "<p>Join us today.</p>" } }).page;
  const holder = parse(welshHtml(welsh(page, [["We help leaders.", "Helpu arweinwyr."], ["We run courses.", "Cyrsiau."], ["Join us today.", "Ymunwch heddiw."]]))).querySelector("#page-container");
  const ps = [...holder.querySelectorAll("p")].filter((x) => x.textContent.includes("Ymunwch"));
  ps[ps.length - 1].textContent = "Dewch atom heddiw.";
  const result = importWelsh(page, holder, opts);
  assert.equal(result.report.clashes.length, 1);
  assert.equal(result.report.clashes[0].kept, translationsOf(result.page).memory["join us today."]);
});

test("a link in a sentence keeps its number even where the Welsh word order puts it elsewhere", () => {
  let { page, text } = build();
  page = edit(page, text, '<p>Read <a href="/one">the first policy</a> and <a href="/two">the second policy</a>.</p>');
  const holder = parse(welshHtml(page)).querySelector("#page-container");
  const p = [...holder.querySelectorAll("p")].find((x) => x.textContent.startsWith("Read"));
  p.innerHTML = 'Darllenwch <a href="/two">yr ail bolisi</a> a <a href="/one">y polisi cyntaf</a>.';
  const result = importWelsh(page, holder, opts);
  assert.match(translationsOf(result.page).memory["read <1>the first policy</1> and <2>the second policy</2>."], /^Darllenwch <2>yr ail bolisi<\/2> a <1>y polisi cyntaf<\/1>\.$/);
  assert.deepEqual(result.report.tagProblems, []);
});

test("the edited words are marked: words taken out in the old English, words put in in the new", () => {
  const d = wordDiff("We help leaders.", "We help new leaders grow.");
  assert.deepEqual(d.was.filter((w) => w.kind !== "same").map((w) => w.t), ["leaders."]);
  assert.deepEqual(d.now.filter((w) => w.kind !== "same").map((w) => w.t), ["new", "leaders", "grow."]);
});
