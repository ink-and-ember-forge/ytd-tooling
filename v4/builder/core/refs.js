// Reference markers. An author types [1] in any text; when the page is written, each becomes a link to item 1 of the page's
// References block. Plain text is what the text editor keeps, so editing around a marker can't lose it. Pure: no DOM.

// Words here are never turned into markers: links and buttons can't hold a link, and headings are repeated in the contents list.
const NO_MARKERS = /^(a|button|script|style|textarea|code|nav|select|h[1-6])$/;
const TOKEN = /<!--[\s\S]*?-->|<\/?([a-zA-Z][\w-]*)(?:"[^"]*"|'[^']*'|[^'">])*>|[^<]+|</g;

// Runs fn over the words of a piece of HTML (or plain text), leaving tags, and everything inside the elements above, alone.
export function mapWords(html, fn) {
  let off = 0;
  return String(html).replace(TOKEN, (token, name) => {
    if (name) {
      if (NO_MARKERS.test(name.toLowerCase()) && !token.endsWith("/>")) off = Math.max(0, off + (token[1] === "/" ? -1 : 1));
      return token;
    }
    return off || token.startsWith("<!--") ? token : fn(token);
  });
}

export const MARKER = /\[(\d{1,3})\]/g;
const marker = (n, first) =>
  `<sup class="ref"><a class="ref__link" href="#ref-${n}"${first ? ` id="ref-${n}-from"` : ""}><span class="visually-hidden">Reference </span>${n}</a></sup>`;
const BACK_SLOT = /<!--back:(\d+)-->/g;
export const backSlot = (n) => `<!--back:${n}-->`;
const backLink = (n) => ` <a class="references__back" href="#ref-${n}-from">Back to text<span class="visually-hidden"> for reference ${n}</span></a>`;

// The finished page: markers become links, and each reference that is cited gets its "Back to text" link.
export function linkReferences(html, count) {
  const cited = new Set();
  const marked = count
    ? mapWords(html, (words) =>
        words.replace(MARKER, (all, n) => {
          const number = Number(n);
          if (number < 1 || number > count) return all;
          const first = !cited.has(number);
          cited.add(number);
          return marker(number, first);
        }),
      )
    : html;
  return marked.replace(BACK_SLOT, (all, n) => (cited.has(Number(n)) ? backLink(Number(n)) : ""));
}

// Reading a page back: the markers are turned into [1] again, and the "Back to text" links are taken out (they are written afresh).
export function unlinkReferences(container) {
  const copy = container.cloneNode(true);
  for (const sup of copy.querySelectorAll("sup.ref")) {
    const n = /^#ref-(\d+)$/.exec(sup.querySelector(":scope > a.ref__link")?.getAttribute("href") ?? "")?.[1];
    if (n) sup.replaceWith(copy.ownerDocument.createTextNode(`[${n}]`));
  }
  for (const a of copy.querySelectorAll(".references__list > li > a.references__back")) {
    if (a.previousSibling?.nodeType === 3) a.previousSibling.nodeValue = a.previousSibling.nodeValue.replace(/ $/, "");
    a.remove();
  }
  mergeText(copy);
  return copy;
}
function mergeText(el) {
  for (const node of [...el.childNodes]) {
    while (node.nodeType === 3 && node.nextSibling?.nodeType === 3) {
      node.nodeValue += node.nextSibling.nodeValue;
      node.nextSibling.remove();
    }
    if (node.nodeType === 1) mergeText(node);
  }
}

// How the numbers move when the list changes: { old number: new number, or null when that reference was removed }. Only a
// re-order or a removal moves numbers; editing a reference or adding one does not.
export function numberChanges(before, after) {
  const key = (r) => JSON.stringify([r.title ?? "", r.url ?? "", r.source ?? ""]);
  if (after.length > before.length) return null;
  const used = new Set();
  const map = {};
  let lost = 0;
  before.forEach((item, i) => {
    let j = after[i] && !used.has(i) && key(after[i]) === key(item) ? i : after.findIndex((x, k) => !used.has(k) && key(x) === key(item));
    if (j < 0) lost++;
    else used.add(j);
    map[i + 1] = j < 0 ? null : j + 1;
  });
  if (lost !== before.length - after.length) return null; // something was edited, not moved
  return Object.entries(map).some(([n, to]) => to !== Number(n)) ? map : null;
}

const renumber = (value, map) => {
  if (typeof value === "string") return mapWords(value, (w) => w.replace(MARKER, (all, n) => (n in map ? `[${map[n] ?? "?"}]` : all)));
  if (Array.isArray(value)) return value.map((v) => renumber(v, map));
  if (value && typeof value === "object") return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, renumber(v, map)]));
  return value;
};

// The page with every typed marker moved to its new number. The References block itself is left alone.
export function renumberPage(page, map) {
  const visit = (nodes) => nodes.map((n) => ({ ...n, values: n.type === "references" ? n.values : renumber(n.values, map), children: visit(n.children) }));
  return {
    ...page,
    atAGlance: renumber(page.atAGlance, map),
    ...(page.programme ? { programme: { ...page.programme, intro: renumber(page.programme.intro, map) } } : {}),
    children: visit(page.children),
  };
}
