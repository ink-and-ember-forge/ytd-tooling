import { esc } from "./util.js";
import { kidsOf, has, innerOf, textOf } from "../core/dom.js";

// The behaviour compass: four fixed cards with a picture behind them, two by two. The order is the reading order, row by row.
const CARDS = [["attending", "Attending"], ["understanding", "Understanding"], ["empathising", "Empathising"], ["helping", "Helping"]];
const text = "<p>[Say what this means.]</p>";

export default {
  id: "compass",
  label: "Behaviour compass",
  description: "Four coloured cards (attending, understanding, empathising and helping) with a compass picture behind them.",
  group: "Text",
  placement: "content",
  accepts: null,
  uses: ["compass"],
  fields: [
    { type: "text", id: "icon", label: "Compass icon web address", help: "The web address of the compass picture." },
    ...CARDS.flatMap(([id, name]) => [
      { type: "text", id: `${id}Title`, label: `${name} card: title` },
      { type: "rich-text", id: `${id}Text`, label: `${name} card: text` },
    ]),
  ],
  defaults: () => ({ icon: "", ...Object.fromEntries(CARDS.flatMap(([id, name]) => [[`${id}Title`, name], [`${id}Text`, text]])) }),
  generateHTML: (v) => {
    const cards = CARDS.map(([id]) => `<div class="compass__card compass__card--${id}"><h3>${esc(v[`${id}Title`])}</h3>${v[`${id}Text`]}</div>`).join("");
    return `<div class="compass"><div class="compass__icon"><img src="${esc(v.icon)}" alt="" /></div><div class="compass__cards">${cards}</div></div>`;
  },
  match: (el) => {
    const cards = el.querySelector(":scope > .compass__cards");
    return has(el, "compass") && !!cards && kidsOf(cards).length === CARDS.length && kidsOf(cards).every((c, i) => has(c, `compass__card--${CARDS[i][0]}`));
  },
  parse: (el) => {
    const values = { icon: el.querySelector(":scope > .compass__icon > img")?.getAttribute("src") ?? "" };
    kidsOf(el.querySelector(":scope > .compass__cards")).forEach((card, i) => {
      const [heading, ...rest] = kidsOf(card);
      values[`${CARDS[i][0]}Title`] = textOf(heading);
      values[`${CARDS[i][0]}Text`] = innerOf(rest);
    });
    return { values };
  },
};
