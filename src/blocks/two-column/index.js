import { loadBlockAsset } from "../../lib/assets.js";
import { indentLines } from "../../lib/html.js";
import { mediaInner } from "../../lib/media.js";

export default {
  id: "two-column",
  label: "Two-column layout",
  // How the block appears in the builder's tab bar (display only).
  group: "Content",
  tabLabel: "Media beside text",
  // How the upgrade tool recognises this block on a page (class names / ids in its HTML).
  detect: { classes: ["two-column"] },
  explain: JSON.parse(await loadBlockAsset(import.meta.url, "explain.json")),
  description: "A picture or video in one column and text in the other, both lined up at the top. The text column is a bit wider. You choose which side the picture is on. Best for longer text with a small picture. For two equal columns, use Equal columns instead.",
  fields: [
    { type: "select", id: "flip", label: "Which side is the picture on?", default: "media-left",
      options: [
        { value: "media-left", label: "Picture on the left (default)" },
        { value: "media-right", label: "Picture on the right" }
      ] },
    { type: "media-picker", id: "media", label: "Picture or video column", allowNone: false, allowOther: true },
    { type: "rich-text", id: "content", label: "Text column", placeholder: "Type your text here. You can also paste in buttons or other blocks." }
  ],
  generateHTML: (values) => {
    const mediaHTML = mediaInner(values.media);
    const flipClass = values.flip === "media-right" ? " two-column--flipped" : "";

    return `<div class="two-column${flipClass}">
  <div class="two-column__media">
    ${mediaHTML}
  </div>
  <div class="two-column__content">
${indentLines(values.content, 4)}
  </div>
</div>`;
  },
  css: await loadBlockAsset(import.meta.url, "block.css"),
  guide: await loadBlockAsset(import.meta.url, "how-it-works.html"),
};
