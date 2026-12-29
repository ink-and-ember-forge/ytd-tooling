// The organisation hub's own blocks. The page is a fixed layout (see core/shells.js): the programmes band, then up to two sections.
// The anchor names are fixed, so the link bar and links from other pages keep working whatever the headings say.
import { esc } from "./util.js";
import { kidsOf, textOf, has } from "../core/dom.js";

const base = { page: "organisation-hub", group: "Organisation hub", placement: "hub", uses: [] };
const heading = [{ type: "text", id: "title", label: "Heading" }];
const listed = (id, label) => (node, ctx) => {
  ctx.toc.push({ id: ctx.ids.claim(id), label });
  return {};
};

export const hubProgrammes = {
  ...base,
  id: "hub-programmes",
  label: "Programmes",
  description: "The organisation's programmes, as cards on a tinted band.",
  accepts: ["pathway"],
  addLabel: "+ Add a programme",
  uses: ["hub-programmes", "card-grid", "card-grid--hub"],
  fields: heading,
  defaults: () => ({ title: "Programmes" }),
  resolve: listed("programmes", "Programmes"),
  generateHTML: (v, ctx, children) => `<section id="programmes" class="hub-programmes"><div class="standard-container"><h2>${esc(v.title)}</h2><div class="card-grid card-grid--hub">${children}</div></div></section>`,
  match: (el) => has(el, "hub-programmes"),
  parse: (el) => ({ values: { title: textOf(el.querySelector("h2")) }, childEls: kidsOf(el.querySelector(".card-grid--hub")) }),
};

// A heading with text and buttons under it. `anchor` is its fixed id, `link` its name in the link bar.
const hubSection = (id, anchor, link, label, description, title, starter) => ({
  ...base,
  id,
  label,
  description,
  accepts: ["text", "buttons"],
  fields: heading,
  defaults: () => ({ title }),
  starter,
  resolve: listed(anchor, link),
  generateHTML: (v, ctx, children) => `<section id="${anchor}"><h2>${esc(v.title)}</h2>${children}</section>`,
  match: (el) => el.tagName === "SECTION" && el.id === anchor && el.firstElementChild?.tagName === "H2",
  parse: (el) => {
    const [h2, ...rest] = kidsOf(el);
    return { values: { title: textOf(h2) }, childEls: rest };
  },
});

const words = (html) => ({ type: "text", values: { html } });
const button = (label) => ({ type: "buttons", values: { items: [{ label, url: "#placeholder", newTab: false, outline: false }] } });

export const hubOpportunities = hubSection("hub-opportunities", "opportunities", "Opportunities", "All opportunities section", "Points to everything else on offer. This section can be removed.", "All opportunities", () => [
  words("<p>Explore a wide range of development opportunities, for whatever stage you are at.</p>"),
  button("See all opportunities"),
  words("<p>Filter by your staff group and organisation to find what is open to you.</p>"),
]);

export const hubContact = hubSection("hub-contact", "contact", "Contact", "Contact us section", "How to get in touch with the team.", "Contact us", () => [
  words("<p>If you need more information, please contact the team.</p>"),
  button("Contact us"),
]);

export const HUB_BLOCKS = [hubProgrammes, hubOpportunities, hubContact];
