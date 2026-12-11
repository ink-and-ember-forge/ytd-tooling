import { loadBlockAsset } from "../../lib/assets.js";
import { indentLines } from "../../lib/html.js";
import { markFirstParagraphLarge } from "../../lib/richtext.js";

export default {
  id: "hero-text",
  label: "Hero text",
  // How the block appears in the builder's tab bar (display only).
  group: "Structure",
  tabLabel: "Intro text",
  // How the upgrade tool recognises this block on a page (class names / ids in its HTML).
  detect: { classes: ["hero-text"] },
  explain: JSON.parse(await loadBlockAsset(import.meta.url, "explain.json")),
  description: "The first words your readers see. It goes under the “At a glance” box and above the first section. Just type like normal: your first paragraph automatically comes out bigger than the rest.",
  fields: [
    { type: "rich-text", id: "content", label: "Your text", placeholder: "Start typing. Your first paragraph will come out bigger than the rest." }
  ],
  generateHTML: (values) => {
    const html = markFirstParagraphLarge(values.content, "hero-text__intro");
    return `<div class="hero-text">
${indentLines(html, 2)}
</div>`;
  },
  css: await loadBlockAsset(import.meta.url, "block.css"),
  guide: await loadBlockAsset(import.meta.url, "how-it-works.html"),
};
