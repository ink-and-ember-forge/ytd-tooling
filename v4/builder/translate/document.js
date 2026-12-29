// The round trip with the translation team: the Word document they are sent, and reading the one that comes back.
// The returned document may not be laid out as it was sent, so nothing depends on row numbers or column order: a table's
// English column is the one whose cells are sentences of the page.
import { docx, paragraph, table } from "./docx.js";
import { analyse, bySection, keyOf, setLink, setWelsh, translationsOf } from "./translate.js";
import { checkTags } from "./segments.js";
import { syncBaseline } from "./diff.js";
import { looksBroken } from "./links.js";

const noteFor = (r) => (r.kind !== "Words on the page" ? r.kind : ["Button", "Heading", "Link"].includes(r.context) ? r.context : "");

export function translationDocument(page, opts, { everything = false, date = new Date() } = {}) {
  const { rows } = analyse(page, opts);
  const mine = rows.filter((r) => !r.standard && (everything || r.state !== "done"));
  const name = page.meta?.title?.replace(/<[^>]*>/g, "").trim() || "Untitled page";
  const body = [
    paragraph("Welsh translation", { style: "Title" }),
    paragraph(`${name} · ${date.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" })}`),
    paragraph("Fill in the Welsh column only. Keep every numbered tag, such as <1>…</1>, around the Welsh words that match. Please do not change the English column."),
    table([700, 7100, 7100], [
      { header: true, cells: ["No.", "English", "Welsh"].map((t) => paragraph(t, { bold: true })) },
      ...(() => {
        let n = 0;
        return bySection(mine).flatMap((g) => [{ group: g.label }, ...g.rows.map((r) => ({ cells: [paragraph(String(++n)), paragraph(r.source) + (noteFor(r) ? paragraph(noteFor(r), { small: true }) : ""), paragraph(r.state === "missing" ? "" : r.welsh)] }))]);
      })(),
    ]),
  ];
  const links = translationsOf(page).links ?? {};
  const addresses = rows.flatMap((r) => r.links).filter((l) => everything || !links[l.english]);
  if (addresses.length) {
    body.push(
      paragraph("Links that may have a Welsh version", { style: "Heading1" }),
      paragraph("Optional. Add an address only where there is a Welsh version of the document or website."),
      table([3700, 5600, 5600], [
        { header: true, cells: ["Link text", "English address", "Welsh address"].map((t) => paragraph(t, { bold: true })) },
        ...addresses.map((l) => ({ cells: [paragraph(l.text), paragraph(l.english), paragraph(links[l.english] ?? "")] })),
      ]),
    );
  }
  return { bytes: docx(body.join("")), count: mine.length, fileName: `${name.replace(/[^\p{L}\p{N}]+/gu, "-").replace(/^-|-$/g, "")}-for-translation.docx` };
}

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
  // a cell may have a note under its sentence ("Button"), which is not part of it
  const find = (cell) => bySentence.get(match(cell)) ?? (cell.includes("\n") ? bySentence.get(match(cell.slice(0, cell.lastIndexOf("\n")))) : undefined);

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

    const [english, found] = best((i) => column(i).filter((c) => find(c)).length);
    if (!found) continue;
    const heading = rowsOfTable[0].findIndex((c, i) => i !== english && /welsh|cymraeg/i.test(c));
    const welsh = heading >= 0 ? heading : best((i) => (i === english ? -1 : column(i).filter((c) => /\p{L}/u.test(c) && !find(c)).length))[0];
    for (const row of rowsOfTable) {
      if (row.length < 2) continue; // a section heading across the table
      const en = row[english] ?? "";
      const r = find(en);
      if (r) take(r, row[welsh] ?? "");
      else if (en.trim() && (row[welsh] ?? "").trim() && !/^(english|saesneg)$/i.test(en.trim())) out.gone.push({ english: en, welsh: tidy(row[welsh]) });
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
