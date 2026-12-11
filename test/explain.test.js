// The Explain tab's teaching content is checked against the REAL generated output,
// so an explanation can't quietly go stale when a block changes.
import "./setup.js";
import test from "node:test";
import assert from "node:assert/strict";
import { BLOCKS } from "../src/blocks/index.js";
import { analyse, analyseCSS, analyseJS, styledElements, attributeNote, validateExplain, GLOSSARY } from "../src/explain/engine.js";
import { splitCSS, splitJS } from "../src/lib/code-chunks.js";
import { FIXTURES } from "./fixtures.js";

const withExplain = Object.values(BLOCKS).filter((b) => b.explain);

// Fixtures lack a couple of things real output has (the new-tab icon, emphasis, ordered lists):
// these samples make sure those parts are exercised too.
const EXTRA = {
  "image-text-section": [{
    media: { type: "image", imageUrl: "https://example.org/a.png", imageAlt: "", imageSize: "large", videoUrl: "" },
    content: '<h3>Hi</h3><p>Some <em>stressed</em> and <strong>bold</strong> words, <a href="/x" target="_blank">a link <i class="fa-solid fa-up-right-from-square"></i></a>.</p><ol><li>One</li></ol><ul><li>Two</li></ul>',
  }],
};

// The same extras for the blocks that hold your own text: a link that opens a new tab, and a numbered list.
const TEXT_EXTRA = '<p>See <a href="/x" target="_blank">a link <i class="fa-solid fa-up-right-from-square"></i></a>.</p><ol><li>One</li></ol>';
for (const id of ["flex-section", "two-column", "hero-text"]) EXTRA[id] = [{ ...Object.values(FIXTURES[id])[0], content: TEXT_EXTRA }];

const outputs = (block) => {
  const all = Object.values(FIXTURES[block.id] || {}).concat(EXTRA[block.id] || []);
  return all.map((values) => block.generateHTML(values));
};

test("every block has an explain.json", () => {
  const missing = Object.values(BLOCKS).filter((b) => !withExplain.includes(b)).map((b) => b.id);
  assert.deepStrictEqual(missing, []);
});

for (const block of withExplain) {
  test(`explain.json is well-formed: ${block.id}`, () => {
    assert.deepEqual(validateExplain(block.explain), []);
  });

  test(`every element a ${block.id} block produces is explained`, () => {
    for (const html of outputs(block)) {
      const a = analyse(html, block.explain);
      assert.ok(a, "HTML must line up with the DOM");
      a.partOf.forEach((part, i) => assert.ok(part >= 0, `element ${i} <${a.map.elements[i].tag} class="${a.map.elements[i].attrs.class || ""}"> has no part. Add one to explain.json`));
    }
  });

  test(`every part of ${block.id}'s explain.json matches something real (no stale selectors)`, () => {
    const used = new Set();
    for (const html of outputs(block)) analyse(html, block.explain).partOf.forEach((p) => used.add(p));
    block.explain.parts.forEach((p, i) => assert.ok(used.has(i), `part "${p.label}" (${p.selector}) matches nothing in any fixture. Is the selector stale?`));
  });

  test(`every attribute ${block.id} outputs has a plain-English note`, () => {
    const missing = new Set();
    for (const html of outputs(block)) {
      const { map } = analyse(html, block.explain);
      map.elements.forEach((e) => Object.keys(e.attrs).forEach((name) => { if (!attributeNote(name, block.explain)) missing.add(name); }));
    }
    assert.deepEqual([...missing], [], "add these to the block's explain.json \"attributes\", or to src/explain/glossary.json if every block could use them");
  });
}

// ---- the CSS and JS notes ----------------------------------------------------------------
for (const block of withExplain) {
  if (block.css) {
    test(`every style rule ${block.id} has is explained`, () => {
      const { rules, partOf } = analyseCSS(block.css, block.explain);
      rules.forEach((r, i) => { if (r.hasDeclarations) assert.ok(partOf[i] >= 0, `the rule "${r.context.join(" ")} ${r.resolved}" has no part. Add one to "css" in explain.json`); });
    });
    test(`every css part of ${block.id}'s explain.json matches a real rule (no stale patterns)`, () => {
      const { partOf } = analyseCSS(block.css, block.explain);
      (block.explain.css || []).forEach((p, i) => assert.ok(partOf.includes(i), `css part "${p.label}" (${p.match}) matches no rule. Is it stale?`));
    });
  } else test(`${block.id} has no CSS, so it has no css notes`, () => assert.ok(!block.explain.css));
  if (block.js) {
    test(`every function ${block.id} has is explained`, () => {
      const { functions, partOf } = analyseJS(block.js, block.explain);
      assert.ok(functions.length > 0, "no functions found in the JS");
      functions.forEach((f, i) => assert.ok(partOf[i] >= 0, `the function ${f.name} has no part. Add one to "js" in explain.json`));
    });
    test(`every js part of ${block.id}'s explain.json matches a real function (no stale patterns)`, () => {
      const { partOf } = analyseJS(block.js, block.explain);
      (block.explain.js || []).forEach((p, i) => assert.ok(partOf.includes(i), `js part "${p.label}" (${p.match}) matches no function. Is it stale?`));
    });
  } else test(`${block.id} has no JS, so it has no js notes`, () => assert.ok(!block.explain.js));
}

test("splitting CSS and JS loses nothing: a rule's own pieces plus the rules inside it are its whole text", () => {
  for (const block of withExplain) {
    if (block.css) splitCSS(block.css).forEach((r) => {
      const children = splitCSS(block.css).filter((c) => c.parent === r.id);
      const own = r.segments.reduce((n, [a, b]) => n + (b - a), 0);
      assert.equal(own + children.reduce((n, c) => n + (c.end - c.start), 0) + (r.text.length - (r.end - r.start)), r.text.length, `${block.id}: ${r.selector}`);
    });
    if (block.js) splitJS(block.js).forEach((f) => assert.ok(f.text.startsWith("function ") && f.text.endsWith("}"), `${block.id}: ${f.name}`));
  }
});

test("CSS nesting is worked out: &, children, lists and @media", () => {
  const rules = splitCSS(`.a, .b { color: red; &:hover { color: blue; } .c { margin: 0; @media (max-width: 1px) { margin: 1px; } } > img { width: 1px; } }`);
  const keys = rules.filter((r) => r.hasDeclarations).map((r) => (r.context.length ? r.context.join(" ") + " | " : "") + r.resolved);
  assert.deepEqual(keys, [".a, .b", ".a:hover, .b:hover", ".a .c, .b .c", "@media (max-width: 1px) | .a .c, .b .c", ".a > img, .b > img"]);
});

test("braces inside comments and strings do not confuse the splitter", () => {
  const rules = splitCSS(`/* } { */ .a::before { content: "}"; } .b { color: red; }`);
  assert.deepEqual(rules.filter((r) => r.hasDeclarations).map((r) => r.resolved), [".a::before", ".b"]);
  assert.deepEqual(splitJS(`function a(x) { if (x === "}") { return 1; } // }\n return 2; }\nfunction b() {}`).map((f) => f.name), ["a", "b"]);
});

test("a style rule can say which parts of the block's HTML it styles", () => {
  const accordion = Object.values(BLOCKS).find((b) => b.id === "accordion");
  const html = outputs(accordion)[0];
  const rule = splitCSS(accordion.css).find((r) => r.resolved === ".accordion .accordion-button:hover .accordion-button-text");
  const { partOf, map } = analyse(html, accordion.explain);
  const labels = styledElements(rule, html).map((i) => accordion.explain.parts[partOf[i]].label);
  assert.ok(labels.length > 0 && labels.every((l) => l === "The title text"), labels.join());
  assert.ok(map.elements.length > 0);
});

test("the shared glossary has notes for the attributes blocks commonly use", () => {
  for (const name of ["class", "id", "href", "src", "alt", "target", "rel", "aria-*", "data-bs-*"]) assert.ok(GLOSSARY[name], name);
});

test("validateExplain catches a broken file", () => {
  assert.ok(validateExplain({ parts: [{ selector: "((", label: "x", what: "y" }] }).some((e) => /not a valid selector/.test(e)));
  assert.ok(validateExplain({ parts: [{ selector: ".a", label: "", what: "y" }] }).some((e) => /missing "label"/.test(e)));
  assert.ok(validateExplain({}).length > 0);
});
