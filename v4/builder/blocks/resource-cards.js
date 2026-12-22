import { esc, newTabAttrs, NEW_TAB_TAIL } from "./util.js";
import { kidsOf, has, textOf } from "../core/dom.js";

const isCard = (el) => has(el, "card") && has(el, "card--link") && kidsOf(el).length === 2 && kidsOf(el)[0].tagName === "IMG" && has(kidsOf(el)[1], "card__body");

// A grid of cards that are each one link to a resource: a picture, a title and a line of facts.
export default {
  id: "resource-cards",
  label: "Resource cards",
  description: "Cards that each link to one resource, with a picture, a title and a line of facts.",
  group: "Links",
  placement: "content",
  accepts: null,
  uses: ["card-grid", "card"],
  fields: [
    {
      type: "select", id: "variant", label: "Layout",
      options: [{ value: "", label: "As many across as fit" }, { value: "list", label: "One under another" }],
    },
    {
      type: "list", id: "cards", label: "Cards", addLabel: "+ Add card",
      item: [
        { type: "text", id: "title", label: "Title" },
        { type: "text", id: "url", label: "Web address" },
        { type: "checkbox", id: "newTab", label: "Open in a new tab", help: "Tick this for a link to another website, and for a PDF or other file." },
        { type: "text", id: "image", label: "Picture web address" },
        { type: "text", id: "kind", label: "Kind", help: "For example PDF, Article or Video." },
        { type: "text", id: "fileSize", label: "File size (optional)", help: "For a file people download. For example PDF, 584KB. It shows in brackets under the title." },
        { type: "text", id: "detail", label: "Detail (optional)", help: "Shown after the kind. For example 4 minutes." },
        { type: "text", id: "keywords", label: "Search words (optional)", help: "Words people can type to find this card. Leave blank to use the title and kind." },
      ],
    },
  ],
  defaults: () => ({ variant: "", cards: [{ title: "Card title", url: "#placeholder", newTab: false, image: "", kind: "Article", fileSize: "", detail: "", keywords: "" }] }),
  generateHTML: (v) => {
    const cards = v.cards
      .map((c) => {
        const filter = esc((c.keywords || `${c.title} ${c.kind}`).trim().toLowerCase());
        const tab = c.newTab ? newTabAttrs(c.url) : "";
        const tail = c.newTab ? NEW_TAB_TAIL : "";
        const size = String(c.fileSize ?? "").trim().replace(/^\((.*)\)$/, "$1").trim();
        const meta = `<strong>${esc(c.kind)}</strong>${c.detail ? `<span>${esc(c.detail)}</span>` : ""}`;
        return `<div class="card card--link" data-filter="${filter}"><img src="${esc(c.image)}" alt="" class="card__img" /><div class="card__body"><a href="${esc(c.url)}" class="stretched-link card__title"${tab}><strong>${esc(c.title)}${tail}</strong>${size ? `<span class="file-size">(${esc(size)})</span>` : ""}</a><p class="card__meta">${meta}</p></div></div>`;
      })
      .join("");
    return `<div class="card-grid${v.variant ? ` card-grid--${v.variant}` : ""}">${cards}</div>`;
  },
  match: (el) => has(el, "card-grid") && kidsOf(el).length > 0 && kidsOf(el).every(isCard),
  parse: (el) => ({
    values: {
      variant: [...el.classList].find((c) => c.startsWith("card-grid--"))?.slice(11) ?? "",
      cards: kidsOf(el).map((card) => {
        const [img, body] = kidsOf(card);
        const a = kidsOf(body).find((e) => e.tagName === "A");
        const meta = kidsOf(body).find((e) => has(e, "card__meta"));
        const heading = a.querySelector("strong").cloneNode(true);
        heading.querySelectorAll("i, .visually-hidden").forEach((n) => n.remove()); // the new-tab icon and notice are not the title
        const title = textOf(heading);
        const kind = textOf(meta?.querySelector("strong"));
        const filter = card.getAttribute("data-filter") ?? "";
        return {
          title,
          url: a.getAttribute("href") ?? "",
          newTab: a.getAttribute("target") === "_blank",
          image: img.getAttribute("src") ?? "",
          kind,
          fileSize: textOf(a.querySelector(".file-size")).replace(/^\((.*)\)$/, "$1"),
          detail: textOf(meta?.querySelector("span")),
          keywords: filter === `${title} ${kind}`.trim().toLowerCase() ? "" : filter,
        };
      }),
    },
  }),
};
