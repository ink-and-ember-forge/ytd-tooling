import { escapeHTML, slugify } from "../../../src/lib/html.js";
import { linkIsExternal } from "../../../src/lib/links.js";

export { escapeHTML as esc, slugify };

// Attributes for a link that opens in a new tab. Every new-tab link says `noopener`; an external one also says `noreferrer`.
export function newTabAttrs(url) {
  return linkIsExternal(url) ? ' target="_blank" rel="noopener noreferrer"' : ' target="_blank" rel="noopener"';
}

export const NEW_TAB_NOTE = '<span class="visually-hidden"> (opens in a new tab)</span>';
