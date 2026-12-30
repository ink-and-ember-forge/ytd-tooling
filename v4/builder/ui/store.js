// The builder's state: the page, what is selected, and the undo history. Saves itself in this browser under its own key
// (not the version 3 builder's), and can save to and load from a file.
import { SCHEMA, findNode } from "../core/page.js";

// The Homepage once had its own journey links and link bar. The shared footer replaces them.
const OLD_FOOTER_BLOCKS = ["home-journey", "home-bar"];
export function upgrade(page) {
  if (!page.children.some((n) => OLD_FOOTER_BLOCKS.includes(n.type))) return page;
  return { ...page, footer: true, children: page.children.filter((n) => !OLD_FOOTER_BLOCKS.includes(n.type)) };
}

export const STORAGE_KEY = "ytd-v4-builder:project";
const MAX_UNDO = 100;
const MERGE_MS = 1000; // typing in one field is one undo step, not one per letter

export function createStore(storage = globalThis.localStorage) {
  let page = null;
  let selection = "page"; // "page" (the settings) or a block's uid
  let past = [];
  let future = [];
  let lastKey = null;
  let lastAt = 0;
  const subscribers = new Set();
  const emit = (type, detail = {}) => subscribers.forEach((fn) => fn(type, detail));

  const persist = () => {
    try {
      page ? storage?.setItem(STORAGE_KEY, JSON.stringify({ app: "ytd-v4-builder", schema: SCHEMA, savedAt: Date.now(), page })) : storage?.removeItem(STORAGE_KEY);
    } catch { /* storage full or blocked: the work is still in the page */ }
  };
  const keepSelectionValid = () => {
    if (selection !== "page" && !(page && findNode(page, selection))) selection = "page";
  };

  const store = {
    get page() { return page; },
    get selection() { return selection; },
    get canUndo() { return past.length > 0; },
    get canRedo() { return future.length > 0; },
    subscribe(fn) { subscribers.add(fn); return () => subscribers.delete(fn); },

    // Start from a page (a new one, a loaded file, or what was saved last time). Clears the undo history.
    open(next, sel = "page") {
      next = upgrade(next);
      // Programmes saved before there were three kinds of Applications had a tick box for "open all year".
      next = { ...next, children: next.children.map((n) => (n.type === "pathway" && !n.values.applications ? { ...n, values: { ...n.values, applications: n.values.openAllYear ? "open" : "date" } } : n)) };
      page = next; selection = sel; past = []; future = []; lastKey = null;
      keepSelectionValid(); persist(); emit("page", { source: "open" }); emit("selection");
    },
    // Change the page. `fn` gets the page and returns a new one. `key` merges rapid edits of one field into one undo step.
    apply(fn, { key = null, source = "app" } = {}) {
      const next = fn(page);
      if (next === page) return;
      const now = Date.now();
      if (!(key && key === lastKey && now - lastAt < MERGE_MS)) {
        past.push(page);
        if (past.length > MAX_UNDO) past.shift();
      }
      lastKey = key; lastAt = now; future = [];
      page = next; keepSelectionValid(); persist();
      emit("page", { source });
    },
    undo() {
      if (!past.length) return;
      future.push(page); page = past.pop(); lastKey = null;
      keepSelectionValid(); persist(); emit("page", { source: "undo" }); emit("selection");
    },
    redo() {
      if (!future.length) return;
      past.push(page); page = future.pop(); lastKey = null;
      keepSelectionValid(); persist(); emit("page", { source: "undo" }); emit("selection");
    },
    select(next) {
      if (next === selection) return;
      selection = next; lastKey = null; emit("selection");
    },
    // What was saved in this browser last time, or null.
    saved() {
      try {
        const data = JSON.parse(storage?.getItem(STORAGE_KEY) ?? "null");
        return data?.app === "ytd-v4-builder" && data.page ? data.page : null;
      } catch { return null; }
    },
    // When that was (a time in milliseconds), or null if it was saved before the time was kept.
    savedAt() {
      try { return JSON.parse(storage?.getItem(STORAGE_KEY) ?? "null")?.savedAt ?? null; } catch { return null; }
    },
    toFile(of = page) { return JSON.stringify({ app: "ytd-v4-builder", schema: SCHEMA, page: of }, null, 2); },
  };
  return store;
}

// Reads a project file. Returns the page, or throws an Error whose message says what to do.
export function pageFromFile(text) {
  let data;
  try { data = JSON.parse(text); } catch { throw new Error("That file isn't a page from this builder. Choose a file you saved with Save to a file."); }
  if (data?.app !== "ytd-v4-builder" || !data.page) throw new Error("That file isn't a page from this builder. Choose a file you saved with Save to a file.");
  if (data.schema > SCHEMA) throw new Error("That file was saved by a newer version of the builder. Reload this page and try again.");
  return data.page;
}
