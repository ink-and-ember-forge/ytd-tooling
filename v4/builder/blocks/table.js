import { esc } from "./util.js";
import { kidsOf, has, textOf } from "../core/dom.js";

// A table with one or two rows of headings. Cells hold formatted text. A cell that says only Yes or No is coloured; the word
// carries the meaning, so the colour is never the only difference. A wide table scrolls inside its own box, not the page.
const plain = (html) => String(html ?? "").replace(/<[^>]*>/g, "").replace(/&nbsp;/g, " ").trim();
const answer = (html) => (/^(yes|no)$/i.exec(plain(html))?.[1] ?? "").toLowerCase();
const row = (cells) => `<tr>${cells.join("")}</tr>`;
const columns = (v) => Math.max(1, v.head?.length ?? 0);
const fill = (cells, n) => Array.from({ length: n }, (_, i) => cells?.[i] ?? "");

export default {
  id: "table",
  label: "Table",
  description: "Rows and columns with headings, for comparing things. A wide table scrolls sideways on phones.",
  group: "Text",
  placement: "content",
  accepts: null,
  uses: ["table-scroll"],
  fields: [
    { type: "text", id: "caption", label: "Title above the table (optional)", help: "It helps people who use a screen reader know what the table is about." },
    { type: "checkbox", id: "twoRows", label: "Two rows of headings" },
    { type: "checkbox", id: "spanFirst", label: "First heading covers both rows", showIf: (v) => v.twoRows },
    { type: "checkbox", id: "rowHeadings", label: "First column holds headings for the rows" },
    { type: "checkbox", id: "striped", label: "Shade every other row" },
    { type: "table", id: "cells", label: "Cells" },
  ],
  defaults: () => ({ caption: "", twoRows: false, spanFirst: false, rowHeadings: false, striped: true, cells: { head: ["Heading", "Heading"], sub: ["", ""], body: [["", ""], ["", ""]] } }),
  generateHTML: (v) => {
    const n = columns(v.cells);
    const span = v.twoRows && v.spanFirst;
    const th = (html, extra) => `<th ${extra}>${html}</th>`;
    const head = [row(fill(v.cells.head, n).map((c, i) => th(c, `scope="col"${span && i === 0 ? ' rowspan="2"' : ""}`)))];
    if (v.twoRows) head.push(row(fill(v.cells.sub, n).slice(span ? 1 : 0).map((c) => th(c, 'scope="col"'))));
    const body = (v.cells.body ?? []).map((r) =>
      row(fill(r, n).map((c, i) => (v.rowHeadings && i === 0 ? th(c, 'scope="row"') : answer(c) ? `<td class="table-${answer(c)}">${c}</td>` : `<td>${c}</td>`))),
    );
    const caption = String(v.caption ?? "").trim();
    const label = String(v.label ?? "").trim() || caption || "Table";
    return `<div class="table-scroll" role="region" aria-label="${esc(label)}" tabindex="0"><table${v.striped ? ' class="table--striped"' : ""}>${caption ? `<caption>${esc(caption)}</caption>` : ""}<thead>${head.join("")}</thead><tbody>${body.join("")}</tbody></table></div>`;
  },
  match: (el) => has(el, "table-scroll") && kidsOf(el).length === 1 && kidsOf(el)[0].tagName === "TABLE" && !!el.querySelector(":scope > table > thead > tr"),
  parse: (el) => {
    const table = kidsOf(el)[0];
    const headRows = [...table.querySelectorAll(":scope > thead > tr")].map(kidsOf);
    const inner = (cell) => cell.innerHTML.trim();
    const head = headRows[0].map(inner);
    const spanFirst = headRows[0][0]?.getAttribute("rowspan") === "2";
    const sub = headRows[1] ? [...(spanFirst ? [""] : []), ...headRows[1].map(inner)] : head.map(() => "");
    const bodyRows = [...table.querySelectorAll(":scope > tbody > tr")].map(kidsOf);
    const caption = textOf(table.querySelector(":scope > caption"));
    const label = el.getAttribute("aria-label") ?? "";
    return {
      values: {
        caption,
        twoRows: headRows.length > 1,
        spanFirst,
        rowHeadings: bodyRows[0]?.[0]?.tagName === "TH",
        striped: has(table, "table--striped"),
        cells: { head, sub, body: bodyRows.map((r) => r.map(inner)) },
        ...(label && label !== (caption || "Table") ? { label } : {}),
      },
    };
  },
};
