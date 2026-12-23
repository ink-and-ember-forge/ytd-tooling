// DOM-agnostic helpers. Everything here takes DOM nodes from the caller (the browser's DOMParser, or linkedom in Node tests),
// so the same code runs in both.

const VOID = new Set(["img", "br", "hr", "input", "meta", "link", "source", "wbr"]);
// Whitespace on its own between two of these (or next to one) is never shown, so it is not a difference.
const BLOCKISH = new Set(["address","article","aside","blockquote","div","figcaption","figure","footer","form","h1","h2","h3","h4","h5","h6","header","hr","li","main","nav","ol","p","section","table","ul"]);
const blockish = (n) => n && n.nodeType === 1 && BLOCKISH.has(n.tagName.toLowerCase());
const esc = (s, attr) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(attr ? /"/g : /(?!)/g, "&quot;");

// A canonical string for a DOM subtree, used to ask "is this the same markup?" without caring about indentation, attribute order,
// ` />` versus `>`, or entities (&rsquo; and ’ are the same text). Comments are ignored.
export function canonical(root) {
  const kids = (el) => {
    const parts = [];
    for (const c of el.childNodes) {
      if (c.nodeType === 3) {
        const raw = c.nodeValue;
        const text = raw.replace(/\s+/g, " ");
        if (!text.trim() && (/\n/.test(raw) || !parts.length || blockish(c.previousSibling) || blockish(c.nextSibling))) continue; // indentation between tags
        parts.push({ text });
      } else if (c.nodeType === 1) {
        const tag = c.tagName.toLowerCase();
        const attrs = [...c.attributes]
          .map((a) => [a.name, a.value])
          .sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0))
          .map(([n, v]) => ` ${n}="${esc(v, true)}"`)
          .join("");
        parts.push({ html: VOID.has(tag) ? `<${tag}${attrs}>` : `<${tag}${attrs}>${kids(c)}</${tag}>` });
      }
    }
    if (parts[0]?.text !== undefined) parts[0].text = parts[0].text.trimStart();
    const last = parts[parts.length - 1];
    if (last?.text !== undefined) last.text = last.text.trimEnd();
    return parts.map((p) => (p.text !== undefined ? esc(p.text) : p.html)).join("");
  };
  return kids(root);
}

// The same, for one element including its own tag.
export function canonicalSelf(el) {
  const holder = el.ownerDocument.createElement("div");
  holder.appendChild(el.cloneNode(true));
  return canonical(holder);
}

// Pages made earlier wrote links that open in a new tab in other ways: an aria-label in place of the hidden notice, an icon before the
// notice or with a space in front of it, an icon with no new tab at all, rel="noopener" alone, and an empty second span on a card.
// The builder writes them one way now (see blocks/util.js). So that those pages still open as blocks, these differences are set aside
// before two pieces of markup are compared. They are the only differences set aside, and the page is written out the new way.
export function tidyLinks(root) {
  // Heading cards used to have an empty link with an aria-label beside the heading. The link now wraps the heading text.
  for (const a of root.querySelectorAll(".card--numbered > a.stretched-link")) {
    const h3 = a.parentElement.querySelector(":scope > h3");
    if (!h3 || a.textContent.trim() || h3.querySelector("a")) continue;
    const words = (s) => String(s ?? "").replace(/\s+/g, " ").trim();
    const title = words(h3.textContent);
    const label = words(a.getAttribute("aria-label"));
    const number = words(h3.querySelector(".card__number")?.textContent);
    if (label && label !== title && label !== words(title.slice(number.length))) continue; // it says something else: show the difference
    a.removeAttribute("aria-label");
    while (h3.firstChild) a.appendChild(h3.firstChild);
    h3.appendChild(a);
  }
  for (const a of root.querySelectorAll("a")) {
    a.querySelectorAll(".visually-hidden").forEach((n) => /opens in a new tab/i.test(n.textContent) && n.remove());
    a.querySelectorAll("i.fa-up-right-from-square").forEach((n) => n.remove());
    const text = a.textContent.replace(/\s+/g, " ").trim();
    const label = (a.getAttribute("aria-label") ?? "").replace(/\s*\(opens in a new tab\)\s*$/i, "").replace(/\s+/g, " ").trim();
    if (a.hasAttribute("aria-label") && (label === text || label === text.replace(/\s*\([^)]*\)\s*$/, "").trim())) a.removeAttribute("aria-label");
    if (a.getAttribute("target") === "_blank") a.setAttribute("rel", "noopener noreferrer");
    mergeText(a);
  }
  root.querySelectorAll(".card__meta > span").forEach((n) => !n.textContent.trim() && n.remove());
  return root;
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

// `canonical`, after the clean-up above, on a copy so the original is not touched.
export function canonicalTidy(root) {
  const copy = root.cloneNode(true);
  tidyLinks(copy);
  return canonical(copy);
}
export function canonicalSelfTidy(el) {
  const holder = el.ownerDocument.createElement("div");
  holder.appendChild(el.cloneNode(true));
  tidyLinks(holder);
  return canonical(holder);
}

export const kidsOf = (el) => [...el.children];
export const has = (el, cls) => el.classList.contains(cls);
export const textOf = (el) => (el ? el.textContent.replace(/\s+/g, " ").trim() : "");
export const innerOf = (nodes) => nodes.map((n) => n.outerHTML).join("");
