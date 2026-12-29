// Puts the builder together: the template picker, then the workbench (outline, form, preview), with undo, autosave and project files.
import { createStore, pageFromFile } from "./store.js";
import { newPage, findNode, updateValues } from "../core/page.js";
import { numberChanges, renumberPage } from "../core/refs.js";
import { BLOCKS } from "../blocks/index.js";
import { renderFields } from "./fields.js";
import { buildSettings } from "./settings.js";
import { createOutline } from "./outline.js";
import { createLibrary } from "./library.js";
import { createPreview, TYPING_PAUSE } from "./preview.js";
import { createExport } from "./export.js";
import { drawPicker } from "./picker.js";
import { createTranslate } from "./translate.js";
import { createWelshImport } from "./import-welsh.js";
import { welshPageHtml } from "../translate/translate.js";
import { parseHtml } from "./html.js";
import { toast } from "./toast.js";
import { createImport } from "./import.js";

const releases = await (await fetch(new URL("../../releases.json", import.meta.url))).json();
const store = createStore();
const $ = (id) => document.getElementById(id);

const library = createLibrary();
const outline = createOutline($("outline"), store, library);
let fromPreview = false;
const selectFromPreview = (uid) => { fromPreview = true; store.select(uid); fromPreview = false; };
const preview = createPreview($("preview"), store, selectFromPreview, {
  onWindowChange(state) {
    if (state === "blocked") return toast("Your browser blocked the new window. Allow pop-ups for this site and try again, or keep using the preview beside the form.", { timeout: 10000 });
    document.body.classList.toggle("preview-popped", state);
    $("popout-bar").hidden = !state;
  },
});
$("popout-back").addEventListener("click", () => preview.bringBack());
$("popout-focus").addEventListener("click", () => preview.focusWindow());
document.querySelectorAll("[data-window-width]").forEach((b) => b.addEventListener("click", () => preview.resizeWindow(Number(b.dataset.windowWidth))));
const pageImport = createImport(store, { onOpened: () => showWorkbench() });
const exporter = createExport(store, releases, (where) => (where === "translate" ? setMode("translate") : (mode !== "edit" && setMode("edit"), store.select(where))));

let mode = "edit"; // "edit" or "translate"
// Typing in a box (the form, or a Welsh box) should not redraw the preview on every key: it redraws once, after a pause. Anything else
// (adding, moving, choosing from a list, ticking a box, undo) still shows straight away.
let lastKey = -Infinity;
const isTextBox = (el) => el instanceof Element && (el.matches("textarea, [contenteditable], .ql-editor") || (el.matches("input") && !/^(checkbox|radio|button|range|color|file|submit)$/.test(el.type)));
for (const type of ["keydown", "input"]) document.addEventListener(type, (e) => { if (isTextBox(e.target) && e.target.closest("#form, #translate")) lastKey = performance.now(); }, true);
const typing = () => performance.now() - lastKey < 500;

const welshImport = createWelshImport(store);
const translate = createTranslate($("translate"), store, { onImportWelsh: () => welshImport.open(), onChange: () => preview.schedule(typing() ? TYPING_PAUSE : undefined) });

function setMode(next) {
  mode = next;
  const wb = $("workbench");
  wb.classList.toggle("mode-translate", mode === "translate");
  $("outline").hidden = $("form-pane").hidden = mode === "translate";
  $("translate").hidden = mode !== "translate";
  $("get-code").hidden = mode === "translate";
  $("get-welsh-code").hidden = mode !== "translate";
  $("mode-edit").setAttribute("aria-pressed", String(mode === "edit"));
  $("mode-translate").setAttribute("aria-pressed", String(mode === "translate"));
  if (mode === "translate") { translate.draw(); preview.useHtml(() => welshPageHtml(store.page, { parse: parseHtml })); }
  else { preview.useHtml(null); drawForm(); outline.draw(); }
}
$("mode-edit").addEventListener("click", () => setMode("edit"));
$("mode-translate").addEventListener("click", () => setMode("translate"));
$("get-welsh-code").addEventListener("click", () => exporter.open({ welsh: true }));

let pickerTheme = "gwella";
const theme = () => store.page?.theme ?? pickerTheme;

// ---- views --------------------------------------------------------------------------------------------------------------
function showPicker({ canCancel = false } = {}) {
  if (mode !== "edit") setMode("edit");
  document.body.classList.add("view-picker");
  $("workbench").hidden = true;
  $("picker").hidden = false;
  drawPicker($("picker"), {
    theme: theme(),
    saved: null,
    canCancel,
    onPick: (id) => {
      const page = newPage(id, { theme: theme() });
      if (store.page) {
        store.apply(() => page, { source: "template" });
        store.select("page");
        toast("Started a new page.", { actionLabel: "Undo", onAction: () => store.undo() });
      } else store.open(page);
      showWorkbench();
      $("form-title").focus();
    },
    onCancel: showWorkbench,
    onLoadFile: () => $("file-input").click(),
  });
  paintTheme();
}

function showWorkbench() {
  document.body.classList.remove("view-picker");
  $("picker").hidden = true;
  $("workbench").hidden = false;
  paintAll();
  preview.render();
}

function drawForm() {
  const form = $("form");
  form.replaceChildren();
  if (store.selection === "page") {
    $("form-title").textContent = "Page settings";
    $("form-desc").textContent = "Everything about the page that is not a block.";
    form.append(buildSettings(store, releases));
    return;
  }
  const node = findNode(store.page, store.selection).node;
  const def = BLOCKS[node.type];
  $("form-title").textContent = def.label;
  $("form-desc").textContent = def.description;
  form.append(renderFields(def.fields.filter((f) => !f.hideOn?.includes(store.page.shell.preset)), node.values, (values) => store.apply((p) => {
    // Moving or removing a reference moves the [1] markers in the text with it, as one change (so Undo puts both back).
    const moved = node.type === "references" ? numberChanges(findNode(p, node.uid).node.values.items, values.items) : null;
    return updateValues(moved ? renumberPage(p, moved) : p, node.uid, values);
  }, { key: `block-${node.uid}`, source: "form" })));
}

function paintTheme() {
  document.documentElement.dataset.theme = theme();
  document.querySelectorAll("[data-theme-choice]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.themeChoice === theme())));
}
function paintButtons() {
  $("undo").disabled = !store.canUndo;
  $("redo").disabled = !store.canRedo;
}
function paintAll() {
  paintTheme();
  paintButtons();
  outline.draw();
  drawForm();
}

store.subscribe((type, detail) => {
  if (!store.page || document.body.classList.contains("view-picker")) return;
  if (mode === "translate") {
    if (type === "page") {
      paintTheme();
      paintButtons();
      if (!String(detail.source).startsWith("translate") || detail.source === "translate-split") translate.draw();
      preview.schedule(typing() ? TYPING_PAUSE : undefined);
    }
    return;
  }
  if (type === "selection") {
    outline.draw();
    drawForm();
    preview.highlight(!fromPreview);
  } else if (type === "page") {
    paintTheme();
    paintButtons();
    outline.draw();
    if (detail.source !== "form") drawForm();
    preview.schedule(typing() ? TYPING_PAUSE : undefined);
  }
});

// ---- top bar ------------------------------------------------------------------------------------------------------------
document.querySelectorAll("[data-theme-choice]").forEach((b) =>
  b.addEventListener("click", () => {
    if (store.page) store.apply((p) => ({ ...p, theme: b.dataset.themeChoice }), { source: "theme" });
    else { pickerTheme = b.dataset.themeChoice; showPicker(); }
    paintTheme();
  }),
);
$("undo").addEventListener("click", () => store.undo());
$("redo").addEventListener("click", () => store.redo());
$("get-code").addEventListener("click", () => exporter.open());
document.addEventListener("keydown", (e) => {
  if (!(e.ctrlKey || e.metaKey) || e.key.toLowerCase() !== "z" || !store.page) return;
  if (e.target.closest("input, textarea, select, [contenteditable]")) return; // those have their own undo
  e.preventDefault();
  e.shiftKey ? store.redo() : store.undo();
});

// ---- project files ------------------------------------------------------------------------------------------------------
$("save-file").addEventListener("click", () => {
  const name = (store.page.meta.title || "page").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "page";
  const a = Object.assign(document.createElement("a"), { href: URL.createObjectURL(new Blob([store.toFile()], { type: "application/json" })), download: `${name}.page.json` });
  a.click();
  URL.revokeObjectURL(a.href);
  $("menu-project").open = false;
  toast("Saved. The file is in your downloads.");
});
$("import-code-open").addEventListener("click", () => { $("menu-project").open = false; pageImport.open(); });
$("open-file").addEventListener("click", () => { $("menu-project").open = false; $("file-input").click(); });
$("file-input").addEventListener("change", async (e) => {
  const file = e.target.files[0];
  e.target.value = "";
  if (!file) return;
  try {
    const page = pageFromFile(await file.text());
    store.open(page);
    showWorkbench();
    toast(`Opened "${page.meta.title || "your page"}".`);
  } catch (err) {
    toast(err.message, { timeout: 10000 });
  }
});
$("new-page").addEventListener("click", () => { $("menu-project").open = false; showPicker({ canCancel: true }); });

// ---- start --------------------------------------------------------------------------------------------------------------
const saved = store.saved();
if (saved) {
  store.open(saved);
  showWorkbench();
  toast("Welcome back. Your page was saved in this browser.", { actionLabel: "Start a new page", onAction: () => showPicker({ canCancel: true }), timeout: 8000 });
} else showPicker();
