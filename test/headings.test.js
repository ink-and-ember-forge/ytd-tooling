// Heading order. A block's code may only contain headings that are justified, so a page built from blocks
// cannot skip levels by accident. See docs/STYLEGUIDE.md and src/lib/headings.js.
import "./setup.js";
import test from "node:test";
import assert from "node:assert/strict";
import { BLOCK_LIST } from "../src/blocks/index.js";
import { FIXTURES } from "./fixtures.js";
import { headingLevels, headingAdvice } from "../src/lib/headings.js";

// Headings a block makes by itself. Everything else may only carry the headings the editor typed into a rich-text field.
const OWN = { section: [2], "at-a-glance": [2], accordion: [3, 4, 5] };

const strings = (v) => typeof v === "string" ? [v] : v && typeof v === "object" ? Object.values(v).flatMap(strings) : [];
const sorted = (a) => [...a].sort((x, y) => x - y);

test("every block's code has only headings it is allowed to make", () => {
  const problems = [];
  for (const block of BLOCK_LIST) {
    for (const [name, values] of Object.entries(FIXTURES[block.id] || {})) {
      const got = headingLevels(block.generateHTML(values));
      const typed = headingLevels(strings(values).join("\n"));
      const own = OWN[block.id];
      const extra = own ? got.filter((l) => !own.includes(l)) : got.filter((l) => !typed.includes(l));
      if (extra.length) problems.push(`${block.id}/${name} makes heading level(s) ${sorted(extra).join(", ")} that nobody asked for`);
      if (!own && got.length > typed.length) problems.push(`${block.id}/${name} makes more headings (${got.length}) than the editor typed (${typed.length})`);
    }
  }
  assert.deepEqual(problems, []);
});

test("a tile or card that is a button or a link is plain text, not a heading", () => {
  for (const [id, variant] of [["icon-toggle", null], ["nav-cards", "numbered"]]) {
    const block = BLOCK_LIST.find((b) => b.id === id);
    for (const [name, values] of Object.entries(FIXTURES[id])) {
      if (variant && name !== variant) continue;
      assert.deepEqual(headingLevels(block.generateHTML(values)), [], `${id}/${name}`);
    }
  }
});

test("no block's own code skips a level or makes a level 1 heading", () => {
  for (const block of BLOCK_LIST) for (const [name, values] of Object.entries(FIXTURES[block.id] || {})) {
    assert.deepEqual(headingAdvice(block.generateHTML(values)).warnings, [], `${block.id}/${name}`);
  }
});

test("headingAdvice reminds about what must sit above, and flags a skipped level", () => {
  assert.equal(headingAdvice("<p>no headings</p>").note, "");
  assert.match(headingAdvice("<h3>A</h3>").note, /level 3.*level 2 heading \(a Section title\)/);
  assert.match(headingAdvice("<h4 class=\"x\">A</h4>").note, /level 3 heading/);
  assert.match(headingAdvice("<h2>A</h2>").note, /straight under the page title/);
  assert.equal(headingAdvice("<h3>A</h3><h4>B</h4><h3>C</h3>").warnings.length, 0);
  assert.match(headingAdvice("<h3>A</h3><h5>B</h5>").warnings[0], /jumps from a level 3 .* level 5/);
  assert.match(headingAdvice("<h1>A</h1>").warnings[0], /level 1/);
});
