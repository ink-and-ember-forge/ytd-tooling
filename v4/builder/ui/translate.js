// The Translate view: every sentence of the page beside a box for its Welsh. The Welsh is copied in from the Welsh translation team's
// document; nothing here translates anything. The page, with the Welsh swapped in, shows in the preview.
import { analyse, setWelsh, setWhole, fillFromLines, translationsOf } from "../translate/translate.js";
import { parseHtml } from "./html.js";

const STATE = { done: "Done", missing: "To do", problem: "Needs checking" };
function h(tag, props = {}, ...kids) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) (k in node ? (node[k] = v) : node.setAttribute(k, v));
  for (const k of kids) if (k != null) node.append(k);
  return node;
}

// The English with its numbered tags picked out, so they are easy to see and keep.
function englishWithTags(source) {
  const span = h("span", { className: "tr-english", lang: "en" });
  let last = 0;
  for (const m of source.matchAll(/<\/?\d+\/?>/g)) {
    if (m.index > last) span.append(source.slice(last, m.index));
    span.append(h("code", { className: "tr-tag", textContent: m[0] }));
    last = m.index + m[0].length;
  }
  if (last < source.length) span.append(source.slice(last));
  return span;
}

export function createTranslate(root, store, { onChange }) {
  let filter = "all";
  let analysis = null;
  const rowEls = new Map(); // English -> { li, area, badge, problem }

  const run = () => analyse(store.page, { parse: parseHtml });

  const summaryText = () => `${analysis.done} of ${analysis.total} done${analysis.problems ? `, ${analysis.problems} need${analysis.problems === 1 ? "s" : ""} checking` : ""}`;

  const paintRow = (r) => {
    const e = rowEls.get(r.source);
    if (!e) return;
    e.li.dataset.state = r.state;
    e.badge.textContent = r.standard && r.state === "done" ? "Standard wording" : STATE[r.state];
    e.problem.textContent = r.problem ?? "";
    e.problem.hidden = !r.problem;
    e.area.setAttribute("aria-invalid", r.state === "problem" ? "true" : "false");
  };
  const applyFilter = () => {
    for (const r of analysis.rows) {
      const e = rowEls.get(r.source);
      e.li.hidden = !(filter === "all" || (filter === "todo" && r.state === "missing") || (filter === "check" && r.state === "problem") || (filter === "done" && r.state === "done"));
    }
  };
  const paintSummary = () => {
    root.querySelector(".tr-summary").textContent = analysis.total ? summaryText() : "There is no text on this page yet.";
    const bar = root.querySelector(".tr-progress");
    bar.max = Math.max(analysis.total, 1);
    bar.value = analysis.done;
  };

  // Re-reads the page after a Welsh box changes, without redrawing the boxes (so the cursor stays where it is).
  const refresh = () => {
    analysis = run();
    analysis.rows.forEach(paintRow);
    paintSummary();
    applyFilter();
  };

  const draw = () => {
    analysis = run();
    rowEls.clear();
    root.replaceChildren();

    const filterSelect = h("select", { id: "tr-filter", onchange: (e) => { filter = e.target.value; applyFilter(); } },
      ...[["all", "All sentences"], ["todo", "Still to do"], ["check", "Needs checking"], ["done", "Done"]].map(([v, t]) => h("option", { value: v, textContent: t, selected: v === filter })));

    const pasteMessage = h("p", { className: "help", role: "status" });
    const pasteArea = h("textarea", { id: "tr-paste", rows: 6 });
    const paste = h("details", { className: "tr-paste" },
      h("summary", { textContent: "Paste a whole translation" }),
      h("p", { className: "help", textContent: "Copy the Welsh column from the translation document, with one sentence on each line, in the same order as the English below. The number of lines must match the number of sentences. If it doesn't, nothing is changed." }),
      h("label", { htmlFor: "tr-paste", textContent: "The Welsh, one sentence per line" }),
      pasteArea,
      h("button", { type: "button", className: "btn-secondary", textContent: "Fill in the boxes", onclick: () => {
        const result = fillFromLines(store.page, analysis.rows, pasteArea.value);
        pasteMessage.textContent = result.ok ? `Filled in ${analysis.rows.length} sentences.` : result.message;
        if (!result.ok) return;
        store.apply(() => result.page, { source: "translate-bulk" });
        pasteArea.value = "";
      } }),
      pasteMessage);

    const list = h("ol", { className: "tr-rows" });
    analysis.rows.forEach((r, i) => {
      const area = h("textarea", { id: `tr-${i}`, rows: Math.max(2, Math.min(8, Math.ceil(r.source.length / 48))), lang: "cy", value: r.welsh });
      area.addEventListener("input", () => {
        store.apply((p) => setWelsh(p, r.source, area.value), { key: `tr-${r.source}`, source: "translate" });
        refresh();
        onChange();
      });
      const badge = h("span", { className: "tr-badge" });
      const problem = h("p", { className: "tr-problem", role: "alert" });
      const meta = [r.kind, r.context !== r.kind ? r.context : null, r.count > 1 ? `appears ${r.count} times` : null].filter(Boolean).join(" · ");
      const piece = r.runParts > 1
        ? h("label", { className: "check tr-piece" }, h("input", { type: "checkbox", onchange: () => { store.apply((p) => setWhole(p, r.runSource, true), { source: "translate-split" }); } }), "Keep this whole paragraph as one piece")
        : r.whole
          ? h("label", { className: "check tr-piece" }, h("input", { type: "checkbox", checked: true, onchange: () => { store.apply((p) => setWhole(p, r.whole, false), { source: "translate-split" }); } }), "Keep this whole paragraph as one piece")
          : null;
      const li = h("li", { className: "tr-row" },
        h("div", { className: "tr-source" }, h("span", { className: "tr-meta", textContent: meta }), englishWithTags(r.source), piece),
        h("div", { className: "tr-target" },
          h("label", { htmlFor: `tr-${i}` }, h("span", { className: "visually-hidden", textContent: "Welsh for: " }), "Welsh ", badge),
          area, problem));
      rowEls.set(r.source, { li, area, badge, problem });
      list.append(li);
    });

    root.append(
      h("div", { className: "pane-head" },
        h("h2", { id: "tr-title", textContent: "Welsh translation", tabIndex: -1 }),
        h("p", { className: "help", textContent: "Copy each sentence's Welsh from the translation document into its box. Everything a reader or a screen reader meets is listed, in page order. A sentence with no Welsh yet stays in English on the Welsh page." }),
        h("p", { className: "tr-summary", role: "status" }),
        h("progress", { className: "tr-progress", "aria-label": "Sentences translated", max: 1, value: 0 }),
        h("div", { className: "tr-tools" }, h("label", { htmlFor: "tr-filter", textContent: "Show: " }), filterSelect)),
      h("div", { className: "tr-body" },
        h("p", { className: "help", textContent: "Numbered tags such as <1>…</1> mark a link, bold text or similar. Keep every tag in the Welsh, around the Welsh words that match. Put the Welsh date in the Date box." }),
        paste, list));
    analysis.rows.forEach(paintRow);
    paintSummary();
    applyFilter();
  };

  return { draw, refresh, hasTranslations: () => Object.keys(translationsOf(store.page).memory).length > 0 };
}
