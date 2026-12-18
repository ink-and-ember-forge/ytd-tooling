# The page builder's core (`builder/`)

Pure ES modules with no DOM of their own, so the same code runs in the browser and in `npm run test:v4`. The interface (Phase 2b) sits on top of this and adds nothing to the page model.

| Path | Job |
|---|---|
| `builder/core/page.js` | The page model, and the pure functions that change it (`addNode`, `moveNode`, `duplicateNode`, `removeNode`, `updateValues`). |
| `builder/core/shells.js` | The page shells: presets over a few options (heading style, contents list, width, subnav, At a glance). |
| `builder/core/serialize.js` | Page in, HTML out. `renderPage` is the page; `pageForPlatform` adds the tags to paste into the platform. |
| `builder/core/import.js` | HTML in, page out, and never changes the page (see below). |
| `builder/core/dom.js` | `canonical()`: a string for "is this the same markup?" that ignores layout, attribute order and entities. |
| `builder/core/vendor.js` | Bootstrap and Font Awesome, pinned with integrity hashes. A test checks the test pages use the same. |
| `builder/blocks/` | The content block library. One file per block. |

## The page model

A page is plain data and saves as JSON. Blocks nest: a section holds blocks, an accordion holds items, an item holds blocks.

```
{ schema, baseVersion, theme, shell: { preset, top, toc, width }, meta: { title, crumb, breadcrumb[], updated },
  banner, subnav, atAGlance, children: [node], nextUid }
node = { uid, type, values, children: [node] }
```

Every function that changes a page returns a new page and leaves the old one alone, so undo is keeping the old page. `canContain(page, parentUid, type)` decides where a block may go: a block's `accepts` is `"content"` (any library block), a list of block ids, or `null` (nothing). A block with `topLevel: true` (the section) never nests.

## Shells, and the two fixed layouts

The seven page templates are presets over a few options, not seven layouts. Six are shells now: Information, Resources, Policy, About, Hub home and the tiles Directory. A shell's content area takes **any block from the library**, so a page is whatever blocks it needs.

**Programme** and the **pathways Directory** have fixed layouts (a hero or an intro in place of the banner, a facts strip, filters) and need their own blocks. Until those exist the importer refuses them with a reason ("It uses a hero or intro layout") instead of misreading them.

## A block

```
id, label, description, group
placement   "content" (offered in the library) or "internal" (only inside another block, e.g. an accordion item)
accepts     what it may contain: "content", a list of block ids, or null
topLevel    true if it can't nest
uses        the CSS families it relies on
fields      the form: text, rich-text, select, checkbox, picture, code, and list (a repeating group of fields)
defaults()  starting values
resolve(node, ctx)       optional: claim ids and list itself for the contents, before its children are written
scope(info, ctx)         optional: what its children can see (an accordion tells its items its name)
generateHTML(values, ctx, childrenHTML, info)
match(el)   can this block describe this element?
parse(el, ctx)           the values, and the child elements (and `childType` if they are all one kind)
```

Rules for a new block:

1. **Parseable.** `parse` must undo `generateHTML`. Nothing may be lost or made up on the way out: ids come from the content (`accordion-h-<slug of the title>`), never from a random number, and anything the editor typed that the HTML keeps must be a value. The test that reads every test page back catches a block that fails this.
2. **Only classes the release defines.** A test fails if a block writes a class that is neither in `v4/contract/` nor Bootstrap or Font Awesome.
3. Words people read follow `docs/STYLEGUIDE.md` (plain language).

## The importer never changes a page

`importPage(container, { parse })` reads a `#page-container`. For every block it recognises it writes the block back out and compares that with what it read, ignoring only layout, attribute order and entities. If anything else differs, that part is kept as **Custom code** (exactly as it was), and the reason is listed. At the end it checks the whole page the same way. So opening a page and exporting it again gives the same page, and what the library can't yet describe is visible as Custom code instead of lost.

`npm run test:v4` imports every test page, and for the six supported shells checks the page comes back identical and that write-then-read gives the same model. The Information page imports with no Custom code at all.

## Things the importer found in the test pages

These are differences in the mockups, not bugs in the builder. Each stays Custom code until the page or the library changes.

- **About page button:** shows the new-tab icon on a button that doesn't open a new tab. The template's convention is the icon (and the "opens in a new tab" note) only when it does.
- **Resource card search words:** `data-filter` holds hand-picked words ("first week video" for a card titled "A first week done well"), so cards have an optional Search words field. Blank means the title and kind.
- **Hub home:** a bare `<h2>` outside a section.
- **`mock-new`:** a highlight that marks new blocks on the stakeholder pages. It is in the mockup CSS only and never on a live page. What it wraps (contact card, link list, course cards, events list) is a to-do list for the library.
- **Not yet in the library:** table, navigation cards (button, numbered), directory tiles, contact card, link list, course cards, events list, numbered clauses, pills, info callout, data list, key facts, filters.
- **Programme page:** uses Font Awesome 7.0.1 with a different hash from the 7.0.0 the other pages use. Pick one when it is built.
