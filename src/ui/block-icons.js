// One small picture per block for the block list, all drawn in the same style:
// a 24 x 24 grid, a 1.7 line, rounded ends, no fill, so they take the colour of the tab's text.
// They are decoration only (the tab's name is the label), so they are hidden from screen readers.
const NS = "http://www.w3.org/2000/svg";

const SHAPES = {
  // Page structure
  "section": '<path d="M4 6h10"/><path d="M4 11h16M4 15h16M4 19h11"/>',
  "hero-text": '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M7 10h10" stroke-width="2.6"/><path d="M8 15h8"/>',
  "at-a-glance": '<rect x="3.5" y="4" width="7.5" height="7" rx="1.5"/><rect x="13" y="4" width="7.5" height="7" rx="1.5"/><rect x="3.5" y="13" width="7.5" height="7" rx="1.5"/><rect x="13" y="13" width="7.5" height="7" rx="1.5"/>',
  // Content
  "image-text-section": '<rect x="3.5" y="4" width="8" height="7" rx="1.5"/><path d="M14.5 5h6M14.5 9h6M3.5 14h17M3.5 18h12"/>',
  "flex-section": '<path d="M4 6h6M4 10h6M4 14h6M4 18h5M14 6h6M14 10h6M14 14h6M14 18h5"/>',
  "two-column": '<rect x="3.5" y="5" width="8" height="14" rx="1.5"/><path d="M14.5 7h6M14.5 11h6M14.5 15h6"/>',
  "figure": '<rect x="3.5" y="4" width="17" height="12" rx="1.5"/><path d="M3.5 13l4.5-4 4 3.5 3-2.5 5.5 4.5"/><path d="M8 20h8"/>',
  "table": '<rect x="3.5" y="4.5" width="17" height="15" rx="1.5"/><path d="M3.5 9.5h17M3.5 14.5h17M9.2 4.5v15M14.8 4.5v15"/>',
  // Things people click
  "accordion": '<rect x="3.5" y="4" width="17" height="4.5" rx="1"/><rect x="3.5" y="10" width="17" height="4.5" rx="1"/><path d="M4 18.5h16"/><path d="M16 5.6l1.5 1.4 1.5-1.4"/>',
  "icon-toggle": '<circle cx="6.5" cy="7" r="2.5"/><circle cx="12" cy="7" r="2.5"/><circle cx="17.5" cy="7" r="2.5"/><rect x="3.5" y="12.5" width="17" height="7.5" rx="1.5"/>',
  // Links
  "buttons": '<rect x="3" y="7.5" width="11" height="9" rx="4.5"/><path d="M6.5 12h4"/><path d="M17 12h4M19.5 10l2 2-2 2"/>',
  "nav-cards": '<rect x="3" y="5" width="5.5" height="14" rx="1.2"/><rect x="9.5" y="5" width="5.5" height="14" rx="1.2"/><rect x="16" y="5" width="5" height="14" rx="1.2"/>',
  "resource-cards": '<rect x="4" y="3.5" width="16" height="17" rx="1.8"/><path d="M4 11h16"/><path d="M7.5 15h9M7.5 18h5"/>',
};

export function blockIcon(id) {
  const shape = SHAPES[id];
  if (!shape) return null;
  const svg = document.createElementNS(NS, "svg");
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("class", "tab-icon");
  svg.setAttribute("aria-hidden", "true");
  svg.setAttribute("focusable", "false");
  svg.setAttribute("fill", "none");
  svg.setAttribute("stroke", "currentColor");
  svg.setAttribute("stroke-width", "1.7");
  svg.setAttribute("stroke-linecap", "round");
  svg.setAttribute("stroke-linejoin", "round");
  svg.innerHTML = shape;
  return svg;
}

export const BLOCK_ICON_IDS = Object.keys(SHAPES);
