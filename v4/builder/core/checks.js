// "Before you publish": things a page still needs. The builder lists them. Only an unfinished programme on the pathways directory stops the
// code being taken (stopsPublishing). Written for editors, so plain words.
import { BLOCKS } from "../blocks/index.js";
import { walk, allowedOn, hasBlock } from "./page.js";
import { SHELLS } from "./shells.js";
import { isMapped, FRAMEWORK_REQUIRED } from "./framework.js";
import { mapWords, MARKER } from "./refs.js";
import { MAX_PROGRAMMES, neverShown } from "../blocks/home.js";

const unfinished = (url) => !url || url.trim() === "" || /^#placeholder$/.test(url.trim()) || url.trim() === "#";

// What one programme still needs, in the editor's words. A hub card has no filters to feed, and need not say who can apply.
export function missingFromProgramme(v, { hub = false, framework = FRAMEWORK_REQUIRED } = {}) {
  const missing = [["title", "a title"], ["description", "a description"], ["image", "a picture"], ["audience", "who it is for"], ["duration", "a duration"], ["delivery", "how it is delivered"], ["eligibility", "who can apply"]]
    .filter(([k]) => !(hub && k === "eligibility") && !String(v[k]).trim())
    .map(([, words]) => words);
  if (unfinished(v.url)) missing.push("a real web address");
  if (!hub && !v.staffGroups.length) missing.push("a staff group");
  if (!hub && !v.organisations.length) missing.push("an organisation");
  if (v.applications === "date" && !v.closes) missing.push("a closing date (or another choice under Applications)");
  if (v.applications === "later" && !String(v.opensText).trim()) missing.push("a line saying when applications open");
  if (framework && !hub && !isMapped(v)) missing.push("a framework stage and competencies");
  return missing;
}

// The pathways directory can't be published with a programme unfinished: what stops it, as { where, message } (empty = go ahead).
export function stopsPublishing(page, options) {
  if (page.shell.preset !== "directory-pathways") return [];
  return page.children
    .filter((n) => n.type === "pathway" && missingFromProgramme(n.values, options).length)
    .map((n) => ({ where: n.uid, message: `${String(n.values.title).trim() ? `"${n.values.title}"` : "A programme with no title"} still needs ${missingFromProgramme(n.values, options).join(", ")}.` }));
}

export function checkPage(page, registry = BLOCKS) {
  const out = [];
  const add = (where, message) => out.push({ where, message });

  if (!page.meta.title.trim()) add("page", "The page has no title yet. Add one in Page settings.");
  if (page.programme) {
    const p = page.programme;
    if (!p.logo.src.trim()) add("page", "The programme logo has no web address yet.");
    if (!p.image.src.trim()) add("page", "The picture beside the title has no web address yet.");
    if (!p.intro.trim()) add("page", "The introduction under the title is empty.");
    if (!p.level.trim() || !p.eligibility.trim()) add("page", "One of the key facts (level, who can take part) is empty.");
    if (unfinished(p.levelUrl)) add("page", "The link to the Leadership and Management Framework has no real web address yet.");
  }
  if (page.home) {
    const h = page.home;
    if (!h.intro.trim()) add("page", "The introduction under the title is empty.");
    if (!h.image.src.trim()) add("page", "The picture at the top has no web address yet.");
    [h.button1, h.button2].forEach((b) => b.label && unfinished(b.url) && add("page", `The button "${b.label}" has no real web address yet.`));
  }
  if (page.guide) {
    if (!String(page.guide.intro).replace(/<[^>]*>/g, "").trim()) add("page", "The introduction under the title is empty.");
    if (!page.children.length) add("page", "There are no profession groups yet. Add one.");
  }
  if (page.hub) {
    const h = page.hub;
    if (!h.name.trim()) add("page", "The organisation has no name yet.");
    if (!h.logo.src.trim()) add("page", "The organisation's logo is missing. Add its web address.");
    else if (!h.logo.alt.trim()) add("page", "The logo has no description. Screen readers say it.");
    if (!h.image.src.trim()) add("page", "The photo beside the title has no web address yet.");
    if (!String(h.intro).replace(/<[^>]*>/g, "").trim()) add("page", "The introduction under the title is empty.");
    if (unfinished(h.about)) add("page", "The link to the organisation's own website has no real web address yet.");
    if (![...walk(page.children)].some(([n]) => n.type === "pathway")) add("page", "There are no programmes yet. Add one.");
  }
  if (page.shell.top === "banner" && !(page.banner?.src ?? "").trim()) add("page", "The banner picture has no web address yet.");
  if (page.shell.top === "intro" && !(page.intro?.image ?? "").trim()) add("page", "The picture beside the title has no web address yet.");
  const shell = SHELLS[page.shell.preset];
  if (shell?.needs && !hasBlock(page, shell.needs)) add("page", `This template needs at least one ${registry[shell.needs].label} block. Add one.`);
  if (page.shell.subnav && page.subnav) page.subnav.items.forEach((i) => unfinished(i.url) && add("page", `The page link "${i.label}" has no real web address yet.`));

  // Where the framework is optional, this is one reminder. (Where it is required, see missingFromProgramme.)
  const unmapped = page.hub || !FRAMEWORK_REQUIRED ? [...walk(page.children)].filter(([n]) => n.type === "pathway" && !isMapped(n.values)) : [];
  if (unmapped.length) {
    const many = unmapped.length > 1;
    add(unmapped[0][0].uid, `${unmapped.length} ${many ? "programmes have" : "programme has"} no framework stage and competencies yet. That is fine for now. When the framework is switched on, ${many ? "they" : "it"} ${page.hub ? "will show no stage" : "won't be found by stage or by what to develop"}.`);
  }

  for (const [node] of walk(page.children)) {
    const v = node.values;
    const name = registry[node.type].label;
    const here = (m) => add(node.uid, `${name}: ${m}`);
    if (!allowedOn(page, node.type)) here("this template does not use this block. Remove it, or change the template.");
    if (["section", "accordion-item", "action-item", "role-group", "role"].includes(node.type) && !String(v.title).trim()) here("it has no heading yet.");
    if (node.type === "buttons" || node.type === "action-item") v.items.forEach((b) => unfinished(b.url) && here(`the button "${b.label || "(no text)"}" has no real web address yet.`));
    if (node.type === "resource-cards") {
      v.cards.forEach((c) => unfinished(c.url) && here(`the card "${c.title || "(no title)"}" has no real web address yet.`));
      v.cards.forEach((c) => !c.image.trim() && here(`the card "${c.title || "(no title)"}" has no picture yet.`));
    }
    if (node.type === "table" && v.cells.head.some((c) => !String(c).replace(/<[^>]*>/g, "").trim())) here("a heading cell in the top row is empty.");
    if (node.type === "icon-tabs") {
      v.tabs.forEach((t, i) => !String(t.title).trim() && here(`tab ${i + 1} has no title yet.`));
      v.tabs.forEach((t, i) => !String(t.iconType === "fa" ? t.faIcon : t.icon).trim() && here(`tab ${i + 1} has no icon yet.`));
      if (v.tabs.some((t) => /\[Write[^\]]*\]/.test(t.body))) here("a tab still has the instructions in square brackets. Replace them with your text.");
    }
    if (node.type === "info-cards") {
      v.cards.forEach((c, i) => !String(c.heading).trim() && !String(c.body).replace(/<[^>]*>/g, "").trim() && here(`card ${i + 1} has no heading or text yet.`));
      if (v.cards.some((c) => /\[Write[^\]]*\]/.test(c.body))) here("a card still has the instructions in square brackets. Replace them with your text.");
    }
    if (node.type === "nav-cards") v.cards.forEach((c) => unfinished(c.url) && here(`the card "${c.title || c.buttonLabel || "(no text)"}" has no real web address yet.`));
    if (node.type === "pathway") {
      const which = String(v.title).trim() ? `"${v.title}"` : "a programme with no title";
      const missing = missingFromProgramme(v, { hub: !!page.hub });
      if (missing.length) here(`${which} still needs ${missing.join(", ")}.`);
    }
    if (page.home) checkHomeBlock(v, node.type, here);
    if (node.type === "nav-tiles") {
      if (!v.tiles.length) here("it has no tiles yet. Add one.");
      v.tiles.forEach((t, i) => {
        const which = String(t.name).trim() ? `the tile "${t.name}"` : `tile ${i + 1}`;
        if (!String(t.name).trim()) here(`${which} has no name yet.`);
        if (!String(t.logo).trim()) here(`${which} has no logo web address yet.`);
        if (unfinished(t.url)) here(`${which} has no real web address yet.`);
      });
    }
    if (node.type === "compass") {
      if (!String(v.icon).trim()) here("the compass icon has no web address yet.");
      if (Object.values(v).some((x) => /\[Say what this means\.\]/.test(x))) here("a card still has the instructions in square brackets. Replace them with your text.");
    }
    const video = node.type === "image-text" && String(v.video ?? "").trim();
    if (video && !String(v.videoTitle ?? "").trim()) here("the video has no title yet. Screen readers say it.");
    if ((node.type === "media-text" || node.type === "image-text") && !video && !v.image.src.trim()) here("it has no picture yet.");
    const applyStatus = node.type === "programme-apply" ? v.status || "open" : "";
    if (applyStatus === "open" && unfinished(v.buttonUrl)) here(`the "${v.buttonLabel}" button has no real web address yet.`);
    if (applyStatus === "closed-interest" && unfinished(v.interestUrl)) here(`the "${v.interestLabel}" button has no real web address yet.`);
    if (node.type === "quote" && /^\[.*\]$/.test(String(v.text).trim())) here("the quote is still the example text.");
    for (const key of applyStatus && applyStatus !== "open" ? ["html"] : ["body", "html"]) if (typeof v[key] === "string" && /\[(Write|Say|List|Describe)[^\]]*\]/.test(v[key])) here("it still has the instructions in square brackets. Replace them with your text.");
    if (typeof v.html === "string" && /href="#placeholder"/.test(v.html)) here("a link in the text still says #placeholder.");
  }
  checkReferences(page, add, registry);
  return out;
}

// The homepage's sections: links that go nowhere, missing pictures, and programmes with nothing to say about applying.
function checkHomeBlock(v, type, here) {
  const link = (url, name) => unfinished(url) && here(`${name} has no real web address yet.`);
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/London" }).format(new Date());
  if (type === "home-links") {
    if (!v.image.src.trim()) here("it has no picture yet.");
    v.cards.forEach((c, i) => link(c.url, `the card "${c.title || i + 1}"`));
  }
  if (type === "home-programmes") {
    if (v.programmes.length > MAX_PROGRAMMES) here(`it has more than ${MAX_PROGRAMMES} programmes. Remove some.`);
    if (!v.programmes.length) here("it has no programmes, so the whole section is hidden.");
    for (const p of v.programmes) {
      const which = `"${p.title || "a programme with no title"}"`;
      if (!p.image.src.trim()) here(`${which} has no picture yet.`);
      link(p.url, which);
      if (p.applications === "date" && !p.closes) here(`${which} needs a closing date (or another choice under Applications).`);
      if (p.applications === "later" && !p.opensText.trim()) here(`${which} needs a line saying when applications open.`);
      if (neverShown(p)) here(`${which} is not shown, because applications are not open.`);
      else if (p.applications === "date" && p.closes && p.closes < today) here(`${which} is not shown, because its closing date has passed.`);
    }
  }
  if (type === "home-recent") {
    if (!v.image.src.trim()) here("it has no picture yet.");
    if (!v.itemTitle.trim()) here("it has no title yet.");
    link(v.url, "its link");
  }
}

function checkReferences(page, add, registry) {
  const all = [...walk(page.children)];
  const lists = all.filter(([n]) => n.type === "references");
  const count = lists[0]?.[0].values.items.length ?? 0;
  lists.slice(1).forEach(([n]) => add(n.uid, "References: a page can have only one list. Markers point to the first one."));
  lists.forEach(([n, parent]) => {
    if (parent?.type === "accordion-item") add(n.uid, "References: the list is inside a panel that starts closed, so a marker can't jump to it. Move it outside.");
    n.values.items.forEach((r, i) => {
      if (!String(r.title).trim()) add(n.uid, `References: reference ${i + 1} has no title yet.`);
      if (unfinished(r.url)) add(n.uid, `References: reference ${i + 1} has no real web address yet.`);
    });
  });
  for (const [node] of all) {
    if (node.type === "references") continue;
    const found = new Set();
    const read = (v) => (typeof v === "string" ? mapWords(v, (w) => (w.replace(MARKER, (m, n) => (lists.length && (Number(n) > count || Number(n) < 1) && found.add(m), m)), lists.length && w.includes("[?]") && found.add("[?]"), w)) : v && typeof v === "object" && Object.values(v).forEach(read));
    read(node.values);
    if (found.size) add(node.uid, `${registry[node.type].label}: ${[...found].join(" ")} does not point to any reference.`);
  }
}
