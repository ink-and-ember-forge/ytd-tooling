// The round trip with the translation team: the Word document they are sent, and reading the one that comes back.
// The returned document may not be laid out as it was sent, so nothing depends on row numbers or column order: a table's
// English column is the one whose cells are sentences of the page.
import { BLUE, ORANGE, docx, paragraph, table } from "./docx.js";
import { analyse, bySection, keyOf, setLink, setWelsh, translationsOf } from "./translate.js";
import { checkTags, sentences } from "./segments.js";
import { syncBaseline } from "./diff.js";
import { looksBroken } from "./links.js";

// The labels over the English, in orange: what kind of text follows. They are not for translating.
const labelFor = (r) => (r.kind !== "Words on the page" ? r.kind : r.context).toUpperCase() + ":";
const LABEL = /^(PARAGRAPH|HEADING|LIST ITEM|BUTTON|LINK|LABEL|CAPTION|TABLE CELL|TABLE HEADING|CHOICE IN A LIST|TEXT|SUMMARY|KEY FACT|DATE|HIDDEN TEXT|PICTURE DESCRIPTION|READ OUT BY SCREEN READERS|ONLY READ OUT BY SCREEN READERS|TOOLTIP|HINT INSIDE A BOX|BUTTON TEXT \(WHEN CLOSED\)|BUTTON TEXT \(WHEN OPEN\)|SEARCH WORDS \(NOT SHOWN ON THE PAGE\))\s*:$/i;

// A sentence as the translator sees it: numbered tags in orange, and the words inside them looking as they do on the page.
function coloured(source, tags = {}) {
  const open = [];
  const is = (...names) => open.some((n) => names.includes(tags[n]));
  return source.split(/(<\/?\d+\/?>)/).filter(Boolean).map((text) => {
    const tag = /^<(\/?)(\d+)(\/?)>$/.exec(text);
    if (!tag) return { text, bold: is("strong", "b"), italic: is("em", "i"), ...(is("a") && { color: BLUE, underline: true }) };
    if (!tag[3]) tag[1] ? open.pop() : open.push(Number(tag[2]));
    return { text, color: ORANGE, bold: true };
  });
}

const heading = (text) => paragraph(text, { bold: true });

export function translationDocument(page, opts, { everything = false, date = new Date() } = {}) {
  const { rows } = analyse(page, opts);
  const mine = rows.filter((r) => !r.standard && (everything || r.state !== "done"));
  const name = page.meta?.title?.replace(/<[^>]*>/g, "").trim() || "Untitled page";
  const orange = (text) => ({ text, color: ORANGE, bold: true });
  let paragraphBefore; // a label goes over the first sentence of a paragraph, not over each one
  const cells = (r) => {
    const own = `${r.context}|${r.runSource ?? r.source}`;
    const label = own === paragraphBefore ? "" : paragraph([orange(labelFor(r))]);
    paragraphBefore = own;
    return [label + paragraph(coloured(r.source, r.tags)), r.state === "missing" ? "" : (label ? paragraph([orange(labelFor(r))]) : "") + paragraph(coloured(r.welsh, r.tags))];
  };
  const body = [
    paragraph("Welsh translation", { style: "Title" }),
    paragraph(`${name} · ${date.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" })}`),
    paragraph("Please write the Welsh in the Cymraeg column, one box for each box of English. Please do not change the English."),
    paragraph([orange("ORANGE"), { text: " is our guidance, such as labels and numbered tags. Do not translate it." }]),
    paragraph([orange("<1> … </1>"), { text: " Keep each numbered tag, around the Welsh words that match the English words inside it." }]),
    paragraph([{ text: "BLUE", color: BLUE, bold: true, underline: true }, { text: " words are a link." }]),
    paragraph([{ text: "BOLD", bold: true }, { text: " words are bold on the page." }]),
    paragraph(""),
    table([7550, 7550], [
      { header: true, cells: [heading("English"), heading("Cymraeg")] },
      ...bySection(mine).flatMap((g) => [{ group: `SECTION: ${g.label}` }, ...g.rows.map((r) => ({ cells: cells(r) }))]),
    ]),
  ];
  const links = translationsOf(page).links ?? {};
  const addresses = rows.flatMap((r) => r.links).filter((l) => everything || !links[l.english]);
  if (addresses.length) {
    body.push(
      paragraph("Links that may have a Welsh version", { style: "Heading1" }),
      paragraph("Optional. Add an address only where there is a Welsh version of the document or website."),
      table([3900, 5600, 5600], [
        { header: true, cells: ["Link text", "English address", "Welsh address"].map(heading) },
        ...addresses.map((l) => ({ cells: [paragraph(l.text), paragraph(l.english, { color: BLUE }), paragraph(links[l.english] ?? "", { color: BLUE })] })),
      ]),
    );
  }
  return { bytes: docx(body.join("")), count: mine.length, fileName: `${name.replace(/[^\p{L}\p{N}]+/gu, "-").replace(/^-|-$/g, "")}-for-translation.docx` };
}

// A cell's lines without our orange labels, which translators often copy into the Welsh column too.
const lines = (cell) => cell.split("\n").map((l) => l.trim()).filter((l) => l && !LABEL.test(l));

// The same words however Word has typed them: spacing, capitals, curly quotes, long dashes and spaces inside tags.
const match = (s) => keyOf(String(s).normalize("NFC").replace(/[\u2018\u2019]/g, "'").replace(/[\u201c\u201d]/g, '"').replace(/[\u2013\u2014]/g, "-").replace(/\u2026/g, "...").replace(/[\u200b\u00ad]/g, "").replace(/<\s*(\/?)\s*(\d+)\s*(\/?)\s*>/g, "<$1$2$3>"));
const tidy = (s) => String(s).replace(/<\s*(\/?)\s*(\d+)\s*(\/?)\s*>/g, "<$1$2$3>").replace(/\s+/g, " ").trim();

// Reads what came back against the page. Nothing is changed here: applyDocument does that.
export function compareDocument(page, { tables, paragraphs }, opts) {
  const { rows } = analyse(page, opts);
  const bySentence = new Map();
  for (const r of rows) for (const v of [r.source, ...r.variants]) bySentence.set(match(v), r);
  const addresses = new Set(rows.flatMap((r) => r.links.map((l) => l.english)));
  const links = translationsOf(page).links ?? {};
  const find = (cell) => bySentence.get(match(lines(cell).join(" ")));
  // A cell may also hold a whole paragraph, or a list, as the team has laid out documents before. Then the lines, and the sentences
  // in each line, are paired in order, but only where both languages have the same number of them.
  const split = (en, cy) => {
    const e = lines(en);
    const w = lines(cy);
    return e.flatMap((line, i) => {
      const welsh = e.length === w.length ? w[i] : "";
      const parts = sentences(line);
      const theirs = sentences(welsh);
      return parts.map((part, k) => [find(part), parts.length === theirs.length ? theirs[k] : parts.length === 1 ? welsh : ""]).filter(([r]) => r);
    });
  };
  const known = (cell) => !!find(cell) || split(cell, "").length > 0;
  const out = { filled: [], unchanged: 0, differs: [], problems: [], gone: [], empty: 0, links: [], badLinks: [], matched: 0 };
  const seen = new Set();
  const take = (r, welsh) => {
    if (seen.has(r.source)) return;
    out.matched++;
    const cy = tidy(welsh);
    if (!cy) { out.empty++; return; }
    seen.add(r.source);
    const item = { english: r.source, welsh: cy, now: r.welsh };
    const problem = checkTags(r.source, cy);
    if (problem) out.problems.push({ ...item, problem });
    if (r.state !== "missing" && match(r.welsh) === match(cy)) out.unchanged++;
    else if (r.state !== "missing") out.differs.push(item);
    else out.filled.push(item);
  };

  for (const rowsOfTable of tables) {
    const width = Math.max(0, ...rowsOfTable.map((r) => r.length));
    const column = (i) => rowsOfTable.map((r) => r[i] ?? "");
    const best = (score) => [...Array(width).keys()].map((i) => [i, score(i)]).sort((a, b) => b[1] - a[1])[0] ?? [0, 0];

    // the table of web addresses
    const [from, hits] = best((i) => column(i).filter((c) => addresses.has(c.trim())).length);
    if (hits) {
      for (const row of rowsOfTable) {
        const english = (row[from] ?? "").trim();
        const welsh = (row[from + 1] ?? row[from - 1] ?? "").trim();
        if (!addresses.has(english) || !welsh || welsh === english || welsh === links[english]) continue;
        if (/^(https?:\/\/|\/|mailto:)/i.test(welsh) && !/\s/.test(welsh)) out.links.push({ english, welsh, broken: looksBroken(welsh) });
        else out.badLinks.push({ english, welsh });
      }
      continue;
    }

    const [english, found] = best((i) => column(i).filter(known).length);
    if (!found) continue;
    const heading = rowsOfTable[0].findIndex((c, i) => i !== english && /welsh|cymraeg/i.test(c));
    const welsh = heading >= 0 ? heading : best((i) => (i === english ? -1 : column(i).filter((c) => /\p{L}/u.test(c) && !known(c)).length))[0];
    for (const row of rowsOfTable) {
      if (row.length < 2) continue; // a section heading across the table
      const en = row[english] ?? "";
      const cy = lines(row[welsh] ?? "").join(" ");
      const r = find(en);
      const inside = r ? [] : split(en, row[welsh] ?? "");
      if (r) take(r, cy);
      else if (inside.length) inside.forEach(([row_, welsh_]) => take(row_, welsh_));
      else if (lines(en).length && cy && !/^(english|saesneg)$/i.test(en.trim())) out.gone.push({ english: lines(en).join(" "), welsh: tidy(cy) });
    }
  }
  // no table matched: a document written as paragraphs, each English one followed by its Welsh
  if (!out.matched) {
    for (let i = 0; i + 1 < paragraphs.length; i++) {
      const r = find(paragraphs[i]);
      if (r && !find(paragraphs[i + 1])) take(r, paragraphs[++i]);
    }
  }
  return out;
}

// One step, so one undo takes it all back. `replace` is the set of English sentences whose Welsh the user chose to replace.
export function applyDocument(page, found, opts, { replace = new Set(found.differs.map((d) => d.english)) } = {}) {
  let next = page;
  for (const item of found.filled) next = setWelsh(next, item.english, item.welsh);
  for (const item of found.differs) if (replace.has(item.english)) next = setWelsh(next, item.english, item.welsh);
  for (const l of found.links) next = setLink(next, l.english, l.welsh);
  if (found.gone.length) next = { ...next, translations: { ...translationsOf(next), unplaced: [...new Set([...(translationsOf(next).unplaced ?? []), ...found.gone.map((g) => g.welsh)])] } };
  return syncBaseline(next, opts);
}
