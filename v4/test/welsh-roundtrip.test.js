// Welsh web addresses, and the round trip with the translation team's Word document.
import { test } from "node:test";
import assert from "node:assert/strict";
import { deflateRawSync } from "node:zlib";
import { parseHTML } from "linkedom";
import { newPage, addNode } from "../builder/core/page.js";
import { renderPage } from "../builder/core/serialize.js";
import { analyse, setLink, setWelsh, translationsOf, welshPageHtml } from "../builder/translate/translate.js";
import { importWelsh } from "../builder/translate/diff.js";
import { docx, paragraph, table, readDocx, readDocumentXml } from "../builder/translate/docx.js";
import { applyDocument, compareDocument, restoreTags, translationDocument } from "../builder/translate/document.js";

const parse = (html) => parseHTML(`<!doctype html><html><body><div id="r">${html}</div></body></html>`).document.getElementById("r");
const opts = { parse };
const EN = "https://example.org/guide.docx";
const CY = "https://example.org/canllaw.docx";

function samplePage() {
  let page = newPage("information");
  const added = addNode(page, null, "text");
  page = added.page ?? added;
  const find = (nodes) => nodes.find((n) => n.type === "text") ?? nodes.map((n) => find(n.children ?? [])).find(Boolean);
  find(page.children).values.html = `<p>Read the <a href="${EN}">guide</a> today. It is <strong>short</strong>.</p>`;
  return page;
}
const rowsOf = (page) => analyse(page, opts).rows;

test("a Welsh web address replaces the English one, and adds no rows", () => {
  const page = samplePage();
  const before = rowsOf(page);
  const sentence = before.find((r) => r.source.startsWith("Read the"));
  assert.deepEqual(sentence.links.map((l) => l.english), [EN]);
  const linked = setLink(page, EN, CY);
  assert.equal(rowsOf(linked).length, before.length);
  assert.equal(analyse(linked, opts).done, analyse(page, opts).done, "a web address does not count towards progress");
  assert.ok(welshPageHtml(linked, opts).includes(`href="${CY}"`));
  assert.ok(!welshPageHtml(linked, opts).includes(`href="${EN}"`));
  assert.ok(welshPageHtml(setLink(linked, EN, "  "), opts).includes(`href="${EN}"`), "blank means the English address");
});

test("importing a Welsh page keeps the addresses that differ", () => {
  const page = samplePage();
  const welsh = parse(renderPage(page).replace(EN, CY).replace("today", "heddiw")).querySelector("#page-container");
  const { page: next, report } = importWelsh(page, welsh, opts);
  assert.equal(report.links, 1);
  assert.equal(translationsOf(next).links[EN], CY);
});

test("the document for translation can be read back, filled in and applied", async () => {
  const page = samplePage();
  const made = translationDocument(page, opts);
  assert.match(made.fileName, /-for-translation\.docx$/);
  const read = await readDocx(made.bytes);
  assert.equal(read.tables.length, 2, "the sentences, then the links");
  assert.deepEqual(read.tables[0][0], ["English", "Cymraeg"]);
  // the translator copies the orange label across, as they have before
  for (const row of read.tables[0]) if (row.length === 2 && row[0] !== "English") row[1] = row[0].replace("Read", "Darllenwch");
  read.tables[1][1][2] = CY;
  const found = compareDocument(page, read, opts);
  assert.equal(found.filled.length, made.count);
  assert.equal(found.problems.length, 0);
  assert.deepEqual(found.links.map((l) => l.welsh), [CY]);
  const done = analyse(applyDocument(page, found, opts), opts);
  assert.equal(done.missing, 0);
});

test("a returned document laid out differently is still read", () => {
  const page = setWelsh(samplePage(), "It is <2>short</2>.", "Hen Gymraeg <2>byr</2>.");
  const tables = [[
    ["Cymraeg", "Notes", "English"],
    ["Darllenwch y < 1 >canllaw</ 1 > heddiw.", "", "read  the <1>Guide</1> today."],
    ["Mae'n <2>fyr</2>.", "ok", "It is <2>short</2>."],
    ["Rhywbeth arall.", "", "Something that was taken off the page."],
    ["", "", "Back to Top"],
  ]];
  const found = compareDocument(page, { tables, paragraphs: [] }, opts);
  assert.deepEqual(found.filled.map((f) => f.welsh), ["Darllenwch y <1>canllaw</1> heddiw."]);
  assert.deepEqual(found.differs.map((f) => f.welsh), ["Mae'n <2>fyr</2>."]);
  assert.deepEqual(found.gone.map((g) => g.welsh), ["Rhywbeth arall."]);
  assert.equal(found.empty, 1);
  const kept = applyDocument(page, found, opts, { replace: new Set() });
  assert.equal(translationsOf(kept).memory["it is <2>short</2>."], "Hen Gymraeg <2>byr</2>.");
  assert.deepEqual(translationsOf(kept).unplaced, ["Rhywbeth arall."]);
  const prose = compareDocument(page, { tables: [], paragraphs: ["Read the <1>guide</1> today.", "Darllenwch y <1>canllaw</1> heddiw."] }, opts);
  assert.equal(prose.filled.length, 1, "English and Welsh as paragraphs, one after the other");
});

test("a compressed document with tracked changes reads as if they were accepted", async () => {
  const xml = '<w:document><w:body><w:p><w:r><w:t>Cyn </w:t></w:r><w:del><w:r><w:delText>hen</w:delText></w:r></w:del><w:ins><w:r><w:t>newydd &amp; da</w:t></w:r></w:ins></w:p></w:body></w:document>';
  assert.deepEqual(readDocumentXml(xml).paragraphs, ["Cyn newydd & da"]);
  // Word compresses what it saves
  const name = Buffer.from("word/document.xml");
  const data = deflateRawSync(Buffer.from(xml));
  const head = (size, fields) => { const b = Buffer.alloc(size); for (const [at, n, v] of fields) n === 4 ? b.writeUInt32LE(v, at) : b.writeUInt16LE(v, at); return b; };
  const local = head(30, [[0, 4, 0x04034b50], [8, 2, 8], [18, 4, data.length], [26, 2, name.length]]);
  const central = head(46, [[0, 4, 0x02014b50], [10, 2, 8], [20, 4, data.length], [28, 2, name.length]]);
  const end = head(22, [[0, 4, 0x06054b50], [10, 2, 1], [16, 4, 30 + name.length + data.length]]);
  const zipped = new Uint8Array(Buffer.concat([local, name, data, central, name, end]));
  assert.deepEqual((await readDocx(zipped)).paragraphs, ["Cyn newydd & da"]);
  assert.ok(docx(paragraph("a") + table([100], [{ cells: [paragraph("b")] }])).length > 0);
});

test("a document laid out as the team has done before, a paragraph or a list in each box, is read", () => {
  const page = samplePage();
  const tables = [[
    ["English", "Cymraeg"],
    ["PARAGRAPH:\n\nRead the <1>guide</1> today. It is <2>short</2>.", "PARAGRAPH:\n\nDarllenwch y <1>canllaw</1> heddiw. Mae'n <2>fyr</2>."],
  ]];
  const found = compareDocument(page, { tables, paragraphs: [] }, opts);
  assert.deepEqual(found.filled.map((f) => f.welsh), ["Darllenwch y <1>canllaw</1> heddiw.", "Mae'n <2>fyr</2>."]);
});

test("tags a translator deleted are put back from the bold and blue text, and marked to be checked", () => {
  const page = samplePage();
  const cell = (text) => `<w:tc><w:p>${text}</w:p></w:tc>`;
  const r = (text, look = "") => `<w:r><w:rPr>${look}</w:rPr><w:t xml:space="preserve">${text}</w:t></w:r>`;
  const xml = `<w:tbl><w:tr>${cell(r("Read the guide today. It is short."))}${cell(r("Darllenwch y ") + r("canllaw ", '<w:color w:val="0070C0"/>') + r("heddiw. Mae'n ") + r("fyr", "<w:b/>") + r("."))}</w:tr></w:tbl>`;
  const read = readDocumentXml(xml);
  const found = compareDocument(page, read, opts);
  assert.deepEqual(found.restored.map((f) => f.welsh), ["Darllenwch y <1>canllaw</1> heddiw.", "Mae'n <2>fyr</2>."]);
  const next = applyDocument(page, found, opts);
  assert.equal(analyse(next, opts).rows.filter((x) => x.review).length, 2);
  const off = compareDocument(page, read, opts, { restore: false });
  assert.equal(off.restored.length, 0);
  assert.equal(off.problems.length, 2);
});

test("tags are only put back when every one has its own formatted words", () => {
  const tags = { 1: "a", 2: "a" };
  const span = (start, end, kind = "link") => ({ start, end, kind });
  assert.equal(restoreTags("<1>a</1> and <2>b</2>.", tags, { text: "x a y.", spans: [span(0, 1)] }), null);
  assert.equal(restoreTags("<1>a</1> and <2>b</2>.", tags, { text: "x a y.", spans: [span(0, 1), span(4, 5)] }), "<1>x</1> a <2>y</2>.");
  assert.equal(restoreTags("Press <1/> now.", { 1: "img" }, { text: "Pwyswch nawr.", spans: [] }), null);
});

// a filled document with one row for each pair, each side a list of paragraphs
const filledBack = (pairs) => readDocumentXml(`<w:tbl>${pairs.map((pair) => `<w:tr>${pair.map((lines) => `<w:tc>${lines.map((l) => `<w:p><w:r>${l}</w:r></w:p>`).join("")}</w:tc>`).join("")}</w:tr>`).join("")}</w:tbl>`);
const t = (text) => `<w:t xml:space="preserve">${text}</w:t>`;
const pageWith = (html) => {
  const page = addNode(newPage("information"), null, "text").page;
  page.meta.title = "A title";
  page.children[0].values.html = html;
  return page;
};

test("a page sentence that reads like one of our labels is still filled", () => {
  const page = pageWith("<p>Date:</p><p>Venue:</p>");
  for (const english of [[t("Date:")], [t("PARAGRAPH:"), t("Date:")]]) {
    const found = compareDocument(page, filledBack([[english, [t("Dyddiad:")]]]), opts);
    assert.deepEqual(found.filled.map((f) => [f.english, f.welsh]), [["Date:", "Dyddiad:"]]);
  }
  // in one box with another line under it
  const both = compareDocument(page, filledBack([[[t("PARAGRAPH:"), t("Date:"), t("Venue:")], [t("Dyddiad:"), t("Lleoliad:")]]]), opts);
  assert.deepEqual(both.filled.map((f) => f.welsh), ["Dyddiad:", "Lleoliad:"]);
  // our own label, left alone in the Welsh box, is not taken as Welsh
  const bare = compareDocument(page, filledBack([[[t("PARAGRAPH:"), t("Date:")], [t("PARAGRAPH:")]]]), opts);
  assert.equal(bare.filled.length, 0);
  assert.equal(bare.empty, 1);
});

test("any kind of hyphen or dash matches, however the document wrote it", () => {
  for (const mark of ["\u2010", "\u2011", "\u2012", "\u2015", "\u2212"]) {
    const page = pageWith(`<p>A follow${mark}up meeting.</p>`);
    for (const english of [t("A follow-up meeting."), `${t("A follow")}<w:noBreakHyphen/>${t("up meeting.")}`]) {
      const found = compareDocument(page, filledBack([[[english], [t("Cyfarfod dilynol.")]]]), opts);
      assert.deepEqual(found.filled.map((f) => f.welsh), ["Cyfarfod dilynol."], `U+${mark.codePointAt(0).toString(16)}`);
    }
  }
});
