# Version 4: page templates and central CSS/JS

Work in progress, built beside the v3 block builder (which is frozen at 3.7.0 and not touched by anything in this folder). When the v4 page builder is ready it will replace the v3 workflow.

- **Test pages** (`index.html`, `pages/`, `library/`): placeholder pages for every page template and block, published on GitHub Pages at `/v4/`. They load `dist/` from the checkout, so a change to the central code can be checked here before it is released. Static mockups only, marked `noindex`.
- **Central CSS and JS** (`src/` built into `dist/`): the source of truth for all v4 styling and behaviour. Live pages load a tagged release (`data-base-version` picks it), never these files from `main`.
- **Releases** (`VERSION`, `releases.json`, `contract/`): version, integrity hashes, and the frozen class contract that makes "a release never breaks a page" a test.
- **Ported from** the `ytd-templating` mockup repo at commit `996f4a0` (its version 4.1.0). That repo is frozen while this one is built.

## Commands (from the repository root)

| Command | Does |
|---|---|
| `npm run build:v4` | Rebuilds `dist/` and `releases.json` from `src/`, then stamps every page's links. |
| `npm run test:v4` | The whole gate: built files up to date, pages stamped, page checks, class contract, tagged releases unchanged. |
| `npm run test:e2e:v4` | Drives the page builder in a real browser (needs Playwright). Not part of the gate. |
| `node v4/scripts/freeze-contract.mjs` | Freezes the contract of the version in `VERSION`, when cutting a release. |
| `node v4/scripts/build.mjs --cdn` | Stamps release URLs on the pages to test a published release. Run `build.mjs` again before committing. |
| `node v4/scripts/check.mjs --online` | Also compares every release on the CDN with `releases.json`. |

The existing `npm test` covers v3 only and does not run these.

`builder/` is the page builder: `core/` and `blocks/` are pure modules; `ui/` is the interface (open `builder/index.html` from a web server). See docs/builder-ui.md.

## Docs

- [Welsh translation](docs/translation.md): the Translate view and the Welsh copy of a page. [Welsh terms to agree](docs/welsh-terms.md) is the list for the translation team.
- [The page builder's interface](docs/builder-ui.md): the template picker, outline, forms, preview and Get code (`builder/ui/`).
- [The page builder's core](docs/builder-core.md): the page model, the block library, shells and the lossless importer (`builder/`).
- [Releasing](docs/release-workflow.md): the release process and the class contract.
- [Template rules](docs/template-rules.md): rules for the central CSS and JS.
- [Central reference](docs/central-reference.md): every class, by family.
