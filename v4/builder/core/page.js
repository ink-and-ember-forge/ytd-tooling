// The page model, and the pure functions that change it. A page is plain data (it saves as JSON):
//
//   { schema, baseVersion, theme, shell: { preset, top, toc, width, subnav, glance }, meta: { title, updated },
//     banner, subnav, atAGlance, children: [node], nextUid }
//   node = { uid, type, values, children: [node] }
//
// Blocks nest: a section holds blocks, an accordion holds items, an item holds blocks. Every function here returns a new page and
// leaves the old one alone, so undo is just keeping the old page.
import { BLOCKS } from "../blocks/index.js";
import { SHELLS, FIXED } from "./shells.js";
import { PROGRAMME_STARTER } from "../blocks/programme.js";
import { HOME_STARTER, blankButton } from "../blocks/home.js";

export const SCHEMA = 1;

// Builds nodes (with uids) from { type, values, children } specs. A block that comes with parts gives them to a new one.
function makeNodes(specs, registry, start) {
  let nextUid = start;
  const make = (spec) => {
    const kids = spec.children ?? registry[spec.type].starter?.() ?? [];
    const node = { uid: nextUid++, type: spec.type, values: { ...registry[spec.type].defaults(), ...spec.values }, children: [] };
    node.children = kids.map(make);
    return node;
  };
  const nodes = specs.map(make);
  return { nodes, nextUid };
}

// Every new page takes the shared footer.
export const newPage = (preset, options) => ({ ...blankPage(preset, options), footer: true });

function blankPage(preset, { theme = "gwella", baseVersion = "4" } = {}) {
  if (preset === "programme") return newProgramme({ theme, baseVersion });
  if (preset === "directory-pathways") return newPathways({ theme, baseVersion });
  if (preset === "organisation-hub") return newHub({ theme, baseVersion });
  if (preset === "homepage") return newHomepage({ theme, baseVersion });
  if (preset === "role-guidance") return newRoleGuidance({ theme, baseVersion });
  const s = SHELLS[preset];
  if (!s) throw new Error(`Unknown page shell "${preset}"`);
  const { nodes, nextUid } = makeNodes(s.needs ? [{ type: s.needs }] : [], BLOCKS, 1);
  return {
    schema: SCHEMA,
    baseVersion,
    theme,
    shell: { preset, top: s.top, toc: s.toc, width: s.width, subnav: s.subnav, glance: s.atAGlance },
    meta: { title: "", updated: "[date]" },
    banner: s.top === "banner" ? { src: "", alt: "" } : null,
    subnav: s.subnav ? { label: "", items: [] } : null,
    atAGlance: s.atAGlance ? { heading: "At a glance", items: [] } : null,
    children: nodes,
    nextUid,
  };
}

function newHub({ theme, baseVersion }) {
  const { nodes, nextUid } = makeNodes([{ type: "hub-programmes", children: [{ type: "pathway" }] }, { type: "hub-opportunities" }, { type: "hub-contact" }], BLOCKS, 1);
  return {
    schema: SCHEMA,
    baseVersion,
    theme,
    shell: { preset: "organisation-hub", fixed: true, top: "none", toc: false, width: "wide", subnav: false, glance: false },
    meta: { title: "", updated: "[date]" },
    banner: null,
    subnav: null,
    atAGlance: null,
    hub: { name: "", logo: { src: "", alt: "" }, intro: "", about: "#placeholder", image: { src: "", alt: "" } },
    children: nodes,
    nextUid,
  };
}

function newHomepage({ theme, baseVersion }) {
  const { nodes, nextUid } = makeNodes(HOME_STARTER, BLOCKS, 1);
  return {
    schema: SCHEMA,
    baseVersion,
    theme,
    shell: { preset: "homepage", fixed: true, top: "none", toc: false, width: "wide", subnav: false, glance: false },
    meta: { title: "", updated: "[date]" },
    banner: null,
    subnav: null,
    atAGlance: null,
    home: { intro: "", button1: blankButton("Find your pathway"), button2: blankButton("Sign up"), image: { src: "", alt: "" } },
    children: nodes,
    nextUid,
  };
}

function newRoleGuidance({ theme, baseVersion }) {
  const { nodes, nextUid } = makeNodes([{ type: "role-group", children: [{ type: "role" }] }], BLOCKS, 1);
  return {
    schema: SCHEMA,
    baseVersion,
    theme,
    shell: { preset: "role-guidance", fixed: true, top: "banner", toc: false, width: "standard", subnav: false, glance: false },
    meta: { title: "", updated: "[date]" },
    banner: { src: "", alt: "" },
    subnav: null,
    atAGlance: null,
    guide: { intro: "" },
    children: nodes,
    nextUid,
  };
}

function newPathways({ theme, baseVersion }) {
  const { nodes, nextUid } = makeNodes([{ type: "pathway" }], BLOCKS, 1);
  return {
    schema: SCHEMA,
    baseVersion,
    theme,
    shell: { preset: "directory-pathways", fixed: true, top: "intro", toc: false, width: "wide", subnav: false, glance: false },
    meta: { title: "", updated: "[date]" },
    banner: null,
    subnav: null,
    atAGlance: null,
    intro: { html: "", image: "" },
    children: nodes,
    nextUid,
  };
}

// The sections of a fixed layout stay where they are; only the block it `adds` can be added, moved, copied or removed. An
// `optional` section can also be removed, and put back.
export const isLocked = (page, node, parent) => !!page.shell.fixed && !parent && FIXED[page.shell.preset].adds !== node.type;
export const isOptional = (page, type) => !!FIXED[page.shell.preset]?.optional?.includes(type);
// Where a section that was removed goes when it is put back.
export function putBackAt(page, type) {
  const order = FIXED[page.shell.preset]?.order;
  return order ? page.children.filter((n) => order.indexOf(n.type) < order.indexOf(type)).length : 1;
}

function newProgramme({ theme, baseVersion }) {
  const { nodes, nextUid } = makeNodes(PROGRAMME_STARTER, BLOCKS, 1);
  return {
    schema: SCHEMA,
    baseVersion,
    theme,
    shell: { preset: "programme", fixed: true, top: "none", toc: false, width: "standard", subnav: false, glance: false },
    meta: { title: "", updated: "[date]" },
    banner: null,
    subnav: null,
    atAGlance: null,
    programme: {
      logo: { src: "", alt: "" },
      intro: "",
      image: { src: "", alt: "" },
      level: "",
      levelUrl: "#placeholder",
      eligibility: "",
      applications: "",
    },
    children: nodes,
    nextUid,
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
  if (parentUid === null) return page.shell.fixed ? FIXED[page.shell.preset].adds === type || (isOptional(page, type) && !hasBlock(page, type)) : child.placement === "content";
  if (child.topLevel) return false;
  const found = findNode(page, parentUid);
  if (!found) return false;
  const { accepts } = registry[found.node.type];
  if (accepts === "content") return child.placement === "content";
  return Array.isArray(accepts) && accepts.includes(type);
}

// Some templates offer only some blocks. A page read from code, or moved to such a template, may already hold others: they stay (and
// "Before you publish" lists them), but no more can be added.
export const allowedOn = (page, type) => {
  const blocks = (SHELLS[page.shell.preset] ?? FIXED[page.shell.preset])?.blocks;
  return !blocks || blocks.includes(type);
};
export const canAdd = (page, parentUid, type, registry = BLOCKS) => allowedOn(page, type) && canContain(page, parentUid, type, registry);

export const hasBlock = (page, type) => [...walk(page.children)].some(([n]) => n.type === type);
// The last of a block the template needs can't be removed, on its own or inside the section being removed.
export function canRemove(page, uid) {
  const needs = SHELLS[page.shell.preset]?.needs;
  return !needs || !hasBlock(page, needs) || hasBlock(removeNode(page, uid), needs);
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
  if (!canAdd(page, parentUid, type, registry)) throw new Error(`A "${type}" block can't go there`);
  const kids = children ?? registry[type].starter?.() ?? [];
  const { nodes, nextUid } = makeNodes([{ type, values, children: kids }], registry, page.nextUid);
  const node = nodes[0];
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
  if (!allowedOn(page, found.node.type)) throw new Error(`No more "${found.node.type}" blocks can be added to this page`);
  let next = page.nextUid;
  const copy = (n) => ({ uid: next++, type: n.type, values: structuredClone(n.values), children: n.children.map(copy) });
  const dup = copy(found.node);
  const siblings = found.parent ? found.parent.children : page.children;
  const at = siblings.findIndex((n) => n.uid === uid) + 1;
  const result = editList({ ...page, nextUid: next }, found.parent ? found.parent.uid : null, (list) => [...list.slice(0, at), dup, ...list.slice(at)]);
  return { page: result, uid: dup.uid };
}
