// Hands out the ids a page needs, each once. The same page always gets the same ids, because they are claimed in document order.
import { uniqueSlug } from "../../../src/lib/html.js";

// Ids the page shell owns.
export const RESERVED = ["page-container", "breadcrumb-nav", "breadcrumb-nav__list", "header-img", "header-h1", "table-of-contents", "table-of-contents-heading", "at-a-glance", "at-a-glance-heading"];

export function createIds() {
  const used = new Set(RESERVED);
  return {
    // Returns `base` if free, else base-2, base-3 ...
    claim: (base) => uniqueSlug(base, used),
    has: (id) => used.has(id),
  };
}
