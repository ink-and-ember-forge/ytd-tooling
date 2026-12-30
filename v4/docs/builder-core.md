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
{ schema, baseVersion, theme, shell: { preset, top, toc, width }, meta: { title, updated },
  banner, subnav, atAGlance, children: [node], nextUid }
node = { uid, type, values, children: [node] }
```

Every function that changes a page returns a new page and leaves the old one alone, so undo is keeping the old page. `canContain(page, parentUid, type)` decides where a block may go: a block's `accepts` is `"content"` (any library block), a list of block ids, or `null` (nothing). A block with `topLevel: true` (the section) never nests.

## Shells, and the fixed layouts

The seven page templates are presets over a few options, not seven layouts. Six are shells now: Information, Resources, Policy, About, Hub home and the tiles Directory. A shell's content area takes **any block from the library**, so a page is whatever blocks it needs.

A shell can also limit the blocks (`blocks`) and require one (`needs`). The tiles Directory offers only Navigation tiles, Section, Picture with text and Text, starts with a tiles block and won't remove the last one. Blocks already on a page are never deleted: "Before you publish" lists the ones the template does not use. It can also open with the title and introduction beside a picture (`top: "intro"`) in place of the banner; the intro is kept in the project when the banner is chosen, but is not in the exported code.

**Programme**, the **pathways Directory** and the **Organisation hub** are fixed layouts with blocks of their own. The hub (`blocks/hub.js`) is a programmes band that holds the pathway cards, an optional opportunities section and a contact section, each taking only text and buttons. The pathways one has a single block, a programme (`blocks/pathway.js`; lists and dates in `core/pathways.js`), and is the only fixed layout where blocks are added and removed. The page writes the filters itself and `src/js/65-pathways.js` runs them.

**Homepage** (`blocks/home.js`) is a fixed layout too. Its hero is page settings (`page.home`), and below it are two link bands, the programmes band, the recent item (removable), four groups of links and a link bar. Link cards, programmes (up to four) and links are lists inside those sections. A `*word*` in a heading is written as `<strong>`. A programme that is closed or opens later is written `hidden`; one whose date has passed is hidden by `src/js/66-home.js`, and so is the band when none are left.

**Profession guidance** (`blocks/roles.js`) is a fixed layout too: a banner and introduction (page settings, `page.guide`), then profession groups. A group holds text and professions in any order; only groups are added at the top level. The page writes the list of group links and the search box from the blocks. `src/js/68-role-search.js` acts only on `[data-ytd-role-search]`, searches group headings, their names in the list, their other words (`data-filter`) and the professions marked `data-searchable`, and keeps one panel open across the page. Every word it shows or reads out is in the page (`#search-messages`), so a translated page needs nothing else. A file size typed after a link, such as `(PDF, 581 KB)`, is wrapped in `.pdf-size` when the page is written, so the text editor cannot lose it. `core/roles-import.js` reads the page as it was first written by hand (a copy is in `test/fixtures/`).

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

## Parts that do not fit the template

`importPage(container, { parse, choices })` also returns `problems`: every part that would not come back identical, in reading order, with an id (`p1`, `p2` … the same every time for the same page), a `kind`, the block it would be (`block`, `label`), a plain `reason`, the `before` code and the `after` code the template would write, and what `leave` means for it.

- **`lossy`**: the template has a block for it but would write it differently (an attribute with no field, say). Choices: `template` (use the block), `custom` (keep the code exactly; this is the default in the core, so nothing changes unless asked) or `leave`.
- **`unreadable`**: the template has no block for it. Choices: `custom` (default) or `leave`.
- **`leave`** puts the template's blank section in its place when the part is one of the 12 fixed sections of the Programme page (`leave: "blank"`; the page cannot be missing a section), and leaves the part out otherwise (`leave: "remove"`).
- A difference someone has accepted (`template` or `leave`) is not counted again against the section around it.
- The Programme quotes section reads its own quotes, so a quote that does not fit makes that whole section the part to decide about.

The screen (`ui/import.js`) starts every `lossy` part on `template`, as agreed. The core's own default stays `custom` so that tests and scripts never change a page by accident.

## Links that open in a new tab

Every one is written the same way (`NEW_TAB_ATTRS`, `NEW_TAB_NOTE`, `NEW_TAB_ICON` in `blocks/util.js`):

```html
<a href="URL" rel="noopener noreferrer" target="_blank">Link text<span class="visually-hidden"> (opens in a new tab)</span><i class="fa-solid fa-up-right-from-square button-icon" aria-hidden="true"></i></a>
```

- Text, then the hidden notice, then the icon, with no space between them. The icon's own margin makes the gap.
- No `aria-label`: it would replace the visible text and the notice for screen readers.
- `rel` is `noopener noreferrer` for a link to another site, and `noopener` alone for our own pages (a relative address, or `ytydysgu.heiw.wales`), so our own analytics still see where visitors came from. `isLocal` and `LOCAL_HOSTS` in `blocks/util.js` decide; add a host there if one is ever needed. The v3 list of hosts is not used. A link that stays in the same tab has no `target`, `rel`, notice or icon.
- This covers buttons, resource cards, the Programme buttons, the framework link and links typed in a rich text box. The editor's clean-up (`src/lib/richtext.js`) is shared with the v3 builder and puts a space before the icon, so the v4 form calls `tidyTypedLinks` straight after it instead of changing the shared file.

**Older pages still open as blocks.** Before two pieces of markup are compared, `tidyLinks` (`core/dom.js`) sets aside exactly these differences: an `aria-label` that only repeats the link text, an icon before the notice or with a space in front, an icon on a link with no new tab, `rel="noopener"` on a new-tab link, and an empty second span on a card. Nothing else is set aside. The page is then written the new way, so opening and saving an old page tidies it.

## Resource cards

Each card has **Open in a new tab** (a tick box, never worked out from the address: PDFs on our own hosts open in a new tab too), an optional **File size** (`PDF, 584KB`, shown as `<span class="file-size">(PDF, 584KB)</span>` inside the link, under the title) and an optional **Detail** (the second span in `card__meta`, left out when empty). The brackets around the file size are added for you; typing them is also fine.

## Picture with text, with a video

"Picture with text" takes a YouTube address instead of a picture. It reuses `videoAddress` and `VIDEO_ALLOW` from `blocks/programme.js`, so a watch or share address becomes the embed address. The video needs a title (screen readers say it); Check my page flags a video without one. While a video address is filled in the picture box is hidden, and with no address the block is a picture block exactly as before.

## Things the importer found in the test pages

These are differences in the mockups, not bugs in the builder. Each stays Custom code until the page or the library changes.

- **Explain this code** (Project menu): click the preview to see an element's HTML, the CSS rules that reach it and what it does. `builder/explain/` holds the words (`words.js`, `styles.js`), the CSS reader (`css.js`) and the code lines (`engine.js`). Section, Accordion, Buttons and the page frame have walk-throughs (`BLOCK_NOTES`). A new tag, setting or CSS property needs a note, or `test/explain.test.js` fails. Ticking a CSS line off only changes the window's own preview.
- **Resource card search words:** `data-filter` holds hand-picked words ("first week video" for a card titled "A first week done well"), so cards have an optional Search words field. Blank means the title and kind. The builder has no field for them, because its pages have no box that searches cards; words already on an opened page are kept.
- **Hub home:** a bare `<h2>` outside a section.
- **`mock-new`:** a highlight that marks new blocks on the stakeholder pages. It is in the mockup CSS only and never on a live page. What it wraps (contact card, link list, course cards, events list) is a to-do list for the library.
- **Not yet in the library:** table, navigation cards (button, numbered), contact card, link list, course cards, events list, numbered clauses, pills, info callout, data list, key facts, filters.
- **Font Awesome:** every page, the preview and Get code use 7.0.1 (`core/vendor.js`).

## Framework mapping

`core/framework.js` holds the stages, areas, domains and competencies, and the rules (`mapping`, `canToggleSecondary`). Ids never change. A programme stores `stagePrimary`, `stageSecondary`, `competencies` and `dropped` (what was taken off each secondary stage). The card writes `data-stage-primary`, `data-stage-secondary`, `data-competencies` and `data-competencies-stage-N`, and its stage pills hidden. Mapping is optional for now: "Before you publish" gives one reminder. Set `FRAMEWORK_REQUIRED` in `core/framework.js` to `true` to make an unmapped programme stop Get code on the pathways directory (hubs never do).
