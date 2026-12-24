import { esc, newTabAttrs, NEW_TAB_TAIL } from "./util.js";
import { kidsOf, has, textOf } from "../core/dom.js";

// Directory tiles: a logo with a name underneath, and the whole tile is the link.
// The link is labelled with the name, so it always matches the words shown. A tile that opens in a new tab has no label: the label would
// replace the link's words for screen readers, and "(opens in a new tab)" would never be said.
const isTile = (item) => {
  const [a] = kidsOf(item);
  if (!has(item, "card-grid__item") || kidsOf(item).length !== 1 || a.tagName !== "A" || !has(a, "card--tile")) return false;
  const [media, body] = kidsOf(a);
  return kidsOf(a).length === 2 && !!media.querySelector(":scope > img") && !!body.querySelector(":scope > .card__title");
};

const newTile = () => ({ name: "", logo: "", url: "#placeholder", newTab: false });

export default {
  id: "nav-tiles",
  label: "Navigation tiles",
  description: "Tiles with a logo and a name, where each whole tile is a link. For choosing one organisation or hub.",
  group: "Links",
  placement: "content",
  accepts: null,
  uses: ["card-grid", "card"],
  fields: [
    { type: "select", id: "columns", label: "Tiles across", help: "Phones always show one.", options: [{ value: "3", label: "Three" }, { value: "2", label: "Two" }] },
    {
      type: "list", id: "tiles", label: "Tiles", addLabel: "+ Add tile", itemLabel: "Tile",
      item: [
        { type: "text", id: "name", label: "Name", help: "Shown under the logo. For example an organisation or a hub." },
        { type: "text", id: "logo", label: "Logo web address", help: "The web address of the logo you have uploaded. Use a wide logo, about 3.75 : 1 (for example 1500 x 400)." },
        { type: "text", id: "url", label: "Web address", help: "A page on this site can start with /, for example /bcuhb." },
        { type: "checkbox", id: "newTab", label: "Open in a new tab" },
      ],
    },
  ],
  defaults: () => ({ columns: "3", tiles: [newTile(), newTile(), newTile()] }),
  generateHTML: (v) => {
    const tiles = v.tiles
      .map((t) => {
        const link = t.newTab ? newTabAttrs(t.url) : ` aria-label="${esc(t.name)}"`;
        return `<div class="card-grid__item"><a class="card card--tile card--link" href="${esc(t.url)}"${link}><figure class="card__media"><img class="card__img" src="${esc(t.logo)}" alt="" width="340" height="91" /></figure><span class="card__body"><span class="card__title">${esc(t.name)}${t.newTab ? NEW_TAB_TAIL : ""}</span></span></a></div>`;
      })
      .join("");
    return `<div class="card-grid card-grid--tiles" style="--columns: ${v.columns === "2" ? 2 : 3};">${tiles}</div>`;
  },
  match: (el) => has(el, "card-grid--tiles") && kidsOf(el).length > 0 && kidsOf(el).every(isTile),
  parse: (el) => ({
    values: {
      columns: /--columns:\s*2\b/.test(el.getAttribute("style") ?? "") ? "2" : "3",
      tiles: kidsOf(el).map((item) => {
        const a = item.querySelector(":scope > a");
        const title = a.querySelector(".card__title").cloneNode(true);
        title.querySelectorAll("i, .visually-hidden").forEach((n) => n.remove()); // the new-tab icon and notice are not the name
        return {
          name: textOf(title),
          logo: a.querySelector("img").getAttribute("src") ?? "",
          url: a.getAttribute("href") ?? "",
          newTab: a.getAttribute("target") === "_blank",
        };
      }),
    },
  }),
};
