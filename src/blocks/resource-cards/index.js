import { loadBlockAsset } from "../../lib/assets.js";
import { escapeHTML } from "../../lib/html.js";
import { newTabAttrs } from "../../lib/links.js";

export default {
  id: "resource-cards",
  label: "Resource cards",
  // How the block appears in the builder's tab bar (display only).
  group: "Links",
  tabLabel: "Resource cards",
  // How the upgrade tool recognises this block on a page (class names / ids in its HTML).
  detect: { classes: ["cards-grid"] },
  explain: JSON.parse(await loadBlockAsset(import.meta.url, "explain.json")),
  description: "A grid of cards, and each card links to a resource. A card has a picture, a title, a type (like Video or PDF) and, if you want, how long it takes. This makes the cards only. Put them inside a Section so they have a heading.",
  fields: [
    { type: "resource-card-items", id: "cards", label: "Cards", defaultCount: 2 }
  ],
  generateHTML: (values) => {
    const cards = values.cards.filter(c => c.title.trim().length > 0);
    const cardsHTML = cards.map(c => {
      const targetAttr = newTabAttrs(c.linkUrl, c.newTab);
      // "PDF, 21.5MB" or "(PDF, 21.5MB)": shown as "(PDF, 21.5MB)" directly under the title link, without an underline.
      const info = (c.fileInfo || "").trim().replace(/^\(\s*|\s*\)$/g, "");
      const fileHTML = info ? `\n        <span class="file-size">(${escapeHTML(info)})</span>` : "";
      const ariaLabel = c.newTab ? ` aria-label="${escapeHTML(c.title.trim())}${info ? ` (${escapeHTML(info)})` : ""} (opens in a new tab)"` : "";
      const durationHTML = c.duration.trim()
        ? `<span>${escapeHTML(c.duration.trim())}</span>`
        : "";
      return `  <div class="card">
    <img src="${escapeHTML(c.imageUrl.trim())}" alt="${escapeHTML(c.imageAlt.trim())}" class="resource-card__img" />
    <div>
      <a href="${escapeHTML(c.linkUrl.trim())}" class="stretched-link"${targetAttr}${ariaLabel}>
        <strong>${escapeHTML(c.title.trim())} <i class="fa-solid fa-up-right-from-square"></i></strong>${fileHTML}
      </a>
      <p><strong>${escapeHTML(c.type.trim())}</strong>${durationHTML}</p>
    </div>
  </div>`;
    }).join("\n");

    return `<div class="cards-grid">
${cardsHTML}
</div>`;
  },
  css: await loadBlockAsset(import.meta.url, "block.css"),
  guide: await loadBlockAsset(import.meta.url, "how-it-works.html"),
};
