// "Explain this code": a window that teaches. Click anything in the large preview to see its HTML, the style code (CSS)
// that dresses it, and what it does when used. Style settings can be ticked off to see what each one did. It changes
// nothing on the page.
import { explainPage, explainTarget, tagNote, attributeNote, classNote } from "../explain/engine.js";
import { INTRO } from "../explain/words.js";
import { parseCss, selectorParts, writeCss, beaten } from "../explain/css.js";
import { propertyNote, INTERACTIONS } from "../explain/styles.js";
import { VENDOR } from "../core/vendor.js";
import { previewDocument } from "./preview.js";

const el = (tag, props = {}, ...children) => {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children.filter((c) => c !== null && c !== undefined && c !== false));
  return node;
};

const SHEETS = { template: new URL("../../dist/ytd-template.css", import.meta.url).href, bootstrap: VENDOR.bootstrapCss.url };
const fetched = {};
const sheetText = async (name) => {
  if (fetched[name] === undefined) {
    try { const r = await fetch(SHEETS[name]); fetched[name] = r.ok ? await r.text() : ""; } catch { return ""; }
  }
  return fetched[name];
};

// Runs inside the preview: says what was clicked, which rules reach it, and takes changes to the style code.
function inPreview(rules, interactions) {
  let picked = null, held = null;
  const get = (n) => document.querySelector(`[data-ex="${n}"]`);
  const is = (e, sel) => { try { return e.matches(sel); } catch { return false; } };
  const has = (e, sel) => { try { return !!e.querySelector(sel); } catch { return false; } };
  const active = (m) => (m.startsWith("supports:") ? CSS.supports(m.slice(9)) : matchMedia(m).matches);
  const hold = () => {
    document.querySelectorAll("[data-ex-state]").forEach((e) => e.removeAttribute("data-ex-state"));
    if (held) for (let e = picked; e; e = e.parentElement) e.setAttribute("data-ex-state", "");
  };
  const report = () => {
    if (!picked) return;
    const matched = [];
    const style = getComputedStyle(picked);
    for (const r of rules) {
      const own = is(picked, r.plain);
      const anchored = !own && r.anchor && is(picked, r.anchor) && has(picked, r.plain);
      if (!own && !anchored) continue;
      const vars = {};
      for (const v of r.vars) vars[v] = style.getPropertyValue(v).trim();
      matched.push({ key: r.key, inside: anchored, active: r.media.every(active), vars });
    }
    const around = interactions.map((selector, i) => (picked.closest(selector) || has(picked, selector) && picked.id !== "page-container" ? i : -1)).filter((i) => i >= 0);
    parent.postMessage({ ytd: "ex-picked", el: Number(picked.dataset.ex), matched, around }, "*");
  };
  const pick = (e, scroll) => {
    picked?.classList.remove("ytd-explain");
    picked = e;
    picked.classList.add("ytd-explain");
    if (scroll) picked.scrollIntoView({ block: "nearest" });
    hold();
    report();
  };
  document.addEventListener("click", (event) => {
    if (event.target.closest("a")) event.preventDefault();
    const e = event.target.closest("[data-ex]");
    if (e) setTimeout(() => pick(e), 0); // after the page's own code has reacted, so open things read as open
  }, true);
  window.addEventListener("message", ({ data }) => {
    if (data?.ytd === "ex-show" && get(data.el)) pick(get(data.el), true);
    if (data?.ytd === "ex-style") {
      for (const [name, text] of Object.entries(data.css)) { const s = document.getElementById(`ex-${name}`); if (s) s.textContent = text; }
      held = data.held;
      hold();
      report();
    }
  });
  window.addEventListener("resize", report);
  window.addEventListener("load", () => parent.postMessage({ ytd: "ex-ready" }, "*"));
}

const script = (rules, interactions) => `<script>(${inPreview.toString()})(${JSON.stringify(rules).replace(/</g, "\\u003c")},${JSON.stringify(interactions)});</script>
<style>.preview-chrome{display:none}[data-ex]{cursor:pointer}[data-ex]:hover:not(:has([data-ex]:hover)){outline:2px dashed #0a7d6c;outline-offset:1px}.ytd-explain{outline:3px solid #0a7d6c!important;outline-offset:2px}</style>`;

const WIDTHS = [["Desktop", 1200], ["Phone", 375]];

export function createExplain(store) {
  const dialog = el("dialog", { id: "explain" });
  dialog.setAttribute("aria-labelledby", "explain-title");
  dialog.innerHTML = `
    <div class="explain-head"><h2 id="explain-title">Explain this code</h2>
      <span class="help">Click anything in the preview.</span>
      <button type="button" class="mini explain-close">Close</button></div>
    <div class="explain-body">
      <div class="explain-view">
        <div class="explain-tools" role="group" aria-label="How to show it"></div>
        <div class="explain-stage"></div>
      </div>
      <div class="explain-side">
        <ol class="explain-trail" aria-label="Where you are"></ol>
        <div class="explain-code" role="region" aria-label="The code" tabindex="0"></div>
        <div class="explain-note" aria-live="polite"></div>
      </div>
    </div>`;
  document.body.append(dialog);
  const q = (s) => dialog.querySelector(s);
  const code = q(".explain-code"), note = q(".explain-note"), trail = q(".explain-trail"), stage = q(".explain-stage"), tools = q(".explain-tools");

  let frame = null;
  let whole = null; // the page's code and elements
  let sheets = {}; // name -> { text, rules }
  let rules = new Map(); // key -> { rule, part, sheet }
  let shownBlock = null;
  let picked = null; // { el, matched, around }
  let held = null; // "hover" | "focus"
  let width = 0;
  const off = new Set(); // "sheet:rule:declaration" switched off

  const send = (message) => frame?.contentWindow?.postMessage(message, "*");
  const restyle = () => {
    const css = {};
    for (const [name, sheet] of Object.entries(sheets)) css[name] = writeCss(sheet.text, sheet.rules, new Set([...off].filter((k) => k.startsWith(`${name}:`)).map((k) => k.slice(name.length + 1))), held);
    send({ ytd: "ex-style", css, held });
  };

  const fit = () => {
    if (!frame) return;
    const room = stage.clientWidth, tall = stage.clientHeight;
    const screen = WIDTHS[width][1];
    const scale = Math.min(1, room / screen);
    Object.assign(frame.style, { width: `${screen}px`, height: `${tall / scale}px`, transform: `scale(${scale})` });
    Object.assign(frame.parentElement.style, { width: `${screen * scale}px`, height: `${tall}px` });
  };
  new ResizeObserver(fit).observe(stage);

  const toggle = (label, pressed, act) => {
    const b = el("button", { type: "button", className: "mini", textContent: label });
    b.setAttribute("aria-pressed", String(pressed));
    b.addEventListener("click", act);
    return b;
  };
  const drawTools = () => tools.replaceChildren(
    ...WIDTHS.map(([label], i) => toggle(label, width === i, () => { width = i; fit(); drawTools(); })),
    toggle("Show it hovered", held === "hover", () => { held = held === "hover" ? null : "hover"; drawTools(); restyle(); }),
    toggle("Show keyboard focus", held === "focus", () => { held = held === "focus" ? null : "focus"; drawTools(); restyle(); }),
    off.size ? toggle(`Put everything back (${off.size})`, false, () => { off.clear(); drawTools(); restyle(); }) : "",
  );

  // ---- the trail: where the chosen thing sits -----------------------------------------------------------------------
  const chain = (n) => { const out = []; for (let i = n; i >= 0; i = whole.elements[i].parent) out.unshift(i); return out; };
  const nameOf = (i) => { const e = whole.elements[i]; return e.classes.length ? `${e.tag}.${e.classes[0]}` : e.tag; };
  const drawTrail = () => {
    const item = (label, current, act) => {
      const b = el("button", { type: "button", textContent: label, onclick: act });
      b.setAttribute("aria-current", String(current));
      return el("li", {}, b);
    };
    const boxes = picked ? chain(picked.el) : [];
    const block = whole.blocks.find((b) => b.uid === shownBlock);
    const own = boxes.filter((i) => whole.elements[i].uid === shownBlock);
    trail.replaceChildren(
      item("Whole page", shownBlock === "page" && !picked, () => { picked = null; telling = null; drawCode("page"); drawTrail(); overview(); }),
      ...(block ? [item(block.label, false, () => { const first = whole.elements.findIndex((e) => e.uid === block.uid); if (first >= 0) send({ ytd: "ex-show", el: first }); })] : []),
      ...own.map((i) => item(nameOf(i), i === picked.el, () => send({ ytd: "ex-show", el: i }))),
    );
  };

  // ---- the panel ------------------------------------------------------------------------------------------------------
  const say = (title, entry, extra) => [
    el("h3", { textContent: title }),
    el("p", { className: "explain-name", textContent: entry.name }),
    el("p", { textContent: entry.what }),
    ...[["How it works", entry.how], ["Without it", entry.without]].filter(([, t]) => t).flatMap(([h, t]) => [el("h4", { textContent: h }), el("p", { textContent: t })]),
    extra ? el("p", { className: "help", textContent: extra }) : null,
  ].filter(Boolean);

  const overview = () => {
    const n = explainTarget(store.page, shownBlock, whole).note;
    note.replaceChildren(
      el("h3", { textContent: "Start here" }),
      el("p", { textContent: "Click anything in the preview. You will see its code, what styles it and what it does." }),
      el("p", { textContent: INTRO.tag }),
      el("p", { textContent: INTRO.attribute }),
      el("p", { textContent: "HTML says what something is. CSS says how it looks. JavaScript says what it does." }),
      ...(n ? [el("h4", { textContent: "How this part works" }), el("p", { textContent: n.what }), el("p", { textContent: n.how }), el("h4", { textContent: "Try reading it" }), el("p", { textContent: n.try })] : []),
    );
  };

  const when = (entry, m) => {
    const out = [];
    const { part, rule } = entry;
    if (part.state) out.push(part.state === "hover" ? "Only while you point at it" : part.state === "active" ? "Only while you press it" : "Only while the keyboard is on it");
    if (part.part) out.push(`Styles an extra part drawn by the style code (::${part.part})`);
    if (m.inside) out.push("Changes something inside this box");
    for (const media of rule.media) out.push(media.startsWith("supports:") ? "Only in some browsers" : `Only when ${media.replace(/\(max-width: (\d+px)\)/g, "the screen is $1 wide or less").replace(/\(min-width: (\d+px)\)/g, "the screen is at least $1 wide").replace(/\(prefers-reduced-motion: reduce\)/, "someone has asked for less movement").replace(/\(hover: hover\) and \(pointer: fine\)/, "there is a mouse")}${m.active ? "" : " (not now)"}`);
    return out.join(". ");
  };

  const cssSection = () => {
    const found = picked.matched.map((m) => ({ m, ...rules.get(m.key) }));
    // which settings lose to a stronger one, among those that apply right now
    const now = found.filter((f) => f.m.active && !f.part.state && !f.part.part && !f.m.inside);
    const lost = beaten(now.flatMap((f) => f.rule.declarations
      .map((d, i) => ({ key: `${f.sheet}:${f.rule.id}:${i}`, prop: d.prop, important: d.important, weight: f.part.weight, order: (f.sheet === "bootstrap" ? 100000 : 0) + f.rule.id }))
      .filter((d) => !off.has(d.key))));
    const card = (f) => {
      const lines = f.rule.declarations.map((d, i) => {
        const key = `${f.sheet}:${f.rule.id}:${i}`;
        const box = el("input", { type: "checkbox", checked: !off.has(key) });
        box.setAttribute("aria-label", `Use ${d.prop}`);
        box.dataset.key = key;
        box.addEventListener("change", () => { box.checked ? off.delete(key) : off.add(key); drawTools(); restyle(); });
        const values = [...d.value.matchAll(/var\((--[\w-]+)/g)].map((v) => (f.m.vars[v[1]] ? `${v[1]} is ${f.m.vars[v[1]]}` : "")).filter(Boolean);
        return el("label", { className: `css-line${lost.has(key) ? " is-beaten" : ""}${off.has(key) ? " is-off" : ""}` }, box, el("span", {},
          el("code", { textContent: `${d.prop}: ${d.value}${d.important ? " !important" : ""};` }),
          el("span", { className: "css-does", textContent: propertyNote(d.prop) }),
          values.length ? el("span", { className: "css-when", textContent: `Here, ${values.join(" and ")}.` }) : null,
          lost.has(key) ? el("span", { className: "css-when", textContent: " Crossed out: a stronger rule sets this too." }) : null));
      });
      const condition = when(f, f.m);
      return el("div", { className: "css-rule" }, el("div", { className: "css-selector", textContent: f.part.full }), condition ? el("div", { className: "css-when", textContent: `${condition}.` }) : null, ...lines);
    };
    const ours = found.filter((f) => f.sheet === "template");
    const theirs = found.filter((f) => f.sheet === "bootstrap");
    const out = [el("h3", { textContent: "How it looks (CSS)" })];
    if (ours.length) out.push(el("p", { className: "help", textContent: "Untick a line to see what it was doing. Your page is not changed." }), ...ours.map(card));
    else out.push(el("p", { textContent: "Our style code has no rule for this box. Its colour and typeface come from the boxes round it: step out along the trail." }));
    if (theirs.length) {
      const more = el("details", { open: !ours.length }, el("summary", { textContent: `Styles borrowed from Bootstrap (${theirs.length})` }), ...theirs.map(card));
      out.push(more);
    }
    return out;
  };

  const htmlSection = () => {
    const e = whole.elements[picked.el];
    const out = [el("h3", { textContent: "What it is (HTML)" }), el("p", { className: "explain-name", textContent: `<${e.tag}>: ${tagNote(e.tag).name}` }), el("p", { textContent: tagNote(e.tag).what })];
    for (const name of e.classes) {
      const c = classNote(name);
      if (c) out.push(el("p", {}, el("strong", { textContent: `class “${name}”: ` }), `${c.name}. ${c.what} ${c.how}`.trim()));
    }
    return out;
  };

  const interactionSection = () => (picked.around.length
    ? [el("h3", { textContent: "What it does" }), ...picked.around.flatMap((i) => [el("h4", { textContent: INTERACTIONS[i].when }), el("p", { textContent: INTERACTIONS[i].what }), el("p", { className: "css-when", textContent: `Done by: ${INTERACTIONS[i].by}.` })])]
    : []);

  // redraws without losing the reader's place
  const explainPicked = () => {
    const at = note.scrollTop, open = note.querySelector("details")?.open, focused = note.contains(document.activeElement) ? document.activeElement.dataset.key : null;
    if (telling) telling();
    else note.replaceChildren(...htmlSection(), ...cssSection(), ...interactionSection());
    if (open && note.querySelector("details")) note.querySelector("details").open = true;
    note.scrollTop = at;
    if (focused) note.querySelector(`[data-key="${focused}"]`)?.focus({ preventScroll: true });
  };

  // ---- the code -------------------------------------------------------------------------------------------------------
  const word = (text, kind, choose) => {
    const b = el("button", { type: "button", className: `code-${kind}`, textContent: text });
    b.addEventListener("click", () => {
      code.querySelectorAll(".is-chosen").forEach((x) => x.classList.remove("is-chosen"));
      b.classList.add("is-chosen");
      choose();
    });
    return b;
  };
  // a chosen word explains itself at the top of the panel, above what is already there
  let telling = null; // draws the word's explanation; kept while the same box stays chosen
  let pending = null; // a word chosen in the code, waiting for its box to be chosen in the preview
  const tell = (index, title, entry, extra) => {
    const show = () => note.replaceChildren(...say(title, entry, extra), ...cssSection(), ...interactionSection());
    if (picked?.el === index) { telling = show; show(); note.scrollTop = 0; }
    else { pending = show; send({ ytd: "ex-show", el: index }); }
  };

  const parts = (piece, index) => {
    if (piece.name !== "class") return [el("span", { className: "code-val", textContent: piece.text })];
    const quote = piece.text[0];
    return [quote, ...piece.text.slice(1, -1).split(/(\s+)/).map((name) => (name.trim()
      ? word(name, "class", () => tell(index, name, classNote(name) ?? { name: "A class", what: "There is no note for this one yet." }, `A class. ${attributeNote("class").how}`))
      : name)), quote];
  };

  const drawCode = (uid) => {
    shownBlock = uid;
    const rows = explainTarget(store.page, uid, whole).lines.map((line) => {
      const row = el("div", { className: "code-line" });
      row.style.paddingLeft = `${line.depth + 0.25}rem`;
      if (line.el !== undefined) row.dataset.el = line.el;
      if (line.kind === "text") row.append(el("span", { className: "code-text", textContent: line.text }));
      else if (line.kind === "block") row.append(word(`${line.text}: open its code`, "block", () => {
        const first = whole.elements.findIndex((e) => e.uid === line.uid);
        send({ ytd: "ex-show", el: first });
      }));
      else if (line.kind === "close") row.append("</", word(line.tag, "tag", () => tell(line.el, `</${line.tag}>`, tagNote(line.tag), "This closes the box that the matching opening tag started.")), ">");
      else for (const piece of line.pieces) {
        if (piece.kind === "tag") row.append(word(piece.text, "tag", () => tell(line.el, `<${line.tag}>`, tagNote(line.tag))));
        else if (piece.kind === "attr") row.append(word(piece.text, "attr", () => tell(line.el, piece.name, attributeNote(piece.name) ?? { name: "A setting", what: "There is no note for this one yet." }, "A setting on this tag.")));
        else if (piece.kind === "val") row.append(...parts(piece, line.el));
        else row.append(piece.text);
      }
      return row;
    });
    code.replaceChildren(...rows);
    code.scrollTop = 0;
  };

  const markPicked = () => {
    const rows = [...code.querySelectorAll(`.code-line[data-el="${picked.el}"]`)];
    code.querySelectorAll(".is-picked").forEach((x) => x.classList.remove("is-picked"));
    rows.forEach((r) => r.classList.add("is-picked"));
    if (rows[0]) code.scrollTop += rows[0].getBoundingClientRect().top - code.getBoundingClientRect().top - 30;
  };

  window.addEventListener("message", (event) => {
    if (!frame || event.source !== frame.contentWindow) return;
    const data = event.data ?? {};
    if (data.ytd === "ex-ready") restyle();
    if (data.ytd !== "ex-picked" || !whole.elements[data.el]) return;
    const moved = picked?.el !== data.el;
    picked = data;
    if (moved || pending) { note.scrollTop = 0; telling = pending; pending = null; }
    if (whole.elements[data.el].uid !== shownBlock) drawCode(whole.elements[data.el].uid);
    markPicked();
    drawTrail();
    explainPicked();
  });

  q(".explain-close").addEventListener("click", () => dialog.close());
  dialog.addEventListener("close", () => { frame?.parentElement.remove(); frame = null; });

  return {
    // opens on the chosen block, or on the whole page
    async open() {
      whole = explainPage(store.page);
      picked = null; held = null; pending = null; telling = null; width = 0; off.clear();
      const css = {};
      sheets = {}; rules = new Map();
      for (const name of Object.keys(SHEETS)) {
        const text = await sheetText(name);
        if (!text) continue;
        css[name] = text;
        sheets[name] = { text, rules: parseCss(text) };
        for (const rule of sheets[name].rules) selectorParts(rule.selector).forEach((part, i) => rules.set(`${name}:${rule.id}:${i}`, { sheet: name, rule, part }));
      }
      // rules for every box, or for the page as a whole, would bury the ones that matter
      for (const [key, { part }] of rules) if (/(^|[\s>+~])\*$|^(:root|html|body)$/.test(part.plain)) rules.delete(key);
      const list = [...rules].map(([key, { rule, part }]) => ({ key, plain: part.plain, anchor: part.anchor, media: rule.media, vars: [...new Set(rule.declarations.flatMap((d) => [...d.value.matchAll(/var\((--[\w-]+)/g)].map((v) => v[1])))] }));

      const block = whole.blocks.find((b) => b.uid === store.selection);
      frame?.parentElement.remove();
      frame = el("iframe", { className: "explain-preview", title: "Your page. Click anything to explain it" });
      frame.setAttribute("sandbox", "allow-scripts");
      stage.replaceChildren(el("div", { className: "explain-frame-box" }, frame));
      if (!dialog.open) dialog.showModal();
      fit();
      drawTools();
      drawCode(block?.uid ?? "page");
      drawTrail();
      overview();
      frame.srcdoc = previewDocument(store.page, { css, bodyHtml: whole.body + script(list, INTERACTIONS.map((i) => i.selector)) });
      if (block) {
        const first = whole.elements.findIndex((e) => e.uid === block.uid);
        frame.addEventListener("load", () => send({ ytd: "ex-show", el: first }), { once: true });
      }
    },
  };
}
