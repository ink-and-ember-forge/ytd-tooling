# V4 CSS and JS reference

Everything here is in `dist/ytd-template.css` and `dist/ytd-template.js`, built from `src/`. Colours come from the theme (`data-theme` on `#page-container`), so every block works in both stylings with no extra classes.

**How the vocabulary works.** Each family has one base class and modifiers: `.card` with `.card--link`, `.btn` with `.btn--sm`. A modifier adds to the base; combine several (`card card--accent card--tint card--action`). Parts of a block are `block__part` (`card__body`). Where two old components differed only in looks, they are now one base with a modifier; where they really were different things, they stay separate and are listed under "Standalone".

## Source files

| File | Holds |
|---|---|
| `00-base.css` | Themes, variables, prose, headings, tables, breadcrumb, banner, contents nav, at-a-glance, accordion, icon toggle, figure, hero text, image-text wrap, back to top |
| `05-layout.css` | Content column widths, banner cap, timestamp, phone padding, icon sizes |
| `10-buttons.css` | `.btn`, `.btn-group` |
| `20-cards.css` | `.card`, `.card-grid` |
| `30-media-text.css` | `.media-text` and the hero facts strip |
| `40-subnav.css` | `.subnav` |
| `50-blocks.css` | Key facts, cohorts, pills, filter bar, data list, numbered list, clauses, quotes, info callout, filters |
| `60-action-list.css` | `.action-list` |
| `70-compass.css` | `.compass` |
| `90-icon-tabs.css` | `.icon-tabs` |
| `80-references.css` | `.ref`, `.ref__link`, `.ref-pop`, `.references` |

## Buttons

`<a class="btn">`, `<button class="btn">` or `<span class="btn">` (inside a card that is already a link).

| Class | Effect |
|---|---|
| `.btn` | Filled in the primary colour, 10px corners, no underline |
| `.btn--sm` | Smaller padding |
| `.btn--block` | Full width |
| `.btn--outline` | White with a grey border (second action) |
| `.btn--ghost` | Small and transparent (show/hide toggles) |
| `.btn-group` | A centred, wrapping row of 250px buttons. `--start` left-aligns on desktop; `--stack` stacks. Inside `.media-text` it always stacks. |

## Action list

`.action-list` holds `.action-list__item` rows, each a `.action-list__body` (heading and text) and a `.btn-group.btn-group--stack`. Buttons sit to the right of the text; `.action-list--below` puts them under it, side by side. At 600px and below both stack. Rows are spaced and divided by the list. Each button carries the row heading in a `.visually-hidden` span (`: Heading`), before any new-tab notice.

## Tables, quotes and icon tabs

Code a converted page can use. The builder reads each of these as its block.

### Table

```html
<div class="table-scroll" role="region" aria-label="What Gwella offers" tabindex="0"><table class="table--striped"><caption>What Gwella offers</caption><thead><tr><th scope="col" rowspan="2">Gwella features</th><th scope="col">Public website</th><th scope="col">Account holder</th></tr><tr><th scope="col">Free access</th><th scope="col">Staff only</th></tr></thead><tbody><tr><th scope="row">Curated resources</th><td class="table-yes">Yes</td><td class="table-no">No</td></tr></tbody></table></div>
```

- `aria-label` is the caption, or "Table" when there is no caption.
- `table--striped`, the caption, the second heading row, `rowspan="2"` and row headings are each optional. Without `rowspan`, the second row has a heading for every column.
- A cell that says only Yes or No takes `table-yes` or `table-no`. A cell may hold `ul`, `ol`, `a`, `strong` and `em`; a single paragraph is written without `p`.

### Quotes (any page but the Programme page)

```html
<div class="quotes quotes--grid"><figure><figcaption>Career progression</figcaption><blockquote><p>"What skills should I develop next?"</p></blockquote></figure></div>
```

Leave out `quotes--grid` to list them one under another, and leave out `figcaption` when there is no label. The quote marks are part of the text: one at the start of the first paragraph, one at the end of the last.

### Icon tabs

```html
<div class="icon-tabs"><div class="icon-tabs__list" role="tablist" aria-label="Types of communication"><button type="button" class="icon-tabs__tab" role="tab" id="comms-tab-1" aria-controls="comms-panel-1" aria-selected="true"><img src="meeting.png" alt="" /><span>Hosting a meeting</span></button><button type="button" class="icon-tabs__tab" role="tab" id="comms-tab-2" aria-controls="comms-panel-2" aria-selected="false"><i class="fa-solid fa-users" aria-hidden="true"></i><span>Clinical</span></button></div><div class="icon-tabs__panel" role="tabpanel" id="comms-panel-1" aria-labelledby="comms-tab-1" tabindex="0"><div class="icon-tabs__text"><h3>Focus</h3><p>Text.</p></div><img class="icon-tabs__picture" src="picture.png" alt="" /></div><div class="icon-tabs__panel" role="tabpanel" id="comms-panel-2" aria-labelledby="comms-tab-2" tabindex="0"><div class="icon-tabs__text"><p>Text.</p></div></div></div>
```

- The ids share a prefix (`comms` here), different for each set on a page. All buttons come first, then all panels in the same order.
- `aria-label`, the `h3` and the picture are optional.
- Do not write `hidden`, `onclick` or `onkeydown`: the central script shows the chosen panel, and the first is chosen on load.

## References and video

A marker is `<sup class="ref"><a class="ref__link" href="#ref-1" id="ref-1-from">`; the first marker for a number has the `id`. The list is `.references > ol.references__list > li#ref-1`, each with its link, an optional `.references__source` and, when cited, a `.references__back` link. `70-references.js` shows the title in `.ref-pop` on hover and keyboard focus. In the builder, authors type `[1]`.

A video on its own is `.media-text__media > iframe`, with a `title` starting "Video: ".

## Headings

Sizes are set by level, once, in `00-base.css`: h1 28px (26px on phones), h2 24px (22px), h3 20px, h4 18px, h5 and h6 16px (h6 italic). Do not set a heading size in a block's CSS. The exceptions are components: accordion titles 16px, card titles 18px, and the "At a glance" and contents box headings.

## Picture cards

Cards that link nowhere:

```html
<div class="card-grid card-grid--3"><div class="card card--accent card--tint"><div class="card__icon card__icon--plain"><img src="map.png" alt="" /></div><div class="card__body"><h3>Understand where you are now</h3><ul><li>Your strengths</li></ul></div></div></div>
```

`card-grid--3`, `card-grid--2`, or plain `card-grid` for as many as fit. The icon holder and the `h3` are each optional. No card goes narrower than 200px; three cards may show two and then one. Pictures have 10px rounded corners.

## Navigation tiles

Each tile is one link: a logo (about 3.75 : 1, `alt=""`) with a name underneath.

```html
<div class="card-grid card-grid--tiles" style="--columns: 3;"><div class="card-grid__item"><a class="card card--tile card--link" href="/bcuhb" aria-label="Organisation name"><figure class="card__media"><img class="card__img" src="logo.png" alt="" width="340" height="91" /></figure><span class="card__body"><span class="card__title">Organisation name</span></span></a></div></div>
```

`--columns` is 2 or 3; phones show one. The `aria-label` repeats the name. A tile that opens in a new tab has no `aria-label`: the hidden notice and icon follow the name inside `card__title`, as on other links.

A tile directory page can open with `.media-text--intro` in place of the banner: the `h1` and introduction in `media-text__body`, a picture (`alt=""`) in `media-text__media`, above the main grid.

## Pathways directory

`.pathways` holds `section.filters.pathways__filters` (hidden until the script runs) and `.pathways__results`, with `.card-grid.card-grid--pathways` of `.card.card--pathway`. Each card carries `data-staff-group`, `data-organisation` (space-separated values), `data-non-nhs-provider` and `data-closes` (a date, `open`, `later` or `closed`). The filters are read from and kept in the address (`?staff-group=dental&organisation=swansea-bay-uhb&non-nhs=on`), so a filtered link can be shared. Two cards across with the filters showing, three without. On phones the filters start closed behind a "Filters" button and the intro picture is hidden. The builder writes all of it: see `builder/core/serialize.js`.

**The framework** is written hidden (`[data-framework]`) and shown only with `?framework=on` (it hides from view; it is not a security measure). Cards carry `data-stage-primary`, `data-stage-secondary`, `data-competencies` and `data-competencies-stage-N`, stage pills, and `.card__framework` (coverage and "See competencies"). The directory adds `.pathways__stages` and `fieldset.pathways__develop`; `?stage=2` and `?develop=teams,quality-1` are kept in the address. On hubs the cards show pills and competencies, with no filters.

## Organisation hub

`section.hero` (no facts strip) with `p.hero__about`, `nav.subnav.subnav--sticky`, `section#programmes.hub-programmes` (a `--secondary-colour` band) holding `.card-grid.card-grid--hub` of the same `.card--pathway` cards as the pathways directory, then `section#opportunities` (optional) and `section#contact` in `.standard-container--narrow`. Up to three cards across, centred; one on phones.

## Homepage

`95-home.css` and `66-home.js`. The sections of the Homepage template, each full width, with `.home-inner` holding the content to 1140px.

| Class | What it is |
|---|---|
| `.home-hero` | Title, introduction and two buttons (`.btn--light`, `.btn--light-outline`) beside a cut-out picture, on the theme colour |
| `.home-links`, `.home-card` | Grey panel: one picture (written once, moved below the cards on phones) and link cards with an icon |
| `.home-programmes`, `.home-programme` | Theme-colour band of programme cards, two across; one left over is centred. `data-closes` as on pathway cards |
| `.home-recent` | One item: picture a third, words two thirds |

## Behaviour compass

`.compass` holds `.compass__icon` (a picture, `alt=""`) and `.compass__cards`, four `.compass__card` with `--attending`, `--understanding`, `--empathising`, `--helping` in that order, each an `h3` and text. Two by two, with the picture behind their left side; at 600px and below the picture sits above one column. The colours are `--compass-*` and do not change with the theme.

## Cohorts and quotes

The How to apply section can end with text and `.cohorts`: each `li` is a `strong` name and a `span` of `Date:` and `Location:`. A quote can have several `p` in its `blockquote`, with one opening mark on the first and one closing mark on the last.

## Cards

Heading cards are written `<h3><a class="stretched-link" href="…"><span class="card__number">1.</span> Title</a></h3>`; the number is optional.

Parts: `__media` (wraps an image so a badge can sit on it), `__img` (`--banner` is 150px tall), `__body`, `__title`, `__subtitle`, `__text`, `__meta` (a row of short facts), `__facts` (a list of facts with icons), `__note`, `__cta`, `__date`, `__icon` (`--plain` is the bare glyph), `__number`.

| Modifier | Effect | Used for |
|---|---|---|
| (none) | White, rounded, soft shadow | Pathway card, contact card |
| `--link` | The whole card is one link (`.stretched-link` inside, or the card is the `<a>`); lifts on hover, rings on keyboard focus | Resource, course, slim, event, numbered, tile |
| `--row` | Image or date on the left, text on the right | Slim resource card, event card |
| `--accent` | Primary-colour bar across the top | Contact card, navigation cards |
| `--tint` | Secondary colour as background, no shadow | Navigation cards |
| `--action` | Icon, text and button stacked; rows line up across a row of cards | Navigation card with a button |
| `--numbered` | Number, title and big icon | Numbered navigation card |
| `--tile` | Image on top and a centred link underneath; image zooms on hover | Directory tile |

`.card-grid` lays cards out. The default fits as many 260-300px cards as possible.

| Modifier | Effect |
|---|---|
| `--2` | Two equal columns (one on phones) |
| `--3` | Three equal columns (one below 768px) |
| `--numbered` | 185-210px columns, centred; add `--start` to left-align |
| `--capped` | With `--2`: columns never wider than 450px |
| `--even` | Every row the same height |
| `--list` | One column, full width of the content column |
| `--tiles` | Centred rows of `.card-grid__item`; `style="--columns: 3"` sets tiles per row |

## Media beside text

`<div class="media-text"> <div class="media-text__media"> ... <div class="media-text__body"> ...`. The two parts can come in either order in the HTML; the CSS places them.

| Modifier | Layout |
|---|---|
| (none) | Picture on the left, a little narrower than the text |
| `--flip` | Picture on the right |
| `--center` | Even columns, vertically centred, 320px picture. A `.btn-group` in the media part makes "text and actions". |
| `--feature` | Portrait picture and a heading, for one important document |
| `--intro` | Page intro: text (max 450px) and a banner picture, instead of the banner image |
| `--hero` | Programme hero: text and a large picture. Wrap it in `<section class="hero">` with `.hero__facts` (`__facts-list`) and `.hero__facts-mobile`. |
| `--profile` | Small picture, wide text (educator, provider) |

## Subnav

`<nav class="subnav">` with `.subnav__list` and links; the current link has `aria-current="page"`. `.subnav--sticky` sticks under the navbar, spreads larger links across the band and links to sections of the same page; `ytd-template.js` measures it.

## Other blocks

| Block | Classes |
|---|---|
| Pills | `.pill` with `--open`, `--soon`, `--closed`, `--badge` (over an image), `--chip` (filter button, `.is-on` when chosen); `.pill-group` |
| Info callout | `.info-toggle`, `.info-callout` with `--centered`, `--mobile` |
| Filters | `.filters__header`, `__panel`, `__row`, `__field`, `__checkbox`, `__actions` (buttons are `.btn`) |
| Data list | `dl.data-list` with `<div><dt><dd></div>` rows; `--label-width` sets the label column |
| Key facts | `.key-facts`, `__note` |
| Cohorts | `.cohorts` |
| Filter bar | `.filter-bar`, with `.pill--chip` buttons |
| Clauses, numbered list, quotes | `.clauses`, `.numbered-list`, `.quotes` |
| Layout | `.main-grid` (`--wide`, `.no-toc`), `.standard-container` (`--narrow`) |

## Standalone (not merged, and why)

| Block | Why it stays separate |
|---|---|
| Accordion | Bootstrap collapse markup |
| Icon toggle (`.data-icons-grid`, `.data-icon-card`, `.content-display`) | A tab-like control, not a card |
| Image and text wrap (`.image-text-section`) | The text wraps round a floated image, which a grid cannot do |
| Table, figure, hero text, contents nav, at a glance, breadcrumb | No overlap with anything else |

## JavaScript

| Module | What it does | Markup it needs |
|---|---|---|
| `10-page-offset.js` | Sets `--thinqi-navbar-height` and `--anchor-section-offset` on load and resize. | The platform header: `[data-cms-block='site-chrome']` (an empty placeholder the platform fills in after the page loads; its own height, or its fixed/sticky children, measured again when it is drawn), then `div.app-chrome` or `.public-site-header`; optional `.subnav--sticky`. The page container has no top margin: the platform header takes its own space. |
| `80-icon-tabs.js` | Icon tabs: shows the chosen panel; arrow keys, Home, End. | `.icon-tabs` |
| `70-references.js` | The title box on reference markers; Escape closes it. | `a.ref__link` |
| `20-tooltips-back-to-top.js` | Bootstrap tooltips (if Bootstrap is loaded); back to top. | `[data-bs-toggle="tooltip"]`, `.back-to-top` |
| `30-icon-accordion.js` | One icon-toggle panel open at a time. Globals `openAccordion` and `openAccordionKey`. | `.data-icon-trigger`, `.content-display` |
| `40-info-callout.js` | Opens and closes info callouts (click, click outside, Escape). | `.info-toggle[aria-controls]` |
| `50-collapsible-panel.js` | Shows and hides a panel and swaps the button text. | `button[data-panel-toggle][aria-controls]`; optional `data-label-show`, `data-label-hide` |
| `60-resource-filter.js` | Text and chip filtering of cards. | `[data-filter-search]`, `.pill--chip[data-chip]`, `[data-filter]`, `.filter-bar__count` |

There is no theme code in the JS.

## Renamed from the earlier V4 draft

| Old | New |
|---|---|
| `.buttons`, `.buttons a`, `.nav-card__button`, `.course-start`, `.cta-button`, `.pathway-card__button`, `.pathway-filters__apply/clear/toggle` | `.btn-group`, `.btn` (+ `--sm`, `--block`, `--outline`, `--ghost`) |
| `.cards-grid`, `.nav-cards-grid`, `.slim-cards`, `.event-list`, `.pathway-cards-grid`, `.navigation-row` | `.card-grid` (+ `--3`, `--2 --even`, `--list`, `--2 --capped`, `--tiles`) |
| `.card` (resource), `.slim-card`, `.event-list li`, `.pathway-card`, `.contact-card`, `.nav-card`, `.nav-card--numbered`, `.navigation-tile` | `.card` + `--link`, `--row`, `--accent`, `--tint`, `--action`, `--numbered`, `--tile` |
| `.course-badge`, `.chip`, `.chips` | `.pill--badge`, `.pill--chip`, `.pill-group` |
| `.two-column`, `.flex-section`, `.featured-publication`, `.page-intro`, `.hero__innergrid`, `.educators__card`, `.provider__innergrid` | `.media-text` + variants |
| `.page-subnav`, `#subnav` | `.subnav`, `.subnav--sticky` |
| `.pathway-info-toggle`, `.pathway-info-callout` | `.info-toggle`, `.info-callout` |
| `.pathway-filters__*`, `.pathway-filter-field` | `.filters__*` |
| `.contact-card__details`, `.slim-rows` | `.data-list` (`.slim-rows` was unused) |

## Profession guidance

`97-roles.css` and `68-role-search.js`, all under `.roles` and acting only on `[data-ytd-role-search]`, so a page that carries its own search script is untouched.

| Class or attribute | What it is |
|---|---|
| `data-ytd-role-search` | Marks the content the search works on |
| `.roles__panel`, `.roles__links` | The list of links to the groups, three across (two up to 768px, one up to 480px) |
| `.roles__search`, `__box`, `__input`, `__suggestions`, `__option` | The search box and its suggestions. Starts `hidden`; the script shows it |
| `.roles__result` | Where the picked group or profession is shown |
| `.roles__group`, `.roles__profession` | A group, and one profession's panel. `data-searchable` on its button puts it in the search. `data-filter` on a group holds other words that find it, separated by commas |
| `.pdf-size` | A file size after a link |

## Shared footer

A page opts in with one line, just inside the end of `#page-container`:

```html
<div class="site-footer" data-ytd-footer></div>
```

The script fetches `v4/footer/<theme>.json` from GitHub Pages and draws it, in Welsh when the address starts `/cy/`. Whatever is already inside the line stays if the file can't be read. Edit the file with **Edit the footer** in the builder (`builder/footer.html`). It is content: no release. `builder/core/footer.js` and `src/js/67-footer.js` write the same markup, so change them together.

| Class | What it is |
|---|---|
| `.site-footer` | The whole footer |
| `.site-footer__journey`, `__inner`, `__grid`, `__group` | The groups of links on the grey band, two across |
| `.site-footer__bar` | The row of links on the theme colour, two by two on small phones |
