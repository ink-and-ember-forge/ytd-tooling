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
const LABEL = /^(PARAGRAPH|HEADING|LIST ITEM|BUTTON|LINK|LABEL|CAPTION|TABLE CELL|TABLE HEADING|CHOICE IN A LIST|TEXT|SUMMARY|KEY FACT|DATE|HIDDEN TEXT|PICTURE DESCRIPTION|READ OUT BY SCREEN READERS|ONLY READ OUT BY SCREEN READERS|TOOLTIP|HINT INSIDE A BOX|BUTTON TEXT \(WHEN CLOSED\)|BUTTON TEXT \(WHEN OPEN\)|SEARCH WORDS \(NOT SHOWN ON THE PAGE\))\s*:$/; // capitals only: a page's own "Date:" is not a label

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

// A stretch of a document's text with how it looks: { text, spans }. `cut` takes part of it.
const cut = ({ text, spans }, start, end) => ({ text: text.slice(start, end), spans: spans.map((s) => ({ ...s, start: Math.max(s.start, start) - start, end: Math.min(s.end, end) - start })).filter((s) => s.end > s.start) });
const together = (list) => {
  let text = "";
  const spans = [];
  for (const part of list) {
    if (text) text += " ";
    for (const s of part.spans) spans.push({ ...s, start: s.start + text.length, end: s.end + text.length });
    text += part.text;
  }
  return { text, spans };
};
// Cuts a line into the pieces that `sentences` finds in it.
const inSentences = (line) => {
  let from = 0;
  return sentences(line.text).map((s) => { const at = line.text.indexOf(s, from); from = at + s.length; return cut(line, at, from); });
};

// A cell's lines without our orange labels, which translators often copy into the Welsh column too.
// A box with a label and then the same words in capitals ("DATE:") keeps the words.
const linesOf = (cell, spans = []) => {
  let at = 0;
  const lines = cell.split("\n").map((raw) => {
    const start = at + raw.length - raw.trimStart().length;
    at += raw.length + 1;
    return cut({ text: cell, spans }, start, start + raw.trim().length);
  }).filter((l) => l.text);
  const words = lines.filter((l) => !LABEL.test(l.text));
  return words.length || lines.length < 2 ? words : lines.slice(-1);
};

const KIND = { a: "link", strong: "bold", b: "bold", em: "italic", i: "italic" };

// The numbered tags put back from the formatting, for Welsh that has lost them: the first link tag goes round the first blue
// stretch, the first bold tag round the first bold one, and so on. Returns null unless every tag has a stretch of its own.
export function restoreTags(english, tags, welsh) {
  const bare = welsh.text.replace(TAGS, "");
  if (bare !== welsh.text) return null; // some tags are still there: leave it to be put right by hand
  const inserts = [];
  const numbers = [...english.matchAll(/<(\d+)>/g)].map((m) => Number(m[1]));
  const lone = [...english.matchAll(/<(\d+)\/>/g)];
  const end = /<(\d+)\/>\.?$/.exec(english);
  if (lone.length > (end ? 1 : 0)) return null;
  for (const kind of new Set(numbers.map((n) => KIND[tags?.[n]]))) {
    const mine = numbers.filter((n) => KIND[tags?.[n]] === kind);
    const stretches = welsh.spans.filter((s) => s.kind === kind && welsh.text.slice(s.start, s.end).trim()).sort((x, y) => x.start - y.start);
    if (!kind || stretches.length !== mine.length) return null;
    mine.forEach((n, i) => {
      let { start, end: stop } = stretches[i];
      while (/\s/.test(welsh.text[start])) start++;
      while (/\s/.test(welsh.text[stop - 1])) stop--;
      inserts.push({ at: start, tag: `<${n}>`, open: true, size: stop - start }, { at: stop, tag: `</${n}>`, open: false, size: stop - start });
    });
  }
  // closing before opening; the longer stretch opens first and closes last
  inserts.sort((x, y) => x.at - y.at || x.open - y.open || (x.open ? y.size - x.size : x.size - y.size));
  let out = "";
  let from = 0;
  for (const i of inserts) { out += welsh.text.slice(from, i.at) + i.tag; from = i.at; }
  out += welsh.text.slice(from);
  if (end) out = `${out} ${end[0]}`;
  return checkTags(english, tidy(out)) ? null : tidy(out);
}

const TAGS = /<\/?\s*\d+\s*\/?>/g;

// The same words however Word has typed them: spacing, capitals, curly quotes, any hyphen or dash, and spaces inside tags.
const match = (s) => keyOf(String(s).normalize("NFC").replace(/[\u2018\u2019]/g, "'").replace(/[\u201c\u201d]/g, '"').replace(/[\u2010-\u2015\u2212]/g, "-").replace(/\u2026/g, "...").replace(/[\u200b\u00ad]/g, "").replace(/<\s*(\/?)\s*(\d+)\s*(\/?)\s*>/g, "<$1$2$3>"));
const tidy = (s) => String(s).replace(/<\s*(\/?)\s*(\d+)\s*(\/?)\s*>/g, "<$1$2$3>").replace(/\s+/g, " ").trim();

// Reads what came back against the page. Nothing is changed here: applyDocument does that. With `restore`, Welsh that has lost its
// numbered tags gets them back from the bold, italic and blue text, and is listed in `restored` to be checked.
export function compareDocument(page, { tables, paragraphs, looks = [], paragraphLooks = [] }, opts, { restore = true } = {}) {
  const { rows } = analyse(page, opts);
  const bySentence = new Map();
  for (const r of rows) for (const v of [r.source, ...r.variants]) bySentence.set(match(v), r);
  // for documents whose English has no numbered tags
  const byWords = new Map(rows.map((r) => [match(r.source.replace(TAGS, "")), r]));
  const addresses = new Set(rows.flatMap((r) => r.links.map((l) => l.english)));
  const links = translationsOf(page).links ?? {};
  const find = (text) => bySentence.get(match(text)) ?? (text.search(TAGS) < 0 ? byWords.get(match(text)) : undefined);
  const findCell = (cell) => find(together(linesOf(cell)).text);
  // A cell may also hold a whole paragraph, or a list, as the team has laid out documents before. Then the lines, and the sentences
  // in each line, are paired in order, but only where both languages have the same number of them.
  const split = (en, cy) => {
    const e = linesOf(en.text, en.spans);
    const w = linesOf(cy.text, cy.spans);
    const found = [];
    e.forEach((line, i) => {
      const welsh = e.length === w.length ? w[i] : { text: "", spans: [] };
      const parts = inSentences(line);
      const theirs = inSentences(welsh);
      const same = parts.length === theirs.length;
      for (let from = 0; from < parts.length; ) {
        // a sentence of the page may be two here (a bold sentence and the next are one row), so try the longest run first
        let to = parts.length;
        while (to > from && !find(together(parts.slice(from, to)).text)) to--;
        if (to === from) { from++; continue; }
        const whole = from === 0 && to === parts.length;
        found.push([find(together(parts.slice(from, to)).text), same ? together(theirs.slice(from, to)) : whole ? welsh : { text: "", spans: [] }]);
        from = to;
      }
    });
    return found;
  };
  const known = (cell) => !!findCell(cell) || split({ text: cell, spans: [] }, { text: "", spans: [] }).length > 0;

  const out = { filled: [], unchanged: 0, differs: [], problems: [], restored: [], gone: [], empty: 0, links: [], badLinks: [], matched: 0 };
  const seen = new Set();
  const take = (r, welsh) => {
    if (seen.has(r.source)) return;
    out.matched++;
    let cy = tidy(welsh.text);
    if (!cy) { out.empty++; return; }
    seen.add(r.source);
    let problem = checkTags(r.source, cy);
    const back = problem && restore ? restoreTags(r.source, r.tags, welsh) : null;
    if (back) { cy = back; problem = null; out.restored.push({ english: r.source, welsh: cy }); }
    const item = { english: r.source, welsh: cy, now: r.welsh };
    if (problem) out.problems.push({ ...item, problem });
    if (r.state !== "missing" && match(r.welsh) === match(cy)) out.unchanged++;
    else if (r.state !== "missing") out.differs.push(item);
    else out.filled.push(item);
  };

  tables.forEach((rowsOfTable, t) => {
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
      return;
    }

    const [english, found] = best((i) => column(i).filter(known).length);
    if (!found) return;
    const heading = rowsOfTable[0].findIndex((c, i) => i !== english && /welsh|cymraeg/i.test(c));
    const welsh = heading >= 0 ? heading : best((i) => (i === english ? -1 : column(i).filter((c) => /\p{L}/u.test(c) && !known(c)).length))[0];
    rowsOfTable.forEach((row, n) => {
      if (row.length < 2) return; // a section heading across the table
      const cellAt = (i) => ({ text: row[i] ?? "", spans: looks[t]?.[n]?.[i] ?? [] });
      const en = cellAt(english);
      const cy = together(linesOf(cellAt(welsh).text, cellAt(welsh).spans));
      const r = findCell(en.text);
      const inside = r ? [] : split(en, cellAt(welsh));
      if (r) take(r, cy);
      else if (inside.length) inside.forEach(([theirRow, theirWelsh]) => take(theirRow, theirWelsh));
      else if (linesOf(en.text).length && cy.text && !/^(english|saesneg)$/i.test(en.text.trim())) out.gone.push({ english: together(linesOf(en.text)).text, welsh: tidy(cy.text) });
    });
  });
  // no table matched: a document written as paragraphs, each English one followed by its Welsh
  if (!out.matched) {
    for (let i = 0; i + 1 < paragraphs.length; i++) {
      const r = find(paragraphs[i]);
      if (r && !find(paragraphs[i + 1])) { take(r, { text: paragraphs[i + 1], spans: paragraphLooks[i + 1] ?? [] }); i++; }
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
  // tags put back from formatting are a good guess, so they are marked to be looked at
  const review = { ...translationsOf(next).review };
  for (const item of found.restored) if (translationsOf(next).memory[keyOf(item.english)] === item.welsh) review[keyOf(item.english)] = "The numbered tags were put back from the bold and blue text. Check they are round the right words.";
  next = { ...next, translations: { ...translationsOf(next), review } };
  return syncBaseline(next, opts);
}
