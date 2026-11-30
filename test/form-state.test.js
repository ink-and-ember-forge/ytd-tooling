// Saved form state is matched by field id, so a release that changes a block's fields can't shift
// one field's saved text into another (see src/ui/form-state.js).
import { test } from "node:test";
import assert from "node:assert/strict";
import { parseHTML } from "linkedom";

const { document, Event } = parseHTML("<html><body></body></html>");
globalThis.document = document;
globalThis.Event = Event;
const { snapshotForm, restoreForm } = await import("../src/ui/form-state.js");

// A tiny form made of text fields, each with a field id and one control named after it.
function form(ids) {
  return ids.map((id) => {
    const wrap = document.createElement("div");
    wrap.className = "field";
    wrap.dataset.fieldId = id;
    const input = document.createElement("input");
    input.type = "text";
    input.className = id + "-input";
    wrap.appendChild(input);
    return wrap;
  });
}
const valueOf = (wrap) => wrap.querySelector("input").value;

test("a snapshot is version 2 and keyed by field id", () => {
  const els = form(["title", "caption"]);
  els[0].querySelector("input").value = "My title";
  const state = snapshotForm(els);
  assert.equal(state.v, 2);
  assert.deepEqual(Object.keys(state.fields), ["title", "caption"]);
  assert.equal(state.fields.title.c[0].v, "My title");
});

test("a field added in front of the others doesn't shift the saved text", () => {
  const before = form(["title", "caption"]);
  before[0].querySelector("input").value = "My title";
  before[1].querySelector("input").value = "My caption";
  const saved = snapshotForm(before);

  const after = form(["intro", "title", "caption"]); // a later release adds a field at the front
  assert.equal(restoreForm(after, saved), true);
  assert.deepEqual(after.map(valueOf), ["", "My title", "My caption"]);
});

test("a saved field that no longer exists is ignored", () => {
  const before = form(["title", "old"]);
  before[1].querySelector("input").value = "gone";
  const after = form(["title"]);
  assert.equal(restoreForm(after, snapshotForm(before)), true);
  assert.equal(valueOf(after[0]), "");
});

test("a control whose name changed is skipped, not filled with the wrong value", () => {
  const before = form(["title"]);
  before[0].querySelector("input").value = "My title";
  const saved = snapshotForm(before);
  const after = form(["title"]);
  after[0].querySelector("input").className = "something-else"; // the widget was rebuilt
  restoreForm(after, saved);
  assert.equal(valueOf(after[0]), "");
});

test("an old (version 1) save is restored only when the number of fields is the same", () => {
  const legacy = { v: 1, fields: [{ c: [{ v: "A" }] }, { c: [{ v: "B" }] }] };
  const same = form(["title", "caption"]);
  assert.equal(restoreForm(same, legacy), true);
  assert.deepEqual(same.map(valueOf), ["A", "B"]);

  const changed = form(["intro", "title", "caption"]);
  assert.equal(restoreForm(changed, legacy), false);
  assert.deepEqual(changed.map(valueOf), ["", "", ""]);
});

test("nothing usable to restore says so", () => {
  const els = form(["title"]);
  for (const bad of [null, undefined, {}, { v: 2 }, { fields: null }]) assert.equal(restoreForm(els, bad), false);
});
