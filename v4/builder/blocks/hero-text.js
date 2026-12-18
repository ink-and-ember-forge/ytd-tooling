import { kidsOf, has, innerOf } from "../core/dom.js";

// A larger opening paragraph, then ordinary text.
export default {
  id: "hero-text",
  label: "Opening text",
  description: "A larger first paragraph, with ordinary text after it.",
  group: "Text",
  placement: "content",
  accepts: null,
  uses: ["hero-text"],
  fields: [
    { type: "rich-text", id: "intro", label: "Opening paragraph", inline: true },
    { type: "rich-text", id: "body", label: "More text" },
  ],
  defaults: () => ({ intro: "Write a short opening paragraph here.", body: "" }),
  generateHTML: (v) => `<div class="hero-text"><p class="hero-text__intro">${v.intro}</p>${v.body}</div>`,
  match: (el) => has(el, "hero-text") && has(el.firstElementChild || el, "hero-text__intro"),
  parse: (el) => {
    const [intro, ...rest] = kidsOf(el);
    return { values: { intro: intro.innerHTML, body: innerOf(rest) } };
  },
};
