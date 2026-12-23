import { esc, newTabAttrs, NEW_TAB_TAIL } from "./util.js";
import { kidsOf, has, textOf } from "../core/dom.js";
import { writeButton, readButton } from "./buttons.js";

// Cards that send people somewhere, in one of two styles for the whole grid:
//   button cards   icon, one sentence and a button
//   heading cards  a title and a big icon; the whole card is the link, which wraps the heading text (with its number, if it has one)
const isHeading = (v) => v.style === "heading";
const isButtonCard = (card) => {
  const [icon, text, a] = kidsOf(card);
  return has(card, "card--action") && kidsOf(card).length === 3 && has(icon, "card__icon") && has(text, "card__text") && a.tagName === "A" && has(a, "btn");
};
const isHeadingCard = (card) => has(card, "card--numbered") && !!card.querySelector(":scope > h3") && !!card.querySelector("a.stretched-link");

// A card's icon is one of two things, chosen by "Icon type": a picture (the web address of an uploaded image) or a Font Awesome icon.
// Only the chosen one is written. Either way it is decoration. A Font Awesome name can be typed as book-open or fa-book-open, or the
// whole <i class="fa-solid fa-book-open"> can be pasted.
const faName = (text) => {
  const v = String(text ?? "").trim().toLowerCase();
  const found = [...v.matchAll(/\bfa-[a-z0-9-]+/g)].map((m) => m[0]).filter((c) => !/^fa-(solid|regular|brands)$/.test(c));
  if (found.length) return found[0];
  return /^[a-z0-9-]+$/.test(v) ? `fa-${v}` : "";
};
export const writeIcon = (card) => {
  if (card.iconType === "fa") {
    const name = faName(card.faIcon);
    return name ? `<i class="fa-solid ${name}" aria-hidden="true"></i>` : "";
  }
  const src = String(card.icon ?? "").trim();
  return src ? `<img src="${esc(src)}" alt="" />` : "";
};
export const readIcon = (holder) => {
  const img = holder?.querySelector("img");
  const glyph = holder?.querySelector("i");
  if (img || !glyph) return { iconType: "picture", icon: img?.getAttribute("src") ?? "", faIcon: "" };
  return { iconType: "fa", icon: "", faIcon: faName(glyph.getAttribute("class")) };
};

const newCard = () => ({ title: "Card title", number: "", text: "Say where this card goes.", buttonLabel: "Start here", url: "#placeholder", newTab: false, iconType: "picture", icon: "", faIcon: "" });

export default {
  id: "nav-cards",
  label: "Navigation cards",
  description: "Cards that send people to other pages: with a button, or with the whole card as the link.",
  group: "Links",
  placement: "content",
  accepts: null,
  uses: ["card-grid", "card", "btn"],
  fields: [
    { type: "select", id: "style", label: "Card style", options: [{ value: "button", label: "Button cards: icon, a sentence and a button" }, { value: "heading", label: "Heading cards: the whole card is the link" }] },
    { type: "select", id: "columns", label: "Cards across", showIf: (v) => !isHeading(v), options: [{ value: "3", label: "Three" }, { value: "2", label: "Two" }, { value: "", label: "As many as fit" }] },
    { type: "select", id: "align", label: "Position", showIf: isHeading, options: [{ value: "", label: "Centred" }, { value: "start", label: "Left" }] },
    {
      type: "list", id: "cards", label: "Cards", addLabel: "+ Add card", itemLabel: "Card",
      item: [
        { type: "text", id: "title", label: "Title", showIf: (v, block) => isHeading(block) },
        { type: "text", id: "number", label: "Number (optional)", help: "For example 1. It shows before the title and is read out with it.", showIf: (v, block) => isHeading(block) },
        { type: "text", id: "text", label: "One sentence", showIf: (v, block) => !isHeading(block) },
        { type: "text", id: "buttonLabel", label: "Button text", showIf: (v, block) => !isHeading(block) },
        { type: "text", id: "url", label: "Web address" },
        { type: "checkbox", id: "newTab", label: "Open in a new tab" },
        { type: "select", id: "iconType", label: "Icon type", options: [{ value: "picture", label: "Picture" }, { value: "fa", label: "Font Awesome icon" }] },
        { type: "text", id: "icon", label: "Picture web address", help: "The web address of the icon picture you have uploaded.", showIf: (v) => v.iconType !== "fa" },
        { type: "text", id: "faIcon", label: "Font Awesome icon name", help: "For example book-open. Find names on the Font Awesome website (free solid icons).", showIf: (v) => v.iconType === "fa" },
      ],
    },
  ],
  defaults: () => ({ style: "button", columns: "3", align: "", cards: [newCard(), newCard(), newCard()] }),
  generateHTML: (v) => {
    if (!isHeading(v)) {
      const cards = v.cards
        .map((c) => `<div class="card card--accent card--tint card--action"><div class="card__icon">${writeIcon(c)}</div><p class="card__text">${esc(c.text)}</p>${writeButton({ label: c.buttonLabel, url: c.url, newTab: c.newTab }).replace('class="btn"', 'class="btn btn--block btn--sm"')}</div>`)
        .join("");
      return `<div class="card-grid${v.columns ? ` card-grid--${v.columns}` : ""}">${cards}</div>`;
    }
    const cards = v.cards
      .map((c) => {
        const number = String(c.number ?? "").trim();
        const tab = c.newTab ? newTabAttrs(c.url) : "";
        const icon = writeIcon(c);
        return `<div class="card card--accent card--tint card--link card--numbered"><h3><a class="stretched-link" href="${esc(c.url)}"${tab}>${number ? `<span class="card__number">${esc(number)}</span> ` : ""}${esc(c.title)}${c.newTab ? NEW_TAB_TAIL : ""}</a></h3>${icon ? `<div class="card__icon card__icon--plain">${icon}</div>` : ""}</div>`;
      })
      .join("");
    return `<div class="card-grid card-grid--numbered${v.align === "start" ? " card-grid--start" : ""}">${cards}</div>`;
  },
  match: (el) => has(el, "card-grid") && kidsOf(el).length > 0 && (kidsOf(el).every(isButtonCard) || kidsOf(el).every(isHeadingCard)),
  parse: (el) => {
    const heading = kidsOf(el).every(isHeadingCard);
    const cards = kidsOf(el).map((card) => {
      const icon = readIcon(card.querySelector(":scope > .card__icon"));
      const blank = { ...newCard(), title: "", text: "", buttonLabel: "" };
      if (!heading) {
        const b = readButton(card.querySelector(":scope > a.btn"));
        return { ...blank, ...icon, text: textOf(card.querySelector(":scope > .card__text")), buttonLabel: b.label, url: b.url, newTab: b.newTab };
      }
      const a = card.querySelector("a.stretched-link");
      const title = card.querySelector(":scope > h3").cloneNode(true);
      const number = textOf(title.querySelector(".card__number"));
      title.querySelectorAll(".card__number, i, .visually-hidden").forEach((n) => n.remove());
      return { ...blank, ...icon, number, title: textOf(title), url: a.getAttribute("href") ?? "", newTab: a.getAttribute("target") === "_blank" };
    });
    const columns = ["2", "3"].find((n) => has(el, `card-grid--${n}`)) ?? "";
    return { values: { style: heading ? "heading" : "button", columns: heading ? "3" : columns, align: has(el, "card-grid--start") ? "start" : "", cards } };
  },
};
