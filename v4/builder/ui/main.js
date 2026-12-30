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
import { createUpload } from "./upload.js";
import { createExplain } from "./explain.js";
import { welshPageHtml } from "../translate/translate.js";
import { parseHtml } from "./html.js";
import { toast } from "./toast.js";
import { askToContinue, isNewDay } from "./welcome.js";
import { createImport } from "./import.js";
import { createProgrammeWindow } from "./programme-window.js";
import { missingFromProgramme } from "../core/checks.js";
import { setFooters } from "../core/footer.js";
import { initDeveloperMode } from "../../../src/ui/developer.js";

const releases = await (await fetch(new URL("../../releases.json", import.meta.url))).json();
// The published footers, so that the preview and the code from "Get code" carry the current one.
const footers = {};
const footerPublished = (name, data) => { footers[name] = data; setFooters(footers); };
await Promise.all(["gwella", "ytydysgu"].map(async (name) => {
  try {
    const response = await fetch(new URL(`../../footer/${name}.json`, import.meta.url), { cache: "no-cache" });
    if (response.ok) footerPublished(name, await response.json());
  } catch { /* the pages fetch it themselves; only the copy inside the code is missing */ }
}));
const store = createStore();
const $ = (id) => document.getElementById(id);
$("link-v3").hidden = !initDeveloperMode(); // version 3 is offered to developers only (?dev on the address)

const library = createLibrary();
// Back from the window: show the side panel afresh and put the keyboard on its button.
const programmeWindow = createProgrammeWindow(store, {
  onClose: (uid) => {
    if (store.selection !== uid || mode !== "edit") return;
    drawForm();
    $("edit-programme")?.focus();
  },
});
const editProgramme = (uid) => programmeWindow.open(uid);
const outline = createOutline($("outline"), store, library, { onEditProgramme: editProgramme });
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
const exporter = createExport(store, releases, (where, { edit } = {}) => {
  if (where === "translate") return setMode("translate");
  if (mode !== "edit") setMode("edit");
  store.select(where);
  if (edit) editProgramme(where);
});

let mode = "edit"; // "edit" or "translate"
// Typing in a box (the form, or a Welsh box) should not redraw the preview on every key: it redraws once, after a pause. Anything else
// (adding, moving, choosing from a list, ticking a box, undo) still shows straight away.
let lastKey = -Infinity;
const isTextBox = (el) => el instanceof Element && (el.matches("textarea, [contenteditable], .ql-editor") || (el.matches("input") && !/^(checkbox|radio|button|range|color|file|submit)$/.test(el.type)));
for (const type of ["keydown", "input"]) document.addEventListener(type, (e) => { if (isTextBox(e.target) && e.target.closest("#form, #translate, .programme-window")) lastKey = performance.now(); }, true);
const typing = () => performance.now() - lastKey < 500;

const welshImport = createWelshImport(store);
const upload = createUpload(store);
const explain = createExplain(store);
const translate = createTranslate($("translate"), store, { onImportWelsh: () => welshImport.open(), onUpload: () => upload.open(), onChange: () => preview.schedule(typing() ? TYPING_PAUSE : undefined) });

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
  if (node.type === "pathway") return form.append(programmeSummary(node));
  form.append(renderFields(def.fields, node.values, (values) => store.apply((p) => {
    // Moving or removing a reference moves the [1] markers in the text with it, as one change (so Undo puts both back).
    const moved = node.type === "references" ? numberChanges(findNode(p, node.uid).node.values.items, values.items) : null;
    return updateValues(moved ? renumberPage(p, moved) : p, node.uid, values);
  }, { key: `block-${node.uid}`, source: "form" })));
}

// A programme is edited in its own window; here is its name, what it still needs, and the way in.
function programmeSummary(node) {
  const missing = missingFromProgramme(node.values, { hub: !!store.page.hub });
  const wrap = Object.assign(document.createElement("div"), { className: "programme-summary" });
  wrap.append(
    Object.assign(document.createElement("h3"), { textContent: node.values.title || "A programme with no title" }),
    Object.assign(document.createElement("p"), { textContent: missing.length ? `Still to add: ${missing.join(", ")}.` : "Everything needed is filled in." }),
    Object.assign(document.createElement("button"), { type: "button", id: "edit-programme", className: "btn-primary", textContent: "Edit programme", onclick: () => editProgramme(node.uid) }),
  );
  return wrap;
}

function paintTheme() {
  document.documentElement.dataset.theme = theme();
  $("edit-footer").href = `footer.html?theme=${theme()}`;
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
$("explain-open").addEventListener("click", () => { $("menu-project").open = false; explain.open(); });
document.addEventListener("keydown", (e) => {
  if (!(e.ctrlKey || e.metaKey) || e.key.toLowerCase() !== "z" || !store.page) return;
  if (e.target.closest("input, textarea, select, [contenteditable]")) return; // those have their own undo
  e.preventDefault();
  e.shiftKey ? store.redo() : store.undo();
});

// ---- project files ------------------------------------------------------------------------------------------------------
function saveToFile(page = store.page) {
  const name = (page.meta.title || "page").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "page";
  const a = Object.assign(document.createElement("a"), { href: URL.createObjectURL(new Blob([store.toFile(page)], { type: "application/json" })), download: `${name}.page.json` });
  a.click();
  URL.revokeObjectURL(a.href);
  $("menu-project").open = false;
  toast("Saved. The file is in your downloads.");
}
$("save-file").addEventListener("click", () => saveToFile());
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
const resume = () => { store.open(saved); showWorkbench(); };
if (!saved) showPicker();
else if (isNewDay(store.savedAt())) {
  // the page is not opened until they answer, so that reloading asks again
  askToContinue({
    title: saved.meta?.title?.replace(/<[^>]*>/g, "").trim(),
    savedAt: store.savedAt(),
    onContinue: resume,
    onNew: () => { resume(); showPicker({ canCancel: true }); },
    onSave: () => saveToFile(saved), // without opening it, so the question is still unanswered
  });
} else {
  resume();
  toast("Welcome back. Your page was saved in this browser.", { actionLabel: "Start a new page", onAction: () => showPicker({ canCancel: true }), timeout: 8000 });
}
