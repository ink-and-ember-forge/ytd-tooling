import { esc, slugify } from "./util.js";
import { kidsOf, has, textOf, innerOf } from "../core/dom.js";
import { writeIcon, readIcon } from "./nav-cards.js";

// A row of icon buttons that work as tabs: one content box below, showing what the chosen button holds. The first is chosen when
// the page loads. The code hides nothing itself, so if the script can't run every panel can still be read.
const blank = () => ({ title: "Title", iconType: "picture", icon: "", faIcon: "", heading: "", body: "<p>[Write the content for this tab.]</p>", image: "" });

export default {
  id: "icon-tabs",
  label: "Icon tabs",
  description: "Icon buttons that work as tabs. Choosing one changes the content box below them.",
  group: "Interactive",
  placement: "content",
  accepts: null,
  uses: ["icon-tabs"],
  fields: [
    { type: "text", id: "label", label: "Name for this set of tabs (optional)", help: "Not shown on the page. Screen readers say it, for example: Types of communication." },
    {
      type: "list", id: "tabs", label: "Tabs", itemLabel: "Tab", addLabel: "+ Add tab",
      item: [
        { type: "text", id: "title", label: "Title on the button" },
        { type: "select", id: "iconType", label: "Icon type", options: [{ value: "picture", label: "Picture" }, { value: "fa", label: "Font Awesome icon" }] },
        { type: "text", id: "icon", label: "Picture web address", help: "The web address of the icon picture you have uploaded.", showIf: (v) => v.iconType !== "fa" },
        { type: "text", id: "faIcon", label: "Font Awesome icon name", help: "For example book-open.", showIf: (v) => v.iconType === "fa" },
        { type: "text", id: "heading", label: "Heading in the content box (optional)" },
        { type: "rich-text", id: "body", label: "Content" },
        { type: "text", id: "image", label: "Picture beside the content (optional)", help: "Its web address. Without one, the text uses the full width." },
      ],
    },
  ],
  defaults: () => ({ label: "", tabs: [{ ...blank(), title: "First" }, { ...blank(), title: "Second" }, { ...blank(), title: "Third" }] }),
  resolve: (node, ctx) => ({ id: ctx.ids.claim(node.values.name || (node.values.label ? slugify(node.values.label) : "tabs")) }),
  generateHTML: (v, ctx, children, info) => {
    const id = info.id;
    const buttons = v.tabs.map((t, i) => {
      const icon = writeIcon(t);
      return `<button type="button" class="icon-tabs__tab" role="tab" id="${id}-tab-${i + 1}" aria-controls="${id}-panel-${i + 1}" aria-selected="${i === 0}">${icon}<span>${esc(t.title)}</span></button>`;
    });
    const panels = v.tabs.map((t, i) => {
      const heading = String(t.heading ?? "").trim() ? `<h3>${esc(t.heading)}</h3>` : "";
      const image = String(t.image ?? "").trim() ? `<img class="icon-tabs__picture" src="${esc(t.image)}" alt="" />` : "";
      return `<div class="icon-tabs__panel" role="tabpanel" id="${id}-panel-${i + 1}" aria-labelledby="${id}-tab-${i + 1}" tabindex="0"><div class="icon-tabs__text">${heading}${t.body}</div>${image}</div>`;
    });
    const label = String(v.label ?? "").trim() ? ` aria-label="${esc(v.label)}"` : "";
    return `<div class="icon-tabs"><div class="icon-tabs__list" role="tablist"${label}>${buttons.join("")}</div>${panels.join("")}</div>`;
  },
  match: (el) => has(el, "icon-tabs") && !!el.querySelector(":scope > .icon-tabs__list > button.icon-tabs__tab"),
  parse: (el) => {
    const list = el.querySelector(":scope > .icon-tabs__list");
    const panels = kidsOf(el).filter((c) => has(c, "icon-tabs__panel"));
    const tabs = kidsOf(list).map((button, i) => {
      const text = panels[i]?.querySelector(":scope > .icon-tabs__text");
      const inside = text ? kidsOf(text) : [];
      const heading = inside[0]?.tagName === "H3" ? inside.shift() : null;
      return {
        title: textOf(button.querySelector(":scope > span")),
        ...readIcon(button),
        heading: textOf(heading),
        body: innerOf(inside),
        image: panels[i]?.querySelector(":scope > img.icon-tabs__picture")?.getAttribute("src") ?? "",
      };
    });
    return { values: { label: list.getAttribute("aria-label") ?? "", name: (kidsOf(list)[0]?.id ?? "").replace(/-tab-1$/, ""), tabs } };
  },
};
