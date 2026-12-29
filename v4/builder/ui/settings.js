// The page settings form: everything about the page that is not a block.
import { SHELLS, FIXED } from "../core/shells.js";
import { settingsToValues, applySettings, changeShell } from "../core/settings.js";
import { renderFields } from "./fields.js";

export function programmeFields(releases) {
  const all = settingsFields(releases);
  const about = all.slice(0, all.findIndex((f) => f.label === "The top of the page"));
  const publishing = all.slice(all.findIndex((f) => f.label === "Publishing"));
  return [
    ...about,
    { type: "heading", label: "The top of the programme page" },
    { type: "picture", id: "pLogo", label: "Programme logo", help: "Shown above the title." },
    { type: "textarea", id: "pIntro", label: "Introduction", help: "A sentence or two under the title." },
    { type: "picture", id: "pImage", label: "Picture beside the title" },
    { type: "heading", label: "Key facts" },
    { type: "text", id: "pLevel", label: "Framework level", help: "For example Foundation Stage." },
    { type: "text", id: "pLevelUrl", label: "Web address of the Leadership and Management Framework", help: "The page that explains the levels. It opens in a new tab." },
    { type: "text", id: "pEligibility", label: "Who can take part", help: "A few words, for example Open to all." },
    ...publishing,
  ];
}

export function hubFields(releases) {
  const all = settingsFields(releases);
  return [
    ...all.slice(0, all.findIndex((f) => f.label === "The top of the page")),
    { type: "heading", label: "The top of the page" },
    { type: "text", id: "hName", label: "Organisation name", help: "The short name, for example CTMUHB. The link to its website reads About and then this name." },
    { type: "picture", id: "hLogo", label: "Organisation logo", help: "Shown above the title." },
    { type: "rich-text", id: "hIntro", label: "Introduction", paragraphs: true, help: "One or two short paragraphs, under the page title." },
    { type: "text", id: "hAbout", label: "Web address of the organisation's website", help: "It opens in a new tab." },
    { type: "picture", id: "hImage", label: "Photo beside the title" },
    ...all.slice(all.findIndex((f) => f.label === "Publishing")),
  ];
}

export function homepageFields(releases) {
  const all = settingsFields(releases);
  const button = (n, label) => [
    { type: "text", id: `m${n}label`, label: `${label}: words` },
    { type: "text", id: `m${n}url`, label: `${label}: web address` },
    { type: "checkbox", id: `m${n}newTab`, label: `${label}: open in a new tab` },
  ];
  return [
    ...all.slice(0, all.findIndex((f) => f.label === "The top of the page")).filter((f) => f.id !== "updated"),
    { type: "heading", label: "The top of the page" },
    { type: "textarea", id: "mIntro", label: "Introduction", help: "A sentence or two under the title." },
    ...button(1, "First button"),
    ...button(2, "Second button"),
    { type: "picture", id: "mImage", label: "Picture of people", help: "A cut-out picture, with no background." },
    ...all.slice(all.findIndex((f) => f.label === "Publishing")),
  ];
}

export function roleFields(releases) {
  const all = settingsFields(releases);
  return [
    ...all.slice(0, all.findIndex((f) => f.label === "The top of the page")),
    { type: "heading", label: "The top of the page" },
    { type: "picture", id: "banner", label: "Banner picture" },
    { type: "rich-text", id: "gIntro", label: "Introduction", paragraphs: true, help: "Shown under the title, above the list of groups." },
    ...all.slice(all.findIndex((f) => f.label === "Publishing")),
  ];
}

const FIXED_FORMS = {
  "role-guidance": { fields: roleFields, note: "This layout is fixed, so you can't change it to another template. Add your profession groups in the list on the left. The links to them and the search box are made for you." },
  homepage: { fields: homepageFields, note: "This layout is fixed, so you can't change it to another template. Fill in each section." },
  programme: { fields: programmeFields, note: "The Programme layout is fixed, so you can't change it to another template. Fill in each section." },
  "directory-pathways": { fields: pathwaysFields, note: "This layout is fixed, so you can't change it to another template. Add your programmes in the list on the left." },
  "organisation-hub": { fields: hubFields, note: "This layout is fixed, so you can't change it to another template. Add your programmes in the list on the left." },
};

export function pathwaysFields(releases) {
  const all = settingsFields(releases, "directory-tiles");
  const pick = (id) => ({ ...all.find((f) => f.id === id), showIf: undefined });
  return [
    ...all.slice(0, all.findIndex((f) => f.label === "The top of the page")),
    { type: "heading", label: "The top of the page" },
    pick("introHtml"),
    pick("introImage"),
    ...all.slice(all.findIndex((f) => f.label === "Publishing")),
  ];
}

export function settingsFields(releases, preset) {
  const versions = Object.keys(releases).sort();
  return [
    { type: "heading", label: "About this page" },
    { type: "text", id: "title", label: "Page title", help: "This is the main heading at the top of the page." },
    { type: "text", id: "updated", label: "Last updated", help: "Shown at the bottom of the page. Leave [date] to fill it in when you publish." },

    { type: "heading", label: "The top of the page" },
    { type: "select", id: "top", label: "Under the page header", options: [{ value: "banner", label: "A banner picture" }, ...(SHELLS[preset]?.intro ? [{ value: "intro", label: "The title and introduction, with a picture beside them" }] : []), { value: "none", label: "Nothing" }] },
    { type: "rich-text", id: "introHtml", label: "Introduction", paragraphs: true, help: "One or two short paragraphs, under the page title.", showIf: (v) => v.top === "intro" },
    { type: "text", id: "introImage", label: "Picture web address", help: "The picture is decoration, so it has no description. A picture about 16 : 9 works best; it may be trimmed a little to fit.", showIf: (v) => v.top === "intro" },
    { type: "picture", id: "banner", label: "Banner picture", showIf: (v) => v.top === "banner" },
    { type: "checkbox", id: "subnav", label: "Show links to other pages in this section" },
    { type: "text", id: "subnavLabel", label: "Name of this group of links", help: "Read out by screen readers, for example About Gwella pages.", showIf: (v) => v.subnav },
    {
      type: "list", id: "subnavItems", label: "Links", itemLabel: "Link", addLabel: "+ Add a link", showIf: (v) => v.subnav,
      item: [{ type: "text", id: "label", label: "Name" }, { type: "text", id: "url", label: "Web address" }, { type: "checkbox", id: "current", label: "This is the page the reader is on" }],
    },

    { type: "heading", label: "Layout" },
    { type: "checkbox", id: "toc", label: "Show a contents list", help: "It is made from your sections. With no sections it doesn't show." },
    { type: "select", id: "width", label: "Width", options: [{ value: "standard", label: "Standard, for reading" }, { value: "wide", label: "Wide, for pages of cards" }] },
    { type: "checkbox", id: "glance", label: "Show an At a glance box under the title" },
    { type: "text", id: "glanceHeading", label: "At a glance heading", showIf: (v) => v.glance },
    { type: "list", id: "glanceItems", label: "At a glance points", item: "text", itemLabel: "Point", addLabel: "+ Add a point", showIf: (v) => v.glance },

    { type: "heading", label: "Publishing" },
    { type: "checkbox", id: "footer", label: "Show the shared footer", help: "The links at the bottom of every page. Change them with Edit the footer, at the top of the screen." },
    {
      type: "select", id: "baseVersion", label: "Version of the page code",
      options: [{ value: "4", label: "Latest version 4 (recommended)" }, ...versions.map((v) => ({ value: v, label: `Only version ${v}` }))],
      help: "Latest version 4 gets small fixes and new features automatically. Choose one version to keep a signed-off page exactly as it is.",
    },
  ];
}

export function buildSettings(store, releases) {
  const wrap = document.createElement("div");
  wrap.className = "settings";

  const intro = document.createElement("div");
  intro.className = "settings-template";
  const label = document.createElement("label");
  label.textContent = "Template";
  label.htmlFor = "template-select";
  const select = document.createElement("select");
  select.id = "template-select";
  for (const [id, s] of Object.entries(SHELLS)) select.append(new Option(s.label, id, false, id === store.page.shell.preset));
  select.addEventListener("change", () => store.apply((p) => changeShell(p, select.value), { source: "settings" }));
  const note = document.createElement("p");
  note.className = "help";
  note.textContent = "Changing the template keeps your blocks. It changes the layout options below.";
  intro.append(label, select, note);

  const fixed = store.page.shell.fixed;
  if (fixed) {
    select.replaceWith(Object.assign(document.createElement("p"), { id: "template-select", textContent: FIXED[store.page.shell.preset].label }));
    note.textContent = FIXED_FORMS[store.page.shell.preset].note;
  }
  const form = renderFields(fixed ? FIXED_FORMS[store.page.shell.preset].fields(releases) : settingsFields(releases, store.page.shell.preset), settingsToValues(store.page), (values) =>
    store.apply((p) => applySettings(p, values), { key: "settings", source: "form" }),
  );
  wrap.append(intro, form);
  return wrap;
}
