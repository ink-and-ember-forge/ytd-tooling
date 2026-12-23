import { kidsOf, has } from "../core/dom.js";

// Quotes on any page other than the Programme page (which has its own section, with a heading). Put it under a section's heading.
export default {
  id: "quotes",
  label: "Quotes",
  description: "What people said, in a list or side by side, each with a short label.",
  group: "Text",
  placement: "content",
  accepts: ["quote"],
  uses: ["quotes", "quotes--grid"],
  fields: [{ type: "select", id: "layout", label: "Layout", options: [{ value: "grid", label: "Side by side" }, { value: "list", label: "One under another" }] }],
  addLabel: "+ Add a quote",
  addValues: () => ({ role: "Topic" }),
  defaults: () => ({ layout: "grid" }),
  starter: () => [{ type: "quote", values: { role: "Topic" } }, { type: "quote", values: { role: "Topic" } }],
  generateHTML: (v, ctx, children) => `<div class="quotes${v.layout === "list" ? "" : " quotes--grid"}">${children}</div>`,
  match: (el) => el.tagName === "DIV" && has(el, "quotes") && kidsOf(el).length > 0 && kidsOf(el).every((c) => c.tagName === "FIGURE"),
  parse: (el) => ({ values: { layout: has(el, "quotes--grid") ? "grid" : "list" }, childEls: kidsOf(el), childType: "quote" }),
};
