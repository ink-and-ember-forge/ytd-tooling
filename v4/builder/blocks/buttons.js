import { esc, newTabAttrs, NEW_TAB_NOTE } from "./util.js";
import { kidsOf, has } from "../core/dom.js";

// No space before the icon: .button-icon has its own left margin, and a space as well made a double gap.
const ICON = '<i class="fa-solid fa-up-right-from-square button-icon" aria-hidden="true"></i>';

// A row of buttons. A button that opens a new tab says so to screen readers, and shows the icon.
export default {
  id: "buttons",
  label: "Buttons",
  description: "One or more buttons that link to somewhere.",
  group: "Links",
  placement: "content",
  accepts: null,
  uses: ["btn", "btn-group"],
  fields: [
    {
      type: "select", id: "align", label: "Position",
      options: [{ value: "", label: "Centred" }, { value: "start", label: "Left" }, { value: "stack", label: "One under another" }],
    },
    {
      type: "list", id: "items", label: "Buttons", addLabel: "+ Add button",
      item: [
        { type: "text", id: "label", label: "Button text" },
        { type: "text", id: "url", label: "Web address" },
        { type: "checkbox", id: "newTab", label: "Open in a new tab" },
        { type: "checkbox", id: "outline", label: "Second action (white with a border)" },
      ],
    },
  ],
  defaults: () => ({ align: "", items: [{ label: "Button text", url: "#placeholder", newTab: false, outline: false }] }),
  generateHTML: (v) => {
    const items = v.items
      .map((b) => {
        const tab = b.newTab ? newTabAttrs(b.url) : "";
        const tail = b.newTab ? `${ICON}${NEW_TAB_NOTE}` : "";
        return `<a class="btn${b.outline ? " btn--outline" : ""}" href="${esc(b.url)}"${tab}>${esc(b.label)}${tail}</a>`;
      })
      .join("");
    return `<div class="btn-group${v.align ? ` btn-group--${v.align}` : ""}">${items}</div>`;
  },
  match: (el) => has(el, "btn-group") && kidsOf(el).length > 0 && kidsOf(el).every((a) => a.tagName === "A" && has(a, "btn")),
  parse: (el) => ({
    values: {
      align: [...el.classList].find((c) => c.startsWith("btn-group--"))?.slice(11) ?? "",
      items: kidsOf(el).map((a) => {
        const copy = a.cloneNode(true);
        copy.querySelectorAll("i, .visually-hidden").forEach((n) => n.remove());
        return { label: copy.textContent.trim(), url: a.getAttribute("href") ?? "", newTab: a.getAttribute("target") === "_blank", outline: has(a, "btn--outline") };
      }),
    },
  }),
};
