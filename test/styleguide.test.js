// Checks the parts of docs/STYLEGUIDE.md that a machine can check: banned phrases, code names in prose,
// sentence length, the tooltip rule, plain labels for every changelog type, and that the process docs still
// point at the guide. If you change a rule in the guide, change it here in the same commit.
//
// A failure here means some words a person reads break the guide. Fix the words, not the test.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { BLOCK_LIST } from "../src/blocks/index.js";
import { FIXTURES } from "./fixtures.js";
import { CHANGELOG } from "../src/changelog/index.js";
import { CHANGE_TYPES, CHANGE_ACTIONS } from "../src/changelog/checker.js";
import { PLAIN_TYPE, PLAIN_TYPE_HELP, PLAIN_ACTION } from "../src/ui/plain-labels.js";
import { buildTours } from "../src/ui/tours.js";
import glossary from "../src/explain/glossary.json" with { type: "json" };

const read = (p) => fs.readFileSync(new URL("../" + p, import.meta.url), "utf8");

// ---- the rules -----------------------------------------------------------------
const MAX_WORDS = 30;          // rule 1: never past 30 words in a sentence
const MAX_WORDS_DEEP = 45;     // "deep" notes are for developers, so they get more room
const MAX_FIRST_SENTENCE = 110; // the first sentence of a description is the tab's tooltip
const MAX_LABEL_WORDS = 10;    // rule 8: a label is a few words; the rest goes in help
const BANNED_PHRASES = [
  [/so nothing was generated/i, "Say \"Nothing to generate yet. …\" instead (guide: Warnings)."],
];
const BANNED_WORDS = [
  [/\bids?\b/i, "Say \"name\" instead of \"id\", or put `id` in backticks next to a plain explanation."],
  [/\bmarkup\b/i, "Say \"code\"."],
  [/\brender(s|ed|ing)?\b/i, "Say \"shows\" or \"turns into\"."],
  [/\butili[sz]e\b/i, "Say \"use\"."],
  [/\bleverage\b/i, "Say \"use\"."],
  [/\bwhilst\b/i, "Say \"while\"."],
  [/\bsimply\b/i, "Cut it. If it were simple, you wouldn't need to say so."],
  [/ — |—/, "Use a full stop or a colon instead of an em dash."],
];
// Block ids with a hyphen are code names (image-text-section). Say the tab name instead.
const CODE_NAMES = BLOCK_LIST.map((b) => b.id).filter((id) => id.includes("-"));

// ---- helpers -------------------------------------------------------------------
const entities = (s) => s.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&").replace(/&quot;/g, '"');
// Prose only: the code samples in a guide are meant to show real code, so they are left out.
// A code sample or code word counts as one word ("code"), so the sentence around it still reads like a sentence.
// The end of a heading, paragraph or list item is marked "¶": it ends a sentence even without a full stop.
const proseOfHtml = (html) => entities(html.replace(/<\/(h[1-6]|p|li|summary|div|pre)>/g, "$&¶").replace(/<pre[\s\S]*?<\/pre>/g, " code ").replace(/<code[\s\S]*?<\/code>/g, "code").replace(/<[^>]+>/g, " ")).replace(/\s+/g, " ").trim();
const proseOfText = (s) => String(s).replace(/`[^`]*`/g, "code").replace(/\s+/g, " ").trim(); // `code` in explain notes
// Two letters before the full stop, so "e.g." and "3.4.1" don't end a sentence.
const sentencesOf = (s) => s.split(/¶|(?<=[a-zA-Z)”’"]{2}[.!?])\s+(?=[A-Z“"])/).map((x) => x.trim()).filter(Boolean);
const wordsIn = (s) => s.split(/\s+/).filter(Boolean).length;

// Every piece of text a person reads for one block: { where, text, kind }
function textsOf(block) {
  const out = [];
  const add = (where, text, kind = "prose") => { if (text) out.push({ where: `${block.id}: ${where}`, text: String(text), kind }); };
  add("description", block.description);
  add("htmlOutputLabel", block.htmlOutputLabel);
  if (block.secondaryHTML) add("contents entry heading", block.secondaryHTML.label.replace(/<[^>]*>/g, "<tag>")); // the tag it names is code, shown on purpose
  const walk = (fields) => fields.forEach((f) => {
    add(`field "${f.id}" label`, f.label, "label");
    add(`field "${f.id}" help`, f.help);
    add(`field "${f.id}" placeholder`, f.placeholder, "placeholder");
    (f.options || []).forEach((o) => add(`field "${f.id}" option "${o.value}"`, o.label, "label"));
  });
  walk(block.fields);
  // Warnings come from running the generator on the fixtures (test/fixtures.js) and on an empty form.
  for (const values of Object.values(FIXTURES[block.id] || {})) {
    try { (block.warnings ? block.warnings(values) : []).forEach((w) => add("warning", w)); } catch (e) { /* a fixture may be partial */ }
  }
  if (block.guide) add("How it works page", proseOfHtml(block.guide), "guide");
  if (block.explain) {
    add("Explain intro", proseOfText(block.explain.intro));
    block.explain.parts.forEach((p) => {
      add(`Explain "${p.label}" label`, p.label, "label");
      add(`Explain "${p.label}" what`, proseOfText(p.what));
      add(`Explain "${p.label}" how`, proseOfText(p.how));
      add(`Explain "${p.label}" deep`, proseOfText(p.deep), "deep");
    });
    for (const kind of ["css", "js"]) (block.explain[kind] || []).forEach((p) => {
      add(`Explain ${kind} "${p.label}" label`, p.label, "label");
      add(`Explain ${kind} "${p.label}" what`, proseOfText(p.what));
      add(`Explain ${kind} "${p.label}" how`, proseOfText(p.how));
      add(`Explain ${kind} "${p.label}" deep`, proseOfText(p.deep), "deep");
    });
    Object.entries(block.explain.attributes || {}).forEach(([k, v]) => add(`Explain attribute ${k}`, proseOfText(v)));
  }
  return out;
}

function problemsIn({ where, text, kind }) {
  const found = [];
  for (const [re, advice] of BANNED_PHRASES) if (re.test(text)) found.push(`${where}: "${text.match(re)[0]}". ${advice}`);
  for (const [re, advice] of BANNED_WORDS) if (re.test(text)) found.push(`${where}: "${text.match(re)[0].trim()}". ${advice}`);
  for (const name of CODE_NAMES) if (text.includes(name)) found.push(`${where}: the code name "${name}". Use the name on the tab (see the block names table in docs/STYLEGUIDE.md).`);
  if (kind === "label" && wordsIn(text) > MAX_LABEL_WORDS) found.push(`${where}: a label of ${wordsIn(text)} words. Keep labels short and move the detail into \`help\`.`);
  if (kind !== "label" && kind !== "placeholder") {
    const limit = kind === "deep" ? MAX_WORDS_DEEP : MAX_WORDS;
    for (const s of sentencesOf(text)) if (wordsIn(s) > limit) found.push(`${where}: a sentence of ${wordsIn(s)} words (limit ${limit}): "${s.slice(0, 80)}…"`);
  }
  return found;
}

// ---- the tests -----------------------------------------------------------------
test("every block's text follows the style guide", () => {
  const problems = BLOCK_LIST.flatMap((b) => textsOf(b).flatMap(problemsIn));
  assert.deepEqual(problems, [], "\n" + problems.join("\n"));
});

test("a block description's first sentence works as the tab tooltip", () => {
  const problems = [];
  for (const b of BLOCK_LIST) {
    const first = sentencesOf(b.description)[0];
    if (first.length > MAX_FIRST_SENTENCE) problems.push(`${b.id}: the first sentence is ${first.length} characters (limit ${MAX_FIRST_SENTENCE}): "${first}"`);
    if (/e\.g\./.test(first)) problems.push(`${b.id}: the first sentence contains "e.g." and would be cut short as a tooltip`);
    if (!/[.!?”)]$/.test(first)) problems.push(`${b.id}: the first sentence doesn't end properly: "${first}"`);
  }
  assert.deepEqual(problems, [], "\n" + problems.join("\n"));
});

test("a block with a limit says so near the front of its description", () => {
  const icon = BLOCK_LIST.find((b) => b.id === "icon-toggle");
  assert.ok(icon.description.indexOf("only use one set") < 250, "the one-set-per-page rule must not hide where the text is cut off");
});

test("the shared Explain attribute notes follow the style guide", () => {
  const problems = Object.entries(glossary).filter(([k]) => !k.startsWith("_")).flatMap(([k, v]) => problemsIn({ where: `glossary ${k}`, text: proseOfText(v), kind: "prose" }));
  assert.deepEqual(problems, [], "\n" + problems.join("\n"));
});

test("the tour steps follow the style guide", () => {
  const tours = buildTours({ devMode: true, setRail() {} });
  const problems = [];
  for (const [view, steps] of Object.entries(tours)) {
    steps.forEach((step, i) => {
      problems.push(...problemsIn({ where: `tour ${view} step ${i + 1} title`, text: step.title, kind: "label" }));
      problems.push(...problemsIn({ where: `tour ${view} step ${i + 1}`, text: proseOfHtml(step.body), kind: "prose" }));
    });
  }
  assert.deepEqual(problems, [], "\n" + problems.join("\n"));
});

test("the changelog is written for editors: plain summaries, code only in the notes", () => {
  const problems = [];
  for (const rel of CHANGELOG.releases) {
    const texts = [{ where: `release ${rel.version} summary`, text: rel.summary }];
    rel.changes.forEach((c) => texts.push({ where: `${c.id} summary`, text: c.summary }));
    for (const { where, text } of texts) {
      if (/[<{]|class=|=".*"/.test(text)) problems.push(`${where}: code in a summary. Put tags and attributes in the notes.`);
      problems.push(...problemsIn({ where, text, kind: "prose" }));
      if (where.startsWith("release") && wordsIn(text) > 60) problems.push(`${where}: ${wordsIn(text)} words (limit 60). One sentence per main change.`);
    }
    rel.changes.forEach((c) => { if (c.notes) problems.push(...problemsIn({ where: `${c.id} notes`, text: c.notes.replace(/<[^>]*>/g, " "), kind: "prose" }).filter((p) => !/code name|"id"/.test(p))); }); // notes may quote the real attribute name, id
  }
  assert.deepEqual(problems, [], "\n" + problems.join("\n"));
});

test("every changelog type and action has a plain label (so a new one can't reach editors as jargon)", () => {
  for (const type of CHANGE_TYPES) {
    assert.ok(PLAIN_TYPE[type], `PLAIN_TYPE needs an entry for "${type}" (src/ui/plain-labels.js)`);
    assert.ok(PLAIN_TYPE_HELP[type], `PLAIN_TYPE_HELP needs an entry for "${type}"`);
  }
  for (const action of CHANGE_ACTIONS.filter((a) => a !== "none")) assert.ok(PLAIN_ACTION[action], `PLAIN_ACTION needs an entry for "${action}"`);
  for (const text of [...Object.values(PLAIN_TYPE), ...Object.values(PLAIN_TYPE_HELP), ...Object.values(PLAIN_ACTION)]) {
    assert.deepEqual(problemsIn({ where: `plain label "${text}"`, text, kind: "prose" }), []);
  }
});

test("label text written inside the form widgets (src/ui/fields.js) is short and plain", () => {
  const source = read("src/ui/fields.js");
  const problems = [];
  for (const m of source.matchAll(/<label[^>]*>([^<]+)<\/label>/g)) {
    const text = m[1].trim();
    problems.push(...problemsIn({ where: `fields.js label "${text}"`, text, kind: "label" }));
  }
  for (const m of source.matchAll(/placeholder="([^"]+)"/g)) problems.push(...problemsIn({ where: `fields.js placeholder "${m[1]}"`, text: m[1], kind: "placeholder" }));
  assert.deepEqual(problems, [], "\n" + problems.join("\n"));
});

test("the guide's block names table lists every block, with the name on its tab", () => {
  const guide = read("docs/STYLEGUIDE.md");
  const missing = BLOCK_LIST.filter((b) => !guide.includes(`| ${b.tabLabel || b.label} | \`${b.id}\` |`)).map((b) => `${b.id} (tab "${b.tabLabel || b.label}")`);
  assert.deepEqual(missing, [], "Add these to the block names table in docs/STYLEGUIDE.md: " + missing.join(", "));
});

test("the process docs still point at the style guide", () => {
  const files = ["CLAUDE.md", "README.md", "docs/ADDING-A-BLOCK.md", "docs/RELEASING.md", "docs/ARCHITECTURE.md", "changelog/SCHEMA.md", ".github/pull_request_template.md"];
  const unlinked = files.filter((f) => !/STYLEGUIDE/.test(read(f)));
  assert.deepEqual(unlinked, [], "These files must mention docs/STYLEGUIDE.md: " + unlinked.join(", "));
});
