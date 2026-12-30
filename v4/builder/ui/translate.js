// The Translate view: the sentences of the page beside a box for their Welsh, grouped by the part of the page they are in. The Welsh is
// copied in from the Welsh translation team's document; nothing here translates anything. The page, with the Welsh swapped in,
// shows in the preview.
import { analyse, bySection, confirmReview, dismissUnplaced, setLink, setWelsh, setWhole, translationsOf } from "../translate/translate.js";
import { translationDocument } from "../translate/document.js";
import { looksBroken } from "../translate/links.js";
import { baselineOf, checkWelsh, confirmWelsh, dismissRemoved, syncBaseline, wordDiff } from "../translate/diff.js";
import { parseHtml } from "./html.js";
import { toast } from "./toast.js";

const STATE = { done: "Done", missing: "To do", problem: "Needs checking", check: "Please check" };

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

export function createTranslate(root, store, { onChange, onImportWelsh = () => {}, onUpload = () => {} }) {
  let view = "check"; // "check": only what needs attention. "all": every sentence.
  let attention = new Set(); // the rows the check view shows; a row stays while it is being worked on
  let analysis = null;
  let groups = [];
  let reviewEl = null;
  const rowEls = new Map(); // lower-case English -> { li, area, badge, problem }
  const groupEls = []; // { group, el, count, list, toggle }
  // "All sentences" only: which sections are open (all start closed), and what is filtered out
  const openGroups = new Set();
  const hide = { standard: false, welsh: false };
  let filtered = new Set(); // worked out when a filter changes, so a row does not vanish while its Welsh is being typed

  const run = () => analyse(store.page, { parse: parseHtml });
  const keyOf = (r) => r.source.toLowerCase().replace(/\s+/g, " ");

  const toCheck = () => analysis.problems + analysis.rows.filter((r) => r.review).length;
  const summaryText = () => `${analysis.done} of ${analysis.total} done${toCheck() ? `, ${toCheck()} need${toCheck() === 1 ? "s" : ""} checking` : ""}`;
  const needsAttention = (r) => r.state !== "done" || !!r.review;
  const hasWelsh = () => Object.keys(translationsOf(store.page).memory).length > 0;
  const download = (everything) => {
    const made = translationDocument(store.page, { parse: parseHtml }, { everything });
    const a = h("a", { href: URL.createObjectURL(new Blob([made.bytes], { type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document" })), download: made.fileName });
    a.click();
    URL.revokeObjectURL(a.href);
    toast(made.count ? `Saved ${made.fileName}. It is in your downloads.` : "Nothing is missing, so the document holds only the web addresses.");
  };

  const paintRow = (r) => {
    const e = rowEls.get(keyOf(r));
    if (!e) return;
    e.li.dataset.state = r.review ? "check" : r.state;
    e.badge.textContent = r.review ? STATE.check : r.standard && r.state === "done" ? "Standard wording" : STATE[r.state];
    e.problem.textContent = r.problem ?? r.review ?? "";
    e.problem.hidden = !r.problem && !r.review;
    e.confirm.hidden = !r.review;
    e.area.setAttribute("aria-invalid", r.state === "problem" ? "true" : "false");
  };
  const shows = (r) => (view === "all" ? !filtered.has(keyOf(r)) : hasWelsh() && attention.has(keyOf(r)));
  const refilter = () => { filtered = new Set(analysis.rows.filter((r) => (hide.standard && r.standard) || (hide.welsh && r.welsh.trim())).map(keyOf)); };
  const applyFilter = () => {
    if (hasWelsh()) for (const r of analysis.rows) if (needsAttention(r)) attention.add(keyOf(r));
    for (const r of analysis.rows) rowEls.get(keyOf(r)).li.hidden = !shows(r);
    for (const g of groupEls) {
      const mine = analysis.rows.filter((r) => g.group.rows.some((x) => keyOf(x) === keyOf(r)));
      g.el.hidden = !mine.some(shows);
      const open = view === "check" || openGroups.has(g.group.id);
      g.list.hidden = !open;
      g.toggle.setAttribute("aria-expanded", String(open));
      g.toggle.disabled = view === "check";
      g.count.textContent = `${mine.filter((r) => r.state === "done").length} of ${mine.length} done`;
    }
    root.querySelector(".tr-body").hidden = view === "check" && !analysis.rows.some(shows);
    root.querySelector(".tr-filters").hidden = view !== "all";
    root.querySelector(".tr-allfiltered").hidden = view !== "all" || !analysis.total || analysis.rows.some(shows);
    const note = root.querySelector(".tr-empty");
    const nothingWaiting = !analysis.rows.some(needsAttention) && reviewEl.hidden;
    note.hidden = view === "all" || !analysis.total || (hasWelsh() && !nothingWaiting);
    note.textContent = hasWelsh()
      ? "Nothing needs attention. Every sentence has its Welsh. Get the Welsh code when you are ready."
      : "No Welsh yet. Download the page for translation, then bring the Welsh back when it is returned. To type it here instead, choose All sentences.";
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

  // One closed control for all the links of a sentence: each English address, with room for a Welsh one. Blank means the English is used.
  const linkControl = (links, i) => {
    const saved = () => translationsOf(store.page).links ?? {};
    const summary = h("summary", {});
    const title = () => {
      const n = links.filter((l) => saved()[l.english]).length;
      summary.textContent = n ? (links.length > 1 ? `Welsh link set (${n} of ${links.length})` : "Welsh link set") : links.length > 1 ? `Links (${links.length})` : "Link";
    };
    title();
    return h("details", { className: "tr-link" }, summary, ...links.map((l, k) => {
      const note = h("p", { className: "tr-problem", role: "alert" });
      const warn = (v) => { note.textContent = v && looksBroken(v) ? "This address has a space or quote mark in it. Check it opens." : ""; note.hidden = !note.textContent; };
      const input = h("input", { type: "url", id: `tr-link-${i}-${k}`, value: saved()[l.english] ?? "" });
      input.addEventListener("input", () => {
        store.apply((p) => setLink(p, l.english, input.value), { key: `tr-link-${l.english}`, source: "translate" });
        title();
        warn(input.value.trim());
        onChange();
      });
      warn(input.value);
      return h("div", { className: "tr-linkrow" },
        h("p", { className: "tr-meta" }, `${l.text}: `, h("a", { href: l.english, target: "_blank", rel: "noopener", textContent: l.english })),
        h("label", { htmlFor: input.id, textContent: "Welsh address (optional)" }), input, note);
    }));
  };

  const draw = () => {
    analysis = run();
    groups = bySection(analysis.rows);
    rowEls.clear();
    groupEls.length = 0;
    root.replaceChildren();
    attention = new Set();

    let n = 0;
    const body = h("div", { className: "tr-body" },
      h("p", { className: "help", textContent: "Numbered tags such as <1>…</1> mark a link, bold text or similar. Keep every tag in the Welsh, around the Welsh words that match. Put the Welsh date in the Date box. Each phrase is listed once, in the first part of the page it appears in (capitals don't matter), and its Welsh is used everywhere else." }));

    for (const group of groups) {
      const list = h("ol", { className: "tr-rows" });
      const count = h("span", { className: "tr-groupcount" });
      const headingId = `tr-group-${group.id}`;
      const toggle = h("button", { type: "button", className: "tr-grouptoggle", textContent: group.label });
      toggle.onclick = () => { openGroups.has(group.id) ? openGroups.delete(group.id) : openGroups.add(group.id); applyFilter(); };
      const el = h("section", { className: "tr-group", "aria-labelledby": headingId },
        h("h3", { id: headingId, className: "tr-grouphead" }, toggle, count), list);
      groupEls.push({ group, el, count, list, toggle });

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
        const confirm = h("button", { type: "button", className: "mini", textContent: "This Welsh is right", hidden: true, onclick: () => store.apply((p) => confirmReview(p, r.source), { source: "translate-split" }) });
        const li = h("li", { className: "tr-row" },
          h("div", { className: "tr-source" }, h("span", { className: "tr-meta", textContent: meta }), englishWithTags(r.source), variants, piece),
          h("div", { className: "tr-target" },
            h("label", { htmlFor: `tr-${i}` }, h("span", { className: "visually-hidden", textContent: "Welsh for: " }), "Welsh ", badge),
            area, problem, confirm, r.links.length ? linkControl(r.links, i) : null));
        rowEls.set(keyOf(r), { li, area, badge, problem, confirm });
        list.append(li);
      }
      body.append(el);
    }

    const tab = (name, id) => h("button", { type: "button", id, textContent: name, "aria-pressed": "false" });
    const checkTab = tab("To check", "tr-view-check");
    const allTab = tab("All sentences", "tr-view-all");
    const show = (next) => {
      view = next;
      attention = new Set();
      checkTab.setAttribute("aria-pressed", String(view === "check"));
      allTab.setAttribute("aria-pressed", String(view === "all"));
      applyFilter();
    };
    checkTab.onclick = () => show("check");
    allTab.onclick = () => show("all");
    const menu = (label, id, ...items) => h("details", { className: "menu", id }, h("summary", { textContent: label }), h("div", { className: "menu-panel" }, ...items));
    const item = (textContent, onclick, extra = {}) => h("button", { type: "button", className: "menu-item", textContent, onclick: (e) => { e.target.closest("details").open = false; onclick(); }, ...extra });
    const unplaced = translationsOf(store.page).unplaced ?? [];
    const filter = (id, key, text) => h("label", { className: "check" }, h("input", { type: "checkbox", id, checked: hide[key], onchange: (e) => { hide[key] = e.target.checked; refilter(); applyFilter(); } }), text);
    const every = (textContent, open) => h("button", { type: "button", className: "mini", textContent, onclick: () => { for (const g of groups) open ? openGroups.add(g.id) : openGroups.delete(g.id); applyFilter(); } });
    const filters = h("div", { className: "tr-filters", role: "group", "aria-label": "Filter the sentences" },
      filter("tr-hide-standard", "standard", "Hide standard wording"),
      filter("tr-hide-welsh", "welsh", "Hide sentences that have Welsh"),
      every("Open all sections", true), every("Close all sections", false));

    root.append(...[
      h("div", { className: "pane-head" },
        h("h2", { id: "tr-title", textContent: "Welsh translation", tabIndex: -1 }),
        h("p", { className: "tr-summary", role: "status" }),
        h("progress", { className: "tr-progress", "aria-label": "Sentences translated", max: 1, value: 0 }),
        h("div", { className: "tr-tools" },
          menu("Download for translation", "tr-download",
            item("Only what is missing or changed", () => download(false), { id: "tr-download-missing" }),
            item("The whole page, with the Welsh so far", () => download(true), { id: "tr-download-all" })),
          menu("Bring back the Welsh", "tr-bring",
            item("Upload the returned Word document…", onUpload, { id: "tr-upload" }),
            item("Import the Welsh page…", onImportWelsh, { id: "tr-import" })),
          menu("More", "tr-more",
            item("Mark all Welsh as up to date", () => store.apply((p) => syncBaseline(p, { parse: parseHtml }, { all: true }), { source: "translate-split" }), { id: "tr-uptodate", title: "Take the Welsh as it is to be right for the English as it is. Nothing is pointed out until the English is edited again." }))),
        h("div", { className: "tr-views mode-switch", role: "group", "aria-label": "Which sentences to show" }, checkTab, allTab),
        filters,
        Object.keys(baselineOf(store.page)).length ? null : h("p", { className: "help tr-nowelsh", textContent: "No Welsh has been imported for this page. If you have its Welsh version, use Bring back the Welsh: the builder can then point out Welsh that needs checking when you edit the English." })),
      (reviewEl = h("section", { className: "tr-review", "aria-labelledby": "tr-review-title", hidden: true })),
      unplaced.length
        ? h("details", { className: "tr-unplaced" }, h("summary", { textContent: `Welsh that could not be placed (${unplaced.length})` }),
            h("p", { className: "help", textContent: "This Welsh came back with no matching English. Copy what you need into the right box, then take it off the list." }),
            ...unplaced.map((w) => h("div", { className: "tr-change" }, h("p", { className: "tr-line", lang: "cy", textContent: w }), h("button", { type: "button", className: "mini", textContent: "Take off the list", onclick: () => store.apply((p) => dismissUnplaced(p, w), { source: "translate-split" }) }))))
        : null,
      h("p", { className: "tr-empty", role: "status", hidden: true }),
      h("p", { className: "tr-allfiltered", role: "status", hidden: true, textContent: "Every sentence is filtered out. Untick a filter to see them." }),
      body].filter(Boolean));
    checkTab.setAttribute("aria-pressed", String(view === "check"));
    allTab.setAttribute("aria-pressed", String(view === "all"));
    paintReview();
    analysis.rows.forEach(paintRow);
    paintSummary();
    refilter();
    applyFilter();
  };

  return { draw, refresh, hasTranslations: () => Object.keys(translationsOf(store.page).memory).length > 0 };
}
