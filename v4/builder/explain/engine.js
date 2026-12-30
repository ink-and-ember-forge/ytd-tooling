// What "Explain this code" works from: the exact code of the page or of one block, split into lines, and the words for
// each tag, attribute and class. Pure (no DOM).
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

// -> { html, lines, note, shown } for the whole page (uid "page") or one block.
//   html:  the page or block as it will be pasted, with the preview's <!--ytd:n--> marks
//   lines: [{ depth, kind: "open" | "close" | "text" | "block", el, tag, pieces, text, uid }]
//   shown: the uids whose elements belong to these lines ([] for the page frame)
export function explainTarget(page, uid = "page") {
  const marked = renderPage(page, BLOCKS, { mark: true });
  const blocks = listBlocks(page);
  const block = blocks.find((b) => b.uid === uid);
  const node = block?.node;
  const within = block ? marked.slice(marked.indexOf(`<!--ytd:${uid}-->`), marked.indexOf(`<!--/ytd:${uid}-->`)) : marked;
  const children = inside(node ? node.children : page.children);
  const folded = new Map(children.map((c) => [c.uid, labelOf(c)]));
  // the internal items of this block are part of it
  const shown = new Set();
  const own = (n) => { shown.add(n.uid); n.children.filter((c) => BLOCKS[c.type].placement === "internal").forEach(own); };
  if (node) own(node);

  const map = mapHTML(within);
  const lines = [];
  let depth = 0;
  let skipping = 0; // the uid of a folded block we are passing over
  for (const t of map.tokens) {
    const mark = t.type === "comment" ? /^<!--(\/?)ytd:(\d+)-->$/.exec(t.text) : null;
    if (mark) {
      const n = Number(mark[2]);
      if (!skipping && !mark[1] && folded.has(n)) { skipping = n; lines.push({ depth, kind: "block", uid: n, text: folded.get(n) }); }
      else if (skipping === n && mark[1]) skipping = 0;
      continue;
    }
    if (skipping) continue;
    if (t.type === "open") {
      const el = map.elements[t.el];
      lines.push({ depth, kind: "open", el: t.el, tag: el.tag, pieces: t.pieces, text: t.text });
      if (el.close !== null) depth++;
    } else if (t.type === "close") {
      depth = Math.max(0, depth - 1);
      lines.push({ depth, kind: "close", el: t.el, tag: t.tag, text: t.text });
    } else if (t.text.trim()) lines.push({ depth, kind: "text", text: t.text.trim() });
  }
  const type = node?.type ?? "page";
  return { html: within, marked, lines, note: BLOCK_NOTES[type] ?? null, label: block?.label ?? "The whole page", shown: [...shown] };
}
