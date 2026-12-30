// Welsh web addresses. A link's Welsh address is kept by its English address (`page.translations.links`), so the same
// document linked twice needs it once. It adds nothing to the sentence list: a link belongs to the sentence it is in.
// Pure: works on parsed pages the caller passes in.
export const addressAttr = (el) => (el.tagName.toLowerCase() === "iframe" ? "src" : "href");
export const addressOf = (el) => (el.getAttribute(addressAttr(el)) ?? "").trim();

// Every link and embedded video that could have a Welsh version. Not links within the page, empty ones, or the shared footer's.
export const linkElements = (root) =>
  [...root.querySelectorAll("a, iframe")].filter((el) => {
    const address = addressOf(el);
    return address && !address.startsWith("#") && !el.closest("[data-ytd-footer]");
  });

// Which sentence each link belongs to: Map(lower-cased sentence -> [{ english, text }]). `units` are scan()'s, before anything is changed.
export function linksBySentence(root, units, keyOf) {
  const out = new Map();
  const seen = new Set();
  let last = null;
  for (const el of linkElements(root)) {
    const english = addressOf(el);
    let source = null;
    for (const u of units) {
      if (u.type !== "run") {
        if (u.el === el || el.contains(u.el)) source = u.source;
      } else {
        const n = u.tokens.indexOf(el);
        const k = n > 0 ? u.toOld.indexOf(n) : -1; // the number the translator sees, when the link is inside the sentence
        if (k > 0) source = u.parts.find((p) => p.includes(`<${k}>`) || p.includes(`<${k}/>`)) ?? u.parts[0];
        else if (n > 0 || u.nodes.some((node) => node === el || el.contains(node))) source = u.parts[0];
      }
      if (source) break;
    }
    source ??= last ?? units[0]?.source ?? units[0]?.parts?.[0];
    if (!source || seen.has(english)) continue;
    seen.add(english);
    last = source;
    const key = keyOf(source);
    const text = el.textContent.replace(/\(opens in a new tab\)/i, "").replace(/\s+/g, " ").trim() || el.getAttribute("title") || "Link";
    out.set(key, [...(out.get(key) ?? []), { english, text }]);
  }
  return out;
}

export function applyLinks(root, links = {}) {
  for (const el of linkElements(root)) {
    const welsh = links[addressOf(el)];
    if (welsh) el.setAttribute(addressAttr(el), welsh);
  }
}

// Lines the English page's links up with the Welsh page's, in page order, preferring the same address, then the same kind of link.
export function pairLinks(english, welsh) {
  const kind = (el) => `${el.tagName}|${el.getAttribute("class") ?? ""}|${el.parentNode?.getAttribute?.("class") ?? ""}`;
  const score = (a, b) => (a.tagName !== b.tagName ? 0 : addressOf(a) === addressOf(b) ? 5 : kind(a) === kind(b) ? 2 : 1);
  const a = linkElements(english);
  const b = linkElements(welsh);
  const best = Array.from({ length: a.length + 1 }, () => new Array(b.length + 1).fill(0));
  const both = (i, j) => (score(a[i], b[j]) ? score(a[i], b[j]) + best[i + 1][j + 1] : -1);
  for (let i = a.length - 1; i >= 0; i--) for (let j = b.length - 1; j >= 0; j--) best[i][j] = Math.max(best[i + 1][j], best[i][j + 1], both(i, j));
  const pairs = [];
  for (let i = 0, j = 0; i < a.length && j < b.length; ) {
    if (best[i][j] === both(i, j)) { pairs.push([a[i], b[j]]); i++; j++; }
    else if (best[i][j] === best[i + 1][j]) i++;
    else j++;
  }
  return { pairs, unpaired: a.filter((el) => !pairs.some(([x]) => x === el)) };
}

// An address that was probably copied badly: a stray quote mark or space.
export const looksBroken = (address) => /%22|%20$|["'<>\s]/.test(address);
