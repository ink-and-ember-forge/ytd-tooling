import { escapeHTML, slugify } from "../../../src/lib/html.js";

export { escapeHTML as esc, slugify };

// A link that opens in a new tab is written one way everywhere:
//   <a href="URL" rel="noopener noreferrer" target="_blank">Link text<span class="visually-hidden"> (opens in a new tab)</span><i ... button-icon></i></a>
// The text, then the hidden notice, then the icon, with no space between them (the icon's own margin spaces it).
// The link has no aria-label: that would replace the visible text and the notice for screen readers.
// (`rel` is `noopener noreferrer` for another site and `noopener` alone for our own: see isLocal below.)
// Our own pages are relative links or on ytydysgu.heiw.wales: those say `noopener` only, so our own pages still see where a visitor came from.
// A link to anywhere else also says `noreferrer`, so the other site is not told.
export const LOCAL_HOSTS = ["ytydysgu.heiw.wales"];
export function isLocal(url) {
  try {
    const u = new URL(String(url ?? "").trim(), "https://local.invalid/");
    if (u.hostname === "local.invalid") return true; // relative, or #something
    if (u.protocol !== "https:" && u.protocol !== "http:") return false; // mailto:, tel:
    return LOCAL_HOSTS.some((h) => u.hostname.toLowerCase() === h || u.hostname.toLowerCase().endsWith(`.${h}`));
  } catch {
    return false;
  }
}
export const newTabAttrs = (url) => (isLocal(url) ? ' target="_blank" rel="noopener"' : ' target="_blank" rel="noopener noreferrer"');
export const NEW_TAB_NOTE = '<span class="visually-hidden"> (opens in a new tab)</span>';
export const NEW_TAB_ICON = '<i class="fa-solid fa-up-right-from-square button-icon" aria-hidden="true"></i>';
// What goes after the link text.
export const NEW_TAB_TAIL = `${NEW_TAB_NOTE}${NEW_TAB_ICON}`;

// Links typed into a rich text box. The editor's clean-up (shared with the v3 builder) puts a space before the icon, which this
// structure does not have: take that space out. Only the space right before the hidden notice is touched.
export function tidyTypedLinks(html) {
  return String(html ?? "").replace(/\s+(<span class="visually-hidden"> \(opens in a new tab\)<\/span><i (?:class="fa-solid fa-up-right-from-square button-icon"|aria-hidden="true" class="fa-solid fa-up-right-from-square button-icon"))/g, "$1");
}
