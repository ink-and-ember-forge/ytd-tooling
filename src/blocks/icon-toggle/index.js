import { loadBlockAsset } from "../../lib/assets.js";
import { escapeHTML, slugify, uniqueSlug, randomId } from "../../lib/html.js";

export default {
  id: "icon-toggle",
  label: "Icon-toggle",
  // How the block appears in the builder's tab bar (display only).
  group: "Interactive",
  tabLabel: "Icon panels",
  // How the upgrade tool recognises this block on a page (class names / ids in its HTML).
  detect: { classes: ["data-icons-grid"], patterns: ["\\sonclick\\s*=\\s*[\"']\\s*openAccordion\\("] }, // the older markup had no classes, only these handlers
  explain: JSON.parse(await loadBlockAsset(import.meta.url, "explain.json")),
  description: "A row of small pictures (icons) that people can click. Click one and its text opens underneath. Click another and the first one closes. You add the text inside each one yourself, just like in the Accordion. Important: you can only use one set of Icon panels on each page.",
  fields: [
    { type: "text", id: "groupName", label: "Group name (optional)", placeholder: "e.g. Communication scenarios", help: "It only gives your icon panels a name that is easy to read in the code. It doesn’t change how they look or work. If you’re not sure, leave it blank." },
    { type: "icon-toggle-items", id: "items", label: "Icons", defaultCount: 3 }
  ],
  generateHTML: (values) => {
    const gridId = values.groupName.trim()
      ? `data-icons-grid-${slugify(values.groupName)}`
      : randomId("data-icons-grid");
    const items = values.items.filter(it => it.label.trim().length > 0);
    const usedSlugs = new Set();

    const contentIds = items.map(item => `content-${uniqueSlug(slugify(item.label), usedSlugs)}`);

    const triggersHTML = items.map((item, i) => {
      const contentId = contentIds[i];
      return `  <div class="data-icon-trigger" onclick="openAccordion(this, '${contentId}')" onkeydown="openAccordionKey(event, this, '${contentId}')" tabindex="0" role="button" aria-expanded="false" aria-controls="${contentId}">
    <div class="data-icon-card">
      <img src="${escapeHTML(item.iconUrl.trim())}" alt="${escapeHTML(item.iconAlt.trim())}" />
      <h5>${escapeHTML(item.label.trim())}</h5>
    </div>
  </div>`;
    }).join("\n");

    const panelsHTML = items.map((item, i) => {
      const contentId = contentIds[i];
      const panelImage = item.separateImage && item.panelImageUrl.trim()
        ? item.panelImageUrl.trim()
        : item.iconUrl.trim();
      return `<div class="content-display" id="${contentId}">
  <div class="content-display-inner-grid">
    <div>
      <!-- Content goes here -->
    </div>
    <img src="${escapeHTML(panelImage)}" alt="${escapeHTML(item.iconAlt.trim())}" />
  </div>
</div>`;
    }).join("\n");

    return `<div class="data-icons-grid" id="${gridId}">
${triggersHTML}
</div>
${panelsHTML}`;
  },
  css: await loadBlockAsset(import.meta.url, "block.css"),
  js: await loadBlockAsset(import.meta.url, "block.js"),
  guide: await loadBlockAsset(import.meta.url, "how-it-works.html"),
};
