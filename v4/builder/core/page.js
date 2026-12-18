// The page model, and the pure functions that change it. A page is plain data (it saves as JSON):
//
//   { schema, baseVersion, theme, shell: { preset, top, toc, width, subnav, glance }, meta: { title, crumb, breadcrumb[], updated },
//     banner, subnav, atAGlance, children: [node], nextUid }
//   node = { uid, type, values, children: [node] }
//
// Blocks nest: a section holds blocks, an accordion holds items, an item holds blocks. Every function here returns a new page and
// leaves the old one alone, so undo is just keeping the old page.
import { BLOCKS } from "../blocks/index.js";
import { SHELLS } from "./shells.js";

export const SCHEMA = 1;

export function newPage(preset, { theme = "gwella", baseVersion = "4" } = {}) {
  const s = SHELLS[preset];
  if (!s) throw new Error(`Unknown page shell "${preset}"`);
  return {
    schema: SCHEMA,
    baseVersion,
    theme,
    shell: { preset, top: s.top, toc: s.toc, width: s.width, subnav: s.subnav, glance: s.atAGlance },
    meta: { title: "", crumb: "", breadcrumb: [{ label: "Home", url: "/" }], updated: "[date]" },
    banner: s.top === "banner" ? { src: "", alt: "" } : null,
    subnav: s.subnav ? { label: "", items: [] } : null,
    atAGlance: s.atAGlance ? { heading: "At a glance", items: [] } : null,
    children: [],
    nextUid: 1,
  };
}

// ---- reading -------------------------------------------------------------------------------------------------------

export function* walk(nodes, parent = null) {
  for (const node of nodes) {
    yield [node, parent];
    yield* walk(node.children, node);
  }
}

export function findNode(page, uid) {
  for (const [node, parent] of walk(page.children)) if (node.uid === uid) return { node, parent };
  return null;
}

// Can a block of `type` go inside the node `parentUid` (null = the page's content area)?
export function canContain(page, parentUid, type, registry = BLOCKS) {
  const child = registry[type];
  if (!child) return false;
  if (parentUid === null) return child.placement === "content";
  if (child.topLevel) return false;
  const found = findNode(page, parentUid);
  if (!found) return false;
  const { accepts } = registry[found.node.type];
  if (accepts === "content") return child.placement === "content";
  return Array.isArray(accepts) && accepts.includes(type);
}

// ---- changing ------------------------------------------------------------------------------------------------------

// Replaces the child list of `parentUid` (null = the page) with fn(list).
function editList(page, parentUid, fn) {
  if (parentUid === null) return { ...page, children: fn(page.children) };
  let hit = false;
  const visit = (nodes) =>
    nodes.map((n) => {
      if (n.uid === parentUid) {
        hit = true;
        return { ...n, children: fn(n.children) };
      }
      const children = visit(n.children);
      return children.some((c, i) => c !== n.children[i]) ? { ...n, children } : n;
    });
  const children = visit(page.children);
  if (!hit) throw new Error(`No block with uid ${parentUid}`);
  return { ...page, children };
}

const clamp = (i, len) => (i === undefined || i > len ? len : Math.max(0, i));

export function addNode(page, parentUid, type, { index, values, children } = {}, registry = BLOCKS) {
  if (!canContain(page, parentUid, type, registry)) throw new Error(`A "${type}" block can't go there`);
  let nextUid = page.nextUid;
  const make = (t, v, kids) => {
    const n = { uid: nextUid++, type: t, values: { ...registry[t].defaults(), ...v }, children: [] };
    n.children = kids.map((k) => make(k.type, k.values, k.children ?? []));
    return n;
  };
  // a block that comes with parts (an accordion with two items) gives them to a new one, unless the caller says otherwise
  const kids = children ?? registry[type].starter?.() ?? [];
  const node = make(type, values, kids);
  const uid = node.uid;
  const next = editList({ ...page, nextUid }, parentUid, (list) => {
    const at = clamp(index, list.length);
    return [...list.slice(0, at), node, ...list.slice(at)];
  });
  return { page: next, uid };
}

export function updateValues(page, uid, patch) {
  const visit = (nodes) => nodes.map((n) => (n.uid === uid ? { ...n, values: { ...n.values, ...patch } } : n.children.length ? { ...n, children: visit(n.children) } : n));
  return { ...page, children: visit(page.children) };
}

export function removeNode(page, uid) {
  const found = findNode(page, uid);
  if (!found) throw new Error(`No block with uid ${uid}`);
  return editList(page, found.parent ? found.parent.uid : null, (list) => list.filter((n) => n.uid !== uid));
}

export function moveNode(page, uid, parentUid, index, registry = BLOCKS) {
  const found = findNode(page, uid);
  if (!found) throw new Error(`No block with uid ${uid}`);
  if (parentUid !== null && [...walk([found.node])].some(([n]) => n.uid === parentUid)) throw new Error("A block can't go inside itself");
  if (!canContain(page, parentUid, found.node.type, registry)) throw new Error(`A "${found.node.type}" block can't go there`);
  const without = removeNode(page, uid);
  return editList(without, parentUid, (list) => {
    const at = clamp(index, list.length);
    return [...list.slice(0, at), found.node, ...list.slice(at)];
  });
}

// A copy right after the original, with new uids all the way down.
export function duplicateNode(page, uid) {
  const found = findNode(page, uid);
  if (!found) throw new Error(`No block with uid ${uid}`);
  let next = page.nextUid;
  const copy = (n) => ({ uid: next++, type: n.type, values: structuredClone(n.values), children: n.children.map(copy) });
  const dup = copy(found.node);
  const siblings = found.parent ? found.parent.children : page.children;
  const at = siblings.findIndex((n) => n.uid === uid) + 1;
  const result = editList({ ...page, nextUid: next }, found.parent ? found.parent.uid : null, (list) => [...list.slice(0, at), dup, ...list.slice(at)]);
  return { page: result, uid: dup.uid };
}
