// Where a block may be dropped when it is dragged around the outline. Pure: no DOM, so the rules are tested in Node.
// A drop target is { uid, zone }: zone "before" / "after" a block, "start" / "end" inside a container block;
// uid null with zone "end" means the end of the page's own list.
import { BLOCKS } from "../blocks/index.js";
import { findNode, canContain, walk, isLocked } from "./page.js";

// Returns { parentUid, index } to hand to moveNode (index counts the list without the dragged block), or null when the drop isn't allowed
// or would leave the block exactly where it is.
export function resolveDrop(page, uid, target, registry = BLOCKS) {
  const found = findNode(page, uid);
  if (!found || isLocked(page, found.node, found.parent)) return null; // the sections of a fixed layout stay where they are
  const listOf = (parentUid) => (parentUid === null ? page.children : findNode(page, parentUid).node.children).filter((n) => n.uid !== uid);

  let parentUid, index;
  if (target.zone === "before" || target.zone === "after") {
    const t = findNode(page, target.uid);
    if (!t || t.node.uid === uid) return null;
    parentUid = t.parent ? t.parent.uid : null;
    index = listOf(parentUid).findIndex((n) => n.uid === target.uid) + (target.zone === "after" ? 1 : 0);
  } else {
    parentUid = target.uid;
    if (parentUid !== null && !findNode(page, parentUid)) return null;
    index = target.zone === "start" ? 0 : listOf(parentUid).length;
  }

  if (parentUid !== null && [...walk([found.node])].some(([n]) => n.uid === parentUid)) return null; // not inside itself
  if (!canContain(page, parentUid, found.node.type, registry)) return null;
  const here = found.parent ? found.parent.uid : null;
  const at = (here === null ? page.children : found.parent.children).findIndex((n) => n.uid === uid);
  if (here === parentUid && at === index) return null; // nothing would change
  return { parentUid, index };
}

// For the keyboard: out of its container (to just after it) or into the container above it (at its end).
export function outdent(page, uid, registry = BLOCKS) {
  const found = findNode(page, uid);
  return found?.parent ? resolveDrop(page, uid, { uid: found.parent.uid, zone: "after" }, registry) : null;
}
export function indent(page, uid, registry = BLOCKS) {
  const found = findNode(page, uid);
  if (!found) return null;
  const list = found.parent ? found.parent.children : page.children;
  const above = list[list.findIndex((n) => n.uid === uid) - 1];
  return above && registry[above.type].accepts !== null ? resolveDrop(page, uid, { uid: above.uid, zone: "end" }, registry) : null;
}
