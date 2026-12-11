// The "Get code" lightbox: all the code for one block, in one place.
//
// Tabs: HTML, then (when the block has them) Contents list, CSS and JS. Each tab says where it is pasted
// and has its own Copy button in the header (there is deliberately no "copy everything": the pieces are
// pasted in different places, so one combined blob would be wrong everywhere).
//
// When the block has an explain.json, the HTML, CSS and JS tabs show the annotated code with the explanation beside it
// (explain-panel.js builds that; we only place it). Without one, the HTML tab is the plain code, full width.
//
// The dialog is added inside the block's own panel, so everything about one block stays together.
import { initTabs } from "./tabs.js";
import { copyToClipboard } from "../lib/dom.js";
import { toast } from "./toast.js";

// `explain` (optional): the HTML explain panel; its `el` goes on the HTML tab.
// `explainCss`, `explainJs` (optional): the same for the CSS and JS tabs.
export function createCodeDialog(block, { explain, explainCss, explainJs } = {}) {
  const panels = { html: explain, css: explainCss, js: explainJs };
  const name = block.tabLabel || block.label;
  const outputs = [
    { key: "html", tab: "HTML", copy: "Copy HTML", heading: block.htmlOutputLabel || "Code for this block. Paste it into the main part of your page (.content-body)." },
  ];
  if (block.secondaryHTML) {
    outputs.push({ key: "secondary", tab: "Contents list", copy: "Copy contents list", heading: block.secondaryHTML.label });
  }
  if (block.css) {
    outputs.push({ key: "css", tab: "CSS", copy: "Copy CSS", heading: "Style code (CSS) for this block. Paste it inside the #page-container { } part of your page's CSS.",
      note: "Paste this once for each page, the first time you use this block on it. If you use the same block again on that page, you only need its HTML. This only styles this one block: the styles for the rest of the page come from the Base CSS you already pasted in." });
  }
  if (block.js) {
    outputs.push({ key: "js", tab: "JS", copy: "Copy JS", heading: "Behaviour code (JS) for this block. Paste it inside the script that came with your Base JS.",
      note: "Don't add your own <script> tags. Paste this inside the script you already have from Base JS. You only need it once, even if you use this block many times on a page." });
  }

  // What the block needs besides its HTML, for the badge on the Get code button.
  const extras = outputs.slice(1).map((o) => (o.key === "secondary" ? "contents list" : o.tab)).join(", ");

  const dialog = document.createElement("dialog");
  dialog.id = "code-dialog-" + block.id;
  dialog.className = "code-dialog";
  const titleId = "code-dialog-title-" + block.id;
  dialog.setAttribute("aria-labelledby", titleId);
  dialog.innerHTML = `
    <div class="code-dialog-card">
      <header class="code-dialog-head">
        <h2 id="${titleId}"></h2>
        <div class="code-dialog-tools">
          <button type="button" class="primary-btn head-copy" data-copy-label="Copy HTML">Copy HTML</button>
          <button type="button" class="code-dialog-close" aria-label="Close">×</button>
        </div>
      </header>
      <div class="code-dialog-body">
        <div class="output-tabs" role="tablist" aria-label="Code type"></div>
        <div class="output-bodies"></div>
      </div>
    </div>`;
  dialog.querySelector("h2").textContent = "Code for " + name;
  const tablist = dialog.querySelector(".output-tabs");
  const bodies = dialog.querySelector(".output-bodies");
  const areas = {};

  outputs.forEach((o) => {
    const tab = document.createElement("button");
    tab.type = "button";
    tab.className = "output-tab";
    tab.textContent = o.tab;
    tab._key = o.key;
    tablist.appendChild(tab);

    const body = document.createElement("div");
    body.className = "output-body";
    body.id = `out-${block.id}-${o.key}`;
    const explained = panels[o.key];
    body.innerHTML = `
      <p class="output-heading"></p>
      <div class="output-wrap"><textarea rows="8" readonly spellcheck="false"></textarea></div>
      ${o.note ? `<p class="note"></p>` : ""}`;
    body.querySelector(".output-heading").textContent = o.heading;
    if (o.note) body.querySelector(".note").textContent = o.note;
    const area = body.querySelector("textarea");
    area.setAttribute("aria-label", o.heading);
    if (explained) {
      // The annotated code replaces the plain box. The box stays (hidden) so Copy has the exact text.
      body.classList.add("output-body--explain");
      body.querySelector(".output-wrap").hidden = true;
      body.insertBefore(explained.el, body.querySelector(".output-wrap"));
    }
    bodies.appendChild(body);
    areas[o.key] = area;
    tab._body = body;
  });

  const tabs = Array.from(tablist.children);
  if (tabs.length === 1) tablist.hidden = true;
  const headCopy = dialog.querySelector(".head-copy");
  let current = outputs[0];
  const tabsApi = initTabs({ tabs, panelFor: (t) => t._body, onSelect: (t) => {
    current = outputs.find((o) => o.key === t._key);
    headCopy.dataset.copyLabel = headCopy.textContent = current.copy;
    if (dialog.open && panels[current.key]) panels[current.key].focusCode(); // so the arrow keys scroll the code
  } });

  async function copyText(text, label, button) {
    try { await copyToClipboard(text, button); toast(`${label} copied`); }
    catch (e) { toast("Couldn't copy. Click inside the code box, press Ctrl+A to select it all, then press Ctrl+C."); }
  }
  headCopy.addEventListener("click", async () => {
    await copyText(areas[current.key].value, current.tab, headCopy);
    // copyToClipboard puts back the label it found; if the tab changed meanwhile, that label is stale.
    setTimeout(() => { if (!headCopy.classList.contains("copied")) headCopy.textContent = current.copy; }, 1600);
  });

  dialog.querySelector(".code-dialog-close").addEventListener("click", () => dialog.close());
  dialog.addEventListener("click", (e) => { if (e.target === dialog) dialog.close(); }); // a click on the backdrop
  dialog.addEventListener("close", () => Object.values(panels).forEach((p) => p && p.clearHover())); // the pointer has gone: nothing is hovered any more

  return {
    el: dialog,
    extras,
    // Open the lightbox, on a tab if one is asked for ("html", "css"...).
    open(key) {
      if (key) { const t = tabs.find((x) => x._key === key); if (t) tabsApi.select(t); }
      if (dialog.open) return;
      if (typeof dialog.showModal === "function") dialog.showModal();
      else dialog.setAttribute("open", ""); // very old browsers: shown, but not modal
      if (panels[current.key]) panels[current.key].focusCode(); // so the arrow keys and Page Down scroll the code
    },
    // The Copy HTML button on the main page.
    copyHtml(button) { return copyText(areas.html.value, "HTML", button); },
    html: () => areas.html.value,
    // { html, secondary } from the generator; css and js are static.
    update({ html, secondary }) {
      areas.html.value = html;
      if (areas.secondary) areas.secondary.value = secondary;
      if (areas.css) areas.css.value = block.css;
      if (areas.js) areas.js.value = block.js;
      if (explainCss) explainCss.update(html);
    },
  };
}
