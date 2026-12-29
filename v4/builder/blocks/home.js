// The Homepage's own blocks. The page is a fixed layout (see core/shells.js): the hero is page settings (core/settings.js), and
// below it two link bands, the programmes band, the recent item, the journey links and the link bar.
//
// Headings can highlight words: the editor types *asterisks* round them, and the page holds <strong>. In the Translate view that is a
// pair of tags the Welsh can put round whichever words need it.
import { esc, newTabAttrs, NEW_TAB_TAIL } from "./util.js";
import { has, kidsOf, textOf } from "../core/dom.js";
import { isDate, dateText, APPLICATIONS } from "../core/pathways.js";

export const highlight = (text) => esc(text).replace(/\*([^*]+)\*/g, "<strong>$1</strong>");
// The heading as the editor typed it: <strong> back to asterisks.
const typed = (el) => (el ? [...el.childNodes].map((n) => (n.nodeType === 1 && n.tagName === "STRONG" ? `*${n.textContent}*` : n.textContent)).join("").replace(/\s+/g, " ").trim() : "");

// The link card icons: a short list, so they stay white and sharp with nothing to upload.
export const ICONS = [
  ["fa-compass", "Compass"],
  ["fa-gear", "Cog"],
  ["fa-lightbulb", "Light bulb"],
  ["fa-graduation-cap", "Graduation cap"],
  ["fa-circle-plus", "Plus"],
  ["fa-calendar-check", "Calendar"],
  ["fa-users", "People"],
  ["fa-comments", "Speech bubbles"],
  ["fa-book-open", "Open book"],
  ["fa-chart-line", "Chart"],
  ["fa-route", "Route"],
  ["fa-award", "Award"],
];

const blankPicture = () => ({ src: "", alt: "" });
const picture = (p, cls = "") => `<img${cls ? ` class="${cls}"` : ""} src="${esc(p.src)}" alt="${esc(p.alt)}" />`;
const readPicture = (img) => ({ src: img?.getAttribute("src") ?? "", alt: img?.getAttribute("alt") ?? "" });

// A link, with the new-tab notice and icon when it opens in one.
export const anchor = (url, label, newTab, cls = "") => `<a${cls ? ` class="${cls}"` : ""} href="${esc(url)}"${newTab ? newTabAttrs(url) : ""}>${label}${newTab ? NEW_TAB_TAIL : ""}</a>`;
export function readAnchor(a) {
  const copy = a?.cloneNode(true);
  copy?.querySelectorAll(".visually-hidden, i").forEach((n) => n.remove());
  return { label: copy ? textOf(copy) : "", url: a?.getAttribute("href") ?? "", newTab: a?.getAttribute("target") === "_blank" };
}

const linkFields = [
  { type: "text", id: "label", label: "Words on the link" },
  { type: "text", id: "url", label: "Web address" },
  { type: "checkbox", id: "newTab", label: "Open in a new tab" },
];
export const blankLink = (label = "") => ({ label, url: "#placeholder", newTab: false });

const base = { page: "homepage", group: "Homepage", placement: "home", accepts: null, uses: [] };
const headingField = { type: "text", id: "title", label: "Heading", help: "Put *asterisks* round the words to highlight." };
const newTabField = { type: "checkbox", id: "newTab", label: "Open in a new tab" };

// ---- link band -----------------------------------------------------------------------------------------------------

const blankCard = (title = "", icon = "fa-compass") => ({ icon, title, text: "", url: "#placeholder", newTab: false });

export const homeLinks = {
  ...base,
  id: "home-links",
  label: "Link band",
  description: "A heading, a picture and link cards on a grey panel.",
  uses: ["home"],
  fields: [
    headingField,
    { type: "picture", id: "image", label: "Picture of people" },
    {
      type: "list", id: "cards", label: "Link cards", itemLabel: "Card", addLabel: "+ Add a card", blank: blankCard,
      item: [
        { type: "select", id: "icon", label: "Icon", options: ICONS.map(([value, label]) => ({ value, label })) },
        { type: "text", id: "title", label: "Title" },
        { type: "textarea", id: "text", label: "Short text" },
        { type: "text", id: "url", label: "Web address" },
        newTabField,
      ],
    },
  ],
  defaults: () => ({ title: "Learn about *leadership and management*", image: blankPicture(), cards: [blankCard("First card"), blankCard("Second card", "fa-gear"), blankCard("Third card", "fa-lightbulb")] }),
  generateHTML: (v) => {
    const cards = v.cards.map((c) => `<div class="home-card"><i class="fa-solid ${esc(c.icon)} home-card__icon" aria-hidden="true"></i><h3>${anchor(c.url, esc(c.title), c.newTab, "stretched-link")}</h3><p>${esc(c.text)}</p></div>`).join("");
    return `<section class="home-links"><div class="home-links__panel home-inner"><h2>${highlight(v.title)}</h2><div class="home-links__grid"><div class="home-links__media">${picture(v.image)}</div>${cards}</div></div></section>`;
  },
  match: (el) => has(el, "home-links"),
  parse: (el) => ({
    values: {
      title: typed(el.querySelector("h2")),
      image: readPicture(el.querySelector(".home-links__media img")),
      cards: [...el.querySelectorAll(".home-card")].map((card) => {
        const { label, url, newTab } = readAnchor(card.querySelector("h3 a"));
        const icon = [...(card.querySelector("i.home-card__icon")?.classList ?? [])].find((c) => ICONS.some(([id]) => id === c)) ?? "";
        return { icon, title: label, text: textOf(card.querySelector("p")), url, newTab };
      }),
    },
  }),
};

// ---- programmes open for applications ------------------------------------------------------------------------------

export const MAX_PROGRAMMES = 4;
// The programmes band lists what can be applied for now: a date still to come (the page's script hides it once past) or all year.
export const neverShown = (p) => p.applications === "later" || p.applications === "closed";
const blankProgramme = () => ({ title: "New programme", note: "", description: "", image: blankPicture(), url: "#placeholder", newTab: false, audience: "", applications: "date", closes: "", opensText: "" });

const closesValue = (p) => (["open", "later", "closed"].includes(p.applications) ? p.applications : isDate(p.closes) ? p.closes : "");

function programmeCard(p) {
  const closes = closesValue(p);
  const fact = (icon, text) => `<li><i class="fa-solid ${icon}" aria-hidden="true"></i> ${text}</li>`;
  const facts = [
    p.audience && fact("fa-user", esc(p.audience)),
    closes === "open" && fact("fa-clipboard-check", "<strong>Open for applications all year</strong>"),
    closes === "later" && p.opensText && fact("fa-hourglass-start", `<strong>${esc(p.opensText)}</strong>`),
    closes === "closed" && fact("fa-circle-xmark", "<strong>Applications closed</strong>"),
    isDate(closes) && fact("fa-clipboard-check", `<strong>Applications close ${dateText(closes)}</strong>`),
  ].filter(Boolean).join("");
  const note = p.note ? ` <span class="home-programme__note">${esc(p.note)}</span>` : "";
  // The whole card is the link on its title (stretched), so the button is only its shape.
  return `<div class="home-programme" data-closes="${closes}"${neverShown(p) ? " hidden" : ""}>${picture(p.image, "home-programme__picture")}<div class="home-programme__body"><h3>${anchor(p.url, `${esc(p.title)}${note}`, p.newTab, "stretched-link")}</h3><p class="home-programme__desc">${esc(p.description)}</p><ul class="home-programme__facts">${facts}</ul><span class="btn btn--block" aria-hidden="true">Find out more</span></div></div>`;
}

function readProgramme(card) {
  const a = card.querySelector("h3 a");
  const copy = a?.cloneNode(true);
  const note = copy?.querySelector(".home-programme__note");
  const noteText = textOf(note);
  note?.remove();
  const { label, url, newTab } = readAnchor(copy);
  const closes = card.getAttribute("data-closes") ?? "";
  const fact = (icon) => textOf(card.querySelector(`.home-programme__facts i.${icon}`)?.parentElement);
  return {
    title: label,
    note: noteText,
    description: textOf(card.querySelector(".home-programme__desc")),
    image: readPicture(card.querySelector("img")),
    url,
    newTab,
    audience: fact("fa-user"),
    applications: ["open", "later", "closed"].includes(closes) ? closes : "date",
    closes: isDate(closes) ? closes : "",
    opensText: fact("fa-hourglass-start"),
  };
}

export const homeProgrammes = {
  ...base,
  id: "home-programmes",
  label: "Open programmes",
  description: "Up to four programmes that can be applied for now.",
  uses: ["home", "btn"],
  fields: [
    headingField,
    {
      type: "list", id: "programmes", label: "Programmes", itemLabel: "Programme", addLabel: "+ Add a programme", blank: blankProgramme, max: MAX_PROGRAMMES,
      help: "Up to four. A programme whose closing date has passed, that is closed or that opens later is not shown.",
      item: [
        { type: "text", id: "title", label: "Title" },
        { type: "text", id: "note", label: "Note after the title", help: "Optional, for example (staff only)." },
        { type: "textarea", id: "description", label: "Description" },
        { type: "picture", id: "image", label: "Picture" },
        { type: "text", id: "url", label: "Web address of the programme's page" },
        newTabField,
        { type: "text", id: "audience", label: "Who it is for" },
        { type: "select", id: "applications", label: "Applications", options: APPLICATIONS },
        { type: "date", id: "closes", label: "Closing date", help: "The card is hidden after the end of this day.", showIf: (v) => v.applications === "date" },
        { type: "text", id: "opensText", label: "When they open", showIf: (v) => v.applications === "later" },
      ],
    },
  ],
  defaults: () => ({ title: "Leadership programmes *open for applications*", programmes: [blankProgramme()] }),
  // With nothing to show, the whole band is hidden. (The page's script does the same once the last date passes.)
  generateHTML: (v) => `<section class="home-programmes"${v.programmes.every(neverShown) ? " hidden" : ""}><div class="home-inner"><h2>${highlight(v.title)}</h2><div class="home-programmes__grid">${v.programmes.map(programmeCard).join("")}</div></div></section>`,
  match: (el) => has(el, "home-programmes"),
  parse: (el) => ({ values: { title: typed(el.querySelector("h2")), programmes: [...el.querySelectorAll(".home-programme")].map(readProgramme) } }),
};

// ---- recent --------------------------------------------------------------------------------------------------------

export const homeRecent = {
  ...base,
  id: "home-recent",
  label: "Recent section",
  description: "One recent article, event or resource. This section can be removed.",
  uses: ["home"],
  fields: [
    headingField,
    { type: "picture", id: "image", label: "Picture" },
    { type: "text", id: "kind", label: "Label above the title", help: "For example Article | 5 minutes." },
    { type: "text", id: "itemTitle", label: "Title" },
    { type: "textarea", id: "text", label: "Text" },
    { type: "text", id: "linkText", label: "Words on the link" },
    { type: "text", id: "url", label: "Web address" },
    newTabField,
  ],
  defaults: () => ({ title: "*Recent* on Gwella", image: blankPicture(), kind: "", itemTitle: "", text: "", linkText: "Read more", url: "#placeholder", newTab: false }),
  generateHTML: (v) => {
    const kind = v.kind ? `<p class="home-recent__kind">${esc(v.kind)}</p>` : "";
    return `<section class="home-recent"><div class="home-inner"><h2>${highlight(v.title)}</h2><div class="home-recent__item">${picture(v.image, "home-recent__picture")}<div class="home-recent__body">${kind}<h3>${esc(v.itemTitle)}</h3><p class="home-recent__text">${v.text ? `${esc(v.text)} ` : ""}${anchor(v.url, esc(v.linkText), v.newTab)}</p></div></div></div></section>`;
  },
  match: (el) => has(el, "home-recent"),
  parse: (el) => {
    const p = el.querySelector(".home-recent__text");
    const rest = p?.cloneNode(true);
    rest?.querySelector("a")?.remove();
    const { label, url, newTab } = readAnchor(p?.querySelector("a"));
    return { values: { title: typed(el.querySelector("h2")), image: readPicture(el.querySelector("img")), kind: textOf(el.querySelector(".home-recent__kind")), itemTitle: textOf(el.querySelector("h3")), text: textOf(rest), linkText: label, url, newTab } };
  },
};

// ---- journey links -------------------------------------------------------------------------------------------------

export const GROUPS = [1, 2, 3, 4];
const linkList = (id, label) => ({ type: "list", id, label, itemLabel: "Link", addLabel: "+ Add a link", blank: blankLink, item: linkFields });
const startGroups = ["Understand your *skills*", "Learn about *management and leadership*", "Progress your *career*", "Build your *workforce*"];

export const homeJourney = {
  ...base,
  id: "home-journey",
  label: "Journey links",
  description: "Four groups of links.",
  uses: ["home"],
  fields: [
    headingField,
    ...GROUPS.flatMap((n) => [
      { type: "heading", label: `Group ${n}` },
      { type: "text", id: `heading${n}`, label: `Group ${n} heading`, help: "Put *asterisks* round the words to highlight." },
      linkList(`links${n}`, `Group ${n} links`),
    ]),
  ],
  defaults: () => Object.fromEntries([["title", "Continue your leadership journey"], ...GROUPS.flatMap((n) => [[`heading${n}`, startGroups[n - 1]], [`links${n}`, [blankLink("A link")]]])]),
  generateHTML: (v) => {
    const group = (n) => `<div class="home-journey__group"><h3>${highlight(v[`heading${n}`])}</h3><ul>${v[`links${n}`].map((l) => `<li>${anchor(l.url, esc(l.label), l.newTab)}</li>`).join("")}</ul></div>`;
    return `<section class="home-journey"><div class="home-inner"><h2>${highlight(v.title)}</h2><div class="home-journey__grid">${GROUPS.map(group).join("")}</div></div></section>`;
  },
  match: (el) => has(el, "home-journey"),
  parse: (el) => {
    const groups = [...el.querySelectorAll(".home-journey__group")];
    return {
      values: Object.fromEntries([["title", typed(el.querySelector("h2"))], ...GROUPS.flatMap((n) => [
        [`heading${n}`, typed(groups[n - 1]?.querySelector("h3"))],
        [`links${n}`, [...(groups[n - 1]?.querySelectorAll("li a") ?? [])].map(readAnchor)],
      ])]),
    };
  },
};

// ---- link bar ------------------------------------------------------------------------------------------------------

export const homeBar = {
  ...base,
  id: "home-bar",
  label: "Link bar",
  description: "A short row of links across the bottom.",
  uses: ["home"],
  fields: [linkList("links", "Links")],
  defaults: () => ({ links: ["About", "News", "Terms and privacy", "Contact"].map(blankLink) }),
  generateHTML: (v) => `<nav class="home-bar" aria-label="More about this site"><ul>${v.links.map((l) => `<li>${anchor(l.url, esc(l.label), l.newTab)}</li>`).join("")}</ul></nav>`,
  match: (el) => has(el, "home-bar"),
  parse: (el) => ({ values: { links: kidsOf(el.querySelector("ul")).map((li) => readAnchor(li.querySelector("a"))) } }),
};

export const HOME_BLOCKS = [homeLinks, homeProgrammes, homeRecent, homeJourney, homeBar];

// What a new homepage holds, in order.
export const HOME_STARTER = [
  { type: "home-links" },
  { type: "home-links", values: { title: "Explore *development opportunities*" } },
  { type: "home-programmes" },
  { type: "home-recent" },
  { type: "home-journey" },
  { type: "home-bar" },
];
