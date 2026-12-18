# Releasing the v4 central CSS and JS

All v4 styling and behaviour lives in `v4/src/`. It is built into two files, `v4/dist/ytd-template.css` and `v4/dist/ytd-template.js`. This is separate from the v3 builder and its `changelog/`: nothing here changes how v3 works. (Run every command below from the repository root.)

**Two ways of loading them.**
- **Test pages in this repo** (`v4/pages/`, `v4/library/`) load `v4/dist/` straight from the checkout. They always show the latest committed code, so a change is reviewed on GitHub Pages and reverted with git before any release exists. Merging to `main` never changes a live page.
- **Live pages** on the platform load a tagged release through jsDelivr:

```
https://cdn.jsdelivr.net/gh/ink-and-ember-forge/ytd-tooling@v4.0.0/v4/dist/ytd-template.css
https://cdn.jsdelivr.net/gh/ink-and-ember-forge/ytd-tooling@v4.0.0/v4/dist/ytd-template.js
```

For a live page the version in the URL is its `data-base-version` (on `#page-container`). jsDelivr serves a public repo's tags, so the repo has to stay public.

| `data-base-version` | URL | Behaviour |
| --- | --- | --- |
| `4` (the default) | `@4` | Floats: always the newest `4.x.x` release. No `integrity` attribute, because the file changes. |
| `4.1.0` | `@v4.1.0` | Pinned to that release, with an `integrity` hash from `v4/releases.json`. Use it to freeze a signed-off live page. |

**What a release number means.** Pages on a major version pick up every later release of that major, so a release must never break existing page HTML.
- **Patch (4.0.x):** bug fixes only.
- **Minor (4.x.0):** visual changes and new blocks or modifiers are allowed, provided every class a page can already use keeps working.
- **Major (5.0.0):** removed or renamed classes, or changed markup. Pages move to it deliberately (`node v4/scripts/set-version.mjs 5`).

The "never break existing page HTML" rule is enforced by the **class contract**. `v4/contract/<version>.json` freezes every class, custom property and `window` function a release gave to pages. `npm run test:v4` fails if the current `dist/` is missing anything that an earlier release of the same major promised. Adding to the contract is fine; removing from it needs a new major.

jsDelivr caches a floating range for up to about 12 hours; purge it at `https://purge.jsdelivr.net/gh/ink-and-ember-forge/ytd-tooling@4/v4/dist/ytd-template.css` (and `.js`) after a release if it needs to show sooner.

## Source layout

| Path | What it is |
|---|---|
| `v4/src/css/*.css` | Joined in file-name order into `v4/dist/ytd-template.css`. `00-base.css` is the base template; the rest are the families (buttons, cards, media-text, subnav) and blocks. See [central-reference.md](central-reference.md). |
| `v4/src/js/*.js` | Joined in file-name order into `v4/dist/ytd-template.js`, inside one wrapper, so nothing leaks into the page except `openAccordion` and `openAccordionKey`. |
| `v4/VERSION` | The version being built. |
| `v4/releases.json` | Every released version and the SRI hash of its CSS and JS, for the `integrity` attribute of a pinned live page. |
| `v4/contract/` | The frozen class contract of each release. |
| `v4/dist/` | The built files. Committed, because the release tag has to contain them. |

## Make a change and release it

1. Edit `v4/src/`. Block CSS goes inside `#page-container` and reads `--primary-colour` and `--secondary-colour` (see [template-rules.md](template-rules.md)).
2. Set `v4/VERSION` to the release this work will become (patch for a fix, minor for a visual change or new block, major for a breaking change). **Never rebuild a version that has been tagged.**
3. Build and check:

   ```bash
   npm run build:v4                       # dist/, releases.json and every page's links
   node v4/scripts/freeze-contract.mjs    # only when cutting a NEW version: freezes its contract
   npm run test:v4
   ```

   Before a version is tagged you may change its source freely: delete `v4/contract/<version>.json`, rebuild and freeze again. After the tag, the contract is final.
4. Commit and open a pull request. The test pages in the branch already use the new `dist/`, so the branch is the preview. Once it is on `main`, look at every page under `https://<user>.github.io/<repo>/v4/` in both themes and on a phone width. If something is wrong, fix it or revert; nothing is live yet.
5. **Rehearse on the real CDN before tagging.** jsDelivr also serves a commit: replace the version in a test page's two URLs with the commit's full hash (`@<sha>/v4/dist/...`) and look at it. That is the candidate, served the way a live page gets it, with no tag yet.
6. After it merges to `main`, tag the merge commit and publish the release. This is the moment live pages can pick it up:

   ```bash
   git tag v4.1.0 && git push origin v4.1.0
   ```

   Then run `node v4/scripts/check.mjs --online`. It fetches every release from jsDelivr and compares it with `releases.json`; the current version only warns until the tag exists.
7. To see the published release on real pages, run `node v4/scripts/build.mjs --cdn` and look, then run `node v4/scripts/build.mjs` again before you commit. `--check` and CI reject CDN links in this repo.

After tagging, bump `v4/VERSION` before making any further change to `v4/src/`: the tagged files must stay as they are. CI enforces this with `v4/scripts/check-tags.mjs`: it fails if a tagged release no longer matches `releases.json`, or if `dist/` has changed while `VERSION` still names a tagged release.

## Putting the files into a real page

A live page needs the same three things the test pages have: `<link>` to the CSS in the head, `<script>` after Bootstrap at the end of the body, and `<div id="page-container" data-theme="gwella" data-base-version="4">` around the content. The two tags use the URLs in the table above (`node v4/scripts/build.mjs --cdn` shows them stamped on a test page). Bootstrap's JS must load once only: the platform does not load Bootstrap or Font Awesome itself, so the page does.
