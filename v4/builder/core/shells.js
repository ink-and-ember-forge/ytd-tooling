// Page shells: the skeleton around a page's content. The seven page templates are presets over a few options, not seven layouts.
//
//   top     "banner"  a full-width banner picture at the top      "none"  no banner
//           "intro"   the title and introduction on the left and a picture on the right (a choice on the tiles Directory)
//   blocks  the only blocks an editor can add (none listed: any block in the library)
//   needs   a block the page must have at least one of
//   toc     show the contents list (built from the page's sections)
//   width   "standard" (568px text) or "wide" (960px, for pages of cards)
//   subnav  a row of links to sibling pages under the banner (the About section), or none
//   atAGlance  a short summary box between the heading and the content
//
// `contentMode` says what the content area accepts: "free" is any block from the library. Programme and the pathways directory
// have fixed layouts (a hero, a facts strip, filters) and need their own blocks, so they are not presets yet.

export const SHELLS = {
  information: { label: "Information page", use: "Explain a topic and point to the next step.", top: "banner", toc: true, width: "standard", subnav: false, atAGlance: true, contentMode: "free" },
  resources: { label: "Resources page", use: "Find one resource in a long list.", top: "banner", toc: true, width: "standard", subnav: false, atAGlance: true, contentMode: "free" },
  policy: { label: "Policies and guidance page", use: "Read the exact wording of a rule.", top: "none", toc: true, width: "standard", subnav: false, atAGlance: false, contentMode: "free" },
  about: { label: "About page", use: "Say what the site or organisation is.", top: "banner", toc: false, width: "standard", subnav: true, atAGlance: false, contentMode: "free" },
  "hub-home": { label: "Hub home page", use: "The front door of one section.", top: "banner", toc: false, width: "wide", subnav: false, atAGlance: false, contentMode: "free" },
  "directory-tiles": { label: "Directory page: tiles", use: "Choose one destination from several equal options.", top: "banner", toc: false, width: "wide", subnav: false, atAGlance: false, contentMode: "free", intro: true, blocks: ["nav-tiles", "section", "image-text", "text"], needs: "nav-tiles" },
};

export const THEMES = ["gwella", "ytydysgu"];

// Fixed layouts: the page's frame and its sections are set, and the editor fills them in. Programme is built; the pathways directory is not
// yet (its filters have to really filter, which needs its own design first).
export const FIXED = {
  programme: { label: "Programme page", use: "Help someone decide whether to take part, and apply." },
};

export const COMING_SOON = [
  { id: "directory-pathways", label: "Directory page: pathways", use: "Choose a learning pathway from cards you can filter." },
];

export const isFixed = (page) => !!page.shell.fixed;
