// The page settings form: everything about the page that is not a block.
import { SHELLS } from "../core/shells.js";
import { settingsToValues, applySettings, changeShell } from "../core/settings.js";
import { renderFields } from "./fields.js";

export function settingsFields(releases) {
  const versions = Object.keys(releases).sort();
  return [
    { type: "heading", label: "About this page" },
    { type: "text", id: "title", label: "Page title", help: "This is the main heading at the top of the page." },
    { type: "text", id: "crumb", label: "Name in the breadcrumb", help: "The last step of the breadcrumb trail. Leave blank to use the page title." },
    {
      type: "list", id: "breadcrumb", label: "Pages above this one", itemLabel: "Step", addLabel: "+ Add a step",
      help: "The breadcrumb trail, starting at Home.",
      item: [{ type: "text", id: "label", label: "Name" }, { type: "text", id: "url", label: "Web address" }],
    },
    { type: "text", id: "updated", label: "Last updated", help: "Shown at the bottom of the page. Leave [date] to fill it in when you publish." },

    { type: "heading", label: "The top of the page" },
    { type: "select", id: "top", label: "Under the breadcrumb", options: [{ value: "banner", label: "A banner picture" }, { value: "none", label: "Nothing" }] },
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

  const form = renderFields(settingsFields(releases), settingsToValues(store.page), (values) =>
    store.apply((p) => applySettings(p, values), { key: "settings", source: "form" }),
  );
  wrap.append(intro, form);
  return wrap;
}
