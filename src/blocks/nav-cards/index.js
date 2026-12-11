import { loadBlockAsset } from "../../lib/assets.js";
import { escapeHTML } from "../../lib/html.js";
import { newTabAttrs } from "../../lib/links.js";

export default {
  id: "nav-cards",
  label: "Navigation cards",
  // How the block appears in the builder's tab bar (display only).
  group: "Links",
  tabLabel: "Navigation cards",
  // How the upgrade tool recognises this block on a page (class names / ids in its HTML).
  detect: { classes: ["nav-cards-grid"] },
  explain: JSON.parse(await loadBlockAsset(import.meta.url, "explain.json")),
  description: "A row of cards that send people to other pages. Pick one of two styles for the whole row. Style one has an icon, a few words and a button, and only the button can be clicked. Style two has a numbered heading and an icon, with no button, and the whole card can be clicked.",
  fields: [
    { type: "nav-card-items", id: "cardsData", label: "Cards", defaultCount: 3 }
  ],
  warnings: (values) => {
    const { style, cards } = values.cardsData;
    if (style === "numbered") {
      const usable = cards.filter(c => c.heading.trim().length > 0).length;
      return usable === 0
        ? ["Nothing to generate yet. Give at least one card a heading. Cards without a heading are left out."]
        : [];
    }
    const usable = cards.filter(c => c.buttonLabel.trim().length > 0).length;
    return usable === 0
      ? ["Nothing to generate yet. Give at least one card some button text. Cards without button text are left out."]
      : [];
  },
  generateHTML: (values) => {
    const { style, autoNumber, cards } = values.cardsData;

    if (style === "numbered") {
      const items = cards.filter(c => c.heading.trim().length > 0);
      const cardsHTML = items.map((c, i) => {
        const numberSpan = autoNumber ? `<span class="nav-card__number">${i + 1}.</span> ` : "";
        const targetAttr = newTabAttrs(c.targetUrl, c.newTab);
        const icon = c.newTab ? ` <i class="fa-solid fa-up-right-from-square button-icon"></i>` : "";
        const label = `${escapeHTML(c.heading.trim())}${c.newTab ? " (opens in a new tab)" : ""}`;
        return `  <div class="nav-card nav-card--numbered">
    <a href="${escapeHTML(c.targetUrl.trim())}" class="stretched-link"${targetAttr} aria-label="${label}"></a>
    <h3>${numberSpan}${escapeHTML(c.heading.trim())}${icon}</h3>
    <div class="nav-card__icon-plain">
      <img src="${escapeHTML(c.iconUrl.trim())}" alt="${escapeHTML(c.iconAlt.trim())}" />
    </div>
  </div>`;
      }).join("\n");

      return `<div class="nav-cards-grid nav-cards-grid--numbered">
${cardsHTML}
</div>`;
    }

    const items = cards.filter(c => c.buttonLabel.trim().length > 0);
    const cardsHTML = items.map(c => {
      const targetAttr = newTabAttrs(c.buttonUrl, c.newTab);
      const icon = c.newTab ? ` <i class="fa-solid fa-up-right-from-square button-icon"></i>` : "";
      const ariaLabel = c.newTab ? ` aria-label="${escapeHTML(c.buttonLabel.trim())} (opens in a new tab)"` : "";
      return `  <div class="nav-card">
    <div class="nav-card__icon">
      <img src="${escapeHTML(c.iconUrl.trim())}" alt="${escapeHTML(c.iconAlt.trim())}" />
    </div>
    <p>${escapeHTML(c.description.trim())}</p>
    <a href="${escapeHTML(c.buttonUrl.trim())}" class="nav-card__button"${targetAttr}${ariaLabel}>${escapeHTML(c.buttonLabel.trim())}${icon}</a>
  </div>`;
    }).join("\n");

    return `<div class="nav-cards-grid">
${cardsHTML}
</div>`;
  },
  css: await loadBlockAsset(import.meta.url, "block.css"),
  guide: await loadBlockAsset(import.meta.url, "how-it-works.html"),
};
