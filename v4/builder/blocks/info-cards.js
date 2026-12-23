import { esc } from "./util.js";
import { kidsOf, has, textOf, innerOf } from "../core/dom.js";
import { writeIcon, readIcon } from "./nav-cards.js";

// Cards that explain something and go nowhere: a picture or icon, a heading and some text. Cards that link are Navigation cards.
const blank = () => ({ iconType: "picture", icon: "", faIcon: "", heading: "Heading", body: "<p>[Write what this card explains.]</p>" });
const isCard = (el) => {
  if (!has(el, "card") || el.querySelector(".btn, .stretched-link, .card__meta")) return false;
  const kids = kidsOf(el);
  const body = kids[kids.length - 1];
  return !!body && has(body, "card__body") && (kids.length === 1 || (kids.length === 2 && has(kids[0], "card__icon") && has(kids[0], "card__icon--plain")));
};

export default {
  id: "info-cards",
  label: "Picture cards",
  description: "Cards that explain something, with a picture or icon. They do not link anywhere.",
  group: "Content",
  placement: "content",
  accepts: null,
  uses: ["card", "card-grid"],
  fields: [
    { type: "select", id: "columns", label: "Cards across", help: "Where there is not room, the cards go one under another.", options: [{ value: "3", label: "Three" }, { value: "2", label: "Two" }, { value: "", label: "As many as fit" }] },
    {
      type: "list", id: "cards", label: "Cards", itemLabel: "Card", addLabel: "+ Add card",
      item: [
        { type: "select", id: "iconType", label: "Icon type", options: [{ value: "picture", label: "Picture" }, { value: "fa", label: "Font Awesome icon" }] },
        { type: "text", id: "icon", label: "Picture web address (optional)", help: "The web address of a picture you have uploaded. The picture is decoration, so put anything people need to know in the text.", showIf: (v) => v.iconType !== "fa" },
        { type: "text", id: "faIcon", label: "Font Awesome icon name (optional)", help: "For example book-open.", showIf: (v) => v.iconType === "fa" },
        { type: "text", id: "heading", label: "Heading (optional)" },
        { type: "rich-text", id: "body", label: "Text" },
      ],
    },
  ],
  defaults: () => ({ columns: "3", cards: [blank(), blank(), blank()] }),
  generateHTML: (v) => {
    const cards = v.cards.map((c) => {
      const icon = writeIcon(c);
      const heading = String(c.heading ?? "").trim() ? `<h3>${esc(c.heading)}</h3>` : "";
      return `<div class="card card--accent card--tint">${icon ? `<div class="card__icon card__icon--plain">${icon}</div>` : ""}<div class="card__body">${heading}${c.body ?? ""}</div></div>`;
    });
    return `<div class="card-grid${v.columns ? ` card-grid--${v.columns}` : ""}">${cards.join("")}</div>`;
  },
  match: (el) => has(el, "card-grid") && !has(el, "card-grid--numbered") && kidsOf(el).length > 0 && kidsOf(el).every(isCard),
  parse: (el) => ({
    values: {
      columns: ["2", "3"].find((n) => has(el, `card-grid--${n}`)) ?? "",
      cards: kidsOf(el).map((card) => {
        const inside = kidsOf(card.querySelector(":scope > .card__body"));
        const heading = inside[0]?.tagName === "H3" ? inside.shift() : null;
        return { ...readIcon(card.querySelector(":scope > .card__icon")), heading: textOf(heading), body: innerOf(inside) };
      }),
    },
  }),
};
