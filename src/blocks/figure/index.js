import { loadBlockAsset } from "../../lib/assets.js";
import { escapeHTML } from "../../lib/html.js";

export default {
  id: "figure",
  label: "Figure",
  group: "Content",
  tabLabel: "Figure",
  // How the upgrade tool recognises this block on a page (class names / ids in its HTML).
  detect: { classes: ["figure-block"] },
  explain: JSON.parse(await loadBlockAsset(import.meta.url, "explain.json")),
  description: "One big picture that fills the width of the page, with a caption under it if you want one. Good for charts and diagrams that people need to read. For small pictures next to your text, use Text around media instead.",
  fields: [
    { type: "text", id: "imageUrl", label: "Picture web address (URL)", placeholder: "https://..." },
    { type: "text", id: "imageAlt", label: "Alt text (say what the picture shows)", help: "Alt text is a short description for people who can’t see the picture. For a chart, say the main point.", placeholder: "e.g. Radar chart of the six leadership domains" },
    { type: "text", id: "caption", label: "Caption (optional)", placeholder: "Shown under the picture" },
  ],
  warnings: (values) => {
    const w = [];
    if (!(values.imageUrl || "").trim()) w.push("Nothing to generate yet. Add a picture web address.");
    else if (!(values.imageAlt || "").trim()) w.push("Add alt text that says what the picture shows. Without it, people who use a screen reader get nothing from this picture.");
    return w;
  },
  generateHTML: (values) => {
    const url = (values.imageUrl || "").trim();
    if (!url) return "";
    const caption = (values.caption || "").trim();
    return `<figure class="figure-block">
  <img src="${escapeHTML(url)}" alt="${escapeHTML((values.imageAlt || "").trim())}" />${caption ? `\n  <figcaption>${escapeHTML(caption)}</figcaption>` : ""}
</figure>`;
  },
  css: await loadBlockAsset(import.meta.url, "block.css"),
  guide: await loadBlockAsset(import.meta.url, "how-it-works.html"),
};
