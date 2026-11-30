// Reads and restores a block form generically, from the DOM itself, so every
// field type (and any future one) gets autosave, reset and undo without
// per-type code. State shape (version 2):
//   { v: 2, fields: { <field id>: { n?: number of list items, c: [control values in DOM order], q?: rich-text delta, g?: grid size } } }
// Fields are saved under their id, so adding, removing or reordering fields in a later release can't
// push one field's saved text into another. Each saved control also carries a name (`n`, its first CSS
// class), and a control whose name no longer matches is skipped, not filled with the wrong value.
// Version 1 (a plain array of fields, in order) is still read, but only when the form has the same number of fields.
//
// "Controls" are the form inputs inside the field, excluding the rich-text editor's own.

const controlsOf = (wrap) =>
  Array.from(wrap.querySelectorAll("input, select, textarea")).filter((el) => !el.closest(".ql-toolbar, .ql-container, .rich-text-editor"));

const itemsOf = (wrap) => wrap.querySelectorAll(".item-cards > .item-card, .bullet-rows > .bullet-row");

// A control's name: its first CSS class, else its type.
const nameOf = (el) => (el.className || "").split(/\s+/)[0] || el.type || el.tagName.toLowerCase();

export function snapshotField(wrap) {
  const state = { c: controlsOf(wrap).map((el) => (el.type === "checkbox" ? { n: nameOf(el), k: el.checked } : { n: nameOf(el), v: el.value })) };
  if (wrap.querySelector(".item-add, .bullet-add")) state.n = itemsOf(wrap).length;
  if (wrap._quillInstance) state.q = wrap._quillInstance.getContents().ops;
  if (wrap._tableGrid) state.g = wrap._tableGrid.size(); // a grid is restored to its saved size before its cells
  return state;
}

export function snapshotForm(fieldEls) {
  const fields = {};
  fieldEls.forEach((wrap, i) => { fields[wrap.dataset.fieldId || "field-" + i] = snapshotField(wrap); });
  return { v: 2, fields };
}

function setControl(el, saved) {
  if (!saved) return;
  if (saved.n && saved.n !== nameOf(el)) return; // the form changed since this was saved: leave the control as it is
  if (el.type === "checkbox") el.checked = !!saved.k;
  else if ("v" in saved) {
    // A select only takes values it has; ignore stale ones.
    if (el.tagName === "SELECT" && !Array.from(el.options).some((o) => o.value === saved.v)) return;
    el.value = saved.v;
  }
  // Lets visibility rules (media type, "separate image", card style) react.
  el.dispatchEvent(new Event("change", { bubbles: true }));
}

export function restoreField(wrap, state) {
  if (!state) return;
  if (typeof state.n === "number") {
    const add = wrap.querySelector(".item-add, .bullet-add");
    let items = itemsOf(wrap);
    for (let i = items.length; i < state.n; i++) add.click();
    items = itemsOf(wrap);
    for (let i = items.length - 1; i >= state.n; i--) items[i].remove();
  }
  if (state.g && wrap._tableGrid) wrap._tableGrid.resize(state.g.r, state.g.c);
  const controls = controlsOf(wrap);
  (state.c || []).forEach((saved, i) => controls[i] && setControl(controls[i], saved));
  if (wrap._quillInstance && state.q) wrap._quillInstance.setContents(state.q, "silent");
}

// Returns true if saved values were put back, false if there was nothing usable to restore.
export function restoreForm(fieldEls, state) {
  if (!state || typeof state.fields !== "object" || state.fields === null) return false;
  if (Array.isArray(state.fields)) {
    // Version 1: matched by position. Only safe when the form still has the same number of fields.
    if (state.fields.length !== fieldEls.length) return false;
    fieldEls.forEach((wrap, i) => restoreField(wrap, state.fields[i]));
    return true;
  }
  fieldEls.forEach((wrap, i) => restoreField(wrap, state.fields[wrap.dataset.fieldId || "field-" + i]));
  return true;
}

// Copies every control value from one list item to another (used by "Duplicate").
export function copyControls(from, to) {
  const a = controlsOf(from), b = controlsOf(to);
  a.forEach((el, i) => {
    if (!b[i]) return;
    if (el.type === "checkbox") b[i].checked = el.checked; else b[i].value = el.value;
    b[i].dispatchEvent(new Event("change", { bubbles: true }));
  });
}
