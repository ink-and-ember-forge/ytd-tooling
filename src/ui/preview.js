// The live preview: an iframe laid out at a chosen device width. The base CSS has
// breakpoints at 768px and 576px, so the width toggle is how editors check the
// mobile layout.
//
// The preview is NEVER scaled: text is always at its true size. (An earlier version
// shrank the page to fit the panel, which made 16px text look like 10px.) If the panel
// is narrower than the page being shown, the preview scrolls sideways instead.
//
// `width` is the iframe's viewport (what the media queries see); `shown` is how much of
// it to display. On desktop a block sits in a ~600px column (see preview-doc.js), so the
// viewport is 1000px (desktop layout) but only the left 616px are shown (the column plus
// the preview's 8px margins) and the empty remainder is clipped.
//
// Extras:
//  - Copy HTML and Get code buttons in the header (the code itself lives in the Get code lightbox, code-dialog.js)
//  - click-to-edit: hovering outlines what you can edit; clicking calls onPick(hit),
//    where hit comes from `resolve(element)` (see pick.js).
//  - pop-out: the preview can live in its own window (see popout.js).
import { getPref, setPref } from "./storage.js";
import { openPopout, closePopout, postDoc, isPoppedOut, onPopoutChange, setResender } from "./popout.js";

export const DEVICES = [
  { id: "desktop", label: "Desktop", width: 1000, shown: 616, hint: "how it looks on a computer" }, // 600px column + the preview's 8px margins
  { id: "tablet", label: "Tablet", width: 640, hint: "how it looks on a tablet" }, // between the 576px and 768px breakpoints
  { id: "phone", label: "Phone", width: 375, hint: "how it looks on a phone" },
];

let device = DEVICES.find((d) => d.id === getPref("device", "desktop")) || DEVICES[0];
const previews = new Set();

function setDevice(d) {
  device = d;
  setPref("device", d.id);
  previews.forEach((p) => p.layout());
}

// The block whose panel is on screen is the one the pop-out follows.
export function broadcastActive() {
  for (const p of previews) {
    if (p.doc && p.isVisible()) { postDoc(p.doc, p.title); return; }
  }
}
setResender(broadcastActive);
onPopoutChange((open) => previews.forEach((p) => p.setPopped(open)));

// Style injected into the preview page: click-to-edit hover.
const PREVIEW_STYLE = `
  [data-pick-hover]{outline:2px dashed #00917f;outline-offset:2px;cursor:pointer}
`;

// `onCopy(button)` and `onGetCode()` are what the two header buttons do; `codeButtonLabel` is the badge on Get code.
export function createPreview(title, { resolve, onPick, onCopy, onGetCode, extras = "" } = {}) {
  const el = document.createElement("section");
  el.className = "preview-card";
  el.setAttribute("aria-label", "Live preview");
  el.innerHTML = `
    <div class="card-head">
      <h3>Live preview <span class="preview-hint">· click anything to edit it</span></h3>
      <div class="card-tools">
        <button type="button" class="primary-btn copy-html-btn">Copy HTML</button>
        <button type="button" class="get-code-btn" aria-haspopup="dialog">Get code<span class="code-badge"></span></button>
        <div class="device-toggle" role="group" aria-label="Preview width"></div>
        <button type="button" class="popout-btn" title="Open the preview in its own window (for a second screen)">⧉ Pop out</button>
      </div>
    </div>
    <div class="output-warning" role="status" hidden></div>
    <div class="preview-stage">
      <div class="preview-page"><iframe class="live-preview" title="${title} preview"></iframe></div>
      <div class="popout-note" hidden>
        <p>The preview is open in another window.</p>
        <button type="button" class="primary-btn popout-return">Bring it back here</button>
      </div>
    </div>
    <p class="clip-note" hidden></p>`;
  const stage = el.querySelector(".preview-stage");
  const page = el.querySelector(".preview-page");
  const clipNote = el.querySelector(".clip-note");
  const frame = el.querySelector("iframe");
  const toggle = el.querySelector(".device-toggle");
  const popBtn = el.querySelector(".popout-btn");
  const note = el.querySelector(".popout-note");

  const buttons = DEVICES.map((d) => {
    const b = document.createElement("button");
    b.type = "button";
    b.textContent = d.label;
    b.title = `${d.label} (${d.hint || d.width + "px wide"})`;
    b.addEventListener("click", () => setDevice(d));
    toggle.appendChild(b);
    return [d, b];
  });

  function layout() {
    buttons.forEach(([d, b]) => b.setAttribute("aria-pressed", String(d === device)));
    // Real pixels only: no transform, no zoom. The page is `shown` px wide and sits centred
    // when the panel is wider; when the panel is narrower the stage scrolls sideways.
    const shown = device.shown || device.width;
    const avail = stage.clientWidth || shown;
    page.style.width = shown + "px";
    page.style.left = Math.max(0, (avail - shown) / 2) + "px";
    frame.style.width = device.width + "px";
    // Say so when part of the page is off to the side, since the scrollbar may be hidden.
    clipNote.hidden = !(stage.scrollWidth > stage.clientWidth + 1);
    const split = el.closest(".panel") && el.closest(".panel").querySelector(".panel-split");
    const hasDivider = !!split && getComputedStyle(split).display !== "none"; // the divider is hidden on narrow screens
    clipNote.textContent = hasDivider
      ? "↔ The preview is wider than this space, so you can scroll sideways to see all of it. Drag the divider to give it more room."
      : "↔ The preview is wider than your screen, so you can scroll sideways to see all of it. Try the Phone button to see the small-screen version.";
  }

  let pendingScroll = null;  // where the page was scrolled to before the last edit reloaded it
  let loading = false;       // a new page is on its way in (its scroll position is not worth saving)

  const pageDoc = () => frame.contentDocument;
  const pageRoot = () => { const d = pageDoc(); return d && d.getElementById("page-container"); };

  // ---- the two code buttons ---------------------------------------------------------
  const copyBtn = el.querySelector(".copy-html-btn");
  const codeBtn = el.querySelector(".get-code-btn");
  const badge = el.querySelector(".code-badge");
  const warningBox = el.querySelector(".output-warning");
  copyBtn.addEventListener("click", () => onCopy && onCopy(copyBtn));
  codeBtn.addEventListener("click", () => onGetCode && onGetCode());
  const setExtras = (text) => {
    badge.textContent = text ? "+ " + text : "";
    badge.hidden = !text;
    codeBtn.setAttribute("aria-label", text ? "Get code. This block also needs " + text + "." : "Get code");
    codeBtn.title = text ? "See all the code for this block. It also needs " + text + "." : "See all the code for this block";
  };
  setExtras(extras);

  // ---- inside the preview page: click-to-edit and X-ray interaction ---------------
  frame.addEventListener("load", () => {
    loading = false;
    const doc = pageDoc();
    if (!doc) return;
    const root = pageRoot();
    if (pendingScroll) { doc.defaultView.scrollTo(pendingScroll.x, pendingScroll.y); pendingScroll = null; } // every edit reloads the page: stay where you were
    const style = doc.createElement("style");
    style.textContent = PREVIEW_STYLE;
    doc.head.appendChild(style);

    let hovered = null;
    const clearHover = () => { if (hovered) { hovered.removeAttribute("data-pick-hover"); hovered = null; } };

    doc.addEventListener("mouseover", (e) => {
      if (!resolve) return;
      const hit = resolve(e.target, root);
      clearHover();
      if (hit) { hovered = hit.element; hovered.setAttribute("data-pick-hover", ""); }
    });
    doc.addEventListener("mouseleave", clearHover);
    doc.addEventListener("click", (e) => {
      // Links in the preview must not navigate it away; other behaviour (accordions...) is left alone.
      if (e.target.closest && e.target.closest("a[href]")) e.preventDefault();
      if (!resolve) return;
      const hit = resolve(e.target, root);
      if (hit && onPick) onPick(hit.control);
    }, true);
  });

  // ---- pop-out ---------------------------------------------------------------
  const api = {
    el, layout, title, doc: "",
    isVisible: () => { const panel = el.closest(".panel"); return !!panel && !panel.hidden; },
    setExtras,
    setCopyEnabled(on) { copyBtn.disabled = !on; },
    // What is wrong or missing in the block (a plain sentence), or nothing to hide the notice.
    setWarning(text) { warningBox.textContent = text || ""; warningBox.hidden = !text; },
    setDoc(html) {
      api.doc = html;
      if (!loading && frame.contentWindow) {
        try { pendingScroll = { x: frame.contentWindow.scrollX, y: frame.contentWindow.scrollY }; } catch (e) { pendingScroll = null; }
      }
      loading = true;
      frame.srcdoc = html;
      if (isPoppedOut() && api.isVisible()) postDoc(html, title);
    },
    setPopped(open) {
      el.classList.toggle("is-popped", open);
      note.hidden = !open;
      toggle.hidden = open;
      popBtn.hidden = open;
      if (!open) layout();
      else if (api.isVisible()) broadcastActive();
    },
  };
  popBtn.addEventListener("click", () => { if (openPopout()) broadcastActive(); });
  el.querySelector(".popout-return").addEventListener("click", closePopout);

  previews.add(api);
  new ResizeObserver(layout).observe(stage);
  layout();
  api.setPopped(isPoppedOut());
  return api;
}
