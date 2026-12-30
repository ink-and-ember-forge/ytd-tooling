// Finds every piece of text on a page that a reader or a screen reader meets, and writes a translated copy of the page.
// DOM-agnostic and pure: it works on a parsed #page-container that the caller passes in, so it runs in the browser and in Node tests.
//
// What counts as text:
//   - the words in the page, split into sentences. Links, bold and so on inside a sentence stay in it as numbered tags
//     (`Read the <1>policy</1> first.`), so the Welsh can put them where Welsh word order needs them;
//   - text only a screen reader gets (the visually-hidden words);
//   - words in attributes: picture descriptions, screen reader labels, tooltips, hints, button labels that change, and the search words
//     that find a card.

const INLINE = new Set(["a", "abbr", "b", "bdi", "bdo", "cite", "code", "del", "dfn", "em", "i", "img", "ins", "kbd", "mark", "q", "s", "small", "span", "strong", "sub", "sup", "time", "u", "var", "br", "wbr"]);
const SKIP = new Set(["script", "style", "noscript", "template", "svg"]);
const HIDDEN_CLASSES = ["visually-hidden", "sr-only"];
// Text that is its own phrase even though it sits inside a sentence: screen reader text, and the date in "last updated on <date>".
const OWN_PHRASE = { "visually-hidden": ["Only read out by screen readers", "Hidden text"], "sr-only": ["Only read out by screen readers", "Hidden text"], timestamp__date: ["Date", "Date"] };

export const ATTRIBUTES = [
  ["alt", "Picture description"],
  ["aria-label", "Read out by screen readers"],
  ["aria-description", "Read out by screen readers"],
  ["title", "Tooltip"],
  ["placeholder", "Hint inside a box"],
  ["data-label-show", "Button text (when closed)"],
  ["data-label-hide", "Button text (when open)"],
  ["data-filter", "Search words (not shown on the page)"],
];

const CONTEXT = { h1: "Heading", h2: "Heading", h3: "Heading", h4: "Heading", h5: "Heading", h6: "Heading", p: "Paragraph", li: "List item", button: "Button", a: "Link", label: "Label", figcaption: "Caption", td: "Table cell", th: "Table heading", option: "Choice in a list", strong: "Text", summary: "Summary" };

const TAG = /<(\/?)(\d+)(\/?)>/g;
const tag = (el) => el.tagName.toLowerCase();
const collapse = (s) => s.replace(/\s+/g, " ");
export const hasWords = (s) => /\p{L}/u.test(s.replace(TAG, ""));
// The value in a Programme key fact ("Foundation Stage") belongs to the editor; the label beside it ("Framework Level") is the template's.
const phraseKind = (el) => {
  for (const c of Object.keys(OWN_PHRASE)) if (el.classList.contains(c)) return OWN_PHRASE[c];
  if (tag(el) === "strong" && el.closest?.(".hero__facts, .hero__facts-mobile") && !el.closest(".info-callout")) return ["Key fact", "Key fact"];
  return null;
};
const isHidden = (el) => !!phraseKind(el);
// A decorative icon (an empty <i>): not for translators.
const isIcon = (el) => tag(el) === "i" && el.childNodes.length === 0;
// A reference marker is one thing to a translator, like a picture: <1/>.
const isMarker = (el) => tag(el) === "sup" && el.classList.contains("ref");
const atomic = (el) => isMarker(el) || isHidden(el) || ["img", "br", "wbr"].includes(tag(el)) || (INLINE.has(tag(el)) && el.childNodes.length === 0);
// An inline element only stays inside a sentence if everything inside it is text or inline too. A card is a link that holds a heading,
// so it is not inline: it is walked like any other block.
const inlineTree = (el) => INLINE.has(tag(el)) && (atomic(el) || [...el.childNodes].every((c) => c.nodeType === 3 || c.nodeType === 8 || (c.nodeType === 1 && inlineTree(c))));

// ---- sentences ---------------------------------------------------------------------------------------------------------

const ABBREVIATIONS = /(?:^|[\s(>])(?:e\.g|i\.e|etc|vs|Dr|Mr|Mrs|Ms|No|Nos|approx|Prof|St|Ltd|Co|Tel)$/i;

// Splits at the end of each sentence, but never inside a pair of tags, and not after an abbreviation or an initial.
export function sentences(source) {
  const out = [];
  let depth = 0;
  let start = 0;
  const re = /<(\/?)(\d+)(\/?)>|([.!?]+)((?:["')\u201d\u2019]|<\d+\/>)*)(?=\s)/g;
  let m;
  while ((m = re.exec(source))) {
    if (m[2]) {
      if (m[3]) continue; // a self-closing tag
      depth += m[1] ? -1 : 1;
      continue;
    }
    if (depth !== 0) continue;
    const end = m.index + m[0].length;
    const next = source.slice(end).trimStart();
    if (!/^(?:[A-ZÀ-ÞŴŶ"\u201c'\u2018(]|<\d+>)/.test(next)) continue; // the next sentence starts with a capital, a quote, or a tag
    const before = source.slice(start, m.index);
    if (m[4] === "." && (ABBREVIATIONS.test(before) || /(?:^|\s)[A-Z]$/.test(before))) continue;
    out.push(source.slice(start, end).trim());
    start = end;
  }
  const rest = source.slice(start).trim();
  if (rest) out.push(rest);
  return out;
}

// Does a Welsh sentence keep exactly the tags of its English sentence, opening and closing in order? Returns a problem, or null.
export function checkTags(english, welsh) {
  const list = (s) => [...s.matchAll(TAG)].map((m) => m[0]);
  const e = list(english).sort();
  const w = list(welsh).sort();
  if (e.join() !== w.join()) {
    const missing = e.filter((t) => !w.includes(t));
    const extra = w.filter((t) => !e.includes(t));
    if (missing.length) return `The Welsh is missing ${[...new Set(missing)].join(" ")}. Keep every numbered tag from the English.`;
    if (extra.length) return `The Welsh has ${[...new Set(extra)].join(" ")}, which the English does not have.`;
    return "The tags in the Welsh do not match the English. Use each tag the same number of times.";
  }
  const stack = [];
  for (const m of welsh.matchAll(TAG)) {
    if (m[3]) continue;
    if (!m[1]) stack.push(m[2]);
    else if (stack.pop() !== m[2]) return "The numbered tags must close in the order they opened, like <1>…<2>…</2></1>.";
  }
  return stack.length ? "A numbered tag is never closed." : null;
}

// ---- scanning ----------------------------------------------------------------------------------------------------------

// Walks the page once and lists what needs translating, in page order. Units are of three kinds:
//   attr   a word or phrase held in an attribute                { el, name }
//   hidden text only screen readers get                         { el }
//   run    the words of one paragraph, heading, list item...   { nodes, tokens, source, lead, trail, parts }
// Is the tag that opens the string the same one that closes it at the very end (not an earlier pair of the same number)?
const spans = (text, n) => {
  let depth = 0;
  for (const m of text.matchAll(TAG)) {
    if (m[3]) continue;
    depth += m[1] ? -1 : 1;
    if (depth === 0 && m.index + m[0].length < text.length) return false;
  }
  return true;
};

export function scan(root, { whole = {} } = {}) {
  const units = [];
  // Which part of the page a unit is in: a titled <section>, the top (before the first section), the bottom (date and back to top), or
  // loose between sections.
  let current = null; // { id, label }
  let seen = 0; // sections met so far
  const place = () => current ?? (seen ? { id: "loose", label: "Outside the sections" } : { id: "top", label: "Top of the page" });
  const placeOf = (el) => {
    if (tag(el) === "section" && el.firstElementChild && tag(el.firstElementChild) === "h2") {
      seen++;
      return { id: `s${seen}`, label: collapse(el.firstElementChild.textContent).trim() || "Untitled section" };
    }
    if (el.classList.contains("timestamp") || el.classList.contains("back-to-top")) return { id: "bottom", label: "Bottom of the page" };
    return null;
  };

  const attrUnits = (el) => {
    for (const [name, kind] of ATTRIBUTES) {
      // a resource card's search words are not listed: the builder's pages have no box that searches them
      const value = name === "data-filter" && el.classList.contains("card") ? null : el.getAttribute?.(name);
      if (value && hasWords(value)) units.push({ type: "attr", section: place(), el, name, kind, context: tag(el), source: collapse(value).trim() });
    }
  };

  // The attributes and screen reader text inside an inline element that sits in a sentence.
  const within = (el) => {
    attrUnits(el);
    if (isHidden(el)) return hiddenUnit(el);
    el.childNodes.forEach((c) => c.nodeType === 1 && within(c));
  };
  const hiddenUnit = (el) => {
    const raw = collapse(el.textContent);
    if (!hasWords(raw)) return;
    // A leading ": " joins the phrase to the words before it (a button and its row's heading). It is not part of the phrase, so the
    // same words elsewhere share one Welsh.
    const join = /^\s*:\s+/.exec(raw)?.[0] ?? "";
    units.push({ type: "hidden", section: place(), el, kind: phraseKind(el)[0], context: phraseKind(el)[1], source: raw.slice(join.length).trim(), join, lead: !join && /^\s/.test(raw), trail: /\s$/.test(raw) });
  };

  const visit = (el) => {
    const saved = current;
    const here = placeOf(el);
    if (here) current = here;
    attrUnits(el);
    if (isHidden(el)) { hiddenUnit(el); current = saved; return; }
    let run = null;
    const flush = () => {
      if (run) finishRun(run, el);
      run = null;
    };
    for (const child of el.childNodes) {
      if (child.nodeType === 3) {
        if (!run) { run = { type: "run", nodes: [], section: place() }; units.push(run); }
        run.nodes.push(child);
      } else if (child.nodeType === 1) {
        if (SKIP.has(tag(child)) || child.hasAttribute("data-ytd-footer")) continue; // the shared footer has its own Welsh
        // Each button in a group is a phrase of its own, not one sentence with its neighbours.
        // So are the parts of a cohort, so that "Date:" and "Location:" each have one Welsh, whatever the date and place are.
        const cohort = !!el.closest?.(".cohorts");
        const apart = cohort || (tag(child) === "a" && child.classList.contains("btn") && el.classList.contains("btn-group"));
        if (apart) flush();
        // (Each cohort part is walked on its own, which keeps the space after "Date:" in the Welsh.)
        if (inlineTree(child) && !(cohort && tag(child) !== "br")) {
          if (!run) { run = { type: "run", nodes: [], section: place() }; units.push(run); }
          run.nodes.push(child);
          within(child);
          if (apart) flush();
        } else {
          flush();
          visit(child);
        }
      }
    }
    flush();
    current = saved;
  };

  const finishRun = (run, parent) => {
    const tokens = [null]; // tag numbers start at 1
    run.icons = new Map(); // tag number -> the icon that ends that tag, kept out of the text
    const ser = (n) => {
      if (n.nodeType === 3) return collapse(n.nodeValue);
      if (n.nodeType !== 1) return "";
      const number = tokens.push(n) - 1;
      if (atomic(n)) return `<${number}/>`;
      const kids = [...n.childNodes];
      // icons, and screen reader text, that end the element stay out of the text, and go back at the end of the element
      const ends = [];
      for (let last = kids[kids.length - 1]; last && ((last.nodeType === 1 && atomic(last) && (isIcon(last) || isHidden(last))) || (last.nodeType === 3 && !last.nodeValue.trim())); last = kids[kids.length - 1]) {
        if (last.nodeType === 1) ends.unshift(last);
        kids.pop();
      }
      if (ends.length) {
        run.icons.set(number, ends);
        return `<${number}>${kids.map(ser).join("").replace(/\s+$/, "")}</${number}>`;
      }
      return `<${number}>${kids.map(ser).join("")}</${number}>`;
    };
    const raw = run.nodes.map(ser).join("");
    run.tokens = tokens;
    run.lead = /^\s/.test(raw);
    run.trail = /\s$/.test(raw);
    // Icons at the ends, and one tag that wraps the whole phrase, are not the translator's business: keep them outside the text they see.
    let inner = raw.trim();
    let prefix = "";
    let suffix = "";
    const loose = (n) => atomic(tokens[n]); // an icon, a picture or an own-phrase element at the end of a phrase stays outside the text
    for (let again = true; again; ) {
      again = false;
      const lead = inner.match(/^<(\d+)\/>\s*/);
      if (lead && loose(Number(lead[1]))) { prefix += lead[0]; inner = inner.slice(lead[0].length); again = true; }
      const trail = inner.match(/\s*<(\d+)\/>$/);
      if (trail && loose(Number(trail[1]))) { suffix = trail[0] + suffix; inner = inner.slice(0, -trail[0].length); again = true; }
      const wrap = inner.match(/^<(\d+)>([\s\S]*)<\/\1>$/);
      if (wrap && spans(inner, wrap[1])) { prefix += `<${wrap[1]}>`; suffix = `</${wrap[1]}>` + suffix; inner = wrap[2].trim(); again = true; }
    }
    // number what is left from 1, in order, so the translator sees <1>, <2>
    const toOld = [null];
    const toNew = new Map();
    inner = inner.replace(TAG, (all, close, n, self) => {
      if (!toNew.has(n)) { toNew.set(n, toOld.push(Number(n)) - 1); }
      return `<${close}${toNew.get(n)}${self}>`;
    });
    run.toOld = toOld;
    run.prefix = prefix;
    run.suffix = suffix;
    run.source = inner;
    const wrapper = prefix.match(/<(\d+)>/);
    run.context = CONTEXT[tag(wrapper ? tokens[Number(wrapper[1])] : parent)] ?? "Text";
    run.kind = "Words on the page";
    run.parts = hasWords(run.source) ? (whole[run.source] ? [run.source] : sentences(run.source)) : [];
  };

  visit(root);
  // a run that was only ever tags and spaces has nothing to translate
  return units.filter((u) => u.type !== "run" || u.parts.length > 0);
}

// Every sentence or phrase of the page, in page order, one per occurrence (the same words in two places are two rows here).
// `node` is where it sits in the page, for finding what it belongs to. A run that is not split gives the whole paragraph as one row.
export function listRows(root, { whole = {} } = {}) {
  return scan(root, { whole }).flatMap((u) =>
    u.type === "run"
      ? u.parts.map((source) => ({ source, node: u.nodes[0], section: u.section, unit: u }))
      : [{ source: u.source, node: u.el, section: u.section, unit: u }],
  );
}

// ---- writing the Welsh copy -------------------------------------------------------------------------------------------

// Rebuilds a run's nodes from a string that has numbered tags in it.
function build(doc, tokens, text, icons = new Map()) {
  const holder = doc.createElement("div");
  const stack = [holder];
  let last = 0;
  for (const m of text.matchAll(TAG)) {
    if (m.index > last) stack[stack.length - 1].append(doc.createTextNode(text.slice(last, m.index)));
    last = m.index + m[0].length;
    const el = tokens[Number(m[2])];
    if (m[3]) stack[stack.length - 1].append(el.cloneNode(true));
    else if (m[1]) {
      for (const end of icons.get(Number(m[2])) ?? []) {
        if (isIcon(end)) stack[stack.length - 1].append(doc.createTextNode(" "));
        stack[stack.length - 1].append(end.cloneNode(true));
      }
      stack.pop();
    }
    else {
      const copy = el.cloneNode(false);
      stack[stack.length - 1].append(copy);
      stack.push(copy);
    }
  }
  if (last < text.length) stack[stack.length - 1].append(doc.createTextNode(text.slice(last)));
  return [...holder.childNodes];
}

// `lookup(english)` gives the Welsh for a sentence, or undefined. Returns what was done, so the caller can report it:
//   rows: one per sentence or phrase { source, welsh, state: "done" | "missing" | "problem", problem, kind, context, run? }
export function translateRoot(root, lookup, { whole = {}, lang = "cy" } = {}) {
  const units = scan(root, { whole });
  const rows = [];
  const doc = root.ownerDocument;

  // first the single phrases (attributes, hidden text), so that copies made of inline elements already carry them
  for (const u of units.filter((x) => x.type !== "run")) {
    const welsh = lookup(u.source);
    const row = { source: u.source, welsh: welsh ?? "", state: welsh ? "done" : "missing", kind: u.kind, context: u.context, section: u.section };
    rows.push({ unit: u, row });
    if (!welsh) continue;
    if (u.type === "attr") u.el.setAttribute(u.name, welsh);
    else u.el.textContent = `${u.join}${u.lead ? " " : ""}${welsh}${u.trail ? " " : ""}`;
  }

  for (const u of units.filter((x) => x.type === "run")) {
    const pieces = [];
    let anyDone = false;
    for (const part of u.parts) {
      const welsh = lookup(part);
      const problem = welsh ? checkTags(part, welsh) : null;
      // what each numbered tag stands for (a, strong, …), for showing it in the document for translation
      const tags = Object.fromEntries(u.toOld.slice(1).map((old, i) => [i + 1, tag(u.tokens[old])]));
      const row = { source: part, tags, welsh: welsh ?? "", state: !welsh ? "missing" : problem ? "problem" : "done", problem, kind: u.kind, context: u.context, section: u.section, whole: u.parts.length === 1 && sentences(u.source).length > 1 ? u.source : undefined, runSource: u.source, runParts: u.parts.length };
      rows.push({ unit: u, row });
      if (row.state === "done") { pieces.push(welsh); anyDone = true; } else pieces.push(part); // untranslated stays English, so the page never has a hole
    }
    if (!anyDone) continue;
    const back = pieces.join(" ").replace(TAG, (all, close, n, self) => `<${close}${u.toOld[Number(n)]}${self}>`);
    const made = build(doc, u.tokens, `${u.prefix}${back}${u.suffix}`, u.icons);
    if (u.lead) made.unshift(doc.createTextNode(" "));
    if (u.trail) made.push(doc.createTextNode(" "));
    const first = u.nodes[0];
    made.forEach((n) => first.parentNode.insertBefore(n, first));
    u.nodes.forEach((n) => n.parentNode.removeChild(n));
  }

  // rows come back in page order: attributes and runs were done in two passes, so put them back
  const order = new Map(units.map((u, i) => [u, i]));
  rows.sort((a, b) => order.get(a.unit) - order.get(b.unit));
  if (root.setAttribute) root.setAttribute("lang", lang);
  return rows.map((r) => r.row);
}
