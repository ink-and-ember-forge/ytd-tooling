import { loadBlockAsset } from "../../lib/assets.js";
import { indentLines } from "../../lib/html.js";
import { mediaInner } from "../../lib/media.js";

export default {
  id: "flex-section",
  label: "Flex-section",
  // How the block appears in the builder's tab bar (display only).
  group: "Content",
  tabLabel: "Equal columns",
  // How the upgrade tool recognises this block on a page (class names / ids in its HTML).
  detect: { classes: ["flex-section"] },
  explain: JSON.parse(await loadBlockAsset(import.meta.url, "explain.json")),
  description: "Text on the left and a picture or video on the right, in two columns of the same size. The text is always on the left, and you must add a picture or video. Want the picture on the left, or lined up with the top of the text? Use Media beside text instead.",
  fields: [
    { type: "rich-text", id: "content", label: "Left column (your text)", placeholder: "Type the text for the left side here." },
    { type: "media-picker", id: "media", label: "Right column (picture or video)", allowNone: false, allowOther: true }
  ],
  generateHTML: (values) => {
    const mediaHTML = mediaInner(values.media);

    return `<div class="flex-section">
  <div class="text-content">
${indentLines(values.content, 4)}
  </div>
  <div class="video-content">
    ${mediaHTML}
  </div>
</div>`;
  },
  css: await loadBlockAsset(import.meta.url, "block.css"),
  guide: await loadBlockAsset(import.meta.url, "how-it-works.html"),
};
