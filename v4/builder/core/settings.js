// Page settings: the parts of a page that are not blocks. The form edits a flat set of values; these two functions turn a page into
// those values and apply edited values back, so the form needs to know nothing about the page's shape.
import { SHELLS } from "./shells.js";

const blankBanner = () => ({ src: "", alt: "" });
const blankSubnav = () => ({ label: "", items: [] });
const blankGlance = () => ({ heading: "At a glance", items: [] });

export function settingsToValues(page) {
  const { shell, meta } = page;
  return {
    title: meta.title,
    crumb: meta.crumb,
    breadcrumb: meta.breadcrumb.map((b) => ({ ...b })),
    updated: meta.updated,
    top: shell.top,
    banner: { ...(page.banner ?? blankBanner()) },
    subnav: !!shell.subnav,
    subnavLabel: (page.subnav ?? blankSubnav()).label,
    subnavItems: (page.subnav ?? blankSubnav()).items.map((i) => ({ ...i })),
    toc: shell.toc,
    width: shell.width,
    glance: !!shell.glance,
    glanceHeading: (page.atAGlance ?? blankGlance()).heading,
    glanceItems: [...(page.atAGlance ?? blankGlance()).items],
    baseVersion: page.baseVersion,
  };
}

export function applySettings(page, v) {
  return {
    ...page,
    baseVersion: v.baseVersion,
    shell: { ...page.shell, top: v.top, toc: v.toc, width: v.width, subnav: v.subnav, glance: v.glance },
    meta: { ...page.meta, title: v.title, crumb: v.crumb, breadcrumb: v.breadcrumb.map((b) => ({ ...b })), updated: v.updated },
    banner: { ...v.banner },
    subnav: { label: v.subnavLabel, items: v.subnavItems.map((i) => ({ ...i })) },
    atAGlance: { heading: v.glanceHeading, items: [...v.glanceItems] },
  };
}

// Move a page to another template and keep what is on it. The options of the new template are applied; the data behind an option that
// is switched off is kept, so switching back brings it back.
export function changeShell(page, presetId) {
  const s = SHELLS[presetId];
  if (!s) throw new Error(`Unknown page shell "${presetId}"`);
  return {
    ...page,
    shell: { preset: presetId, top: s.top, toc: s.toc, width: s.width, subnav: s.subnav, glance: s.atAGlance },
    banner: page.banner ?? (s.top === "banner" ? blankBanner() : null),
    subnav: page.subnav ?? (s.subnav ? blankSubnav() : null),
    atAGlance: page.atAGlance ?? (s.atAGlance ? blankGlance() : null),
  };
}
