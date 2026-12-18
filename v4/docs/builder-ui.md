# The page builder's interface

Open `v4/builder/index.html` from a web server (the gallery links to it). No bundler: `ui/` is loaded as ES modules.

## Flow

1. **Template picker** (`ui/picker.js`, thumbnails from `ui/thumbnail.js`): each template has a wireframe and one sentence. Programme and Directory (pathways) show as "Coming soon".
2. **Page settings** (`ui/settings.js`, logic in `core/settings.js`): template, title, breadcrumb, last updated, banner, and the optional contents list, sub-navigation and "At a glance" box. Changing the template keeps the blocks.
3. **Workbench**: outline (`ui/outline.js`), form for the selected item (`ui/fields.js`), live preview (`ui/preview.js`).
   - **Add block** opens the block library (`ui/library.js`), which lists only blocks allowed in that place.
   - The preview is a sandboxed iframe using the real `v4/dist` CSS and JS. Clicking a block selects it. Blocks are marked with `<!--ytd:UID-->` comments in the preview only; Get code never contains them.
4. **Get code** (`ui/export.js`): "before you publish" checks (`core/checks.js`), then the code to paste into the platform.

## State

`ui/store.js` holds the page, selection and undo history (typing in one field is one undo step). It autosaves to `localStorage` under `ytd-v4-builder:project` (separate from v3) and saves to or opens `.page.json` files.

## Tests

- `v4/test/builder-ui.test.js`: thumbnails, settings, checks, markers, store (part of `npm run test:v4`).
- `v4/e2e/builder.e2e.cjs`: `npm run test:e2e:v4`, the real builder in a browser.

Words people read follow docs/STYLEGUIDE.md: plain language, no code names.
