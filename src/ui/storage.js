// Autosave to the browser (localStorage) plus Save/Load project as a file.
// Everything is wrapped in try/catch: storage can be blocked or full, and the
// builder must work without it.
import { BUILDER_VERSION } from "../changelog/index.js";

const KEY = "gwella-builder:v1";

function read() {
  try { return JSON.parse(localStorage.getItem(KEY)) || { blocks: {}, prefs: {} }; }
  catch (e) { return { blocks: {}, prefs: {} }; }
}

function write(data) {
  try { localStorage.setItem(KEY, JSON.stringify(data)); return true; }
  catch (e) { return false; }
}

const listeners = [];
export const onSaved = (fn) => listeners.push(fn);
const notify = (ok) => listeners.forEach((fn) => fn(ok));

export const getBlockState = (id) => read().blocks?.[id] || null;
export const getPref = (name, fallback) => read().prefs?.[name] ?? fallback;

export function setBlockState(id, state) {
  const data = read();
  data.blocks = data.blocks || {};
  data.blocks[id] = state;
  notify(write(data));
}

export function setPref(name, value) {
  const data = read();
  data.prefs = data.prefs || {};
  data.prefs[name] = value;
  if (!write(data)) notify(false); // only a failure is worth telling anyone about
}

export function clearBlockState(id) {
  const data = read();
  if (data.blocks) delete data.blocks[id];
  write(data);
}

export function clearAll() {
  try { localStorage.removeItem(KEY); } catch (e) { /* ignore */ }
}

// ---- saving on the way out ------------------------------------------------
// Edits are saved a moment after typing stops. If the tab is closed or hidden in that moment, the last
// edit would be lost, so each block registers a "save now" function that is called as the page goes away.
const flushers = new Set();
export const registerFlush = (fn) => flushers.add(fn);
export const flushAll = () => flushers.forEach((fn) => fn());

// ---- undo for "Load project" and "Reset everything" -------------------------
// Both replace everything. The old work is kept aside until the next replace, and the page offers Undo
// after it reloads (the pending message survives the reload in sessionStorage).
const UNDO_KEY = "gwella-builder:undo";
const PENDING_KEY = "gwella-builder:undo-message";

export function stashForUndo(message) {
  try {
    localStorage.setItem(UNDO_KEY, JSON.stringify({ raw: localStorage.getItem(KEY) }));
    sessionStorage.setItem(PENDING_KEY, message);
  } catch (e) { /* storage blocked: the confirmation already warned them */ }
}

// The message to show with an Undo button (once), or null.
export function takePendingUndo() {
  try {
    const message = sessionStorage.getItem(PENDING_KEY);
    sessionStorage.removeItem(PENDING_KEY);
    return message && localStorage.getItem(UNDO_KEY) ? message : null;
  } catch (e) { return null; }
}

// Puts the stashed work back. Returns true if there was something to put back.
export function undoLastReplace() {
  try {
    const stash = JSON.parse(localStorage.getItem(UNDO_KEY));
    if (!stash) return false;
    if (stash.raw === null) localStorage.removeItem(KEY); else localStorage.setItem(KEY, stash.raw);
    localStorage.removeItem(UNDO_KEY);
    return true;
  } catch (e) { return false; }
}

// ---- project files ---------------------------------------------------------
export function exportProject() {
  const data = read();
  return JSON.stringify({ app: "gwella-page-builder", builderVersion: BUILDER_VERSION, savedAt: new Date().toISOString(), blocks: data.blocks || {}, prefs: data.prefs || {} }, null, 2);
}

function parseProject(text) {
  let obj;
  try { obj = JSON.parse(text); } catch (e) { return { error: "That file isn't a saved project. Choose a file you saved with “Save project to a file”." }; }
  if (!obj || obj.app !== "gwella-page-builder" || typeof obj.blocks !== "object") return { error: "That file isn't a Gwella page builder project. Choose a file you saved with “Save project to a file”." };
  return { obj };
}

// Checks a project file without loading it. Returns an error message, or null if it looks fine.
export const checkProject = (text) => parseProject(text).error || null;

// Returns an error message, or null on success.
export function importProject(text) {
  const { obj, error } = parseProject(text);
  if (error) return error;
  return write({ blocks: obj.blocks, prefs: obj.prefs || {} }) ? null : "Couldn't store the project in this browser. Your current work has not been changed.";
}

// Waits until calls stop for `ms`, then runs once. `.flush()` runs a waiting call straight away.
export function debounce(fn, ms) {
  let timer = null;
  let waiting = null;
  const run = (...args) => {
    clearTimeout(timer);
    waiting = args;
    timer = setTimeout(() => { timer = null; const a = waiting; waiting = null; fn(...a); }, ms);
  };
  run.flush = () => {
    if (timer === null) return;
    clearTimeout(timer);
    timer = null;
    const a = waiting;
    waiting = null;
    fn(...a);
  };
  return run;
}
