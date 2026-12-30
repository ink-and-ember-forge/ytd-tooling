// Reads a stylesheet for "Explain this code": each rule with its settings and where they sit in the text, so one can be
// switched off by blanking it out. Handles nesting (`&`), @media and @supports. Pure (no DOM).

// Top-level commas only (not the ones inside brackets).
export function splitList(selector) {
  const out = [];
  let depth = 0, current = "";
  for (const c of selector) {
    if (c === "(" || c === "[") depth++;
    if (c === ")" || c === "]") depth--;
    if (c === "," && !depth) { out.push(current.trim()); current = ""; } else current += c;
  }
  if (current.trim()) out.push(current.trim());
  return out;
}
const nest = (child, parent) => splitList(child).flatMap((c) => splitList(parent).map((p) => (c.includes("&") ? c.replace(/&/g, p) : `${p} ${c}`))).join(", ");

// -> [{ id, selector, media: ["(max-width: 768px)"], declarations: [{ prop, value, important, start, end }] }]
export function parseCss(text) {
  // comments are blanked, not removed, so positions stay true
  const clean = text.replace(/\/\*[\s\S]*?\*\//g, (c) => c.replace(/[^\n]/g, " "));
  const rules = [];
  let i = 0;
  const skipBlock = () => { let depth = 1; while (i < clean.length && depth) { if (clean[i] === "{") depth++; if (clean[i] === "}") depth--; i++; } };
  const body = (selector, media) => {
    let rule = null;
    let from = i, quote = "", depth = 0;
    const declaration = (end) => {
      const raw = clean.slice(from, end);
      const m = /^(\s*)(-{0,2}[a-zA-Z][\w-]*)\s*:([\s\S]*)$/.exec(raw);
      if (!m || !selector) return;
      const important = /!\s*important\s*$/.test(m[3]);
      const value = m[3].replace(/!\s*important\s*$/, "").replace(/\s+/g, " ").trim();
      if (!rule) { rule = { id: rules.length, selector, media, declarations: [] }; rules.push(rule); }
      rule.declarations.push({ prop: m[2], value, important, start: from + m[1].length, end: clean[end] === ";" ? end + 1 : end });
    };
    while (i < clean.length) {
      const c = clean[i];
      if (quote) { if (c === "\\") i++; else if (c === quote) quote = ""; i++; continue; }
      if (c === '"' || c === "'") quote = c;
      else if (c === "(") depth++;
      else if (c === ")") depth--;
      else if (c === ";" && !depth) { declaration(i); from = i + 1; }
      else if (c === "}") { declaration(i); i++; return; }
      else if (c === "{") {
        const head = clean.slice(from, i).replace(/\s+/g, " ").trim();
        i++;
        if (/^@(media|supports)\b/.test(head)) body(selector, [...media, head.startsWith("@media") ? head.slice(6).trim() : `supports:${head.slice(9).trim()}`]);
        else if (head.startsWith("@")) skipBlock();
        else body(selector ? nest(head, selector) : head, media);
        rule = null; // settings written after an inner block come after it
        from = i;
        continue;
      }
      i++;
    }
    declaration(clean.length);
  };
  body("", []);
  return rules;
}

const STATES = /:(hover|focus-visible|focus-within|focus|active)(?![\w-])/g;
const tidy = (s) => s.replace(/(^|[\s>+~])(?=$|[\s>+~])/g, "$1*").trim() || "*";

// How strongly a selector counts, as one number: names (#), then classes and the like, then tags.
export function specificity(selector) {
  let s = selector.replace(/:where\((?:[^()]|\([^()]*\))*\)/g, "").replace(/:(not|is|has)\(/g, " (");
  const count = (re) => { const n = (s.match(re) ?? []).length; s = s.replace(re, " "); return n; };
  const classes1 = count(/\[[^\]]*\]/g);
  const pseudo = count(/::[\w-]+/g);
  const ids = count(/#[\w-]+/g);
  const classes = count(/\.[\w-]+|:[\w-]+(\([^()]*\))?/g);
  const tags = count(/(^|[\s>+~(])[a-zA-Z][\w-]*/g);
  return ids * 10000 + (classes + classes1) * 100 + tags + pseudo;
}

// One entry for each selector of a rule: what to look for on the page, and which state or part it styles.
export function selectorParts(selector) {
  return splitList(selector).map((full) => {
    const part = /::?(before|after|placeholder|marker|first-line|first-letter|-[\w-]+)(?![\w-])(\([^)]*\))?$/.exec(full)?.[1] ?? null;
    const base = part ? full.replace(/::?[\w-]+(\([^)]*\))?$/, "") : full;
    const state = /:(hover|focus-visible|focus-within|focus|active)(?![\w-])/.exec(base)?.[1] ?? null;
    // the box the pointer must be over, when the rule styles something inside it
    const at = state ? base.indexOf(`:${state}`) + state.length + 1 : -1;
    const after = state ? /^[^\s>+~]*/.exec(base.slice(at))[0].length : 0;
    return {
      full, part, state,
      plain: tidy(base.replace(STATES, "")),
      anchor: state && /[\s>+~]/.test(base.slice(at + after).trim() ? base.slice(at + after) : "") ? tidy(base.slice(0, at + after).replace(STATES, "")) : null,
      weight: specificity(full),
    };
  });
}

// The stylesheet with the switched-off settings blanked, plus copies of the rules for a state being held on:
// `[data-ex-state]` stands in for :hover (or :focus) and counts the same.
export function writeCss(text, rules, off = new Set(), held = null) {
  let out = text;
  for (const rule of rules) rule.declarations.forEach((d, i) => {
    if (off.has(`${rule.id}:${i}`)) out = out.slice(0, d.start) + " ".repeat(d.end - d.start) + out.slice(d.end);
  });
  if (!held) return out;
  const states = held === "focus" ? /:(focus-visible|focus-within|focus)(?![\w-])/g : /:hover(?![\w-])/g;
  const copies = rules.flatMap((rule) => {
    const selectors = splitList(rule.selector).filter((s) => s.match(states)).map((s) => s.replace(states, "[data-ex-state]"));
    const settings = rule.declarations.filter((d, i) => !off.has(`${rule.id}:${i}`)).map((d) => `${d.prop}:${d.value}${d.important ? "!important" : ""}`);
    if (!selectors.length || !settings.length) return [];
    let css = `${selectors.join(",")}{${settings.join(";")}}`;
    for (const m of [...rule.media].reverse()) css = `${m.startsWith("supports:") ? `@supports ${m.slice(9)}` : `@media ${m}`}{${css}}`;
    return [css];
  });
  return `${out}\n${copies.join("\n")}`;
}

// Which of the matching settings actually win. `matched`: [{ key, prop, important, weight, order }] -> Set of beaten keys.
export function beaten(matched) {
  const best = new Map();
  const stronger = (a, b) => (a.important !== b.important ? a.important : a.weight !== b.weight ? a.weight > b.weight : a.order > b.order);
  for (const m of matched) if (!best.has(m.prop) || stronger(m, best.get(m.prop))) best.set(m.prop, m);
  return new Set(matched.filter((m) => best.get(m.prop) !== m).map((m) => m.key));
}
