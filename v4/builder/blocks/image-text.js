import { esc } from "./util.js";
import { kidsOf, has, innerOf } from "../core/dom.js";

// A picture across the full width with text under it.
export default {
  id: "image-text",
  label: "Picture with text",
  description: "A full-width picture with text under it.",
  group: "Text",
  placement: "content",
  accepts: null,
  uses: ["image-text-section"],
  fields: [
    { type: "picture", id: "image", label: "Picture" },
    { type: "rich-text", id: "body", label: "Text" },
  ],
  defaults: () => ({ image: { src: "", alt: "" }, body: "<p>Write your text here.</p>" }),
  generateHTML: (v) => `<div class="image-text-section"><img src="${esc(v.image.src)}" alt="${esc(v.image.alt)}" style="width:100%" /><div>${v.body}</div></div>`,
  match: (el) => has(el, "image-text-section") && kidsOf(el).length === 2 && kidsOf(el)[0].tagName === "IMG" && kidsOf(el)[1].tagName === "DIV",
  parse: (el) => {
    const [img, div] = kidsOf(el);
    return { values: { image: { src: img.getAttribute("src") ?? "", alt: img.getAttribute("alt") ?? "" }, body: innerOf(kidsOf(div)) } };
  },
};
