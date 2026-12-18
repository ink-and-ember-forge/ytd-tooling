import { esc, slugify } from "./util.js";
import { kidsOf, has, textOf } from "../core/dom.js";
import { uniqueSlug } from "../../../src/lib/html.js";

// Titles that open and close. Each title is an item, and each item holds any blocks.
export const accordion = {
  id: "accordion",
  label: "Accordion",
  description: "A list of titles that open and close. Each one can hold any blocks.",
  group: "Interactive",
  placement: "content",
  accepts: ["accordion-item"],
  uses: ["accordion"],
  fields: [
    { type: "text", id: "name", label: "Name", help: "Only used inside the page's code. Leave blank unless other code points at it." },
    { type: "select", id: "level", label: "Heading level", options: [{ value: "h3", label: "h3: under a section heading" }, { value: "h4", label: "h4" }] },
  ],
  defaults: () => ({ name: "", level: "h3" }),
  // a new accordion starts with two items
  starter: () => [
    { type: "accordion-item", values: { title: "First question" } },
    { type: "accordion-item", values: { title: "Second question" } },
  ],
  resolve: (node, ctx) => ({ id: ctx.ids.claim(node.values.name || "accordion"), level: node.values.level || "h3", slugs: new Set() }),
  scope: (info, ctx) => ({ ...ctx, accordion: info }),
  generateHTML: (v, ctx, children, info) => `<div class="accordion" id="${info.id}">${children}</div>`,
  match: (el) => has(el, "accordion") && kidsOf(el).every((c) => has(c, "accordion-item")),
  parse: (el) => ({
    values: { name: el.id, level: el.querySelector(".accordion-header")?.tagName.toLowerCase() ?? "h3" },
    childEls: kidsOf(el),
    childType: "accordion-item",
  }),
};

export const accordionItem = {
  id: "accordion-item",
  label: "Accordion item",
  description: "One title and the blocks that open under it.",
  group: "Interactive",
  placement: "internal", // only ever inside an accordion
  accepts: "content",
  uses: ["accordion"],
  fields: [{ type: "text", id: "title", label: "Title" }],
  defaults: () => ({ title: "New item" }),
  resolve: (node, ctx) => ({ slug: uniqueSlug(slugify(node.values.title), ctx.accordion.slugs) }),
  generateHTML: (v, ctx, children, info) => {
    const { id, level } = ctx.accordion;
    const h = `${id}-h-${info.slug}`;
    const c = `${id}-c-${info.slug}`;
    return `<div class="accordion-item"><${level} class="accordion-header" id="${h}"><button class="accordion-button collapsed" type="button" data-bs-toggle="collapse" data-bs-target="#${c}" aria-expanded="false" aria-controls="${c}"><span class="accordion-button-text">${esc(v.title)}</span></button></${level}><div id="${c}" class="accordion-collapse collapse" aria-labelledby="${h}" data-bs-parent="#${id}"><div class="accordion-body">${children}</div></div></div>`;
  },
  match: () => false,
  parse: (el) => ({
    values: { title: textOf(el.querySelector(".accordion-button-text")) },
    childEls: kidsOf(el.querySelector(".accordion-body")),
  }),
};
