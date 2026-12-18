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

export const kidsOf = (el) => [...el.children];
export const has = (el, cls) => el.classList.contains(cls);
export const textOf = (el) => (el ? el.textContent.replace(/\s+/g, " ").trim() : "");
export const innerOf = (nodes) => nodes.map((n) => n.outerHTML).join("");
