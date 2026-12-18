// The Get code dialog: the code to paste into the platform, and what the page still needs before it is published.
import { pageForPlatform } from "../core/serialize.js";
import { checkPage } from "../core/checks.js";
import { findNode } from "../core/page.js";
import { toast } from "./toast.js";

export function createExport(store, releases, onGo) {
  const dialog = document.createElement("dialog");
  dialog.className = "export";
  dialog.setAttribute("aria-labelledby", "export-title");
  dialog.innerHTML = `
    <form method="dialog" class="library-head"><h2 id="export-title">Get code</h2><button class="mini" value="close">Close</button></form>
    <div class="export-checks"></div>
    <p class="help export-how">Paste all of this into the page in the platform. It has the page's style and behaviour tags, then the page itself.</p>
    <label for="export-code" class="visually-hidden">The code to paste</label>
    <textarea id="export-code" class="code-box" readonly rows="12"></textarea>
    <div class="export-actions"><button type="button" class="btn-primary" data-act="copy">Copy the code</button><button type="button" class="btn-secondary" data-act="download">Download as a file</button></div>`;
  document.body.append(dialog);
  const area = dialog.querySelector("textarea");
  const checks = dialog.querySelector(".export-checks");

  const open = () => {
    const page = store.page;
    const problems = checkPage(page);
    checks.replaceChildren();
    const h = document.createElement("p");
    h.className = problems.length ? "export-warn" : "export-ok";
    h.textContent = problems.length ? `${problems.length} ${problems.length === 1 ? "thing needs" : "things need"} a look before you publish:` : "Nothing needs a look. This page is ready to publish.";
    checks.append(h);
    if (problems.length) {
      const ul = document.createElement("ul");
      for (const p of problems) {
        const li = document.createElement("li");
        const b = document.createElement("button");
        b.type = "button";
        b.className = "link-button";
        b.textContent = p.message;
        b.addEventListener("click", () => { dialog.close(); onGo(p.where === "page" || findNode(page, p.where) ? p.where : "page"); });
        li.append(b);
        ul.append(li);
      }
      checks.append(ul);
    }
    try { area.value = pageForPlatform(page, releases); } catch (e) { area.value = ""; checks.append(Object.assign(document.createElement("p"), { className: "export-warn", textContent: e.message })); }
    dialog.showModal();
  };

  dialog.querySelector('[data-act="copy"]').addEventListener("click", async () => {
    try { await navigator.clipboard.writeText(area.value); toast("Copied. Paste it into the page in the platform."); }
    catch { area.select(); toast("Press Ctrl+C (or Cmd+C) to copy the selected code."); }
  });
  dialog.querySelector('[data-act="download"]').addEventListener("click", () => {
    const a = Object.assign(document.createElement("a"), { href: URL.createObjectURL(new Blob([area.value], { type: "text/html" })), download: "page.html" });
    a.click();
    URL.revokeObjectURL(a.href);
  });
  return { open };
}
