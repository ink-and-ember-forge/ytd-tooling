// One block's tab: a form on the left; on the right a sticky live preview and
// the buttons for the generated code (Copy HTML, and Get code, which opens all of it in a lightbox). Everything updates as you type; there is no Generate step.
// The form is autosaved to the browser and can be reset (with Undo).
import { buildField, collectValue } from "./fields.js";
import { getTheme, onThemeChange } from "./theme.js";
import { buildPreviewDoc } from "../lib/preview-doc.js";
import { BASE_CSS } from "../base/index.js";
import { createPreview } from "./preview.js";
import { createCodeDialog } from "./code-dialog.js";
import { validateForm } from "./validation.js";
import { snapshotForm, restoreForm } from "./form-state.js";
import { getBlockState, setBlockState, clearBlockState, debounce, registerFlush } from "./storage.js";
import { toast } from "./toast.js";
import { initSplitter } from "./splitter.js";
import { openOnly } from "./list-actions.js";
import { findControl, reveal } from "./pick.js";
import { openGuide } from "./guide-dialog.js";
import { createExplainPanel } from "./explain-panel.js";
import { createChunkExplainPanel } from "./chunk-explain-panel.js";

export function buildBlockPanel(block) {
  const panel = document.createElement("div");
  panel.className = "panel";
  panel.id = "panel-" + block.id;

  panel.innerHTML = `
    <div class="panel-head">
      <div>
        <h2 class="panel-title"></h2>
        <p class="panel-desc"></p>
      </div>
      <div class="panel-actions">
        <button type="button" class="jump-preview-btn">↓ Jump to preview</button>
        <button type="button" class="guide-btn" hidden>ⓘ How it works</button>
        <button type="button" class="reset-btn">Reset this block</button>
      </div>
    </div>
    <div class="panel-grid">
      <div class="panel-form"></div>
      <div class="panel-split" role="separator" aria-orientation="vertical" tabindex="0"
        aria-label="Resize the preview. Use the left and right arrow keys, or double-click to reset."
        title="Drag to resize the preview (double-click to reset)"></div>
      <div class="panel-side"></div>
    </div>`;
  panel.querySelector(".panel-title").textContent = block.tabLabel || block.label;
  const desc = panel.querySelector(".panel-desc");
  desc.textContent = block.description || "";
  // The description is cut short to two lines. A real button (not a click on the text) opens it,
  // so it works with the keyboard and screen readers, and is only shown when there is more to read.
  const descToggle = document.createElement("button");
  descToggle.type = "button";
  descToggle.className = "desc-toggle";
  descToggle.setAttribute("aria-expanded", "false");
  descToggle.textContent = "Show more";
  desc.after(descToggle);
  descToggle.addEventListener("click", () => {
    const open = desc.classList.toggle("is-open");
    descToggle.setAttribute("aria-expanded", String(open));
    descToggle.textContent = open ? "Show less" : "Show more";
  });
  const checkDesc = () => { descToggle.hidden = !desc.classList.contains("is-open") && desc.scrollHeight <= desc.clientHeight + 1; };
  new ResizeObserver(checkDesc).observe(desc);
  const formCol = panel.querySelector(".panel-form");
  const sideCol = panel.querySelector(".panel-side");
  initSplitter(panel.querySelector(".panel-split"), panel.querySelector(".panel-grid"));

  // The code lives in the Get code lightbox. Blocks with an explain.json show it annotated, with the
  // explanation beside it.
  const explainPanel = block.explain ? createExplainPanel(block) : null;
  // The CSS and JS explainers can send you to the part of the HTML a rule styles.
  const jump = (elementNumber) => { code.open("html"); explainPanel.select(elementNumber); };
  const explainCss = block.explain && block.explain.css ? createChunkExplainPanel(block, "css", { onJump: jump }) : null;
  const explainJs = block.explain && block.explain.js ? createChunkExplainPanel(block, "js") : null;
  const code = createCodeDialog(block, { explain: explainPanel, explainCss, explainJs });
  panel.appendChild(code.el);

  // Click-to-edit: clicking something in the preview reveals the field that produced it.
  const preview = createPreview(block.tabLabel || block.label, {
    resolve: (el, pageRoot) => findControl(el, formCol, pageRoot),
    onPick: reveal,
    onCopy: (button) => code.copyHtml(button),
    onGetCode: () => code.open(),
    extras: code.extras,
  });
  sideCol.append(preview.el);
  // On a narrow window the form comes first and the preview below it: one button goes down, one comes back up.
  panel.querySelector(".jump-preview-btn").addEventListener("click", () => sideCol.scrollIntoView({ behavior: "smooth", block: "start" }));
  const backBtn = document.createElement("button");
  backBtn.type = "button";
  backBtn.className = "jump-form-btn";
  backBtn.textContent = "↑ Back to the form";
  backBtn.addEventListener("click", () => formCol.scrollIntoView({ behavior: "smooth", block: "start" }));
  sideCol.appendChild(backBtn);

  const fieldEls = block.fields.map((field) => {
    const el = buildField(field);
    formCol.appendChild(el);
    return el;
  });

  // "How it works" opens in a lightbox, from a button that is always in view in the panel header.
  if (block.guide) {
    const guideBtn = panel.querySelector(".guide-btn");
    guideBtn.hidden = false;
    guideBtn.addEventListener("click", () => openGuide(block.tabLabel || block.label, block.guide,
      explainPanel ? { onExplore: () => code.open("html") } : {}));
  }

  let restoring = true; // suppress refreshes while loading saved state
  const defaults = snapshotForm(fieldEls);

  const collect = () => {
    const values = {};
    block.fields.forEach((field, i) => { values[field.id] = collectValue(fieldEls[i], field); });
    return values;
  };

  const save = debounce(() => setBlockState(block.id, snapshotForm(fieldEls)), 400);
  registerFlush(save.flush); // the last edit is saved even if the tab is closed straight away
  const showPreview = debounce((html) => preview.setDoc(html), 120);

  function refresh() {
    if (restoring) return;
    validateForm(formCol);
    try {
      const values = collect();
      const html = block.generateHTML(values);
      code.update({
        html,
        secondary: block.secondaryHTML ? block.secondaryHTML.generate(values) : null,
      });
      preview.setWarning((block.warnings ? block.warnings(values) : []).join(" "));
      if (explainPanel) explainPanel.update(html);
      showPreview(buildPreviewDoc(block, html, block.css, block.js, getTheme(), BASE_CSS));
    } catch (err) {
      // A field mid-edit (e.g. an incomplete media URL) shouldn't break the tool, and the next keystroke
      // will try again. But the code on screen is now out of date, so say so (and log it for developers).
      console.error("Block " + block.id + " could not build its code:", err);
      preview.setWarning("The code is out of date. Something in this block couldn't be turned into code yet. Check the last box you changed.");
    }
  }

  const onEdit = () => { refresh(); if (!restoring) save(); };
  panel.addEventListener("input", onEdit);
  panel.addEventListener("change", onEdit);
  fieldEls.forEach((el) => { if (el._quillInstance) el._quillInstance.on("text-change", onEdit); });
  onThemeChange(refresh);

  // After loading saved state (or resetting), open just the first item of each list.
  const openFirstItems = () => formCol.querySelectorAll(".item-cards").forEach((c) => {
    const first = c.querySelector(".item-card");
    if (first) openOnly(c, first);
  });

  // Load saved state, then render once.
  const saved = getBlockState(block.id);
  if (saved && !restoreForm(fieldEls, saved)) {
    toast("Your saved work for " + (block.tabLabel || block.label) + " couldn't be put back, because the builder has changed since you saved it. Your old work is kept until you type something new.", { actionLabel: "OK", onAction: () => {}, timeout: 15000 });
  }
  openFirstItems();
  restoring = false;
  refresh();

  panel.querySelector(".reset-btn").addEventListener("click", () => {
    const before = snapshotForm(fieldEls);
    restoring = true;
    restoreForm(fieldEls, defaults);
    openFirstItems();
    restoring = false;
    clearBlockState(block.id);
    refresh();
    toast("Block reset", {
      actionLabel: "Undo",
      onAction: () => {
        restoring = true;
        restoreForm(fieldEls, before);
        openFirstItems();
        restoring = false;
        refresh();
        setBlockState(block.id, before);
      },
    });
  });

  return panel;
}
