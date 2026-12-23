import { esc, newTabAttrs, NEW_TAB_TAIL } from "./util.js";
import { kidsOf, has, textOf } from "../core/dom.js";
import { backSlot } from "../core/refs.js";

// The page's numbered references. A marker typed as [2] anywhere in the text links to the second one (see core/refs.js).
const blank = () => ({ title: "", url: "#placeholder", source: "" });

export default {
  id: "references",
  label: "References",
  description: "A numbered list of sources. Type [1] in your text to point to the first one.",
  group: "Links",
  placement: "content",
  accepts: null,
  uses: ["references"],
  fields: [
    {
      type: "list",
      id: "items",
      label: "References",
      itemLabel: "Reference",
      addLabel: "+ Add reference",
      item: [
        { type: "text", id: "title", label: "Title", help: "The number of this reference is what you type in your text, like [1]." },
        { type: "text", id: "url", label: "Web address" },
        { type: "text", id: "source", label: "Source or year (optional)" },
      ],
    },
  ],
  defaults: () => ({ items: [{ ...blank(), title: "Title of the source" }] }),
  generateHTML: (v) => {
    const items = v.items.map((r, i) => {
      const source = String(r.source ?? "").trim() ? `<span class="references__source">${esc(r.source)}</span>` : "";
      return `<li id="ref-${i + 1}" tabindex="-1"><a href="${esc(r.url)}"${newTabAttrs(r.url)}>${esc(r.title)}${NEW_TAB_TAIL}</a>${source}${backSlot(i + 1)}</li>`;
    });
    return `<div class="references"><ol class="references__list">${items.join("")}</ol></div>`;
  },
  match: (el) => has(el, "references") && !!el.querySelector(":scope > ol.references__list"),
  parse: (el) => ({
    values: {
      items: kidsOf(el.querySelector(":scope > ol.references__list")).map((li) => {
        const a = li.querySelector(":scope > a");
        const title = a?.cloneNode(true);
        title?.querySelectorAll(".visually-hidden, i").forEach((n) => n.remove());
        return { title: textOf(title), url: a?.getAttribute("href") ?? "", source: textOf(li.querySelector(":scope > .references__source")) };
      }),
    },
  }),
};
