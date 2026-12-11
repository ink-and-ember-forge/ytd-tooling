// The explainer for a block's CSS (style code) and JS (behaviour code).
//
// The same idea as the HTML explainer (explain-panel.js): the real code on one side, a card on the other.
// CLICK a part (a style rule, or a function) to read about it. HOVER only previews what a click would pick.
// The code never changes, so this is built once; only the "this styles ..." links depend on the block's
// current HTML, and they are refreshed by update().
//
// A style rule's card also says which parts of the block's HTML it styles, and each is a button that jumps to
// that part on the HTML tab. That is what ties the three kinds of code together.
//
// Works from the block's explain.json (its "css" or "js" list) and lib/code-chunks.js.
import { analyse, analyseCSS, analyseJS, styledElements } from "../explain/engine.js";
import { getPref, setPref } from "./storage.js";

// Text with `code` spans -> DOM (no innerHTML, so nothing in a note can inject markup).
function richText(text) {
  const frag = document.createDocumentFragment();
  text.split("`").forEach((chunk, i) => {
    if (i % 2) { const c = document.createElement("code"); c.textContent = chunk; frag.appendChild(c); }
    else frag.appendChild(document.createTextNode(chunk));
  });
  return frag;
}

const COPY = {
  css: {
    intro: "This is the style code for your block, exactly as you will paste it. Each rule says how one part of the block looks. Click a rule to read what it does and which parts of your block it styles.",
    hint: "Click a rule to read about it.",
    thing: "rule",
  },
  js: {
    intro: "This is the behaviour code for your block, exactly as you will paste it. Each function does one job when someone uses the block. Click a function to read what it does.",
    hint: "Click a function to read about it.",
    thing: "function",
  },
};

// `kind` is "css" or "js". `onJump(elementNumber)` is called when someone picks a part of the HTML from a rule's card.
export function createChunkExplainPanel(block, kind, { onJump } = {}) {
  const explain = block.explain;
  const parts = explain[kind];
  const source = block[kind];
  const copy = COPY[kind];
  const analysis = kind === "css" ? analyseCSS(source, explain) : analyseJS(source, explain);
  const chunks = kind === "css" ? analysis.rules : analysis.functions;
  const partOf = analysis.partOf;

  const el = document.createElement("div");
  el.className = "explain-panel is-large";
  el.innerHTML = `
    <div class="explain-bar"><p class="explain-hint"></p></div>
    <div class="explain-code" tabindex="0" role="group" aria-label="Your block's ${kind === "css" ? "style" : "behaviour"} code, explained. Click a part to read about it. To choose with the keyboard, use the list of parts under the code."></div>
    <div class="explain-card" aria-live="polite"></div>`;
  const codeEl = el.querySelector(".explain-code");
  const cardEl = el.querySelector(".explain-card");
  const hintEl = el.querySelector(".explain-hint");

  let spans = new Map();  // chunk -> its spans
  let selected = -1;
  let hovered = -1;
  let htmlAnalysis = null; // { html, partOf, map } for the "styles these parts" links
  let currentHtml = "";

  // ---- the code ---------------------------------------------------------------------------
  // [start, end, chunk] pieces, in order, covering only the parts that belong to an explained chunk.
  function pieces() {
    const out = [];
    chunks.forEach((c, i) => {
      if (partOf[i] < 0) return;
      if (kind === "css") c.segments.forEach(([a, b]) => out.push([a, b, i]));
      else out.push([c.start, c.end, i]);
    });
    return out.sort((a, b) => a[0] - b[0]);
  }

  function addText(frag, text, chunk) {
    // Comments are shown quietly. They belong to the chunk they sit in, so they can be clicked too.
    text.split(kind === "css" ? /(\/\*[\s\S]*?\*\/)/ : /(\/\*[\s\S]*?\*\/|\/\/[^\n]*)/).forEach((bit, k) => {
      if (!bit) return;
      const s = document.createElement("span");
      s.className = k % 2 ? "tk-comment" : "tk-plain";
      s.textContent = bit;
      if (chunk >= 0) { s.dataset.chunk = chunk; if (!spans.has(chunk)) spans.set(chunk, []); spans.get(chunk).push(s); }
      frag.appendChild(s);
    });
  }

  function buildCode() {
    codeEl.replaceChildren();
    spans = new Map();
    const frag = document.createDocumentFragment();
    let at = 0;
    const badged = new Set();
    pieces().forEach(([a, b, i]) => {
      if (a > at) addText(frag, source.slice(at, a), -1);
      if (!badged.has(i)) {
        badged.add(i);
        const badge = document.createElement("span");
        badge.className = "tk-badge";
        badge.setAttribute("aria-hidden", "true");
        badge.textContent = String(partOf[i] + 1);
        badge.dataset.chunk = i;
        frag.appendChild(badge);
      }
      addText(frag, source.slice(a, b), i);
      at = b;
    });
    if (at < source.length) addText(frag, source.slice(at), -1);
    codeEl.appendChild(frag);
  }

  // ---- the card -------------------------------------------------------------------------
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

  // Which parts of the HTML a rule styles: [{ label, first: elementNumber, count }]
  function stylesWhich(rule) {
    if (!htmlAnalysis) return [];
    const byPart = new Map();
    styledElements(rule, currentHtml).forEach((idx) => {
      const pi = htmlAnalysis.partOf[idx];
      if (pi < 0) return;
      const found = byPart.get(pi) || { label: explain.parts[pi].label, first: idx, count: 0 };
      found.count++;
      byPart.set(pi, found);
    });
    return [...byPart.values()];
  }

  function renderCard() {
    cardEl.replaceChildren();
    if (selected < 0) {
      const p = document.createElement("p");
      p.className = "explain-intro";
      p.textContent = copy.intro;
      cardEl.appendChild(p);
      const used = [...new Set(partOf.filter((x) => x >= 0))].sort((a, b) => a - b);
      const legend = document.createElement("div");
      legend.className = "explain-legend";
      used.forEach((pi) => {
        const b = document.createElement("button");
        b.type = "button";
        b.className = "legend-item";
        b.innerHTML = `<span class="tk-badge" aria-hidden="true"></span><span class="legend-label"></span>`;
        b.querySelector(".tk-badge").textContent = String(pi + 1);
        b.querySelector(".legend-label").textContent = parts[pi].label;
        b.addEventListener("click", () => select(partOf.indexOf(pi)));
        b.addEventListener("mouseenter", () => hover(partOf.indexOf(pi)));
        b.addEventListener("mouseleave", () => hover(-1));
        legend.appendChild(b);
      });
      cardEl.appendChild(legend);
      return;
    }
    const chunk = chunks[selected];
    const part = parts[partOf[selected]];
    const head = document.createElement("div");
    head.className = "explain-head";
    head.innerHTML = `<span class="tk-badge is-selected" aria-hidden="true"></span><strong class="explain-label"></strong><span class="explain-state">Selected</span><code class="explain-tag"></code>`;
    head.querySelector(".tk-badge").textContent = String(partOf[selected] + 1);
    head.querySelector(".explain-label").textContent = part.label;
    head.querySelector(".explain-tag").textContent = kind === "css" ? (chunk.resolved || chunk.selector) : chunk.name + "()";
    cardEl.appendChild(head);
    if (kind === "css" && chunk.context.length) {
      const only = document.createElement("p");
      only.className = "explain-what";
      only.appendChild(document.createTextNode("Only applies when: "));
      const c = document.createElement("code");
      c.textContent = chunk.context.join(" and ");
      only.appendChild(c);
      cardEl.appendChild(only);
    }
    const what = document.createElement("p");
    what.className = "explain-what";
    what.appendChild(richText(part.what));
    cardEl.appendChild(what);
    if (kind === "css") {
      const styled = stylesWhich(chunk);
      if (styled.length) {
        const box = document.createElement("div");
        box.className = "explain-attr";
        const t = document.createElement("strong");
        t.textContent = "Styles these parts of your block:";
        box.appendChild(t);
        const list = document.createElement("div");
        list.className = "explain-styles";
        styled.forEach((s) => {
          const b = document.createElement("button");
          b.type = "button";
          b.className = "legend-item";
          b.textContent = s.label + (s.count > 1 ? ` (${s.count})` : "");
          b.title = "Show it in the HTML";
          b.addEventListener("click", () => onJump && onJump(s.first));
          list.appendChild(b);
        });
        box.appendChild(list);
        cardEl.appendChild(box);
      }
    }
    if (part.how) cardEl.appendChild(detail("how", "How it's built", part.how));
    if (part.deep) cardEl.appendChild(detail("deep", "Extra detail for developers", part.deep));
    const back = document.createElement("button");
    back.type = "button";
    back.className = "explain-unpin";
    back.textContent = "See all parts";
    back.addEventListener("click", () => { selected = -1; refresh(false); });
    cardEl.appendChild(back);
  }

  // ---- selecting and hovering -----------------------------------------------------------
  function paint() {
    codeEl.querySelectorAll(".is-range, .is-over-range").forEach((s) => s.classList.remove("is-range", "is-over-range"));
    codeEl.querySelectorAll(".tk-badge.is-selected").forEach((b) => b.classList.remove("is-selected"));
    if (hovered >= 0 && hovered !== selected) (spans.get(hovered) || []).forEach((s) => s.classList.add("is-over-range"));
    if (selected >= 0) {
      (spans.get(selected) || []).forEach((s) => s.classList.add("is-range"));
      codeEl.querySelectorAll(`.tk-badge[data-chunk="${selected}"]`).forEach((b) => b.classList.add("is-selected"));
    }
  }
  function updateHint() {
    if (hovered >= 0 && partOf[hovered] >= 0) hintEl.textContent = "Click to read about “" + parts[partOf[hovered]].label + "”.";
    else hintEl.textContent = selected >= 0 ? `Click another ${copy.thing} to read about it.` : copy.hint;
  }
  function refresh(reveal) {
    paint();
    renderCard();
    updateHint();
    if (reveal && selected >= 0) {
      const first = (spans.get(selected) || [])[0];
      if (first) first.scrollIntoView({ block: "nearest", behavior: "smooth" });
    }
  }
  function hover(i) { hovered = i; paint(); updateHint(); }
  function select(i) { selected = i === selected ? -1 : i; refresh(true); }

  const chunkAt = (e) => { const t = e.target.closest("[data-chunk]"); return t ? Number(t.dataset.chunk) : -1; };
  codeEl.addEventListener("mouseover", (e) => hover(chunkAt(e)));
  codeEl.addEventListener("mouseleave", () => hover(-1));
  codeEl.addEventListener("click", (e) => {
    if (String(window.getSelection())) return; // someone is selecting text to copy it
    const i = chunkAt(e);
    if (i >= 0) select(i);
  });

  buildCode();
  refresh(false);

  return {
    el,
    // The block's HTML changed: the "styles these parts" links may now point somewhere else.
    update(html) {
      currentHtml = html;
      htmlAnalysis = block.explain && html ? analyse(html, explain) : null;
      if (selected >= 0) renderCard();
    },
    focusCode() { codeEl.focus({ preventScroll: true }); },
    clearHover() { hover(-1); },
  };
}
