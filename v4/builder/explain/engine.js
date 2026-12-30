// What "Explain this code" works from: the exact code of the page or of one block, split into lines, and the words for
// each tag, attribute and class. Elements are numbered in the order the whole page writes them. Pure (no DOM).
import { mapHTML } from "../../../src/lib/code-map.js";
import { renderPage } from "../core/serialize.js";
import { BLOCKS } from "../blocks/index.js";
import { TAGS, ATTRIBUTES, FAMILIES, SOME, CLASSES, BLOCK_NOTES } from "./words.js";

export const tagNote = (tag) => TAGS[tag] ?? { name: "A tag", what: "There is no note for this one yet.", how: "", without: "" };
export const attributeNote = (name) => SOME[name] ?? ATTRIBUTES[name] ?? FAMILIES.find(([start]) => name.startsWith(start))?.[1] ?? null;
export function classNote(name) {
  if (CLASSES[name]) return CLASSES[name];
  if (name.startsWith("fa-")) return { name: "An icon choice", what: "Picks which icon shows, or what style it is.", how: "", without: "" };
  return null;
}

// The blocks on the page, in order, with how deeply each sits. Items that only live inside their parent are part of it.
export function listBlocks(page) {
  const out = [];
  const walk = (nodes, depth) => {
    for (const node of nodes) {
      const def = BLOCKS[node.type];
      if (def.placement !== "internal") out.push({ uid: node.uid, type: node.type, label: labelOf(node), depth, node });
      walk(node.children, def.placement === "internal" ? depth : depth + 1);
    }
  };
  walk(page.children, 0);
  return out;
}
function labelOf(node) {
  const title = node.values.title || node.values.heading || "";
  return title ? `${BLOCKS[node.type].label}: ${title}` : BLOCKS[node.type].label;
}

// The blocks directly inside `node` (through any internal items): each is shown as one line, to open by itself.
function inside(nodes, out = []) {
  for (const n of nodes) {
    if (BLOCKS[n.type].placement === "internal") inside(n.children, out);
    else out.push(n);
  }
  return out;
}

const MARK = /^<!--(\/?)ytd:(\d+)-->$/;

// The whole page once: its code, and for each element (by number) its tag, the box round it, and the block it belongs to.
export function explainPage(page) {
  const marked = renderPage(page, BLOCKS, { mark: true });
  const map = mapHTML(marked);
  const blocks = listBlocks(page);
  const listed = new Set(blocks.map((b) => b.uid));
  const stack = [];
  const elements = [];
  let body = "";
  for (const t of map.tokens) {
    const mark = t.type === "comment" ? MARK.exec(t.text) : null;
    if (mark) mark[1] ? stack.pop() : stack.push(Number(mark[2]));
    if (t.type === "open") {
      const e = map.elements[t.el];
      elements[t.el] = { tag: e.tag, classes: (e.attrs.class ?? "").split(/\s+/).filter(Boolean), parent: e.parent, uid: stack.findLast((u) => listed.has(u)) ?? "page" };
      body += t.text.replace(/^<[\w-]+/, `$& data-ex="${t.el}"`); // so the preview can say which one was clicked
    } else body += t.text;
  }
  return { marked, body, map, blocks, elements };
}

// -> { html, lines, note, label } for the whole page (uid "page") or one block.
//   html:  the page or block as it will be pasted, with the preview's <!--ytd:n--> marks
//   lines: [{ depth, kind: "open" | "close" | "text" | "block", el, tag, pieces, text, uid }]
export function explainTarget(page, uid = "page", whole = explainPage(page)) {
  const { marked, map, blocks } = whole;
  const block = blocks.find((b) => b.uid === uid);
  const node = block?.node;
  const folded = new Map(inside(node ? node.children : page.children).map((c) => [c.uid, labelOf(c)]));
  const lines = [];
  let depth = 0;
  let within = !node;
  let skipping = 0; // the uid of a folded block we are passing over
  let html = node ? "" : marked;
  for (const t of map.tokens) {
    const mark = t.type === "comment" ? MARK.exec(t.text) : null;
    if (node && mark && Number(mark[2]) === uid) { within = !mark[1]; if (within) html += t.text; continue; }
    if (!within) continue;
    if (node) html += t.text;
    if (mark) {
      const n = Number(mark[2]);
      if (!skipping && !mark[1] && folded.has(n)) { skipping = n; lines.push({ depth, kind: "block", uid: n, text: folded.get(n) }); }
      else if (skipping === n && mark[1]) skipping = 0;
      continue;
    }
    if (skipping) continue;
    if (t.type === "open") {
      const e = map.elements[t.el];
      lines.push({ depth, kind: "open", el: t.el, tag: e.tag, pieces: t.pieces, text: t.text });
      if (e.close !== null) depth++;
    } else if (t.type === "close") {
      depth = Math.max(0, depth - 1);
      lines.push({ depth, kind: "close", el: t.el, tag: t.tag, text: t.text });
    } else if (t.text.trim()) lines.push({ depth, kind: "text", text: t.text.trim() });
  }
  return { html, lines, note: BLOCK_NOTES[node?.type ?? "page"] ?? null, label: block?.label ?? "The whole page" };
}
