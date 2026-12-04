// The generated code for one block, always up to date: HTML, plus (when the
// block has them) a contents entry, CSS and JS. One tab each. There is ONE Copy button, in the
// card header: it copies whichever tab is showing and is labelled for it (Copy HTML / CSS / JS).
import { initTabs } from "./tabs.js";
import { copyToClipboard } from "../lib/dom.js";
import { toast } from "./toast.js";
import { getPref, setPref } from "./storage.js";

// `explainOpen` (optional): opens the explainer lightbox. It gives the block an "Explain" tab beside HTML.
// Choosing the tab opens the lightbox; the tab itself just says so, with a button to open it again.
// `onTab(key)` is told whenever a tab is selected ("html", "explain", "css"...).
export function createOutputPanel(block, { explainOpen, onTab } = {}) {
  const el = document.createElement("section");
  el.className = "output-card";
  el.setAttribute("aria-label", "Generated code");

  const outputs = [
    { key: "html", tab: "HTML", copy: "Copy HTML", heading: block.htmlOutputLabel || "Code for this block. Paste it into the main part of your page (.content-body)." },
  ];
  if (explainOpen) outputs.push({ key: "explain", tab: "Explain", opener: true });
  if (block.secondaryHTML) {
    outputs.push({ key: "secondary", tab: "Contents list", copy: "Copy contents list", heading: block.secondaryHTML.label });
  }
  if (block.css) {
    outputs.push({ key: "css", tab: "CSS", copy: "Copy CSS", heading: "Style code (CSS) for this block. Paste it inside the #page-container { } part of your page's CSS.",
      note: "This only styles this one block. The styles for the rest of the page come from the Base CSS you already pasted in." });
  }
  if (block.js) {
    outputs.push({ key: "js", tab: "JS", copy: "Copy JS", heading: "Behaviour code (JS) for this block. Paste it inside the script that came with your Base JS.",
      note: "Don't add your own <script> tags. Paste this inside the script you already have from Base JS. You only need it once, even if you use this block many times on a page." });
  }

  // The header's Copy button stays in reach even when the code is collapsed away, so the
  // preview can have the whole pane without losing the most common action.
  el.innerHTML = `
    <div class="card-head">
      <h3>Code to paste</h3>
      <div class="card-tools">
        <button type="button" class="primary-btn head-copy" data-copy-label="Copy HTML">Copy HTML</button>
        <button type="button" class="collapse-btn" aria-expanded="true" title="Show or hide the code">▾</button>
      </div>
    </div>
    <div class="output-warning" role="status" hidden></div>
    <p class="output-note" hidden></p>
    <div class="output-tabs" role="tablist" aria-label="Code type"></div>
    <div class="output-bodies"></div>`;
  const tablist = el.querySelector(".output-tabs");
  const bodies = el.querySelector(".output-bodies");
  const warningBox = el.querySelector(".output-warning");
  const noteBox = el.querySelector(".output-note");
  const areas = {};

  outputs.forEach((o) => {
    const tab = document.createElement("button");
    tab.type = "button";
    tab.className = "output-tab";
    tab.textContent = o.tab;
    tablist.appendChild(tab);

    tab._key = o.key;
    const body = document.createElement("div");
    body.className = "output-body";
    body.id = `out-${block.id}-${o.key}`;
    if (o.opener) {
      body.classList.add("output-body--explain");
      body.innerHTML = `
        <div class="explain-placeholder">
          <p>The explanation opens in its own window, so the code and the notes have room side by side.</p>
          <p>Click a numbered part of the preview to jump straight to it.</p>
          <button type="button" class="primary-btn explain-open">Open the explanation</button>
        </div>`;
      body.querySelector(".explain-open").addEventListener("click", explainOpen);
      bodies.appendChild(body);
      tab._body = body;
      return;
    }
    body.innerHTML = `
      <p class="output-heading"></p>
      <div class="output-wrap"><textarea rows="8" readonly spellcheck="false"></textarea></div>
      ${o.note ? `<p class="note"></p>` : ""}`;
    body.querySelector(".output-heading").textContent = o.heading;
    if (o.note) body.querySelector(".note").textContent = o.note;
    const area = body.querySelector("textarea");
    area.setAttribute("aria-label", o.heading);
    bodies.appendChild(body);
    areas[o.key] = area;
    tab._body = body;
  });

  const tabs = Array.from(tablist.children);
  const headCopy = el.querySelector(".head-copy");
  let current = outputs[0];
  const tabsApi = initTabs({ tabs, panelFor: (t) => t._body, onSelect: (t) => {
    current = outputs.find((o) => o.key === t._key);
    headCopy.hidden = !current.copy; // the Explain tab has nothing to copy
    if (current.copy) headCopy.dataset.copyLabel = headCopy.textContent = current.copy;
    if (onTab) onTab(t._key);
    if (t._key === "explain" && explainOpen) explainOpen(); // choosing the Explain tab opens the explanation
  } });
  if (tabs.length === 1) tablist.hidden = true;

  // The header's Copy button (copies the tab that is showing) and the collapse toggle.
  // Collapsed state is shared by every block and remembered.
  headCopy.addEventListener("click", async () => {
    try { await copyToClipboard(areas[current.key].value, headCopy); toast(`${current.tab} copied`); }
    catch (e) { toast("Couldn't copy. Click inside the code box, press Ctrl+A to select it all, then press Ctrl+C."); }
    // copyToClipboard puts back the label it found; if the tab changed meanwhile, that label is stale.
    setTimeout(() => { if (!headCopy.classList.contains("copied")) headCopy.textContent = current.copy || headCopy.textContent; }, 1600);
  });
  const collapseBtn = el.querySelector(".collapse-btn");
  const setCollapsed = (collapsed) => {
    el.classList.toggle("is-collapsed", collapsed);
    collapseBtn.setAttribute("aria-expanded", String(!collapsed));
    collapseBtn.textContent = collapsed ? "▸" : "▾";
  };
  collapseBtn.addEventListener("click", () => {
    const collapsed = !el.classList.contains("is-collapsed");
    setPref("codeCollapsed", collapsed);
    document.querySelectorAll(".output-card").forEach((card) => card._setCollapsed && card._setCollapsed(collapsed));
  });
  el._setCollapsed = setCollapsed;
  setCollapsed(getPref("codeCollapsed", false));

  return {
    el,
    selectTab(key) { const t = tabs.find((x) => x._key === key); if (t) tabsApi.select(t); },
    // { html, secondary, warnings } from the generator; css/js are static.
    // The generator threw, so the code on screen is out of date. Say so instead of leaving it looking right.
    showProblem() {
      warningBox.textContent = "The code below is out of date. Something in this block couldn't be turned into code yet. Check the last box you changed.";
      warningBox.hidden = false;
    },
    update({ html, secondary, warnings = [], note = "" }) {
      areas.html.value = html;
      if (areas.secondary) areas.secondary.value = secondary;
      if (areas.css) areas.css.value = block.css;
      if (areas.js) areas.js.value = block.js;
      warningBox.textContent = warnings.join(" ");
      warningBox.hidden = warnings.length === 0;
      noteBox.textContent = note;
      noteBox.hidden = !note;
    },
  };
}
