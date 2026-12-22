# The page builder's interface

Open `v4/builder/index.html` from a web server (the gallery links to it). No bundler: `ui/` is loaded as ES modules.

## Flow

1. **Template picker** (`ui/picker.js`, thumbnails from `ui/thumbnail.js`): each template has a wireframe and one sentence. Programme and Directory (pathways) show as "Coming soon".
2. **Page settings** (`ui/settings.js`, logic in `core/settings.js`): template, title, breadcrumb, last updated, banner, and the optional contents list, sub-navigation and "At a glance" box. Changing the template keeps the blocks.
3. **Workbench**: outline (`ui/outline.js`), form for the selected item (`ui/fields.js`), live preview (`ui/preview.js`).
   - **Add block** opens the block library (`ui/library.js`), which lists only blocks allowed in that place.
   - The preview is a sandboxed iframe using the real `v4/dist` CSS and JS. Clicking a block selects it. Blocks are marked with `<!--ytd:UID-->` comments in the preview only; Get code never contains them.
4. **Get code** (`ui/export.js`): "before you publish" checks (`core/checks.js`), then the code to paste into the platform.

## The Programme page

A fixed layout (`core/shells.js` `FIXED`, blocks in `blocks/programme.js`). `page.programme` holds the hero (logo, introduction, picture, key facts); the 12 sections are `programme-*` blocks pre-filled with the house headings and prompts in square brackets. Editors fill them in but cannot add, remove or reorder the sections; people and quotes sections let them add profiles and quotes. The row of links under the banner is built from each section's "name in the links" (blank = left out). Get code's checks flag leftover bracketed prompts. The importer reads `v4/pages/programme.html` back with no custom code and an identical result (tested).

Not built yet: the pathways directory (its filters must really filter, which needs its own design).

## State

`ui/store.js` holds the page, selection and undo history (typing in one field is one undo step). It autosaves to `localStorage` under `ytd-v4-builder:project` (separate from v3) and saves to or opens `.page.json` files.

## Tests

- `v4/test/builder-ui.test.js`: thumbnails, settings, checks, markers, store (part of `npm run test:v4`).
- `v4/e2e/builder.e2e.cjs`: `npm run test:e2e:v4`, the real builder in a browser.

Words people read follow docs/STYLEGUIDE.md: plain language, no code names.

## Moving blocks in the outline

Each block in the outline is its own card, with the blocks inside it nested in smaller cards, so neighbours are easy to tell apart.

- **Drag**: pick a block up by its grip (⠿) and drop it on another block's top half (before it), bottom half (after it, or inside it if it holds blocks) or on a container's "Add" button (the end of that container). A block always brings what is inside it.
- **Where it may go** is decided by `core/drag.js` (`resolveDrop`), which uses the same `canContain` rules as everything else, so a block never lands somewhere it isn't allowed. Impossible spots show no marker. The sections of a fixed layout (Programme) have no grip.
- **Closed containers**: the ▾ button folds a container shut (this is only how the outline looks; it isn't saved). Hovering a dragged block over a closed container for a moment opens it. Selecting a block always opens the containers around it.
- **Keyboard**: select a block and use Move up, Move down, Move out (to just after its container) and Move into the block above. Dragging is mouse only, so these buttons are the way to do the same with a keyboard.
- Every move is one undoable step.
