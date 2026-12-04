// One block's tab: a form on the left; on the right a sticky live preview and
// the generated code. Everything updates as you type; there is no Generate step.
// The form is autosaved to the browser and can be reset (with Undo).
import { buildField, collectValue } from "./fields.js";
import { getTheme, onThemeChange } from "./theme.js";
import { buildPreviewDoc } from "../lib/preview-doc.js";
import { BASE_CSS } from "../base/index.js";
import { createPreview } from "./preview.js";
import { createOutputPanel } from "./output-panel.js";
import { validateForm } from "./validation.js";
import { snapshotForm, restoreForm } from "./form-state.js";
import { getBlockState, setBlockState, clearBlockState, debounce, registerFlush } from "./storage.js";
import { toast } from "./toast.js";
import { initSplitter } from "./splitter.js";
import { openOnly } from "./list-actions.js";
import { findControl, reveal } from "./pick.js";
import { openGuide } from "./guide-dialog.js";
import { createExplainPanel } from "./explain-panel.js";
import { headingAdvice } from "../lib/headings.js";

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
        <button type="button" class="jump-preview-btn">↑ Jump to preview</button>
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

  // Blocks with an explain.json get an Explain tab (their own code, annotated) and an X-ray
  // on the preview. The three pieces talk to each other through these callbacks.
  let preview, output;
  const explainPanel = block.explain
    ? createExplainPanel(block, { onHighlight: (selected, over) => preview && preview.highlight(selected, over) })
    : null;

  // Click-to-edit: clicking something in the preview reveals the field that produced it
  // (while X-ray is on, clicking explains instead).
  preview = createPreview(block.tabLabel || block.label, {
    resolve: (el, pageRoot) => findControl(el, formCol, pageRoot),
    onPick: reveal,
    xray: explainPanel ? { onHover: (i) => explainPanel.hover(i), onSelect: (i) => { explainPanel.select(i); explainPanel.openLarge(); } } : null,
  });
  output = createOutputPanel(block, {
    explainOpen: explainPanel && (() => explainPanel.openLarge()),
    // The Explain tab switches the X-ray on (numbers on the preview); leaving it switches X-ray off.
    onTab: (key) => {
      if (explainPanel && preview) preview.setXray(key === "explain");
    },
  });
  sideCol.append(preview.el, output.el);
  panel.querySelector(".jump-preview-btn").addEventListener("click", () => sideCol.scrollIntoView({ behavior: "smooth", block: "start" }));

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
      explainPanel ? { onExplore: () => output.selectTab("explain") } : {}));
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
  const showPreview = debounce((html, model) => preview.setDoc(html, model), 120);

  function refresh() {
    if (restoring) return;
    validateForm(formCol);
    try {
      const values = collect();
      const html = block.generateHTML(values);
      const heads = headingAdvice(html);
      output.update({
        html,
        secondary: block.secondaryHTML ? block.secondaryHTML.generate(values) : null,
        warnings: [...(block.warnings ? block.warnings(values) : []), ...heads.warnings],
        note: heads.note,
      });
      const model = explainPanel ? explainPanel.update(html) : null;
      showPreview(buildPreviewDoc(block, html, block.css, block.js, getTheme(), BASE_CSS), model);
    } catch (err) {
      // A field mid-edit (e.g. an incomplete media URL) shouldn't break the tool, and the next keystroke
      // will try again. But the code on screen is now out of date, so say so (and log it for developers).
      console.error("Block " + block.id + " could not build its code:", err);
      output.showProblem();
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
