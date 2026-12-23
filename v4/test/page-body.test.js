// The one rule outside #page-container: pages made from the template get no body margin and a white body.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const css = fs.readFileSync(path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../dist/ytd-template.css"), "utf8");

test("template pages get a white body with no margin, and the rule is specific enough to beat the platform's `[dir] body`", () => {
  const rule = css.match(/body:has\(#page-container\)\s*\{([^}]*)\}/)?.[1] ?? "";
  assert.match(rule, /margin:\s*0/);
  assert.match(rule, /background-color:\s*#fff/);
  assert.doesNotMatch(rule, /!important/, "the id inside :has() already outranks the platform rule");
});

test("the page container has no top margin: the platform header takes its own space", () => {
  assert.doesNotMatch(css, /margin-top:\s*var\(--thinqi-navbar-height/);
});

test("the platform's `font: inherit` reset is undone inside the page: bold, italic, sub/superscript and heading sizes come back", () => {
  const inPage = css.slice(css.indexOf("#page-container {"));
  assert.match(inPage, /strong,\s*b\s*\{\s*font-weight: bolder/);
  assert.match(inPage, /em,\s*cite,[^{]*\{\s*font-style: italic/);
  assert.match(inPage, /sub,\s*sup,\s*small\s*\{\s*font-size: smaller/);
  assert.match(inPage, /h3 \{ font-size: var\(--heading-3\);/);
});

test("the Programme links bar stays on one line when its labels are longer (Welsh), and a row left over after a wrap is centred", () => {
  const list = css.match(/#page-container \.subnav--sticky \.subnav__list\s*\{([^}]*)\}/)?.[1] ?? "";
  assert.match(list, /justify-content:\s*space-evenly/, "each row is spread across the band, so a lone link is centred, not left");
  const wide = css.match(/@media \(min-width: 1025px\)\s*\{\s*(?:\/\*[^*]*\*\/\s*)?#page-container \.subnav--sticky \.subnav__list\.standard-container\s*\{([^}]*)\}/)?.[1] ?? "";
  assert.match(wide, /width:\s*max-content/);
  assert.match(wide, /min-width:\s*860px/, "never narrower than before");
  assert.match(wide, /max-width:\s*100%/);
});

test("numbered cards fill their single column at 768px and under: the 210px cap on the grid's cards is overridden there, after the base rule", () => {
  const base = css.indexOf("#page-container .card-grid--numbered > .card {");
  const over = css.indexOf("#page-container .card-grid--numbered > .card {", base + 1);
  assert.ok(base > 0 && over > base, "an override follows the base rule");
  assert.match(css.slice(over, over + 200), /max-width:\s*none/);
  assert.match(css.slice(base, base + 100), /max-width:\s*210px/, "the base cap is unchanged");
  const query = css.lastIndexOf("@media (max-width: 768px)", over);
  assert.ok(query > base && !css.slice(query, over).includes("\n}\n"), "the override sits inside the 768px query");
});
