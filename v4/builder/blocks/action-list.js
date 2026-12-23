import { esc } from "./util.js";
import { kidsOf, has, innerOf, textOf } from "../core/dom.js";
import { BUTTON_LIST, writeButton, readButton } from "./buttons.js";

// A short set of tasks, each with a heading, a sentence or two and its own buttons.
// Rows repeat button text ("Watch the video"), so each button also carries its row's heading, hidden, for screen readers.
export const actionList = {
  id: "action-list",
  label: "Action list",
  description: "A few tasks, each with a description and its own buttons.",
  group: "Links",
  placement: "content",
  accepts: ["action-item"],
  uses: ["action-list"],
  fields: [
    { type: "select", id: "layout", label: "Buttons on wide screens", options: [{ value: "", label: "To the right of the text" }, { value: "below", label: "Under the text" }] },
    { type: "select", id: "level", label: "Heading level", options: [{ value: "h3", label: "h3: under a section heading" }, { value: "h4", label: "h4" }] },
  ],
  defaults: () => ({ layout: "", level: "h3" }),
  starter: () => [
    { type: "action-item", values: { title: "First task" } },
    { type: "action-item", values: { title: "Second task" } },
  ],
  resolve: (node) => ({ level: node.values.level || "h3" }),
  scope: (info, ctx) => ({ ...ctx, actionList: info }),
  generateHTML: (v, ctx, children) => `<div class="action-list${v.layout === "below" ? " action-list--below" : ""}">${children}</div>`,
  match: (el) => has(el, "action-list") && kidsOf(el).every((c) => has(c, "action-list__item")),
  parse: (el) => ({
    values: { layout: has(el, "action-list--below") ? "below" : "", level: el.querySelector(".action-list__body > h4") ? "h4" : "h3" },
    childEls: kidsOf(el),
    childType: "action-item",
  }),
};

export const actionItem = {
  id: "action-item",
  label: "Action",
  description: "One task: a heading, some text and its buttons.",
  group: "Links",
  placement: "internal", // only ever inside an action list
  accepts: null,
  uses: ["action-list", "btn", "btn-group"],
  fields: [
    { type: "text", id: "title", label: "Heading" },
    { type: "rich-text", id: "body", label: "Text" },
    BUTTON_LIST,
  ],
  defaults: () => ({
    title: "New task",
    body: "<p>Say what this task is for.</p>",
    items: [
      { label: "Start", url: "#placeholder", newTab: false, outline: false },
      { label: "Read the guide", url: "#placeholder", newTab: false, outline: true },
    ],
  }),
  generateHTML: (v, ctx) => {
    const { level } = ctx.actionList;
    const hidden = `<span class="visually-hidden">: ${esc(v.title)}</span>`;
    const buttons = v.items.length ? `<div class="btn-group btn-group--stack">${v.items.map((b) => writeButton(b, hidden)).join("")}</div>` : "";
    return `<div class="action-list__item"><div class="action-list__body"><${level}>${esc(v.title)}</${level}>${v.body}</div>${buttons}</div>`;
  },
  match: () => false,
  parse: (el) => {
    const [body, group] = kidsOf(el);
    const parts = body ? kidsOf(body) : [];
    const heading = /^H[34]$/.test(parts[0]?.tagName) ? textOf(parts.shift()) : "";
    return { values: { title: heading, body: innerOf(parts), items: group ? kidsOf(group).map(readButton) : [] } };
  },
};
