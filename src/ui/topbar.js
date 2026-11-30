// Header controls: base-code downloads, ToC toggle, project save/load, template link.
import { downloadText } from "../lib/dom.js";
import { BASE_JS, getBaseCSS, getBaseHTML } from "../base/index.js";
import { getTheme } from "./theme.js";
import { exportProject, importProject, checkProject, clearAll, getPref, setPref, onSaved, stashForUndo, takePendingUndo } from "./storage.js";
import { toast } from "./toast.js";

export function initTopbar() {
  const includeTocToggle = document.getElementById("include-toc-toggle");
  includeTocToggle.checked = getPref("includeToc", true);
  includeTocToggle.addEventListener("change", () => setPref("includeToc", includeTocToggle.checked));

  document.getElementById("download-html-btn").addEventListener("click", () => {
    const includeToc = includeTocToggle.checked;
    downloadText(includeToc ? "gwella-base-html.txt" : "gwella-base-html-no-toc.txt", getBaseHTML(includeToc, getTheme()));
  });
  document.getElementById("download-css-btn").addEventListener("click", () => {
    const includeToc = includeTocToggle.checked;
    downloadText(includeToc ? "gwella-base-css.txt" : "gwella-base-css-no-toc.txt", getBaseCSS(includeToc));
  });
  document.getElementById("download-js-btn").addEventListener("click", () => {
    downloadText("gwella-base-js.txt", BASE_JS);
  });

  // ---- project: save / load / reset ---------------------------------------
  const status = document.getElementById("save-status");
  onSaved((ok) => {
    status.textContent = ok
      ? "Saved in this browser at " + new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) + "."
      : "Couldn't save in this browser. Use “Save project to a file” so you don't lose your work.";
  });

  document.getElementById("save-project-btn").addEventListener("click", () => {
    downloadText("gwella-project.json", exportProject());
    toast("Project saved to a file");
  });

  const fileInput = document.getElementById("load-project-input");
  document.getElementById("load-project-btn").addEventListener("click", () => fileInput.click());
  fileInput.addEventListener("change", async () => {
    const file = fileInput.files[0];
    if (!file) return;
    const text = await file.text();
    fileInput.value = "";
    const problem = checkProject(text);
    if (problem) { toast(problem); return; }
    if (!confirm("Replace your current work with “" + file.name + "”? You can undo this straight afterwards.")) return;
    stashForUndo("Loaded “" + file.name + "”.");
    const error = importProject(text);
    if (error) { takePendingUndo(); toast(error); return; } // nothing was replaced, so there is nothing to undo
    location.reload(); // blocks reload their saved state from storage
  });

  document.getElementById("reset-all-btn").addEventListener("click", () => {
    if (!confirm("Clear everything and start again? This empties every block. You can undo this straight afterwards, but save a copy to a file first if you want to be safe.")) return;
    stashForUndo("Everything cleared.");
    clearAll();
    location.reload();
  });
}
