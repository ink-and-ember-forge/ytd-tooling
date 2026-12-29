# The page builder's interface

Open `v4/builder/index.html` from a web server (the gallery links to it). No bundler: `ui/` is loaded as ES modules.

## Flow

1. **Template picker** (`ui/picker.js`, thumbnails from `ui/thumbnail.js`): each template has a wireframe and one sentence. Programme and Directory (pathways) are fixed layouts. On the organisation hub you add programmes to the band and text or buttons to the two sections; the All opportunities section can be removed and put back. A programme is edited in its own window (`ui/programme-window.js`): the card beside its fields and what is still missing, on two pages: the details, then the framework mapping (needed on the directory, optional on a hub). On the pathways directory, Get code is refused while any programme is unfinished (`stopsPublishing` in `core/checks.js`). On the pathways one the only blocks are programmes: "+ Add a programme", then move, copy or remove them in the outline.
2. **Page settings** (`ui/settings.js`, logic in `core/settings.js`): template, title, last updated, banner, and the optional contents list, sub-navigation and "At a glance" box. Changing the template keeps the blocks.
3. **Workbench**: outline (`ui/outline.js`), form for the selected item (`ui/fields.js`), live preview (`ui/preview.js`).
   - **Add block** opens the block library (`ui/library.js`), which lists only blocks allowed in that place.
   - The preview is a sandboxed iframe using the real `v4/dist` CSS and JS. Clicking a block selects it. Blocks are marked with `<!--ytd:UID-->` comments in the preview only; Get code never contains them.
4. **Open a page from its code** (Project menu, `ui/import.js`): paste the code of a live page (from `<div id="page-container"` to the end; the style and script tags may come with it). The builder reads it (`core/import.js`) and shows a review: the template, how many blocks it found, and either "comes back identical" or one box per part that does not fit, each with its choices (use the template's version, which is the starting choice; keep it as it is as Custom code; leave it out, or on a fixed Programme section start it blank) and a Before and After to look at. "Open the page" replaces the page being worked on (the dialog says so), so it is a new page in the editor and the Welsh view. Every template the builder offers can be opened; a pathways page written before the builder had the template, with its own filters, is turned away with a reason. A Resources page opens as an Information page, because the two have the same layout. Words, links and pictures that are outside the blocks and have no setting to hold them are listed in the review as "would be left out".
   - The same screen has an optional box for the Welsh version of the page. If it is filled in, the Welsh is paired with the English as it will open (so it follows the choices made for each part) and kept with the page before anything is edited, which is when the baseline is right. The review shows the Welsh report under the English choices and updates when a choice changes; if the Welsh cannot be paired, the page opens without it and says so. It never blocks opening.
5. **Import the Welsh page** (Welsh translation view, `ui/import-welsh.js`, logic in `translate/diff.js`): paste the code of the Welsh version of the page being edited. Its sentences are paired with the English ones and kept with the page, together with the English each was written for. The screen says in plain words that the builder takes the Welsh page to be accurate and cannot check it, and warns that Welsh imported after the English has been edited is compared with the edited English. A page with no Welsh says so at the top of the Welsh view. Anything that does not pair is listed, never dropped. In the Welsh view, "Welsh to check" then lists each sentence whose English was edited since (old English, new English with the edited words marked, the old Welsh), with "The Welsh is right for the new English". "Mark all Welsh as up to date" takes things as they are now.
6. **Get code** (`ui/export.js`): "before you publish" checks (`core/checks.js`), then the code to paste into the platform.

## The Programme page

A fixed layout (`core/shells.js` `FIXED`, blocks in `blocks/programme.js`). `page.programme` holds the hero (logo, introduction, picture, key facts); the 12 sections are `programme-*` blocks pre-filled with the house headings and prompts in square brackets. Editors fill them in but cannot add, remove or reorder the sections; people and quotes sections let them add profiles and quotes (a quote can be a YouTube video instead of written words; watch and share addresses are turned into the embed address). The markup the builder writes for the key facts strip is the template's own: no spaces after icons, info icon hidden from screen readers, the date in a `timestamp__date` span. The How to apply section has three settings: open (text and an Apply now button), closed ("Applications are now closed."), and closed with an expression of interest button (opens in a new tab). Both closed settings have an optional "The next cohort is expected to start..." field that finishes the sentence (free text, so "in June 2027" or "in autumn 2027"). The Applications fact in the hero is not typed: it is "Open" or "Closed" from this setting (`applicationsFact` in `core/serialize.js`), so the two cannot disagree. The row of links under the banner is built from each section's "name in the links" (blank = left out). Get code's checks flag leftover bracketed prompts. The importer reads `v4/pages/programme.html` back with no custom code and an identical result (tested).

Not built yet for the pathways directory: the framework stages and competencies, the programme window and the rule that stops export while a programme is incomplete.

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

## The preview

- **It waits while you type.** Typing in a box (the form or a Welsh box) does not redraw the preview on every key. It redraws once, 1.5 seconds after the last key (`TYPING_PAUSE` in `ui/preview.js`), and says "Updates when you stop typing" while it waits. Anything that is not typing (adding or moving a block, choosing from a list, ticking a box, undo) shows within a fraction of a second.
- **Automatic updates can be turned off.** The "Update automatically" tick box (on by default, remembered in the browser) stops the preview changing by itself. While it is off, a "Refresh preview" button shows, and a note says "Changes not shown yet" once there is something to show. Ticking the box again brings the preview up to date. Opening a page, switching view or opening the window still draw it.
- **Real screen widths.** The page is always laid out at a real width: Desktop 1200px, Tablet 768px, Phone 375px. If the preview pane is narrower, the whole frame is scaled down to fit (the note above the preview says by how much), so the page uses the true layout on any monitor. **Real size** turns the scaling off to read text at its true size (Desktop then fills the pane).
- **Its own window.** "Open in a window" shows the preview in a separate browser window at whatever size it is (a second screen, or the full width of this one). The window follows every edit, selecting a block in either place highlights it in the preview, and while it is open the form takes the room the preview had. The bar above the form has the Desktop / Tablet / Phone window sizes (the browser may ignore resizing), "Go to the preview window" and "Show the preview here again". Closing the window brings the side preview back. If the browser blocks the window, a message says how to allow it.
- The window is a small host page (`WINDOW_HOST` in `ui/preview.js`) holding the same sandboxed frame as the side preview; it only passes messages between the editor and that frame.
