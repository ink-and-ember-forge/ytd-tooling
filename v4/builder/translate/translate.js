// The Welsh layer. English page in, a table of things to translate and a Welsh copy of the page's HTML out.
// Translations belong to the page (`page.translations`), so they save with it, undo with it, and travel in the project file.
import { BLOCKS } from "../blocks/index.js";
import { renderPage, assetTags } from "../core/serialize.js";
import { scan, translateRoot } from "./segments.js";
import { applyLinks, linksBySentence } from "./links.js";
import { TERMS } from "./terms.js";
import { renderFooter, footerFor } from "../core/footer.js";

export const emptyTranslations = () => ({ memory: {}, whole: {} });
export const translationsOf = (page) => page.translations ?? emptyTranslations();

// The same words in different capitals are one phrase: "Back to Top" and "Back to top" share one row and one Welsh.
export const keyOf = (english) => english.replace(/\s+/g, " ").trim().toLowerCase();

const standard = Object.fromEntries(TERMS.filter((t) => t.cy).map((t) => [keyOf(t.en), t.cy]));
export const isStandard = (english) => keyOf(english) in standard;
export const standardWelsh = (english) => standard[keyOf(english)];

// Sets (or, when blank, clears) the Welsh for one English sentence. The same English anywhere on the page shares it.
export function setWelsh(page, english, welsh) {
  const t = translationsOf(page);
  const memory = { ...t.memory };
  const clean = welsh.replace(/\s+/g, " ").trim();
  delete memory[english]; // an older save may have kept it under the exact English
  if (clean) memory[keyOf(english)] = clean;
  else delete memory[keyOf(english)];
  const review = { ...t.review };
  delete review[keyOf(english)]; // Welsh that has been written again no longer needs looking at
  return { ...page, translations: { ...t, memory, review } };
}

// The Welsh web address for an English one. Blank means "use the English address".
export function setLink(page, english, welsh) {
  const t = translationsOf(page);
  const links = { ...t.links };
  const clean = welsh.trim();
  if (clean && clean !== english) links[english] = clean;
  else delete links[english];
  return { ...page, translations: { ...t, links } };
}

// "This Welsh is right": a sentence an import was not sure about has been looked at.
export function confirmReview(page, english) {
  const t = translationsOf(page);
  const review = { ...t.review };
  delete review[keyOf(english)];
  return { ...page, translations: { ...t, review } };
}

// Welsh that came back with no English to go with it, taken off the list.
export function dismissUnplaced(page, welsh) {
  const t = translationsOf(page);
  return { ...page, translations: { ...t, unplaced: (t.unplaced ?? []).filter((w) => w !== welsh) } };
}

// "Keep this paragraph as one piece": for when the automatic split into sentences is wrong. Keyed by the paragraph's English.
export function setWhole(page, paragraph, on) {
  const t = translationsOf(page);
  const whole = { ...t.whole };
  if (on) whole[paragraph] = true;
  else delete whole[paragraph];
  return { ...page, translations: { ...t, whole } };
}

export const lookupFor = (page) => {
  const { memory } = translationsOf(page);
  return (english) => memory[keyOf(english)]?.trim() || memory[english]?.trim() || standard[keyOf(english)];
};

function welshRoot(page, parse, registry) {
  const holder = parse(renderPage(page, registry)); // no preview markers: this is the real page
  const root = holder.querySelector("#page-container");
  const links = linksBySentence(root, scan(root, { whole: translationsOf(page).whole }), keyOf); // before the words change
  const rows = translateRoot(root, lookupFor(page), { whole: translationsOf(page).whole });
  applyLinks(root, translationsOf(page).links);
  const slot = root.querySelector("[data-ytd-footer]");
  if (slot) slot.innerHTML = renderFooter(footerFor(page.theme), "cy");
  return { root, rows, links };
}

// One row per different English phrase (ignoring capitals). It is listed in the first titled section it appears in (so a section's heading
// sits in its own section, not up in the contents list), or, if it is in no section, the first place it appears. The row says how many
// times the phrase appears and where else, so nothing is translated twice.
function unique(rows) {
  const home = new Map(); // key -> the occurrence the row is listed at
  const stats = new Map();
  for (const r of rows) {
    const key = keyOf(r.source);
    const best = home.get(key);
    if (!best || (!best.section.id.startsWith("s") && r.section.id.startsWith("s"))) home.set(key, r);
    const st = stats.get(key) ?? { count: 0, sections: [], variants: [], problem: false };
    stats.set(key, st);
    st.count++;
    st.problem ||= r.state === "problem";
    if (!st.sections.some((x) => x.id === r.section.id)) st.sections.push(r.section);
    if (!st.variants.includes(r.source)) st.variants.push(r.source);
  }
  const out = [];
  for (const r of rows) {
    const key = keyOf(r.source);
    if (home.get(key) !== r) continue;
    const st = stats.get(key);
    out.push({ ...r, state: st.problem ? "problem" : r.state, count: st.count, alsoIn: st.sections.filter((x) => x.id !== r.section.id), variants: st.variants.filter((v) => v !== r.source), standard: isStandard(r.source) });
  }
  return out;
}

// The rows grouped by the part of the page they first appear in, in page order.
export function bySection(rows) {
  const groups = [];
  for (const r of rows) {
    let g = groups.find((x) => x.id === r.section.id);
    if (!g) groups.push((g = { id: r.section.id, label: r.section.label, rows: [] }));
    g.rows.push(r);
  }
  return groups;
}

export function analyse(page, { parse, registry = BLOCKS }) {
  const { rows, links } = welshRoot(page, parse, registry);
  const review = translationsOf(page).review ?? {};
  const list = unique(rows).map((r) => ({ ...r, links: links.get(keyOf(r.source)) ?? [], review: r.state === "done" ? review[keyOf(r.source)] : undefined }));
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
