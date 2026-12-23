# Rules for working with the central CSS and JS

These apply to `src/css/` and `src/js/` (version in `VERSION`). The block-by-block reference is [central-reference.md](central-reference.md).

- **One page, one theme.** The theme is an attribute on the page container, `data-theme="gwella"` (burgundy) or `data-theme="ytydysgu"` (navy). It is never a class, and the JS knows nothing about it. `assets/mockup/mockup.js` can change it, to preview both stylings, but that is mockup-only.
- **Block CSS goes inside `#page-container`**: selectors start `#page-container ...` or are nested in the base block. Never a bare class outside it.
- **Read the theme, never branch on it.** Use `var(--primary-colour)` and `var(--secondary-colour)`. A block that needs a darker or lighter shade uses `color-mix(in srgb, var(--primary-colour), black 15%)`. No block has `[data-theme=...]` rules of its own; the two palettes are defined once, in `00-base.css`.
- **Never redeclare `--thinqi-navbar-height` or `--anchor-section-offset`.** `10-page-offset.js` measures the platform navbar (and an optional `#subnav`) and sets them. CSS only reads them, with a fallback.
- **Neutral colours are named for what they are used for** (for example `--tile-border-colour`), not for the colour. Add a variable in the `#page-container` block in `00-base.css` rather than writing a hex value into a block.
- **One base class per family, variations as modifiers.** `.btn` + `.btn--sm`, `.card` + `.card--link`, `.media-text` + `.media-text--feature`. A new look is a modifier on the existing base, not a new component; a modifier only changes what differs, and several can be combined. Do not copy a family's base rules into a new class. If something really is a new kind of thing, give it its own block in a new numbered file and list it in [central-reference.md](central-reference.md). A page has no `<style>` and no `<script>` of its own; `check.mjs` fails if it does.
- **Reduced motion:** the base CSS removes transitions and animation for people who ask for it, and the JS skips smooth scrolling (`scrollBehavior()`). New blocks should do the same.
- **JS modules** register with `ready(fn)` so the file works in the head or at the end of the body, find their own elements by class or `data-` attribute, and do nothing when those are absent. They use `window.bootstrap` only if it exists.
- **Pages declare their version** with `data-base-version` on `#page-container`. On a live page that one value picks the release of CSS and JS it loads: a major (`4`) floats to the newest 4.x.x, an exact version (`4.1.0`) pins it. The template pages in this repo load `dist/` from the checkout.

## Content width (mockups)

- **Text is 568px wide.** `.main-grid` is capped at 600px: 568px of text plus 16px of padding each side. The contents nav is written inside `.content-column`, after the title and At a glance and before `.content-body`, so below 1140px it is read and seen in the same order with no CSS. From 1140px it hangs in the left margin.
- **Cards are 260px to 300px wide**, every card the same width, and a row wraps as soon as another 260px card will not fit (2 across in the text column, 1 across on phones).
- **Directory pages** (`main-grid--wide`, 960px) can be wider because every column in them is at most 450px, which keeps lines of text under about 85 characters. The pathways page caps its card columns and intro text at 450px.
- The platform draws the breadcrumb and the page header; a page made here does not include a breadcrumb. Banners and the subnav bands are wider than the text on purpose.
