import { loadBlockAsset } from "../../lib/assets.js";
import { indentLines } from "../../lib/html.js";
import { imageTag, youtubeIframe } from "../../lib/media.js";

export default {
  id: "image-text-section",
  label: "Image-text-section",
  // How the block appears in the builder's tab bar (display only).
  group: "Content",
  tabLabel: "Text around media",
  // How the upgrade tool recognises this block on a page (class names / ids in its HTML).
  detect: { classes: ["image-text-section"] },
  description: "Text that flows around a small picture or video, like a photo in a newspaper. Use it when the words matter most and the picture is a bonus. The picture or video is optional. For text and a picture side by side, use Equal columns or Media beside text instead.",
  fields: [
    { type: "media-picker", id: "media", label: "Picture or video", allowSize: true },
    { type: "rich-text", id: "content", label: "Your text", placeholder: "Type your text here. It will flow around the picture or video." }
  ],
  generateHTML: (values) => {
    const media = values.media;
    let mediaHTML = "";
    if (media.type === "image" && media.imageUrl.trim()) {
      const sizeClass = media.imageSize === "large" ? ' class="media-large"' : "";
      mediaHTML = `  ${imageTag(media, sizeClass)}\n`;
    } else if (media.type === "video" && media.videoUrl.trim()) {
      mediaHTML = `  ${youtubeIframe(media.videoUrl)}\n`;
    }

    return `<div class="image-text-section">
${mediaHTML}  <div>
${indentLines(values.content, 4)}
  </div>
</div>`;
  },
  css: await loadBlockAsset(import.meta.url, "block.css"),
  guide: await loadBlockAsset(import.meta.url, "how-it-works.html"),
  explain: JSON.parse(await loadBlockAsset(import.meta.url, "explain.json")),
};
