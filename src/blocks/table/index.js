import { loadBlockAsset } from "../../lib/assets.js";
import { escapeHTML } from "../../lib/html.js";

export default {
  id: "table",
  label: "Table",
  group: "Content",
  tabLabel: "Table",
  // How the upgrade tool recognises this block on a page (class names / ids in its HTML).
  detect: { classes: ["table-scroll"] },
  explain: JSON.parse(await loadBlockAsset(import.meta.url, "explain.json")),
  description: "A table with rows and columns, styled to match the rest of your page. Choose thin lines between rows, or striped rows. On a phone, a wide table scrolls sideways so it never breaks the page. The boxes hold plain text only.",
  fields: [
    { type: "text", id: "caption", label: "Caption", placeholder: "e.g. Preceptorship support by band", help: "A short title that goes above the table. It also helps people who use a screen reader." },
    { type: "select", id: "style", label: "Row style", default: "light",
      options: [
        { value: "light", label: "Plain: thin lines between rows (default)" },
        { value: "striped", label: "Striped: every other row has a light colour" }
      ] },
    { type: "checkbox", id: "headerRow", label: "The first row is a heading row", help: "It holds the column titles.", default: true },
    { type: "checkbox", id: "headerCol", label: "The first column is a heading column", help: "Tick this if each row starts with a label, like a name or a year.", default: false },
    { type: "table-grid", id: "cells", label: "Your table", help: "Type into the boxes. Use “+ Add row” and “+ Add column” if you need more. Empty rows at the bottom and empty columns on the right are left out.", defaultRows: 3, defaultCols: 3 },
  ],
  warnings: (values) => {
    const w = [];
    if (!rowsOf(values).length) w.push("Nothing to generate yet. Type something into the table.");
    else if (!(values.caption || "").trim()) w.push("Add a caption. It tells every reader what the table is, and screen readers read it out.");
    return w;
  },
  generateHTML: (values) => {
    const rows = rowsOf(values);
    if (!rows.length) return "";
    const caption = (values.caption || "").trim();
    const headerRow = values.headerRow !== false && rows.length > 1; // a header needs at least one row under it
    const headerCol = values.headerCol === true;
    const cell = (text, c, inHeader) => {
      const t = escapeHTML(text.trim());
      if (inHeader) return `<th scope="col">${t}</th>`;
      return headerCol && c === 0 ? `<th scope="row">${t}</th>` : `<td>${t}</td>`;
    };
    const tr = (cells, inHeader) => `      <tr>${cells.map((t, c) => cell(t, c, inHeader)).join("")}</tr>`;
    const head = headerRow ? `    <thead>\n${tr(rows[0], true)}\n    </thead>\n` : "";
    const bodyRows = headerRow ? rows.slice(1) : rows;
    const cls = values.style === "striped" ? ` class="table--striped"` : "";
    return `<div class="table-scroll" role="region" aria-label="${escapeHTML(caption || "Table")}" tabindex="0">
  <table${cls}>${caption ? `\n    <caption>${escapeHTML(caption)}</caption>` : ""}
${head}    <tbody>
${bodyRows.map((r) => tr(r, false)).join("\n")}
    </tbody>
  </table>
</div>`;
  },
  css: await loadBlockAsset(import.meta.url, "block.css"),
  guide: await loadBlockAsset(import.meta.url, "how-it-works.html"),
};

// The grid as rows of cell text: trailing empty rows and columns are dropped, and every row is padded to the same width.
function rowsOf(values) {
  let rows = (values.cells || []).map((r) => r.map((c) => (c || "").trim()));
  while (rows.length && rows[rows.length - 1].every((c) => !c)) rows.pop();
  if (!rows.length) return [];
  const width = Math.max(...rows.map((r) => { let n = r.length; while (n > 0 && !r[n - 1]) n--; return n; }));
  if (!width) return [];
  return rows.map((r) => Array.from({ length: width }, (_, i) => r[i] || ""));
}
