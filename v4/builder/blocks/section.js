import { esc, slugify } from "./util.js";
import { kidsOf, textOf } from "../core/dom.js";

// A titled part of the page. Each one can appear in the contents list, and its name is the target of that link.
export default {
  id: "section",
  label: "Section",
  description: "A heading with the blocks that belong under it. It can appear in the contents list.",
  group: "Structure",
  placement: "content",
  topLevel: true, // never inside another block: one heading level, one contents list
  accepts: "content",
  uses: [],
  fields: [
    { type: "text", id: "title", label: "Section heading" },
    { type: "checkbox", id: "inContents", label: "Show in the contents list" },
    { type: "text", id: "tocLabel", label: "Name in the contents list", help: "Leave blank to use the heading." },
    { type: "text", id: "id", label: "Link name", help: "Made from the heading. Only change it if other pages link here." },
  ],
  defaults: () => ({ title: "New section", inContents: true, tocLabel: "", id: "" }),
  // Claims the section's id and lists it for the contents, before its children are written.
  resolve: (node, ctx) => {
    const v = node.values;
    const id = ctx.ids.claim(v.id || slugify(v.title));
    if (v.inContents) ctx.toc.push({ id, label: v.tocLabel || v.title });
    return { id };
  },
  generateHTML: (v, ctx, children, info) => `<section id="${info.id}"><h2>${esc(v.title)}</h2>${children}</section>`,
  match: (el) => el.tagName === "SECTION" && !!el.id && el.firstElementChild?.tagName === "H2",
  parse: (el, ctx) => {
    const [h2, ...rest] = kidsOf(el);
    const label = ctx.tocLabels?.get(el.id);
    const title = textOf(h2);
    return {
      values: { title, inContents: ctx.tocLabels ? ctx.tocLabels.has(el.id) : true, tocLabel: label && label !== title ? label : "", id: el.id },
      childEls: rest,
    };
  },
};
