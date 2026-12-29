// The Profession guidance page's own blocks. The page is a fixed layout (see core/shells.js): a list of profession groups, each
// holding text and professions in any order. The links to the groups and the search box are written from these blocks by
// core/serialize.js, so nobody types a name twice.
import { esc, slugify } from "./util.js";
import { has, kidsOf, textOf } from "../core/dom.js";

const base = { page: "role-guidance", group: "Professions", placement: "role", uses: ["roles", "accordion"] };

// A file size typed after a link, such as "(PDF, 581 KB)", is shown smaller and grey. The editor types only the words: the
// wrapping is added when the page is written and taken off when it is read, so the text editor can't lose it.
const SIZE = /(<\/a>\s*)(\((?:PDF|DOCX?|XLSX?|PPTX?)\b[^()<>]*\))/g;
export const addFileSizes = (html) => html.replace(SIZE, '$1<span class="pdf-size">$2</span>');
export function withoutFileSizes(el) {
  const copy = el.cloneNode(true);
  copy.querySelectorAll("span.pdf-size").forEach((s) => s.replaceWith(...s.childNodes));
  copy.normalize();
  return copy;
}

export const roleGroup = {
  ...base,
  id: "role-group",
  label: "Profession group",
  description: "A heading with the guidance and professions under it. It gets a link at the top of the page and can be searched for.",
  topLevel: true,
  accepts: ["role", "text"],
  fields: [
    { type: "text", id: "title", label: "Group heading" },
    { type: "text", id: "linkName", label: "Name in the list of groups", help: "Leave blank to use the heading." },
    { type: "text", id: "searchWords", label: "Other words that find this group", help: "Not shown on the page. Put commas between them, for example nurses, nurse." },
    { type: "text", id: "id", label: "Link name", help: "Made from the heading. Only change it if other pages link here." },
  ],
  defaults: () => ({ title: "New profession group", linkName: "", searchWords: "", id: "" }),
  resolve: (node, ctx) => {
    const v = node.values;
    const id = ctx.ids.claim(v.id || `${slugify(v.title) || "group"}-section`);
    ctx.toc.push({ id, label: v.linkName || v.title });
    return { id };
  },
  generateHTML: (v, ctx, children, info) => `<section class="roles__group" id="${info.id}"${v.searchWords ? ` data-filter="${esc(v.searchWords)}"` : ""}><h2>${esc(v.title)}</h2>${addFileSizes(children)}</section>`,
  match: (el) => el.tagName === "SECTION" && has(el, "roles__group") && el.firstElementChild?.tagName === "H2",
  parse: (el, ctx) => {
    const [h2, ...rest] = kidsOf(el);
    const title = textOf(h2);
    const label = ctx.tocLabels?.get(el.id);
    // Loose text loses the wrapping round file sizes here; a profession takes it off its own guidance.
    return { values: { title, linkName: label && label !== title ? label : "", searchWords: el.getAttribute("data-filter") ?? "", id: el.id }, childEls: rest.map((e) => (has(e, "roles__profession") ? e : withoutFileSizes(e))) };
  },
};

export const role = {
  ...base,
  id: "role",
  label: "Profession",
  description: "A profession's name, which opens to show its guidance.",
  accepts: null,
  fields: [
    { type: "text", id: "title", label: "Profession name" },
    { type: "checkbox", id: "search", label: "Include in search" },
    { type: "rich-text", id: "html", label: "Guidance" },
    { type: "text", id: "id", label: "Link name", help: "Made from the name. Only change it if other pages link here." },
  ],
  defaults: () => ({ title: "New profession", search: true, html: "<p></p>", id: "" }),
  resolve: (node, ctx) => ({ id: ctx.ids.claim(node.values.id || slugify(node.values.title) || "profession") }),
  generateHTML: (v, ctx, children, info) => {
    const { id } = info;
    return `<div class="accordion roles__profession"><div class="accordion-item" id="${id}"><h3 class="accordion-header" id="heading-${id}"><button class="accordion-button collapsed" type="button" data-bs-toggle="collapse" data-bs-target="#collapse-${id}" aria-expanded="false" aria-controls="collapse-${id}"${v.search ? " data-searchable" : ""}><span class="accordion-button-text">${esc(v.title)}</span></button></h3><div id="collapse-${id}" class="accordion-collapse collapse" aria-labelledby="heading-${id}"><div class="accordion-body">${addFileSizes(v.html)}</div></div></div></div>`;
  },
  match: (el) => has(el, "accordion") && has(el, "roles__profession") && !!el.querySelector(".accordion-button-text"),
  parse: (el) => {
    const button = el.querySelector(".accordion-button");
    return {
      values: {
        title: textOf(el.querySelector(".accordion-button-text")),
        search: button.hasAttribute("data-searchable"),
        html: withoutFileSizes(el.querySelector(".accordion-body")).innerHTML,
        id: el.querySelector(".accordion-item").id,
      },
    };
  },
};

export const ROLE_BLOCKS = [roleGroup, role];
