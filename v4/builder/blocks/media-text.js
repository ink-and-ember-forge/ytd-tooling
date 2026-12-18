import { esc } from "./util.js";
import { kidsOf, has, innerOf, textOf } from "../core/dom.js";

export const VARIANTS = ["", "flip", "center", "feature", "profile"];

// A picture beside text. Buttons can sit under the text as child blocks.
export default {
  id: "media-text",
  label: "Picture beside text",
  description: "A picture with a heading and text beside it. Use the feature style for one important document.",
  group: "Text",
  placement: "content",
  accepts: ["buttons"],
  uses: ["media-text"],
  fields: [
    {
      type: "select", id: "variant", label: "Style",
      options: [
        { value: "", label: "Picture on the left" },
        { value: "flip", label: "Picture on the right" },
        { value: "center", label: "Even columns, centred" },
        { value: "feature", label: "Feature: one important document" },
        { value: "profile", label: "Profile: small picture, wide text" },
      ],
    },
    { type: "picture", id: "image", label: "Picture" },
    { type: "text", id: "heading", label: "Heading (optional)" },
    { type: "rich-text", id: "body", label: "Text" },
  ],
  defaults: () => ({ variant: "", image: { src: "", alt: "" }, heading: "Heading", body: "<p>Write your text here.</p>" }),
  generateHTML: (v, ctx, children) => {
    const cls = v.variant ? `media-text media-text--${v.variant}` : "media-text";
    const head = v.heading ? `<h3>${esc(v.heading)}</h3>` : "";
    return `<div class="${cls}"><div class="media-text__media"><img src="${esc(v.image.src)}" alt="${esc(v.image.alt)}" /></div><div class="media-text__body">${head}${v.body}${children}</div></div>`;
  },
  match: (el) => {
    const [media, body] = kidsOf(el);
    const mods = [...el.classList].filter((c) => c.startsWith("media-text--")).map((c) => c.slice(12));
    // intro and hero belong to the fixed layouts, not to this block
    return has(el, "media-text") && mods.length <= 1 && mods.every((m) => VARIANTS.includes(m)) && !!media && has(media, "media-text__media") && !!body && has(body, "media-text__body");
  },
  parse: (el) => {
    const variant = [...el.classList].find((c) => c.startsWith("media-text--"))?.slice(12) ?? "";
    const [media, body] = kidsOf(el);
    const img = media.querySelector("img");
    let parts = kidsOf(body);
    const heading = parts[0]?.tagName === "H3" ? textOf(parts.shift()) : "";
    const buttons = [];
    while (parts.length && has(parts[parts.length - 1], "btn-group")) buttons.unshift(parts.pop());
    return {
      values: { variant, image: { src: img?.getAttribute("src") ?? "", alt: img?.getAttribute("alt") ?? "" }, heading, body: innerOf(parts) },
      childEls: buttons,
    };
  },
};
