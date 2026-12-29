// Page model in, HTML out. Pure: no DOM, so it runs the same in the browser and in Node.
import { STAGES, AREAS } from "./framework.js";
import { BLOCKS } from "../blocks/index.js";
import { createIds } from "./ids.js";
import { esc, newTabAttrs, NEW_TAB_TAIL } from "../blocks/util.js";
import { VENDOR, REPO } from "./vendor.js";
import { linkReferences } from "./refs.js";
import { footerSlot, footerFor } from "./footer.js";
import { STAFF_GROUPS, ORGANISATIONS } from "./pathways.js";
import { anchor } from "../blocks/home.js";

// Writes one block and everything inside it. A block may `resolve` first (claim its ids, list itself for the contents), then
// offer a `scope` to its children (an accordion tells its items its name), then write itself around their output.
export function renderNode(node, ctx, registry = BLOCKS) {
  const def = registry[node.type];
  if (!def) throw new Error(`Unknown block "${node.type}"`);
  const info = def.resolve ? def.resolve(node, ctx) : {};
  const childCtx = def.scope ? def.scope(info, ctx) : ctx;
  const inner = node.children.map((c) => renderNode(c, childCtx, registry)).join(def.joinChildren ?? "");
  const html = def.generateHTML(node.values, ctx, inner, info);
  // Preview only: comments around a block let the preview map a click back to the block. They never reach the exported page.
  return ctx.mark ? `<!--ytd:${node.uid}-->${html}<!--/ytd:${node.uid}-->` : html;
}

export function newContext({ mark = false } = {}) {
  return { ids: createIds(), toc: [], mark };
}

const li = (s) => `<li>${s}</li>`;

const banner = (b) => `<header class="header"><img id="header-img" src="${esc(b.src)}" alt="${esc(b.alt)}" /></header>`;

// The other top: the title and introduction, with a decorative picture beside them. The title is here, so not in the content column.
const intro = (title, i) => `<div class="media-text media-text--intro"><div class="media-text__body">${title}${i?.html ?? ""}</div><div class="media-text__media"><img src="${esc(i?.image ?? "")}" alt="" /></div></div>`;

const subnav = (s) =>
  `<nav class="subnav" aria-label="${esc(s.label)}"><ul class="subnav__list standard-container">${s.items
    .map((i) => li(`<a href="${esc(i.url)}"${i.current ? ' aria-current="page"' : ""}>${esc(i.label)}</a>`))
    .join("")}</ul></nav>`;

const toc = (entries) =>
  `<nav id="table-of-contents" aria-labelledby="table-of-contents-heading"><p id="table-of-contents-heading">Table of Contents</p><ul>${entries
    .map((e) => li(`<a href="#${e.id}" class="toc-link">${esc(e.label)}</a>`))
    .join("")}</ul></nav>`;

const glance = (g) => `<div id="at-a-glance"><h2 id="at-a-glance-heading">${esc(g.heading)}</h2><ul>${g.items.map((i) => li(esc(i))).join("")}</ul></div>`;

const BACK_TO_TOP = '<button class="back-to-top" aria-label="Back to top"><i class="fa-solid fa-circle-chevron-up" aria-hidden="true"></i><span>Back to Top</span></button>';

const FACT_ICONS = { level: "fa-layer-group", eligibility: "fa-user-check", applications: "fa-clipboard-check" };
const LEVEL_ASK = "Unsure what is your leadership level?";
const levelCallout = (cls, id, url) =>
  `<div class="info-callout ${cls}" id="${id}" hidden><strong>${LEVEL_ASK}</strong> Learn more about the <a href="${esc(url)}"${newTabAttrs(url)}>Leadership and Management Framework${NEW_TAB_TAIL}</a>.</div>`;
const infoToggle = (id) => `<button type="button" class="info-toggle" aria-label="More information about leadership level" aria-expanded="false" aria-controls="${id}"><i class="fa-solid fa-circle-info" aria-hidden="true"></i></button>`;
const fact = (key, inner) => `<li><i class="fa-solid ${FACT_ICONS[key]}" aria-hidden="true"></i>${inner}</li>`;

// The Applications fact follows the How to apply section: Closed when it says applications are closed, otherwise Open. Editors do not
// type it, so the two can never disagree. A page with no such section keeps whatever was read from it.
export function applicationsFact(page) {
  const apply = page.children.find((n) => n.type === "programme-apply");
  if (!apply) return page.programme.applications;
  return (apply.values.status || "open") === "open" ? "Open" : "Closed";
}

// The Programme hero: logo, title, intro and picture, then the facts strip (once for wide screens, once for phones).
function programmeHero(page) {
  const { programme: p, meta } = page;
  const img = (i, cls = "") => `<img${cls} src="${esc(i.src)}" alt="${esc(i.alt)}" />`;
  const desktop = [
    fact("level", `<span>Framework Level<strong>${esc(p.level)}</strong></span>${infoToggle("leadership-level-info")}${levelCallout("info-callout--centered", "leadership-level-info", p.levelUrl)}`),
    fact("eligibility", `<span>Eligibility<strong>${esc(p.eligibility)}</strong></span>`),
    fact("applications", `<span>Applications<strong>${esc(applicationsFact(page))}</strong></span>`),
  ].join("");
  const mobile = [
    fact("level", `<span>Framework Level: <strong>${esc(p.level)}</strong> ${infoToggle("leadership-level-info-mobile")}</span>${levelCallout("info-callout--mobile", "leadership-level-info-mobile", p.levelUrl)}`),
    fact("eligibility", `<span>Eligibility: <strong>${esc(p.eligibility)}</strong></span>`),
    fact("applications", `<span>Applications: <strong>${esc(applicationsFact(page))}</strong></span>`),
  ].join("");
  return `<section class="hero"><div class="media-text media-text--hero"><div class="media-text__body"><div>${img(p.logo, ' class="hero__logo"')}<h1>${esc(meta.title)}</h1><p>${esc(p.intro)}</p></div></div><div class="media-text__media">${img(p.image)}</div></div><div class="hero__facts"><ul class="hero__facts-list">${desktop}</ul></div><ul class="hero__facts-mobile">${mobile}</ul></section>`;
}

// The Programme page: hero, a row of links to its sections, then the sections in a narrow column.
function renderProgramme(page, registry, mark) {
  const ctx = newContext({ mark });
  const content = page.children.map((n) => renderNode(n, ctx, registry)).join("\n");
  const nav = ctx.toc.length
    ? `<nav class="subnav subnav--sticky" aria-label="sub navigation"><ul class="subnav__list standard-container">${ctx.toc.map((e) => li(`<a href="#${e.id}">${esc(e.label)}</a>`)).join("")}</ul></nav>`
    : "";
  return [
    `<div id="page-container" data-theme="${esc(page.theme)}" data-base-version="${esc(page.baseVersion)}">`,
    programmeHero(page),
    nav,
    '<div class="standard-container standard-container--narrow">',
    content,
    `<p class="timestamp">Webpage last updated on <span class="timestamp__date">${esc(page.meta.updated)}</span>.</p>`,
    "</div>",
    BACK_TO_TOP,
    "</div>",
  ]
    .filter((x) => x !== "")
    .join("\n");
}

// The organisation hub: logo, title, introduction and photo; a row of links to the sections; the programmes on a tinted band
// across the page; then the other sections in a narrow column.
function renderHub(page, registry, mark) {
  const ctx = newContext({ mark });
  const [band = "", ...rest] = page.children.map((n) => renderNode(n, ctx, registry));
  const { hub, meta } = page;
  const about = `<p class="hero__about"><a href="${esc(hub.about)}" target="_blank" rel="noopener noreferrer">About ${esc(hub.name)}${NEW_TAB_TAIL}</a></p>`;
  const img = (i, cls = "") => `<img${cls} src="${esc(i.src)}" alt="${esc(i.alt)}" />`;
  return [
    `<div id="page-container" data-theme="${esc(page.theme)}" data-base-version="${esc(page.baseVersion)}">`,
    `<section class="hero"><div class="media-text media-text--hero"><div class="media-text__body"><div>${img(hub.logo, ' class="hero__logo"')}<h1>${esc(meta.title)}</h1>${hub.intro}${about}</div></div><div class="media-text__media">${img(hub.image)}</div></div></section>`,
    `<nav class="subnav subnav--sticky" aria-label="sub navigation"><ul class="subnav__list standard-container">${ctx.toc.map((e) => li(`<a href="#${e.id}">${esc(e.label)}</a>`)).join("")}</ul></nav>`,
    band,
    '<div class="standard-container standard-container--narrow">',
    ...rest,
    `<p class="timestamp">Webpage last updated on <span class="timestamp__date">${esc(meta.updated)}</span>.</p>`,
    "</div>",
    BACK_TO_TOP,
    "</div>",
  ]
    .filter((x) => x !== "")
    .join("\n");
}

// The homepage: the hero on the theme colour, then full-width sections. No banner, contents list or "last updated" line.
function renderHomepage(page, registry, mark) {
  const ctx = newContext({ mark });
  const sections = page.children.map((n) => renderNode(n, ctx, registry));
  const { home, meta } = page;
  const button = (b, cls) => (b.label ? anchor(b.url, esc(b.label), b.newTab, `btn ${cls}`) : "");
  return [
    `<div id="page-container" data-theme="${esc(page.theme)}" data-base-version="${esc(page.baseVersion)}">`,
    `<section class="home-hero"><div class="home-hero__inner home-inner"><div class="home-hero__body"><h1>${esc(meta.title)}</h1><p>${esc(home.intro)}</p><div class="home-hero__buttons">${button(home.button1, "btn--light")}${button(home.button2, "btn--light-outline")}</div></div><div class="home-hero__media"><img src="${esc(home.image.src)}" alt="${esc(home.image.alt)}" /></div></div></section>`,
    ...sections,
    BACK_TO_TOP,
    "</div>",
  ].join("\n");
}

// The filters are fixed. They start hidden: the page's script shows them, so without it nothing is offered that would not work.
const filterSelect = (id, label, name, list) => `<div class="filters__field"><label for="${id}">${label}</label><select id="${id}" data-filter-by="${name}"><option value="">Any</option>${list.map(([v, l]) => `<option value="${v}">${esc(l)}</option>`).join("")}</select></div>`;
// The framework parts of the directory, all written hidden: the page's script shows them when the address has ?framework=on.
const stageChoice = (id, label) => `<button type="button" class="btn btn--sm btn--outline" data-stage="${id}" aria-pressed="${!id}">${label}</button>`;
const stageBar = () => `<div class="pathways__stages" data-framework hidden><div class="pathways__stage-buttons" role="group" aria-label="Framework stage">${[["", "Any stage"], ...STAGES].map(([id, label]) => stageChoice(id, label)).join("")}</div><p><a href="https://heiw.nhs.wales/nhs-leadership-and-management-framework/" target="_blank" rel="noopener noreferrer">About the Leadership and Management Framework<span class="visually-hidden"> (opens in a new tab)</span></a></p></div>`;
const developChoice = (id, text) => `<label class="filters__checkbox"><input type="checkbox" data-develop="${id}" /> ${text}</label>`;
const developFilter = () => `<fieldset class="pathways__develop" data-framework hidden><legend>What do you want to develop?</legend><button type="button" class="btn btn--sm btn--outline pathways__develop-open" data-develop-open aria-expanded="false" aria-controls="pathway-develop">Choose what to develop (<span data-develop-count>0</span> chosen)</button><div class="pathways__develop-list" id="pathway-develop">${AREAS.map((a) => `<p class="pathways__area">${a.name}</p>${a.domains.map((d) => `<div class="pathways__domain">${developChoice(d.id, d.name)}<details><summary>Competencies<span class="visually-hidden">: ${d.name}</span></summary>${d.competencies.map(([id, text]) => developChoice(id, text)).join("")}</details></div>`).join("")}`).join("")}</div></fieldset>`;
const pathwayFilters = () => `<section class="filters pathways__filters" aria-label="Filters" hidden><div class="filters__header"><h2>Filters</h2><button type="button" class="btn btn--ghost btn--sm" data-panel-toggle aria-expanded="true" aria-controls="pathway-filters-panel" data-label-show="Show filters" data-label-hide="Hide filters">Hide filters</button></div><button type="button" class="btn btn--outline pathways__open" data-filters-open aria-expanded="false" aria-controls="pathway-filters-panel"><span>Filters <span data-filters-count></span></span> <i class="fa-solid fa-chevron-down" aria-hidden="true"></i></button><div class="filters__panel" id="pathway-filters-panel">${filterSelect("filter-staff-group", "Your staff group", "staff-group", STAFF_GROUPS)}${filterSelect("filter-organisation", "Your organisation", "organisation", ORGANISATIONS)}<label class="filters__checkbox"><input type="checkbox" data-filter-non-nhs /> Include offers from non-NHS providers</label>${developFilter()}<button type="button" class="btn btn--sm btn--outline" data-clear-filters>Clear filters</button><button type="button" class="btn btn--block pathways__done" data-filters-done>Show programmes (<span data-results-count></span>)</button></div></section>`;

// The pathways directory: title and intro beside a picture, filters in a side column, then the programme cards.
function renderPathways(page, registry, mark) {
  const ctx = newContext({ mark });
  const cards = page.children.map((n) => renderNode(n, ctx, registry)).join("\n");
  return [
    `<div id="page-container" data-theme="${esc(page.theme)}" data-base-version="${esc(page.baseVersion)}">`,
    intro(`<h1 id="header-h1">${esc(page.meta.title)}</h1>`, page.intro),
    '<div class="main-grid main-grid--wide standard-container no-toc">',
    '<div class="content-column">',
    '<div class="content-body">',
    stageBar(),
    '<div class="pathways">',
    pathwayFilters(),
    '<div class="pathways__results">',
    '<p class="pathways__still" hidden><strong>Still filtering by:</strong> <span></span> <button type="button" class="pathways__clear" data-clear-filters>Clear</button></p>',
    `<p class="pathways__status"><span>Programmes shown:</span> <span data-results-count>${page.children.length}</span></p>`,
    '<h2 data-group="all">Complete structured learning</h2>',
    ...STAGES.map(([id, label]) => `<h2 data-group="best" data-stage="${id}" hidden>Best fit for ${label}</h2>`),
    '<div class="card-grid card-grid--pathways">',
    cards,
    "</div>",
    '<h2 data-group="also" hidden>Also suitable</h2>',
    '<div class="card-grid card-grid--pathways card-grid--also" hidden></div>',
    '<p class="pathways__none" hidden>No programmes match your choices. Try removing one.</p>',
    "</div></div>",
    `<p class="timestamp">Webpage last updated on <span class="timestamp__date">${esc(page.meta.updated)}</span>.</p>`,
    "</div></div></div>",
    BACK_TO_TOP,
    "</div>",
  ]
    .filter((x) => x !== "")
    .join("\n");
}

// The Profession guidance page: an introduction, a link to each group, a search box, then the groups. The search box starts
// hidden: the page's script shows it, so without the script nothing is offered that would not work. Its messages are here, in
// the page, so they can be translated.
const SEARCH_MESSAGES = [["none", "No matching professions"], ["available", "Suggestions available:"], ["browse", "Use the up and down arrows to browse."], ["showing", "Showing guidance for:"], ["selected", "selected profession"]];
const roleSearch = () =>
  `<section class="roles__search" id="search-section" hidden><h2 id="search-heading">Specific Profession</h2><div class="roles__box"><label><i class="fa-solid fa-magnifying-glass" aria-hidden="true"></i><input type="text" id="search-input" class="roles__input" placeholder="Search your profession..." aria-labelledby="search-heading" role="combobox" aria-autocomplete="list" aria-expanded="false" aria-controls="suggestion-results" autocomplete="off" /></label><ul id="suggestion-results" class="roles__suggestions" role="listbox" aria-label="Profession suggestions"></ul></div><div id="search-status" class="visually-hidden" aria-live="polite"></div><div id="search-messages" hidden>${SEARCH_MESSAGES.map(([id, words]) => `<p data-search-message="${id}">${words}</p>`).join("")}</div></section>`;

function renderRoles(page, registry, mark) {
  const ctx = newContext({ mark });
  const groups = page.children.map((n) => renderNode(n, ctx, registry)).join("\n");
  return [
    `<div id="page-container" data-theme="${esc(page.theme)}" data-base-version="${esc(page.baseVersion)}">`,
    page.banner ? banner(page.banner) : "",
    '<div class="main-grid main-grid--roles standard-container no-toc">',
    '<div class="content-column">',
    `<h1 id="header-h1">${esc(page.meta.title)}</h1>`,
    '<div class="content-body roles" data-ytd-role-search="">',
    page.guide.intro,
    `<section class="roles__panel" id="profession-groups"><h2>Profession Groups</h2><div class="roles__links">${ctx.toc.map((e) => `<a href="#${e.id}">${esc(e.label)}</a>`).join("")}</div></section>`,
    roleSearch(),
    '<div id="search-results-box" class="roles__result"></div>',
    '<div id="content-container" class="roles__content">',
    groups,
    "</div>",
    `<p class="timestamp">Webpage last updated on <span class="timestamp__date">${esc(page.meta.updated)}</span>.</p>`,
    "</div></div></div>",
    BACK_TO_TOP,
    "</div>",
  ]
    .filter((x) => x !== "")
    .join("\n");
}

// Just the page: <div id="page-container"> ... </div>.
export function renderPage(page, registry = BLOCKS, { mark = false } = {}) {
  const html = linkReferences(writePage(page, registry, mark), referenceCount(page.children));
  return page.footer ? withFooter(html, footerFor(page.theme)) : html;
}

// The shared footer goes at the bottom of the page, just before the back to top button.
function withFooter(html, data) {
  const at = html.lastIndexOf(BACK_TO_TOP);
  return `${html.slice(0, at)}${footerSlot(data)}\n${html.slice(at)}`;
}

// How many references the page's first References block holds: [n] is a marker only up to this number.
function referenceCount(nodes) {
  for (const n of nodes) {
    if (n.type === "references") return n.values.items.length;
    const inside = referenceCount(n.children);
    if (inside !== null && inside > 0) return inside;
  }
  return 0;
}

function writePage(page, registry, mark) {
  if (page.shell.preset === "directory-pathways") return renderPathways(page, registry, mark);
  if (page.shell.preset === "homepage") return renderHomepage(page, registry, mark);
  if (page.shell.preset === "organisation-hub") return renderHub(page, registry, mark);
  if (page.shell.preset === "role-guidance") return renderRoles(page, registry, mark);
  if (page.shell.fixed) return renderProgramme(page, registry, mark);
  const ctx = newContext({ mark });
  const content = page.children.map((n) => renderNode(n, ctx, registry)).join("\n"); // first: this is what fills the contents list
  const { shell, meta } = page;
  const withToc = shell.toc && ctx.toc.length > 0;
  const grid = ["main-grid", shell.width === "wide" ? "main-grid--wide" : "", "standard-container", withToc ? "" : "no-toc"].filter(Boolean).join(" ");
  const title = `<h1 id="header-h1">${esc(meta.title)}</h1>`;
  const hasIntro = shell.top === "intro";
  const parts = [
    `<div id="page-container" data-theme="${esc(page.theme)}" data-base-version="${esc(page.baseVersion)}">`,
    shell.top === "banner" && page.banner ? banner(page.banner) : "",
    hasIntro ? intro(title, page.intro) : "",
    shell.subnav && page.subnav ? subnav(page.subnav) : "",
    `<div class="${grid}">`,
    '<div class="content-column">',
    hasIntro ? "" : title,
    shell.glance && page.atAGlance ? glance(page.atAGlance) : "",
    withToc ? toc(ctx.toc) : "", // after the title and At a glance: the order it is read in (the CSS moves it left on wide screens)
    '<div class="content-body">',
    content,
    `<p class="timestamp">Webpage last updated on <span class="timestamp__date">${esc(meta.updated)}</span>.</p>`,
    "</div></div></div>",
    BACK_TO_TOP,
    "</div>",
  ];
  return parts.filter((p) => p !== "").join("\n");
}

// The tags a page needs besides its own code. `version` is the page's data-base-version: "4" floats to the newest 4.x.x (no integrity
// hash, because the file changes); "4.0.0" pins that release and carries its hash from releases.json.
export function assetTags(version, releases) {
  const cdn = (v) => `https://cdn.jsdelivr.net/gh/${REPO}@${v}/v4/dist/ytd-template`;
  let css, js;
  if (/^\d+$/.test(version)) {
    if (!Object.keys(releases).some((r) => r.split(".")[0] === version)) throw new Error(`No ${version}.x.x release exists`);
    css = `<link href="${cdn(version)}.css" rel="stylesheet" crossorigin="anonymous" />`;
    js = `<script src="${cdn(version)}.js" crossorigin="anonymous"></script>`;
  } else {
    const r = releases[version];
    if (!r) throw new Error(`No release ${version} exists`);
    css = `<link href="${cdn(`v${version}`)}.css" rel="stylesheet" integrity="${r.css}" crossorigin="anonymous" />`;
    js = `<script src="${cdn(`v${version}`)}.js" integrity="${r.js}" crossorigin="anonymous"></script>`;
  }
  const lib = (v, tag) => (tag === "link" ? `<link href="${v.url}" rel="stylesheet" integrity="${v.integrity}" crossorigin="anonymous"${v.referrerpolicy ? ` referrerpolicy="${v.referrerpolicy}"` : ""} />` : `<script src="${v.url}" integrity="${v.integrity}" crossorigin="anonymous"></script>`);
  return {
    head: [css, lib(VENDOR.bootstrapCss, "link"), lib(VENDOR.fontAwesomeCss, "link")].join("\n"),
    scriptsBefore: lib(VENDOR.bootstrapJs, "script"), // Bootstrap's JS before the page; it must load once only
    scriptsAfter: js,
  };
}

// What to paste into the platform: the style tags, Bootstrap's script, the page, then the page's own script.
export function pageForPlatform(page, releases, registry = BLOCKS) {
  const t = assetTags(page.baseVersion, releases);
  return [t.head, t.scriptsBefore, renderPage(page, registry), t.scriptsAfter].join("\n");
}
