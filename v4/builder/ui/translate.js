// The Translate view: the sentences of the page beside a box for their Welsh, grouped by the part of the page they are in. The Welsh is
// copied in from the Welsh translation team's document; nothing here translates anything. The page, with the Welsh swapped in,
// shows in the preview.
import { analyse, bySection, setWelsh, setWhole, translationsOf } from "../translate/translate.js";
import { baselineOf, checkWelsh, confirmWelsh, dismissRemoved, syncBaseline, wordDiff } from "../translate/diff.js";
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

export function createTranslate(root, store, { onChange, onImportWelsh = () => {} }) {
  let filter = "all";
  let analysis = null;
  let groups = [];
  let reviewEl = null;
  const rowEls = new Map(); // lower-case English -> { li, area, badge, problem }
  const groupEls = []; // { group, el, count }

  const run = () => analyse(store.page, { parse: parseHtml });
  const keyOf = (r) => r.source.toLowerCase().replace(/\s+/g, " ");

  const summaryText = () => `${analysis.done} of ${analysis.total} done${analysis.problems ? `, ${analysis.problems} need${analysis.problems === 1 ? "s" : ""} checking` : ""}`;

  const paintRow = (r) => {
    const e = rowEls.get(keyOf(r));
    if (!e) return;
    e.li.dataset.state = r.state;
    e.badge.textContent = r.standard && r.state === "done" ? "Standard wording" : STATE[r.state];
    e.problem.textContent = r.problem ?? "";
    e.problem.hidden = !r.problem;
    e.area.setAttribute("aria-invalid", r.state === "problem" ? "true" : "false");
  };
  const shows = (r) => filter === "all" || (filter === "todo" && r.state === "missing") || (filter === "check" && r.state === "problem") || (filter === "done" && r.state === "done");
  const applyFilter = () => {
    for (const r of analysis.rows) rowEls.get(keyOf(r)).li.hidden = !shows(r);
    for (const g of groupEls) {
      const mine = analysis.rows.filter((r) => g.group.rows.some((x) => keyOf(x) === keyOf(r)));
      g.el.hidden = !mine.some(shows);
      g.count.textContent = `${mine.filter((r) => r.state === "done").length} of ${mine.length} done`;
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
    paintReview();
  };

  // Welsh to check: sentences whose English was edited after their Welsh was written, with the old English, the new English and the Welsh.
  const marked = (words, kind) => {
    const span = h("span", { className: "tr-english", lang: "en" });
    words.forEach((w, i) => {
      if (i) span.append(" ");
      span.append(w.kind === "same" ? w.t : h(kind === "was" ? "del" : "ins", { textContent: w.t }));
    });
    return span;
  };
  const paintReview = () => {
    if (!reviewEl) return;
    const { changed, removed } = checkWelsh(store.page, { parse: parseHtml });
    reviewEl.replaceChildren();
    reviewEl.hidden = !changed.length && !removed.length;
    if (reviewEl.hidden) return;
    if (changed.length) {
      reviewEl.append(
        h("h3", { id: "tr-review-title", textContent: `Welsh to check (${changed.length})` }),
        h("p", { className: "help", textContent: "The English of these sentences was edited after their Welsh was written. Check each one: if the Welsh is still right, say so; if not, change it first. Edited words are marked." }),
      );
      for (const item of changed) {
        const diff = wordDiff(item.was, item.now);
        const area = h("textarea", { rows: Math.max(2, Math.min(6, Math.ceil(item.welsh.length / 48))), lang: "cy", value: item.welsh, "aria-label": "Welsh for the new English" });
        const note = h("p", { className: "tr-problem", role: "alert", hidden: true });
        const done = h("button", { type: "button", className: "btn-primary", textContent: "The Welsh is right for the new English" });
        done.addEventListener("click", () => {
          if (!area.value.trim()) { note.textContent = "Write the Welsh first."; note.hidden = false; return; }
          store.apply((p) => confirmWelsh(p, item, area.value, { parse: parseHtml }), { source: "translate-split" });
        });
        const where = [item.section?.label, item.count > 1 ? `appears ${item.count} times` : null].filter(Boolean).join(" · ");
        reviewEl.append(h("div", { className: "tr-change" },
          h("span", { className: "tr-meta", textContent: where }),
          h("p", { className: "tr-line" }, h("strong", { textContent: "Was: " }), marked(diff.was, "was")),
          h("p", { className: "tr-line" }, h("strong", { textContent: "Now: " }), marked(diff.now, "now")),
          h("label", {}, h("span", { className: "tr-meta", textContent: "Welsh written for the old English" }), area),
          note, done));
      }
    }
    if (removed.length) {
      const details = h("details", { className: "tr-removed" }, h("summary", { textContent: `English that has gone (${removed.length})` }),
        h("p", { className: "help", textContent: "The Welsh was written for this English, but it is no longer on the page. Nothing is lost: it stays here until you take it off the list." }));
      for (const item of removed) {
        const gone = h("button", { type: "button", className: "mini", textContent: "Take off the list" });
        gone.addEventListener("click", () => store.apply((p) => dismissRemoved(p, item), { source: "translate-split" }));
        details.append(h("div", { className: "tr-change" }, h("p", { className: "tr-line", lang: "en", textContent: item.was }), h("p", { className: "tr-line", lang: "cy", textContent: item.welsh }), gone));
      }
      reviewEl.append(details);
    }
  };

  const draw = () => {
    analysis = run();
    groups = bySection(analysis.rows);
    rowEls.clear();
    groupEls.length = 0;
    root.replaceChildren();

    const filterSelect = h("select", { id: "tr-filter", onchange: (e) => { filter = e.target.value; applyFilter(); } },
      ...[["all", "All sentences"], ["todo", "Still to do"], ["check", "Needs checking"], ["done", "Done"]].map(([v, t]) => h("option", { value: v, textContent: t, selected: v === filter })));

    let n = 0;
    const body = h("div", { className: "tr-body" },
      h("p", { className: "help", textContent: "Numbered tags such as <1>…</1> mark a link, bold text or similar. Keep every tag in the Welsh, around the Welsh words that match. Put the Welsh date in the Date box. Each phrase is listed once, in the first part of the page it appears in (capitals don't matter), and its Welsh is used everywhere else." }));

    for (const group of groups) {
      const list = h("ol", { className: "tr-rows" });
      const count = h("span", { className: "tr-groupcount" });
      const headingId = `tr-group-${group.id}`;
      const el = h("section", { className: "tr-group", "aria-labelledby": headingId },
        h("h3", { id: headingId, className: "tr-grouphead" }, group.label, count), list);
      groupEls.push({ group, el, count });

      for (const r of group.rows) {
        const i = n++;
        const area = h("textarea", { id: `tr-${i}`, rows: Math.max(2, Math.min(8, Math.ceil(r.source.length / 48))), lang: "cy", value: r.welsh });
        area.addEventListener("input", () => {
          store.apply((p) => syncBaseline(setWelsh(p, r.source, area.value), { parse: parseHtml }), { key: `tr-${r.source.toLowerCase()}`, source: "translate" });
          refresh();
          onChange();
        });
        const badge = h("span", { className: "tr-badge" });
        const problem = h("p", { className: "tr-problem", role: "alert" });
        const where = r.alsoIn.length ? `also in: ${r.alsoIn.map((s) => s.label).join(", ")}` : null;
        const meta = [r.kind, r.context !== r.kind ? r.context : null, r.count > 1 ? `appears ${r.count} times` : null, where].filter(Boolean).join(" · ");
        const piece = r.runParts > 1
          ? h("label", { className: "check tr-piece" }, h("input", { type: "checkbox", onchange: () => { store.apply((p) => setWhole(p, r.runSource, true), { source: "translate-split" }); } }), "Keep this whole paragraph as one piece")
          : r.whole
            ? h("label", { className: "check tr-piece" }, h("input", { type: "checkbox", checked: true, onchange: () => { store.apply((p) => setWhole(p, r.whole, false), { source: "translate-split" }); } }), "Keep this whole paragraph as one piece")
            : null;
        const variants = r.variants.length ? h("span", { className: "tr-meta", textContent: `Also written: ${r.variants.join(" · ")}` }) : null;
        const li = h("li", { className: "tr-row" },
          h("div", { className: "tr-source" }, h("span", { className: "tr-meta", textContent: meta }), englishWithTags(r.source), variants, piece),
          h("div", { className: "tr-target" },
            h("label", { htmlFor: `tr-${i}` }, h("span", { className: "visually-hidden", textContent: "Welsh for: " }), "Welsh ", badge),
            area, problem));
        rowEls.set(keyOf(r), { li, area, badge, problem });
        list.append(li);
      }
      body.append(el);
    }

    root.append(
      h("div", { className: "pane-head" },
        h("h2", { id: "tr-title", textContent: "Welsh translation", tabIndex: -1 }),
        h("p", { className: "help", textContent: "Copy each sentence's Welsh from the translation document into its box. Everything a reader or a screen reader meets is listed, grouped by the part of the page it is in. A sentence with no Welsh yet stays in English on the Welsh page." }),
        h("p", { className: "tr-summary", role: "status" }),
        Object.keys(baselineOf(store.page)).length ? null : h("p", { className: "help tr-nowelsh", textContent: "No Welsh has been imported for this page. If you have its Welsh version, use Import the Welsh page below: the builder can then point out Welsh that needs checking when you edit the English." }),
        h("progress", { className: "tr-progress", "aria-label": "Sentences translated", max: 1, value: 0 }),
        h("div", { className: "tr-tools" }, h("label", { htmlFor: "tr-filter", textContent: "Show: " }), filterSelect,
          h("button", { type: "button", className: "mini", id: "tr-import", textContent: "Import the Welsh page…", onclick: onImportWelsh }),
          h("button", { type: "button", className: "mini", id: "tr-uptodate", title: "Take the Welsh as it is to be right for the English as it is. Nothing is pointed out until the English is edited again.", textContent: "Mark all Welsh as up to date", onclick: () => store.apply((p) => syncBaseline(p, { parse: parseHtml }, { all: true }), { source: "translate-split" }) }))),
      (reviewEl = h("section", { className: "tr-review", "aria-labelledby": "tr-review-title", hidden: true })),
      body);
    paintReview();
    analysis.rows.forEach(paintRow);
    paintSummary();
    applyFilter();
  };

  return { draw, refresh, hasTranslations: () => Object.keys(translationsOf(store.page).memory).length > 0 };
}
