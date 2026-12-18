
// Icon-toggle accordion: one panel open at a time. The "active" class on the
// panel and on the tile is the single source of truth; CSS shows and hides.
// openAccordion and openAccordionKey are global because the markup calls them from onclick and onkeydown.
function setTileActive(tile, active) {
  tile.classList.toggle("active", active);
  // The tile's parent is the trigger, which may carry aria-expanded.
  const trigger = tile.parentElement;
  if (trigger && trigger.hasAttribute("aria-expanded")) {
    trigger.setAttribute("aria-expanded", String(active));
  }
}

function openAccordion(tileColumn, contentId) {
  const tile = tileColumn.querySelector(".data-icon-card");
  const content = document.getElementById(contentId);
  const opening = !content.classList.contains("active");

  document.querySelectorAll(".content-display.active").forEach((panel) => {
    if (panel !== content) panel.classList.remove("active");
  });
  document.querySelectorAll(".data-icon-card.active").forEach((other) => {
    if (other !== tile) setTileActive(other, false);
  });

  content.classList.toggle("active", opening);
  setTileActive(tile, opening);
  if (!opening) return;

  // On mobile the panel opens directly under its tile.
  if (isMobile()) tileColumn.insertAdjacentElement("afterend", content);
  content.scrollIntoView({ behavior: scrollBehavior(), block: "start" });
}

function openAccordionKey(event, tileColumn, contentId) {
  if (event.key === "Enter" || event.key === " ") {
    event.preventDefault(); // Space would otherwise scroll the page
    openAccordion(tileColumn, contentId);
  }
}

window.openAccordion = openAccordion;
window.openAccordionKey = openAccordionKey;
