# Working in this repo

- Read README.md and docs/ARCHITECTURE.md first.
- Run `npm test` before and after every change. The golden snapshots (`test/snapshots/golden.json`) pin every block's output; a failing snapshot means output changed. If that was intended, run `npm run snapshot:update` and review the diff.
- Template CSS/JS (`template/template.css`, `template.js`) are generated: edit `src/`, then `npm run build`. Never edit them directly.
- Words people read (labels, help, warnings, block descriptions, guides, tours, Explain notes, changelog entries) follow docs/STYLEGUIDE.md: plain language for non-technical editors, tab names never code names. `npm test` runs test/styleguide.test.js; fix the words, not the test. When a rule changes, change the guide and the test together. Wording changes alter the golden snapshots (run `npm run snapshot:update` and check the diff is only words) but need no release.
- Base/block code changes need a changelog release and `npm run release` (see docs/RELEASING.md). Choose the version by the Versioning rules in changelog/SCHEMA.md: a fix is always a patch; something new to use or a noticeable design change is a minor; a major is only a page rebuild.
- The builder has no bundler: `src/` is loaded by the browser as ES modules. Keep `generateHTML` functions pure (no DOM) so they run in Node tests.
- UI changes: run `npm run test:e2e` (needs Playwright). It drives the real builder in a browser; add a check there for any new interaction.
- The sandbox may block the CDNs (Quill, Bootstrap); serve Quill locally when browser-testing.

# Version 4 (`v4/`)

- `v4/` holds the v4 page templates, central CSS/JS and the page builder. v4 is the main builder (the root `index.html` forwards to it); v3 is kept at `v3.html` for developers only (`?dev`). The two are deliberately separate: do not edit v3 files for v4 work, and do not add v4 releases to `changelog/changelog.json` (its newest entry is the v3 version). v3 is frozen at 3.7.0.
- Read `v4/README.md` and `v4/docs/release-workflow.md` first. Run `npm run test:v4` before and after every v4 change (`npm test` covers v3 only).
- `v4/dist/` is generated from `v4/src/`: edit `src/`, then `npm run build:v4`. Never edit `dist/` or a pinned page link by hand. A tagged version must never change.
- Inside a major version a release may add classes, custom properties and `window` functions but never remove them (`v4/contract/`, checked by `npm run test:v4`).
- The `ytd-templating` repo is frozen while v4 is built here: do not change it.
- `v4/builder/` is the page builder's core: pure modules, no DOM. Read `v4/docs/builder-core.md`. A new block must be parseable (its `parse` undoes `generateHTML`) and may only write classes the release defines; `npm run test:v4` checks both.
