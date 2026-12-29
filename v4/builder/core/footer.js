// The shared footer: the journey links and the link bar at the bottom of every v4 page. Its words and addresses live in
// v4/footer/<theme>.json, edited in the builder's footer form. A live page fetches that file as it loads (src/js/67-footer.js), so a
// change reaches every page with no release. "Get code" also writes the current footer into the page, in case the fetch fails.
//
// src/js/67-footer.js writes the same markup from the same data. A test holds the two together, so change them together.
import { esc, newTabAttrs, NEW_TAB_ICON } from "../blocks/util.js";

export const MAX_GROUPS = 4;
const NEW_TAB_WORDS = { en: "(opens in a new tab)", cy: "(yn agor mewn tab newydd)" };

export const blankLink = () => ({ label: "", labelCy: "", url: "#placeholder", urlCy: "", newTab: false });
export const blankGroup = () => ({ heading: "", headingCy: "", links: [blankLink()] });

const text = (v) => (typeof v === "string" ? v : "");
const list = (v) => (Array.isArray(v) ? v : []);
const link = (l) => ({ label: text(l?.label), labelCy: text(l?.labelCy), url: text(l?.url), urlCy: text(l?.urlCy), newTab: l?.newTab === true });

// Whatever was in the file, in the shape the rest of the code expects.
export const normaliseFooter = (d) => ({
  title: text(d?.title),
  titleCy: text(d?.titleCy),
  groups: list(d?.groups).map((g) => ({ heading: text(g?.heading), headingCy: text(g?.headingCy), links: list(g?.links).map(link) })),
  barLabel: text(d?.barLabel),
  barLabelCy: text(d?.barLabelCy),
  bar: list(d?.bar).map(link),
});

// Only addresses that go somewhere: a web page, an email, a phone number, or a place on the site.
export const safeUrl = (url) => (/^\s*(javascript|data|vbscript):/i.test(url) || !url.trim() ? "#placeholder" : url);

// Welsh where there is some, English otherwise.
const pick = (lang, en, cy) => (lang === "cy" && cy.trim() ? cy : en);
const highlight = (s) => esc(s).replace(/\*([^*]+)\*/g, "<strong>$1</strong>");

function anchor(l, lang) {
  const url = safeUrl(pick(lang, l.url, l.urlCy));
  const tail = l.newTab ? `<span class="visually-hidden"> ${NEW_TAB_WORDS[lang]}</span>${NEW_TAB_ICON}` : "";
  return `<a href="${esc(url)}"${l.newTab ? newTabAttrs(url) : ""}>${esc(pick(lang, l.label, l.labelCy))}${tail}</a>`;
}
const items = (links, lang) => links.filter((l) => l.label.trim()).map((l) => `<li>${anchor(l, lang)}</li>`).join("");

export function renderFooter(data, lang = "en") {
  if (!data) return "";
  const d = normaliseFooter(data);
  const title = pick(lang, d.title, d.titleCy);
  const groups = d.groups.slice(0, MAX_GROUPS).map((g) => `<div class="site-footer__group"><h3>${highlight(pick(lang, g.heading, g.headingCy))}</h3><ul>${items(g.links, lang)}</ul></div>`).join("");
  const journey = title || groups ? `<div class="site-footer__journey"><div class="site-footer__inner">${title ? `<h2>${highlight(title)}</h2>` : ""}<div class="site-footer__grid">${groups}</div></div></div>` : "";
  const bar = items(d.bar, lang);
  return `${journey}${bar ? `<nav class="site-footer__bar" aria-label="${esc(pick(lang, d.barLabel, d.barLabelCy) || "More about this site")}"><ul>${bar}</ul></nav>` : ""}`;
}

export const footerSlot = (data, lang = "en") => `<div class="site-footer" data-ytd-footer="">${renderFooter(data, lang)}</div>`;

// The footers the builder has loaded, by theme, so that the code it writes carries the current one.
let loaded = {};
export const setFooters = (byTheme) => { loaded = byTheme; };
export const footerFor = (theme) => loaded[theme] ?? null;

// What one link still needs. An empty list means it is ready.
export function linkProblems(l) {
  if (!l.label.trim()) return [{ lang: "en", short: "No words, so it is left out", long: "is left out. Add its words, or remove it." }];
  const out = [];
  if (/^(#|#placeholder)?$/.test(l.url.trim()) || safeUrl(l.url) !== l.url) out.push({ lang: "en", short: "Needs a web address", long: "has no real web address. Add one." });
  if (!l.labelCy.trim()) out.push({ lang: "cy", short: "No Welsh yet", long: "has no Welsh words, so Welsh pages show the English. Add them." });
  return out;
}

// What the footer still needs, in the editor's words.
export function checkFooter(data) {
  const d = normaliseFooter(data);
  const out = [];
  const check = (l, where) => linkProblems(l).forEach((p) => out.push(`${where}: the link "${l.label || "(no words)"}" ${p.long}`));
  if (d.title.trim() && !d.titleCy.trim()) out.push("The heading has no Welsh. Add it.");
  if (d.groups.length > MAX_GROUPS) out.push(`Only the first ${MAX_GROUPS} groups show. Remove the others.`);
  d.groups.forEach((g, i) => {
    const where = `Group ${i + 1}`;
    if (!g.heading.trim()) out.push(`${where} has no heading. Add one.`);
    else if (!g.headingCy.trim()) out.push(`${where}: the heading has no Welsh. Add it.`);
    g.links.forEach((l) => check(l, where));
  });
  d.bar.forEach((l) => check(l, "Bottom links"));
  return out;
}
