// Page settings: the parts of a page that are not blocks. The form edits a flat set of values; these two functions turn a page into
// those values and apply edited values back, so the form needs to know nothing about the page's shape.
import { SHELLS, FIXED } from "./shells.js";
import { addNode, hasBlock } from "./page.js";

const blankBanner = () => ({ src: "", alt: "" });
const blankSubnav = () => ({ label: "", items: [] });
const blankGlance = () => ({ heading: "At a glance", items: [] });

export function settingsToValues(page) {
  const { shell, meta } = page;
  return {
    title: meta.title,
    updated: meta.updated,
    top: shell.top,
    banner: { ...(page.banner ?? blankBanner()) },
    introHtml: page.intro?.html ?? "",
    introImage: page.intro?.image ?? "",
    subnav: !!shell.subnav,
    subnavLabel: (page.subnav ?? blankSubnav()).label,
    subnavItems: (page.subnav ?? blankSubnav()).items.map((i) => ({ ...i })),
    toc: shell.toc,
    width: shell.width,
    glance: !!shell.glance,
    glanceHeading: (page.atAGlance ?? blankGlance()).heading,
    glanceItems: [...(page.atAGlance ?? blankGlance()).items],
    baseVersion: page.baseVersion,
    footer: !!page.footer,
    ...(page.guide && { gIntro: page.guide.intro }),
    ...(page.hub && {
      hName: page.hub.name,
      hLogo: { ...page.hub.logo },
      hIntro: page.hub.intro,
      hAbout: page.hub.about,
      hImage: { ...page.hub.image },
    }),
    ...(page.home && {
      mIntro: page.home.intro,
      mImage: { ...page.home.image },
      ...Object.fromEntries([1, 2].flatMap((n) => ["label", "url", "newTab"].map((k) => [`m${n}${k}`, page.home[`button${n}`][k]]))),
    }),
    ...(page.programme && {
      pLogo: { ...page.programme.logo },
      pIntro: page.programme.intro,
      pImage: { ...page.programme.image },
      pLevel: page.programme.level,
      pLevelUrl: page.programme.levelUrl,
      pEligibility: page.programme.eligibility,
    }),
  };
}

export function applySettings(page, v) {
  const common = {
    ...page,
    baseVersion: v.baseVersion,
    footer: !!v.footer,
    meta: { ...page.meta, title: v.title, updated: v.updated },
  };
  // A fixed layout (Programme) has its own settings and none of the layout options.
  if (page.home) {
    const button = (n) => ({ label: v[`m${n}label`], url: v[`m${n}url`], newTab: v[`m${n}newTab`] });
    return { ...common, home: { intro: v.mIntro, button1: button(1), button2: button(2), image: { ...v.mImage } } };
  }
  if (page.guide) return { ...common, banner: { ...v.banner }, guide: { intro: v.gIntro } };
  if (page.hub) return { ...common, hub: { name: v.hName, logo: { ...v.hLogo }, intro: v.hIntro, about: v.hAbout, image: { ...v.hImage } } };
  if (page.shell.preset === "directory-pathways") return { ...common, intro: { html: v.introHtml, image: v.introImage } };
  if (page.shell.fixed) {
    return { ...common, programme: { logo: { ...v.pLogo }, intro: v.pIntro, image: { ...v.pImage }, level: v.pLevel, levelUrl: v.pLevelUrl, eligibility: v.pEligibility, applications: page.programme.applications } };
  }
  return {
    ...common,
    shell: { ...page.shell, top: v.top, toc: v.toc, width: v.width, subnav: v.subnav, glance: v.glance },
    banner: { ...v.banner },
    // Kept when the top of the page is something else, so switching back brings it back.
    ...((v.top === "intro" || page.intro) && { intro: { html: v.introHtml, image: v.introImage } }),
    subnav: { label: v.subnavLabel, items: v.subnavItems.map((i) => ({ ...i })) },
    atAGlance: { heading: v.glanceHeading, items: [...v.glanceItems] },
  };
}

// Move a page to another template and keep what is on it. The options of the new template are applied; the data behind an option that
// is switched off is kept, so switching back brings it back.
export function changeShell(page, presetId) {
  if (page.shell.fixed || FIXED[presetId]) throw new Error("A fixed layout can't be switched to or from another template.");
  const s = SHELLS[presetId];
  if (!s) throw new Error(`Unknown page shell "${presetId}"`);
  const next = {
    ...page,
    shell: { preset: presetId, top: s.top, toc: s.toc, width: s.width, subnav: s.subnav, glance: s.atAGlance },
    banner: page.banner ?? (s.top === "banner" ? blankBanner() : null),
    subnav: page.subnav ?? (s.subnav ? blankSubnav() : null),
    atAGlance: page.atAGlance ?? (s.atAGlance ? blankGlance() : null),
  };
  return s.needs && !hasBlock(next, s.needs) ? addNode(next, null, s.needs).page : next;
}
