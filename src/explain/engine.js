// The Explain tab's brain: given a block's generated HTML and its explain.json,
// work out which part each element belongs to, and what to say about an attribute.
// Needs DOMParser (the browser has it; tests use linkedom).
import { loadText } from "../lib/assets.js";
import { mapHTML } from "../lib/code-map.js";
import { splitCSS, ruleKey, splitJS } from "../lib/code-chunks.js";

export const GLOSSARY = JSON.parse(await loadText(new URL("./glossary.json", import.meta.url)));

// Plain-English note for an attribute: the block's own note, else the shared glossary.
export function attributeNote(name, explain) {
  const own = explain && explain.attributes && explain.attributes[name];
  if (own) return own;
  if (GLOSSARY[name]) return GLOSSARY[name];
  if (name.startsWith("aria-")) return GLOSSARY["aria-*"];
  if (name.startsWith("data-bs-")) return GLOSSARY["data-bs-*"];
  return null;
}

const matches = (el, selector) => { try { return el.matches(selector); } catch (e) { return false; } };

// -> { map, partOf } where partOf[i] is the index in explain.parts of element i (-1 if none),
//    or null if the HTML could not be lined up with the DOM (then the tab says so rather than guess).
export function analyse(html, explain) {
  const map = mapHTML(html);
  const doc = new DOMParser().parseFromString(`<div id="root">${html}</div>`, "text/html");
  const els = Array.from(doc.getElementById("root").querySelectorAll("*"));
  if (els.length !== map.elements.length) return null;
  const partOf = els.map((el) => explain.parts.findIndex((p) => matches(el, p.selector)));
  return { map, partOf };
}

// ---- CSS and JS ------------------------------------------------------------------
// The notes for a block's style code (explain.css) and behaviour code (explain.js) are lists of parts, like the HTML
// ones, but a part is found by a pattern (`match`) instead of a selector. For CSS the pattern is tested against the
// rule's full selector with the nesting worked out, with its @media or @supports line in front ("@media (max-width:
// 768px) | .nav-cards-grid"). For JS it is tested against a function's name. The first part that matches wins, so put
// specific ones first.
const test = (pattern, text) => { try { return new RegExp(pattern).test(text); } catch (e) { return false; } };

// -> { rules, partOf } where partOf[i] is the index in explain.css of rule i (-1: none; also -1 for a rule that only holds other rules)
export function analyseCSS(css, explain) {
  const rules = splitCSS(css);
  const parts = (explain && explain.css) || [];
  return { rules, partOf: rules.map((r) => (r.hasDeclarations ? parts.findIndex((p) => test(p.match, ruleKey(r))) : -1)) };
}

// -> { functions, partOf }
export function analyseJS(js, explain) {
  const functions = splitJS(js);
  const parts = (explain && explain.js) || [];
  return { functions, partOf: functions.map((f) => parts.findIndex((p) => test(p.match, f.name))) };
}

// Which elements of this block's HTML a style rule applies to (their numbers in the code map), so a rule can say
// "this styles: the title you click". Hover and focus states, and ::before and ::after, are looked at as the plain element.
export function styledElements(rule, html) {
  const doc = new DOMParser().parseFromString(`<div id="root">${html}</div>`, "text/html");
  const root = doc.getElementById("root");
  const els = Array.from(root.querySelectorAll("*"));
  const hits = new Set();
  rule.resolved.split(/,(?![^(]*\))/).forEach((sel) => {
    const plain = sel.replace(/::?(before|after|hover|focus-visible|focus|active|first-line|first-letter)\b/g, "").trim();
    if (!plain) return;
    try { root.querySelectorAll(plain).forEach((el) => hits.add(els.indexOf(el))); } catch (e) { /* a selector this browser cannot read: skip it */ }
  });
  hits.delete(-1);
  return [...hits].sort((a, b) => a - b);
}

// Problems with an explain.json (used by the tests, and handy when authoring one).
export function validateExplain(explain) {
  const errors = [];
  if (!explain || !Array.isArray(explain.parts) || explain.parts.length === 0) return ["explain.json needs a non-empty \"parts\" array"];
  const doc = new DOMParser().parseFromString("<div></div>", "text/html");
  explain.parts.forEach((p, i) => {
    const where = `parts[${i}] (${p.label || p.selector || "?"})`;
    for (const key of ["selector", "label", "what"]) if (typeof p[key] !== "string" || !p[key].trim()) errors.push(`${where}: missing "${key}"`);
    for (const key of ["how", "deep"]) if (key in p && (typeof p[key] !== "string" || !p[key].trim())) errors.push(`${where}: "${key}" must be text`);
    try { doc.querySelector(p.selector); } catch (e) { errors.push(`${where}: "${p.selector}" is not a valid selector`); }
  });
  for (const kind of ["css", "js"]) {
    if (!(kind in explain)) continue;
    if (!Array.isArray(explain[kind])) { errors.push(`"${kind}" must be a list of parts`); continue; }
    explain[kind].forEach((p, i) => {
      const where = `${kind}[${i}] (${p.label || p.match || "?"})`;
      for (const key of ["match", "label", "what"]) if (typeof p[key] !== "string" || !p[key].trim()) errors.push(`${where}: missing "${key}"`);
      for (const key of ["how", "deep"]) if (key in p && (typeof p[key] !== "string" || !p[key].trim())) errors.push(`${where}: "${key}" must be text`);
      try { new RegExp(p.match); } catch (e) { errors.push(`${where}: "${p.match}" is not a valid pattern`); }
    });
  }
  for (const [name, note] of Object.entries(explain.attributes || {})) {
    if (typeof note !== "string" || !note.trim()) errors.push(`attributes.${name}: needs text`);
  }
  return errors;
}
