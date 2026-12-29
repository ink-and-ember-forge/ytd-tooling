// What the Welsh was written for. Each sentence that has Welsh is remembered with the English it had at the time ("the baseline"), so that
// when the English is edited the Welsh that may now be wrong can be pointed out. The baseline belongs to the page, like the Welsh itself
// (`page.translations.baseline`), so it saves with the project and undoes with the page.
//
// Which sentence is which, after the English has been edited: a sentence is found again by what it belongs to. Every block keeps its id
// when it is edited or moved, so a sentence is looked for first inside the same block (and inside it by its place in the block, and by
// its words: exactly the same words first, then the closest wording, then whatever is left in the same place). A sentence the block no
// longer has is "removed", a sentence nothing matches is "new"; neither is ever dropped without being listed.
//
// Pure: it works on parsed pages the caller passes in, so it runs in the browser and in Node tests.
import { BLOCKS } from "../blocks/index.js";
import { renderPage } from "../core/serialize.js";
import { listRows, scan, sentences, checkTags } from "./segments.js";
import { keyOf, lookupFor, setWelsh, standardWelsh, translationsOf } from "./translate.js";
import { addressOf, looksBroken, pairLinks } from "./links.js";

const TAG = /<(\/?)(\d+)(\/?)>/g;
const PAGE = "page"; // what belongs to no block: the page's own parts

export const baselineOf = (page) => translationsOf(page).baseline ?? {};
const withBaseline = (page, baseline) => ({ ...page, translations: { ...translationsOf(page), baseline } });

// ---- reading the sentences, with what each belongs to --------------------------------------------------------------------

// The block each node of a rendered page belongs to, from the markers the page is rendered with (<!--ytd:uid--> … <!--/ytd:uid-->).
function ownersOf(root) {
  const owner = new Map();
  const walk = (parent, inherited) => {
    const stack = [inherited];
    for (const c of parent.childNodes) {
      if (c.nodeType === 8) {
        const open = /^ytd:(.+)$/.exec(c.data);
        const close = /^\/ytd:(.+)$/.exec(c.data);
        if (open) stack.push(open[1]);
        else if (close && stack.length > 1) stack.pop();
        continue;
      }
      owner.set(c, stack[stack.length - 1]);
      if (c.nodeType === 1) walk(c, stack[stack.length - 1]);
    }
  };
  walk(root, PAGE);
  return owner;
}

// Every sentence of the page, in order, each with the block it belongs to and its place among that block's sentences.
export function occurrences(page, { parse, registry = BLOCKS }) {
  const holder = parse(renderPage(page, registry, { mark: true }));
  const root = holder.querySelector("#page-container");
  const owner = ownersOf(root);
  const places = new Map();
  return listRows(root, { whole: translationsOf(page).whole }).map((r) => {
    const uid = owner.get(r.node) ?? PAGE;
    const at = places.get(uid) ?? 0;
    places.set(uid, at + 1);
    return { source: r.source, section: r.section, uid, at };
  });
}

// ---- finding each sentence again -------------------------------------------------------------------------------------------

const words = (s) => keyOf(s.replace(TAG, " ")).split(/[^\p{L}\p{N}]+/u).filter(Boolean);
// How alike two sentences are, 0 to 1: the words they share, in order, against all their words.
export function likeness(a, b) {
  const x = words(a);
  const y = words(b);
  if (!x.length || !y.length) return 0;
  const row = new Array(y.length + 1).fill(0);
  for (let i = 1; i <= x.length; i++) {
    let diag = 0;
    for (let j = 1; j <= y.length; j++) {
      const keep = row[j];
      row[j] = x[i - 1] === y[j - 1] ? diag + 1 : Math.max(row[j], row[j - 1]);
      diag = keep;
    }
  }
  return (2 * row[y.length]) / (x.length + y.length);
}
const CLOSE_ENOUGH = 0.4;

// Matches the sentences a block has now (`now`, a list of English) with those it had (`was`, a list of English). Returns
// { same: [[i, j]], changed: [[i, j]], added: [i], gone: [j] }, i being a place in `now` and j a place in `was`.
export function align(now, was) {
  const taken = { i: new Set(), j: new Set() };
  const out = { same: [], changed: [], added: [], gone: [] };
  const link = (list, i, j) => {
    list.push([i, j]);
    taken.i.add(i);
    taken.j.add(j);
  };
  // 1. exactly the same words (capitals aside), nearest in place first
  now.forEach((s, i) => {
    let best = -1;
    was.forEach((t, j) => {
      if (taken.j.has(j) || keyOf(s) !== keyOf(t)) return;
      if (best < 0 || Math.abs(i - j) < Math.abs(i - best)) best = j;
    });
    if (best >= 0) link(out.same, i, best);
  });
  // 2. the closest wording
  const pairs = [];
  now.forEach((s, i) => {
    if (taken.i.has(i)) return;
    was.forEach((t, j) => {
      if (taken.j.has(j)) return;
      const score = likeness(s, t);
      if (score >= CLOSE_ENOUGH) pairs.push({ i, j, score });
    });
  });
  pairs.sort((a, b) => b.score - a.score || Math.abs(a.i - a.j) - Math.abs(b.i - b.j));
  for (const p of pairs) if (!taken.i.has(p.i) && !taken.j.has(p.j)) link(out.changed, p.i, p.j);
  // 3. whatever is left in the same block, one for one, in order: a sentence rewritten in its own place
  const left = { i: now.map((_, i) => i).filter((i) => !taken.i.has(i)), j: was.map((_, j) => j).filter((j) => !taken.j.has(j)) };
  if (left.i.length && left.i.length === left.j.length) left.i.forEach((i, n) => link(out.changed, i, left.j[n]));
  out.added = now.map((_, i) => i).filter((i) => !taken.i.has(i));
  out.gone = was.map((_, j) => j).filter((j) => !taken.j.has(j));
  return out;
}

const groupBy = (list, key) => {
  const map = new Map();
  for (const x of list) map.set(key(x), [...(map.get(key(x)) ?? []), x]);
  return map;
};

// ---- what needs checking ---------------------------------------------------------------------------------------------------

// Compares the page with its baseline.
//   changed: a sentence whose English was edited since its Welsh was written, and that has no Welsh of its own yet:
//            { uid, at, was, now, welsh, section, count } (the same edit in several places is one item, `count` times)
//   removed: English that the Welsh was written for, that is no longer in the block it was in (and nowhere else on the page)
export function checkWelsh(page, opts) {
  const rows = occurrences(page, opts);
  const baseline = baselineOf(page);
  const welshOf = lookupFor(page);
  const here = new Set(rows.map((r) => keyOf(r.source)));
  const changed = [];
  const removed = [];
  const now = groupBy(rows, (r) => r.uid);
  for (const uid of new Set([...now.keys(), ...Object.keys(baseline)])) {
    const mine = now.get(uid) ?? [];
    const was = baseline[uid] ?? [];
    const found = align(mine.map((r) => r.source), was.map((w) => w.en));
    for (const [i, j] of found.changed) {
      const row = mine[i];
      if (welshOf(row.source)) continue; // it has Welsh of its own now
      changed.push({ uid, at: j, was: was[j].en, now: row.source, welsh: was[j].cy, section: row.section });
    }
    for (const j of found.gone) if (!here.has(keyOf(was[j].en))) removed.push({ uid, at: j, was: was[j].en, welsh: was[j].cy });
  }
  // the same edit in several places (a heading and the link to it) is one thing to check
  const items = [...groupBy(changed, (c) => `${keyOf(c.was)}\n${keyOf(c.now)}`).values()].map((group) => ({ ...group[0], count: group.length, places: group }));
  return { changed: items, removed };
}

// The words of two versions of a sentence, each marked as kept, taken out ("del") or put in ("add"): for showing what was edited.
export function wordDiff(was, now) {
  const a = was.replace(TAG, "").split(/\s+/).filter(Boolean);
  const b = now.replace(TAG, "").split(/\s+/).filter(Boolean);
  const len = Array.from({ length: a.length + 1 }, () => new Array(b.length + 1).fill(0));
  for (let i = a.length - 1; i >= 0; i--) for (let j = b.length - 1; j >= 0; j--) len[i][j] = keyOf(a[i]) === keyOf(b[j]) ? len[i + 1][j + 1] + 1 : Math.max(len[i + 1][j], len[i][j + 1]);
  const old = [];
  const fresh = [];
  let i = 0;
  let j = 0;
  while (i < a.length || j < b.length) {
    if (i < a.length && j < b.length && keyOf(a[i]) === keyOf(b[j])) { old.push({ t: a[i], kind: "same" }); fresh.push({ t: b[j], kind: "same" }); i++; j++; }
    else if (j >= b.length || (i < a.length && len[i + 1][j] >= len[i][j + 1])) old.push({ t: a[i++], kind: "del" });
    else fresh.push({ t: b[j++], kind: "add" });
  }
  return { was: old, now: fresh };
}

// ---- keeping the baseline ----------------------------------------------------------------------------------------------------

// Brings the baseline up to date with the Welsh the page has now: every sentence that has Welsh is recorded with the English it has. A
// sentence that was edited and has no Welsh yet keeps what it had, so that it is still pointed out. With `all`, it is recorded as it is
// (the English and the Welsh are taken to belong together now), and so is everything that was removed.
export function syncBaseline(page, opts, { all = false } = {}) {
  const rows = occurrences(page, opts);
  const old = all ? {} : baselineOf(page);
  const welshOf = lookupFor(page);
  const now = groupBy(rows, (r) => r.uid);
  const next = {};
  for (const uid of new Set([...now.keys(), ...Object.keys(old)])) {
    const mine = now.get(uid) ?? [];
    const was = old[uid] ?? [];
    const found = align(mine.map((r) => r.source), was.map((w) => w.en));
    const keep = new Map(); // place in `mine` -> the entry
    mine.forEach((r, i) => {
      const cy = welshOf(r.source);
      if (cy) { keep.set(i, { en: r.source, cy }); return; }
      const pair = [...found.same, ...found.changed].find(([a]) => a === i);
      if (pair) { keep.set(i, was[pair[1]]); }
    });
    const list = [...keep.keys()].sort((a, b) => a - b).map((i) => keep.get(i));
    for (const j of found.gone) list.push(was[j]); // removed English stays listed until it is dismissed
    if (list.length) next[uid] = list;
  }
  return withBaseline(page, next);
}

// "The Welsh is right for the new English": the item's Welsh is written for the new English, and the baseline moves on.
export function confirmWelsh(page, item, welsh, opts) {
  return syncBaseline(setWelsh(page, item.now, welsh), opts);
}

// "Not needed any more": a removed sentence is taken off the list.
export function dismissRemoved(page, item) {
  const baseline = { ...baselineOf(page) };
  const list = (baseline[item.uid] ?? []).filter((w, i) => !(i === item.at && keyOf(w.en) === keyOf(item.was)));
  if (list.length) baseline[item.uid] = list;
  else delete baseline[item.uid];
  return withBaseline(page, baseline);
}

// ---- importing a Welsh page --------------------------------------------------------------------------------------------------

const tagOf = (el) => el.tagName.toLowerCase();
// What a unit is, for lining a Welsh page up with the English one: the kind of text, and the tags inside it (not their order).
// Line breaks are layout, not meaning, so they are ignored.
const signature = (u) => {
  if (u.type !== "run") return `${u.type}|${u.name ?? ""}|${u.context ?? ""}`;
  const inside = u.toOld.slice(1).map((o) => tagOf(u.tokens[o])).filter((t) => t !== "br" && t !== "wbr").sort().join(",");
  return `run|${u.context}|${inside}`;
};
const loose = (u) => (u.type === "run" ? `run|${u.context}` : `${u.type}|${u.name ?? ""}`);

// Lines the units of the two pages up, in order. A unit of exactly the same kind counts for more than one that is only roughly the
// same (a button written with brackets in one language and a line break in the other). Returns [[english, welsh, sure]].
function lineUp(a, b) {
  const n = a.length;
  const m = b.length;
  const score = (i, j) => (signature(a[i]) === signature(b[j]) ? 3 : loose(a[i]) === loose(b[j]) ? 1 : 0);
  const best = Array.from({ length: n + 1 }, () => new Array(m + 1).fill(0));
  const both = (i, j) => (score(i, j) ? score(i, j) + best[i + 1][j + 1] : -1);
  for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) best[i][j] = Math.max(best[i + 1][j], best[i][j + 1], both(i, j));
  const out = [];
  for (let i = 0, j = 0; i < n && j < m; ) {
    if (best[i][j] === both(i, j)) { out.push([i, j, score(i, j) === 3]); i++; j++; }
    else if (best[i][j] === best[i + 1][j]) i++;
    else j++;
  }
  return out;
}

// The Welsh sentence, with its numbered tags changed to the English sentence's numbers: the same link keeps its number even where Welsh
// word order puts it elsewhere. Tags are matched by what they are (the tag, and the address of a link).
function renumber(english, welsh) {
  const of = (u) => u.toOld.slice(1).map((o) => u.tokens[o]);
  const eEls = of(english);
  const sig = (el) => `${tagOf(el)}|${el.getAttribute?.("href") ?? ""}`;
  const used = new Set();
  const map = new Map();
  of(welsh).forEach((el, k) => {
    const pick = (test) => eEls.findIndex((e, i) => !used.has(i) && test(e));
    let i = pick((e) => sig(e) === sig(el));
    if (i < 0) i = pick((e) => tagOf(e) === tagOf(el));
    if (i < 0) i = pick(() => true);
    if (i >= 0) { used.add(i); map.set(k + 1, i + 1); }
  });
  const welshEls = of(welsh);
  return welsh.source
    .replace(TAG, (all, close, n, self) => {
      if (tagOf(welshEls[n - 1]) === "br" && !eEls.some((e) => tagOf(e) === "br")) return " "; // a line break the English has not got
      return `<${close}${map.get(Number(n)) ?? n}${self}>`;
    })
    .replace(/\s+/g, " ")
    .trim();
}

const snippet = (s) => {
  const text = s.replace(TAG, "").replace(/\s+/g, " ").trim();
  return text.length > 70 ? `${text.slice(0, 70)}…` : text;
};

// The sentences are paired in the order they are written. A Welsh page made when the contents list came before the title is read as
// if it came after At a glance, as the English page now has it. The page given in is not changed.
function inPageOrder(container) {
  const old = container.querySelector(".main-grid > #table-of-contents");
  if (!old) return container;
  const copy = container.cloneNode(true);
  const nav = copy.querySelector(".main-grid > #table-of-contents");
  const body = copy.querySelector(".content-column > .content-body");
  if (body) body.parentNode.insertBefore(nav, body);
  return copy;
}

// Reads a Welsh page against the English page being edited. Returns { page, report } with the Welsh in the page, or { error }.
//   report: { paired, kept (the pieces that were kept whole), same (as English), clashes, differs (from agreed wording), noWelsh, noEnglish }
export function importWelsh(page, welshContainer, opts) {
  const registry = opts.registry ?? BLOCKS;
  const english = opts.parse(renderPage(page, registry, { mark: true })).querySelector("#page-container");
  const whole = { ...translationsOf(page).whole };
  const eUnits = scan(english, { whole });
  const welshPage = inPageOrder(welshContainer);
  const wUnits = scan(welshPage, {});
  const pairs = lineUp(eUnits, wUnits);
  const pairedE = new Set(pairs.map(([i]) => i));
  const pairedW = new Set(pairs.map(([, j]) => j));
  if (!pairs.length) return { error: "I could not match anything in that page with the English page. Check that it is the Welsh version of the page you have open." };

  const found = []; // [english, welsh]
  const unsure = new Map(); // english sentence key -> why it should be looked at
  const report = { paired: 0, kept: 0, same: 0, clashes: [], differs: [], noWelsh: [], noEnglish: [], tagProblems: [] };
  for (const [i, j, sure] of pairs) {
    const e = eUnits[i];
    const w = wUnits[j];
    if (!sure) for (const part of e.type === "run" ? [e.source, ...e.parts] : [e.source]) unsure.set(keyOf(part), "The two pages are laid out differently here. Check this is the right Welsh.");
    if (e.type !== "run") { found.push([e.source, w.source]); continue; }
    let welsh = renumber(e, w);
    // a date (or picture) that ends the sentence can sit outside the text on the Welsh side only: put its tag back
    const end = /<(\d+)\/>\.?$/.exec(e.source);
    if (end && !welsh.includes(`<${end[1]}/>`)) welsh = `${welsh} ${end[0]}`;
    const parts = sentences(welsh);
    if (e.parts.length === 1) found.push([e.parts[0], welsh]);
    else if (parts.length === e.parts.length) e.parts.forEach((part, k) => found.push([part, parts[k]]));
    else {
      whole[e.source] = true; // the sentences do not line up, so the paragraph is one piece
      report.kept++;
      found.push([e.source, welsh]);
    }
  }

  const seen = new Map();
  const memory = { ...translationsOf(page).memory };
  for (const [en, cy] of found) {
    const key = keyOf(en);
    const clean = cy.replace(/\s+/g, " ").trim();
    if (!clean) continue;
    if (seen.has(key)) {
      if (seen.get(key) !== clean) report.clashes.push({ english: snippet(en), kept: seen.get(key), other: clean });
      continue;
    }
    seen.set(key, clean);
    report.paired++;
    if (key === keyOf(clean)) report.same++;
    const agreed = standardWelsh(en);
    if (agreed && keyOf(agreed) !== keyOf(clean)) report.differs.push({ english: snippet(en), agreed, found: clean });
    if (!agreed || keyOf(agreed) !== keyOf(clean)) {
      delete memory[en];
      memory[key] = clean;
    }
  }
  eUnits.forEach((u, i) => { if (!pairedE.has(i)) report.noWelsh.push(snippet(u.source)); });
  wUnits.forEach((u, j) => { if (!pairedW.has(j)) report.noEnglish.push(snippet(u.source)); });

  // the web addresses that are different in the Welsh page
  const links = { ...translationsOf(page).links };
  const paired = pairLinks(english, welshPage);
  const taken = new Map();
  report.links = 0;
  report.linkClashes = [];
  report.brokenLinks = [];
  for (const [eEl, wEl] of paired.pairs) {
    const from = addressOf(eEl);
    const to = addressOf(wEl);
    if (from === to) continue;
    if (taken.has(from)) {
      if (taken.get(from) !== to) report.linkClashes.push({ english: from, kept: taken.get(from), other: to });
      continue;
    }
    taken.set(from, to);
    links[from] = to;
    report.links++;
    if (looksBroken(to)) report.brokenLinks.push(to);
  }
  // two or more changed links in one sentence could have been swapped by Welsh word order
  for (const u of eUnits) {
    if (u.type !== "run") continue;
    const changed = u.tokens.filter((el) => el && tagOf(el) === "a" && taken.has(addressOf(el)));
    if (changed.length > 1) for (const part of u.parts) unsure.set(keyOf(part), "This sentence has more than one Welsh link. Check each goes to the right place.");
  }

  const review = { ...translationsOf(page).review };
  for (const [en] of found) delete review[keyOf(en)];
  for (const [key, why] of unsure) if (key in memory) review[key] = why;
  report.unsure = Object.keys(review).length;
  const unplaced = wUnits.filter((u, j) => !pairedW.has(j)).map((u) => u.source.replace(TAG, "").replace(/\s+/g, " ").trim()).filter(Boolean);

  const next = syncBaseline({ ...page, translations: { ...translationsOf(page), memory, whole, links, review, unplaced } }, opts, { all: true });
  for (const [en, cy] of found) if (cy.trim() && checkTags(en, cy.replace(/\s+/g, " ").trim())) report.tagProblems.push(snippet(en));
  return { page: next, report };
}
