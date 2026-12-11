# Adding a block

1. Scaffold it:
   ```bash
   npm run new-block -- my-block "My block"
   ```
   This creates `src/blocks/my-block/` (`index.js`, `block.css`, `how-it-works.html`) and adds it to `src/blocks/index.js`. Move it in that list if it should sit elsewhere (list order is tab order and CSS order).
2. Set `group` (Structure, Content, Interactive or Links) and a plain-English `tabLabel`: they decide where the block appears in the tab bar. Write `fields` and `generateHTML` in `index.js`. Reuse helpers from `src/lib/` (`escapeHTML`, `slugify`, `uniqueSlug`, `indentLines`, `newTabAttrs`, `mediaInner`...). Always escape user text.
3. Write `block.css`, indented as nested rules (it is placed inside `#page-container`). Use the theme variables (`--primary-colour`, `--secondary-colour`...).
4. If it needs script, add `block.js` and uncomment the `js:` line in `index.js`. It is appended to the base script, so keep functions global and idempotent.
5. Write `how-it-works.html`: plain-English HTML shown in the "ⓘ How it works" lightbox from the panel header. Layer it: a `<div class="guide-tldr">` "In 30 seconds" summary first, a `<div class="guide-try">` pointing at the explanation in Get code (if the block has one), short `<h4>` sections, then the technical detail inside a `<details><summary>Extra detail: …</summary>` fold. Use `<pre><code>` (with `&lt;` for angle brackets) for examples. Write all of it to [STYLEGUIDE.md](STYLEGUIDE.md): short sentences, a picture in the reader's head, no code word without a plain sentence beside it.
6. **Teach the code (recommended): add `explain.json`** and load it in `index.js` (`explain: JSON.parse(await loadBlockAsset(import.meta.url, "explain.json"))`). It turns on the explanation in the **Get code** lightbox (the block's own generated code, annotated, with notes beside it). See [Writing an explain.json](#writing-an-explainjson) below.
7. Add fixtures to `test/fixtures.js`: several variants covering each branch of `generateHTML` (empty values, optional parts, special characters).
8. Add an example section to `template/index.html` (and a table-of-contents entry). Paste the builder's output, so the template shows exactly what the tool produces. A test fails if a block has no example.
9. Build and accept the new snapshot:
   ```bash
   npm run build
   npm run snapshot:update
   npm test
   ```
10. A new block is a release: see [RELEASING.md](RELEASING.md) (an `additive` change with action `none`). Write the changelog entry to the style guide too.

## The words

Everything a person reads follows [STYLEGUIDE.md](STYLEGUIDE.md). For a new block:

- **Name it for the tab.** Use a `tabLabel` an editor would say out loud, and add the block to the block names table in the style guide (`test/styleguide.test.js` fails until you do).
- **Description:** the first sentence is the tab's tooltip, so it must make sense alone, stay under about 100 characters and not contain "e.g.". Put any important limit near the front.
- **Fields:** short labels; explanations go in `help` (any field except a checkbox can also carry `help`; checkboxes have it too). Placeholders are examples, not instructions.
- **Warnings** (`warnings(values)`): start "Nothing to generate yet." when the block can't make anything, then say what to do.
- **Never use another block's code name in prose.** Say "Text around media", not `image-text-section`.
- Run `npm test`. The style test names the exact text and rule that failed.

## Writing an explain.json

The explanation (on the HTML tab of Get code) shows the block's real generated code. Click a part and it says what it does; click an attribute and it explains it and highlights every identical value (so "these two ids must match" is something you can see). You supply the words; the tool does the linking.

```json
{
  "intro": "Shown when nothing is selected. One or two sentences.",
  "parts": [
    {
      "selector": ".my-block__title",
      "label": "The title",
      "what": "One plain sentence anyone can follow. Use `backticks` for code words.",
      "how": "Optional. How it is built: the layer for the curious.",
      "deep": "Optional. Developer detail."
    }
  ],
  "attributes": { "data-thing": "Optional notes for attributes specific to this block." }
}
```

- A **part** is a CSS `selector` matched against the block's *generated* HTML. Each element gets the **first** part that matches, so list specific selectors before general ones (`a i` before `a`).
- Layers: `what` is always shown; `how` ("How it's built") and `deep` ("Extra detail for developers") sit in folds. Write `what` for a complete beginner, in the plain style of [STYLEGUIDE.md](STYLEGUIDE.md).
- Attributes: common ones (`class`, `id`, `href`, `src`, `alt`, `aria-*`, `data-bs-*`...) are already explained in `src/explain/glossary.json`. Add to your own `attributes` only for ones specific to your block, or to override the glossary.
- **Tests keep it honest** (`test/explain.test.js`): every element your block can output must belong to a part, no selector may be stale, and every attribute needs a note. If you change a block's HTML and a test complains, update the `explain.json`.
### Explaining the CSS and JS

If the block has `block.css` or `block.js`, add `"css"` and `"js"` lists to the same file. A part here has a `match` (a regular expression) instead of a `selector`, and the same `label`, `what`, `how` and `deep`:

```json
"css": [
  { "match": "^\\.my-block$", "label": "The block", "what": "Adds space above and below." },
  { "match": "^@media \\(max-width: 768px\\) \\| \\.my-block$", "label": "The block on a phone", "what": "..." }
],
"js": [
  { "match": "^openMyBlock$", "label": "Opening it", "what": "..." }
]
```

- For CSS, `match` is tested against each rule's **full selector with the nesting worked out**, with its `@media` or `@supports` line in front and a bar after it: `.accordion .accordion-button:hover .accordion-button-text`, or `@media (max-width: 768px) | .nav-cards-grid`. The first part that matches wins. Run `node -e` on `splitCSS` and `ruleKey` from `src/lib/code-chunks.js` to see the exact text for your rule.
- For JS, `match` is tested against each top-level function's **name**.
- A rule's card also lists which parts of the block's HTML it styles (worked out from the real HTML), and each is a button that jumps to it on the HTML tab. You write nothing for that.
- The tests fail if a rule that sets anything, or any function, has no part, and if a part matches nothing.
- The wording is partly checked by `test/styleguide.test.js` (banned words, code names, sentence length). The rest is for you: read it aloud as a beginner would.

## Colours

Never write a colour in a block's CSS. Use a token, and name tokens for **what the colour is for**, not for the colour: `--text-on-primary`, `--panel-background`, `--shadow-colour`, not `--white` or `--grey`. That way a change says what it will affect. The theme colours are `--primary-colour` and `--secondary-colour`; the neutral ones (`--page-background`, `--text-on-primary`, `--floating-button-background`, `--subheading-colour`, `--card-text-colour`, `--focus-ring-colour`, `--panel-background`, `--shadow-colour`, `--divider-colour`, `--secondary-text-colour`, `--hover-background`, `--tile-border-colour`) are defined once in `src/base/base.css`. If you need a new one, define it there and add a changelog entry (base and blocks must be upgraded together, because a block reading a token the base doesn't define gets no colour). Two tests enforce this: no hard-coded colour outside the token definitions, and every token a block uses is defined by the base. A shadow is `color-mix(in srgb, var(--shadow-colour) 25%, transparent)`. (`--light-grey`, `--mid-grey` and `--dark-grey` are deprecated aliases of `--hover-background`, `--tile-border-colour` and `--secondary-text-colour`, kept until 3.6.0. Do not use them in new code.)

## Telling the upgrade tool how to spot your block

Give the block a `detect` signature in `index.js`, using the class names or ids its generated HTML carries (`detect: { classes: ["my-block"] }` or `{ ids: ["my-block"] }`). If an older version of the block used different markup, add `patterns` (regexes tested against the page's HTML, e.g. an `onclick` handler) so those pages are still recognised; a page whose JS already defines your block's functions is recognised too. The upgrade tool uses it to work out which blocks a pasted page uses, so it can output CSS for exactly those blocks. A test (`test/upgrade.test.js`) fails if a block with CSS or JS has no signature, if the signature doesn't match the block's own output, or if it also matches a different block's output.

## New field types

If no existing field type fits, add one to **both** `buildField` and `collectValue` in `src/ui/fields.js`, and add its value shape to a fixture.

`table-grid` (`{ type: "table-grid", id, label, defaultRows, defaultCols }`; an editable grid whose value is an array of rows of cell text; `form-state.js` restores it to its saved size before its cells, so autosave, reset and undo work). Existing simple types: `text`, `select`, and `checkbox`. Any field except a checkbox can also carry `help` (a line of plain-language guidance shown under it and linked to it for screen readers) (`{ type: "checkbox", id, label, help?, default? }`; the label is the checkbox's own text, the value is `true`/`false`, and a project saved before the field existed reads as `undefined`, so treat missing as off).
