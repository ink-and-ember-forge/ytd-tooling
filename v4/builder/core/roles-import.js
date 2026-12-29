// Reads the "Supervision in your role" page as it was first written by hand (its own ids, classes and script) into the
// Profession guidance layout's blocks. The words, links and anchor ids are kept; the markup is written the builder's way.
import { has, kidsOf, textOf } from "./dom.js";
import { isLocal, NEW_TAB_TAIL } from "../blocks/util.js";
import { withoutFileSizes } from "../blocks/roles.js";

export const isHandWrittenRoles = (container) => !container.querySelector(".roles") && !!container.querySelector("#search-section") && !!container.querySelector("#content-container");

// The same words and links, without the source's indentation and comments, and with new-tab links written the builder's way.
function tidy(el) {
  const copy = withoutFileSizes(el);
  const visit = (node) => {
    for (const child of [...node.childNodes]) {
      if (child.nodeType === 8) child.remove();
      else if (child.nodeType === 3) child.nodeValue = child.nodeValue.replace(/\s+/g, " ");
      else visit(child);
    }
    if (["UL", "OL", "DIV"].includes(node.tagName)) for (const child of [...node.childNodes]) if (child.nodeType === 3 && !child.nodeValue.trim()) child.remove();
    if (["P", "LI", "H3", "H4", "H5", "H6"].includes(node.tagName)) {
      for (const [end, side] of [[node.firstChild, /^ /], [node.lastChild, / $/]]) if (end?.nodeType === 3) end.nodeValue = end.nodeValue.replace(side, "");
    }
  };
  copy.normalize();
  visit(copy);
  copy.querySelectorAll('a[target="_blank"]').forEach((a) => {
    a.querySelectorAll("i.fa-up-right-from-square, .visually-hidden").forEach((n) => n.remove());
    a.normalize();
    if (a.lastChild?.nodeType === 3) a.lastChild.nodeValue = a.lastChild.nodeValue.replace(/\s+$/, "");
    a.removeAttribute("aria-label");
    a.setAttribute("rel", isLocal(a.getAttribute("href")) ? "noopener" : "noopener noreferrer");
    a.insertAdjacentHTML("beforeend", NEW_TAB_TAIL);
  });
  return copy;
}
const htmlOf = (els) => els.map((e) => tidy(e).outerHTML).join("");

// Returns { meta, theme, banner, intro, children } (children as block specs without uids).
export function readHandWrittenRoles(container) {
  const links = new Map([...container.querySelectorAll("#profession-groups a")].map((a) => [a.getAttribute("href")?.replace(/^#/, ""), textOf(a)]));
  const body = container.querySelector(".content-body");
  const before = [];
  for (const el of kidsOf(body)) {
    if (el.id === "profession-groups") break;
    before.push(el);
  }

  const groups = kidsOf(container.querySelector("#content-container")).map((section) => {
    const [h2, ...rest] = kidsOf(section);
    const title = textOf(h2);
    const children = [];
    let run = [];
    const flush = () => {
      if (run.length) children.push({ type: "text", values: { html: htmlOf(run) }, children: [] });
      run = [];
    };
    for (const el of rest) {
      if (!has(el, "accordion")) {
        run.push(el);
        continue;
      }
      flush();
      for (const item of kidsOf(el)) {
        const button = item.querySelector(".accordion-button");
        const panel = tidy(item.querySelector(".accordion-body"));
        children.push({ type: "role", values: { title: textOf(button), search: has(button, "searchable"), html: panel.innerHTML.trim(), id: item.id }, children: [] });
      }
    }
    flush();
    const label = links.get(section.id);
    return { type: "role-group", values: { title, linkName: label && label !== title ? label : "", searchWords: "", id: section.id }, children };
  });

  const img = container.querySelector("header img");
  const stamp = container.querySelector("p.timestamp");
  return {
    theme: container.getAttribute("data-theme") ?? (has(container, "ytydysgu") ? "ytydysgu" : "gwella"),
    title: textOf(container.querySelector("#header-h1")),
    updated: textOf(stamp).replace(/^Webpage last updated on /, "").replace(/\.$/, "") || "[date]",
    banner: { src: img?.getAttribute("src") ?? "", alt: img?.getAttribute("alt") ?? "" },
    intro: htmlOf(before),
    children: groups,
  };
}
