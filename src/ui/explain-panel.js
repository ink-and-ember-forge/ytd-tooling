// The Explain tab: the block's own generated code, annotated.
//
// CLICK a part (in the code, on a numbered chip in the preview, or in the list of parts) to select it:
// the card then explains it, and it stays selected until you click another part, click it again, or
// use "See all parts". HOVER only previews what a click would pick: a light dashed outline in the code and
// in the preview, and a hint. It never changes the explanation, so you can move to the card, scroll
// it and open its folds. Clicking an attribute explains it and lights up every identical value (so
// "these two names must match" is something you SEE).
//
// The explainer lives in a lightbox (code on the left, explanation on the right, each scrolling on its
// own), never in the side pane: openLarge() shows it. The Explain tab opens it, and so does a click on a
// numbered chip in the preview.
//
// Works from three things: the generated HTML, the block's explain.json, and code-map.js.
import { analyse, attributeNote } from "../explain/engine.js";
import { sameValue } from "../lib/code-map.js";
import { getPref, setPref } from "./storage.js";

const norm = (v) => v.replace(/^#/, "");
const unquote = (v) => v.replace(/^(["'])(.*)\1$/s, "$2");

// Text with `code` spans -> DOM (no innerHTML, so nothing in a note can inject markup).
function richText(text) {
  const frag = document.createDocumentFragment();
  text.split("`").forEach((chunk, i) => {
    if (i % 2) { const c = document.createElement("code"); c.textContent = chunk; frag.appendChild(c); }
    else frag.appendChild(document.createTextNode(chunk));
  });
  return frag;
}

const DEFAULT_INTRO = "This is the code for your block, exactly as you will paste it. Click any part to read what it does. Hovering over a part shows what a click would pick.";
const DEFAULT_HINT = "Click a part of the code to read about it.";

export function createExplainPanel(block, { onHighlight } = {}) {
  const explain = block.explain;
  const el = document.createElement("div");
  el.className = "explain-panel";
  el.innerHTML = `
    <div class="explain-bar">
      <p class="explain-hint"></p>
    </div>
    <div class="explain-code" tabindex="0" role="group" aria-label="Your block's code, explained. Click a part to read about it. To choose with the keyboard, use the list of parts under the code."></div>
    <div class="explain-card" aria-live="polite"></div>`;
  const codeEl = el.querySelector(".explain-code");
  const cardEl = el.querySelector(".explain-card");
  const hintEl = el.querySelector(".explain-hint");

  let analysis = null;
  let spans = [];          // token index -> list of spans
  let selected = -1;       // element index the user clicked: the one the card explains
  let selectedAttr = null; // { name, value, count } when the click was on an attribute
  let hovered = -1;        // element index under the pointer: a preview only
  let hoveredAttr = null;  // the attribute under the pointer, if any

  // ---- code view -----------------------------------------------------------
  function buildCode() {
    codeEl.replaceChildren();
    spans = [];
    if (!analysis) {
      codeEl.textContent = "The explanation is paused while you are still typing. Finish the box you are in and it will come back.";
      return;
    }
    const { map, partOf } = analysis;
    const frag = document.createDocumentFragment();
    const stack = [];
    map.tokens.forEach((t, ti) => {
      const owner = t.type === "open" ? t.el : t.type === "close" ? t.el : stack[stack.length - 1];
      const add = (cls, text, extra = {}) => {
        const s = document.createElement("span");
        s.className = cls;
        s.textContent = text;
        if (owner !== undefined && owner >= 0) s.dataset.el = owner;
        Object.entries(extra).forEach(([k, v]) => { s.dataset[k] = v; });
        (spans[ti] ||= []).push(s);
        frag.appendChild(s);
        return s;
      };
      if (t.type === "open") {
        const part = partOf[t.el];
        if (part >= 0) {
          const b = document.createElement("span");
          b.className = "tk-badge";
          b.setAttribute("aria-hidden", "true");
          b.textContent = String(part + 1);
          b.dataset.el = t.el;
          frag.appendChild(b);
        }
        t.pieces.forEach((p) => {
          if (p.kind === "attr") add("tk-attr", p.text, { attr: p.name });
          else if (p.kind === "val") add("tk-val", p.text, { attr: p.name, val: norm(unquote(p.text)) });
          else add("tk-" + p.kind, p.text);
        });
        if (!/\/>$/.test(t.text) && map.elements[t.el].close !== null) stack.push(t.el);
      } else if (t.type === "close") {
        add("tk-punct tk-tag", t.text);
        if (stack[stack.length - 1] === t.el) stack.pop();
      } else if (t.type === "comment") add("tk-comment", t.text);
      else add("tk-text", t.text);
    });
    codeEl.appendChild(frag);
  }

  // ---- the explanation card ------------------------------------------------
  const open = { how: getPref("explainHow", true), deep: getPref("explainDeep", false) };

  function detail(key, title, text) {
    const d = document.createElement("details");
    d.className = "explain-more";
    d.open = open[key];
    const s = document.createElement("summary");
    s.textContent = title;
    d.appendChild(s);
    const p = document.createElement("p");
    p.appendChild(richText(text));
    d.appendChild(p);
    d.addEventListener("toggle", () => { open[key] = d.open; setPref(key === "how" ? "explainHow" : "explainDeep", d.open); });
    return d;
  }

  function renderCard() {
    cardEl.replaceChildren();
    if (!analysis) return;
    const { map, partOf } = analysis;
    if (selected < 0) {
      const p = document.createElement("p");
      p.className = "explain-intro";
      p.appendChild(richText(explain.intro || DEFAULT_INTRO));
      cardEl.appendChild(p);
      // legend: every part, in order, as numbered buttons
      const used = [...new Set(partOf.filter((x) => x >= 0))].sort((a, b) => a - b);
      const legend = document.createElement("div");
      legend.className = "explain-legend";
      used.forEach((pi) => {
        const b = document.createElement("button");
        b.type = "button";
        b.className = "legend-item";
        b.innerHTML = `<span class="tk-badge" aria-hidden="true"></span><span class="legend-label"></span>`;
        b.querySelector(".tk-badge").textContent = String(pi + 1);
        b.querySelector(".legend-label").textContent = explain.parts[pi].label;
        b.addEventListener("click", () => select(partOf.indexOf(pi)));
        b.addEventListener("mouseenter", () => hover(partOf.indexOf(pi)));
        b.addEventListener("mouseleave", () => hover(-1));
        legend.appendChild(b);
      });
      cardEl.appendChild(legend);
      return;
    }
    const pi = partOf[selected];
    const part = explain.parts[pi];
    const e = map.elements[selected];
    const head = document.createElement("div");
    head.className = "explain-head";
    head.innerHTML = `<span class="tk-badge is-selected" aria-hidden="true"></span><strong class="explain-label"></strong><span class="explain-state">Selected</span><code class="explain-tag"></code>`;
    head.querySelector(".tk-badge").textContent = String(pi + 1);
    head.querySelector(".explain-label").textContent = part.label;
    head.querySelector(".explain-tag").textContent = `<${e.tag}${e.attrs.class ? ` class="${e.attrs.class.split(" ")[0]}…"` : ""}>`;
    cardEl.appendChild(head);
    const what = document.createElement("p");
    what.className = "explain-what";
    what.appendChild(richText(part.what));
    cardEl.appendChild(what);
    if (selectedAttr) {
      const note = attributeNote(selectedAttr.name, explain);
      const box = document.createElement("div");
      box.className = "explain-attr";
      const title = document.createElement("strong");
      title.textContent = selectedAttr.name;
      box.appendChild(title);
      if (note) { box.appendChild(document.createTextNode(": ")); box.appendChild(richText(note)); }
      if (selectedAttr.count > 1) {
        const same = document.createElement("div");
        same.className = "explain-same";
        same.textContent = `↔ This appears ${selectedAttr.count} times, and they are all lit up. Each one must be exactly the same.`;
        box.appendChild(same);
      }
      cardEl.appendChild(box);
    }
    if (part.how) cardEl.appendChild(detail("how", "How it's built", part.how));
    if (part.deep) cardEl.appendChild(detail("deep", "Extra detail for developers", part.deep));
    const back = document.createElement("button");
    back.type = "button";
    back.className = "explain-unpin";
    back.textContent = "See all parts";
    back.addEventListener("click", clearSelection);
    cardEl.appendChild(back);
  }

  // ---- selection (click) and hover (preview) ---------------------------------------
  // Two different things, drawn differently:
  //  - SELECTED is what you clicked: a strong highlight in the code and the preview, and the card explains it.
  //  - HOVERED is a preview of what a click would pick: a light dashed outline, and a hint. The card does not change.
  const CLASSES = ["is-range", "is-tag", "is-same", "is-attr", "is-selected", "is-over-range", "is-over-tag", "is-over-same"];

  function clearClasses() {
    codeEl.querySelectorAll("." + CLASSES.join(", .")).forEach((s) => s.classList.remove(...CLASSES));
  }

  function paintElement(index, rangeClass, tagClass) {
    const e = analysis.map.elements[index];
    const from = e.open, to = e.close ?? e.open;
    for (let ti = from; ti <= to; ti++) (spans[ti] || []).forEach((s) => s.classList.add(rangeClass));
    [from, to].forEach((ti) => (spans[ti] || []).forEach((s) => s.classList.add(tagClass)));
  }

  // Every copy of an attribute's value (names that must match) gets the class.
  function paintSame(attr, cls) {
    sameValue(analysis.map, attr.value).forEach((h) => {
      (spans[h.token] || []).forEach((s) => { if (s.classList.contains("tk-val") && norm(unquote(s.textContent)) === norm(attr.value)) s.classList.add(cls); });
    });
  }

  function paint() {
    clearClasses();
    if (!analysis) return;
    if (hovered >= 0 && hovered !== selected) paintElement(hovered, "is-over-range", "is-over-tag");
    if (hoveredAttr && hoveredAttr.value) paintSame(hoveredAttr, "is-over-same");
    if (selected >= 0) {
      paintElement(selected, "is-range", "is-tag");
      codeEl.querySelectorAll(`.tk-badge[data-el="${selected}"]`).forEach((b) => b.classList.add("is-selected"));
      if (selectedAttr) {
        if (selectedAttr.value) paintSame(selectedAttr, "is-same");
        codeEl.querySelectorAll(`.tk-attr[data-attr="${CSS.escape(selectedAttr.name)}"][data-el="${selected}"]`).forEach((s) => s.classList.add("is-attr"));
      }
    }
  }

  // The line above the code: what a click would do. Says what is under the pointer, or what to do next.
  function updateHint() {
    const part = hovered >= 0 && analysis ? analysis.partOf[hovered] : -1;
    if (part >= 0 && explain.parts[part]) hintEl.textContent = "Click to read about “" + explain.parts[part].label + "”.";
    else hintEl.textContent = selected >= 0 ? "Click another part to read about it." : DEFAULT_HINT;
  }

  // Tells the preview which part is selected and which is hovered (it draws them differently too).
  const notify = () => { if (onHighlight) onHighlight(selected >= 0 ? selected : null, hovered >= 0 ? hovered : null); };

  function refresh(reveal) {
    paint();
    renderCard();
    updateHint();
    notify();
    if (reveal && selected >= 0 && analysis) {
      const first = spans[analysis.map.elements[selected].open];
      if (first && first[0]) first[0].scrollIntoView({ block: "nearest", behavior: "smooth" });
    }
  }

  // Hover: a preview only. Never changes the card.
  function hover(index, attr = null) {
    hovered = index == null ? -1 : index;
    hoveredAttr = hovered >= 0 ? attr : null;
    paint();
    updateHint();
    notify();
  }

  const sameAttr = (a, b) => !!a && !!b && a.name === b.name && a.value === b.value;

  // Click: select a part. Clicking the selected part again lets go of it. Clicking an attribute of the
  // selected part moves to that attribute and keeps the part.
  function select(index, attr = null) {
    if (index === selected) {
      if (attr && !sameAttr(attr, selectedAttr)) selectedAttr = attr;
      else if (!attr && selectedAttr) selectedAttr = null;
      else { selected = -1; selectedAttr = null; }
    } else {
      selected = index;
      selectedAttr = attr;
    }
    refresh(true);
  }

  // Back to the overview: nothing selected.
  function clearSelection() {
    selected = -1;
    selectedAttr = null;
    refresh(false);
  }

  // ---- events on the code ------------------------------------------------------
  const target = (e) => {
    const elEl = e.target.closest("[data-el]");
    return { index: elEl ? Number(elEl.dataset.el) : null };
  };

  // The attribute under the pointer, with how many times its value appears.
  function attrAt(node, index) {
    const attrEl = node.closest("[data-attr]");
    if (!attrEl || !attrEl.dataset.attr) return null;
    const valEl = attrEl.classList.contains("tk-val") ? attrEl : codeEl.querySelector(`.tk-val[data-attr="${CSS.escape(attrEl.dataset.attr)}"][data-el="${index}"]`);
    const value = valEl ? valEl.dataset.val : "";
    return { name: attrEl.dataset.attr, value, count: value ? sameValue(analysis.map, value).length : 0 };
  }

  codeEl.addEventListener("mouseover", (e) => {
    if (!analysis) return;
    const { index } = target(e);
    if (index === null) hover(-1);
    else hover(index, attrAt(e.target, index));
  });
  codeEl.addEventListener("mouseleave", () => hover(-1));
  codeEl.addEventListener("click", (e) => {
    if (!analysis) return;
    if (String(window.getSelection())) return; // someone is selecting text to copy it: not a click on a part
    const { index } = target(e);
    if (index !== null) select(index, attrAt(e.target, index));
  });
  // ---- the lightbox: the explainer's only home -------------------------------------------
  el.classList.add("is-large");
  const dialog = document.createElement("dialog");
  dialog.id = "explain-dialog-" + block.id;
  dialog.className = "explain-dialog";
  const titleId = "explain-dialog-title-" + block.id;
  dialog.setAttribute("aria-labelledby", titleId);
  dialog.innerHTML = `
    <div class="explain-dialog-card">
      <header class="explain-dialog-head">
        <h2 id="${titleId}"></h2>
        <button type="button" class="explain-dialog-close" aria-label="Close">×</button>
      </header>
      <div class="explain-dialog-body"></div>
    </div>`;
  dialog.querySelector("h2").textContent = "Explain: " + (block.tabLabel || block.label);
  dialog.querySelector(".explain-dialog-body").appendChild(el);
  dialog.querySelector(".explain-dialog-close").addEventListener("click", () => dialog.close());
  dialog.addEventListener("click", (e) => { if (e.target === dialog) dialog.close(); }); // a click on the backdrop
  dialog.addEventListener("close", () => hover(-1)); // the pointer has gone: nothing is hovered any more
  document.body.appendChild(dialog);

  function openLarge() {
    if (dialog.open) return;
    if (typeof dialog.showModal === "function") dialog.showModal();
    else dialog.setAttribute("open", ""); // very old browsers: shown, but not modal
    codeEl.focus({ preventScroll: true }); // so the arrow keys and Page Down scroll the code
    if (selected >= 0 && analysis) {
      const first = spans[analysis.map.elements[selected].open];
      if (first && first[0]) first[0].scrollIntoView({ block: "center" });
    }
  }

  // ---- public ---------------------------------------------------------------
  return {
    el,
    // Rebuild for new HTML. Returns the model the preview's X-ray needs.
    update(html) {
      analysis = analyse(html, explain);
      if (!analysis || selected >= analysis.map.elements.length) selected = -1;
      selectedAttr = null; // its value may have changed with the edit
      hovered = -1;
      hoveredAttr = null;
      buildCode();
      paint();
      renderCard();
      updateHint();
      notify();
      return analysis ? { partOf: analysis.partOf, labels: explain.parts.map((p) => p.label) } : null;
    },
    hover: (index) => hover(index),   // from the preview's X-ray (null: the pointer left)
    select: (index) => select(index), // from a click on a numbered chip in the preview
    openLarge,
  };
}
