// The Welsh layer. English page in, a table of things to translate and a Welsh copy of the page's HTML out.
// Translations belong to the page (`page.translations`), so they save with it, undo with it, and travel in the project file.
import { BLOCKS } from "../blocks/index.js";
import { renderPage, assetTags } from "../core/serialize.js";
import { translateRoot } from "./segments.js";
import { TERMS } from "./terms.js";

export const emptyTranslations = () => ({ memory: {}, whole: {} });
export const translationsOf = (page) => page.translations ?? emptyTranslations();

const standard = Object.fromEntries(TERMS.filter((t) => t.cy).map((t) => [t.en, t.cy]));
export const isStandard = (english) => english in standard;

// Sets (or, when blank, clears) the Welsh for one English sentence. The same English anywhere on the page shares it.
export function setWelsh(page, english, welsh) {
  const t = translationsOf(page);
  const memory = { ...t.memory };
  const clean = welsh.replace(/\s+/g, " ").trim();
  if (clean) memory[english] = clean;
  else delete memory[english];
  return { ...page, translations: { ...t, memory } };
}

// "Keep this paragraph as one piece": for when the automatic split into sentences is wrong. Keyed by the paragraph's English.
export function setWhole(page, paragraph, on) {
  const t = translationsOf(page);
  const whole = { ...t.whole };
  if (on) whole[paragraph] = true;
  else delete whole[paragraph];
  return { ...page, translations: { ...t, whole } };
}

const lookupFor = (page) => {
  const { memory } = translationsOf(page);
  return (english) => memory[english]?.trim() || standard[english];
};

function welshRoot(page, parse, registry) {
  const holder = parse(renderPage(page, registry)); // no preview markers: this is the real page
  const root = holder.querySelector("#page-container");
  const rows = translateRoot(root, lookupFor(page), { whole: translationsOf(page).whole });
  return { root, rows };
}

// One row per different English sentence, in page order, with how many times it appears.
function unique(rows) {
  const seen = new Map();
  for (const r of rows) {
    const known = seen.get(r.source);
    if (known) { known.count++; if (r.state === "problem") known.state = "problem"; continue; }
    seen.set(r.source, { ...r, count: 1, standard: isStandard(r.source) });
  }
  return [...seen.values()];
}

export function analyse(page, { parse, registry = BLOCKS }) {
  const { rows } = welshRoot(page, parse, registry);
  const list = unique(rows);
  return {
    rows: list,
    total: list.length,
    done: list.filter((r) => r.state === "done").length,
    missing: list.filter((r) => r.state === "missing").length,
    problems: list.filter((r) => r.state === "problem").length,
  };
}

// The Welsh page's HTML, ready to paste into the platform: the same tags as the English page, then the Welsh page.
export function welshForPlatform(page, releases, { parse, registry = BLOCKS }) {
  const { root } = welshRoot(page, parse, registry);
  const t = assetTags(page.baseVersion, releases);
  return [t.head, t.scriptsBefore, root.outerHTML, t.scriptsAfter].join("\n");
}

export function welshPageHtml(page, { parse, registry = BLOCKS }) {
  return welshRoot(page, parse, registry).root.outerHTML;
}

// Fills the table from lines pasted out of the translation document: one line per row, in order. All or nothing.
export function fillFromLines(page, rows, text) {
  const lines = text.split(/\r?\n/).map((l) => l.trim()).filter((l) => l !== "");
  if (lines.length !== rows.length) return { ok: false, message: `You pasted ${lines.length} line${lines.length === 1 ? "" : "s"}, but the page has ${rows.length} sentence${rows.length === 1 ? "" : "s"} to translate. Nothing was changed. Check that each sentence is on its own line, with no blank lines inside one.` };
  let next = page;
  rows.forEach((r, i) => { next = setWelsh(next, r.source, lines[i]); });
  return { ok: true, page: next };
}
