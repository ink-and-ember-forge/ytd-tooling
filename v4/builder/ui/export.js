// The Get code dialog: the code to paste into the platform, and what the page still needs before it is published.
import { pageForPlatform } from "../core/serialize.js";
import { checkPage, stopsPublishing } from "../core/checks.js";
import { findNode } from "../core/page.js";
import { analyse, welshForPlatform } from "../translate/translate.js";
import { parseHtml } from "./html.js";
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

  const title = dialog.querySelector("#export-title");
  const how = dialog.querySelector(".export-how");
  let welshMode = false;

  // The Welsh page's checks: sentences with no Welsh stay in English, and a sentence whose tags don't match is left in English too.
  const welshProblems = (page) => {
    const a = analyse(page, { parse: parseHtml });
    const out = [];
    if (a.missing) out.push({ where: "translate", message: `${a.missing} ${a.missing === 1 ? "sentence has" : "sentences have"} no Welsh yet. ${a.missing === 1 ? "It stays" : "They stay"} in English on the Welsh page.` });
    if (a.problems) out.push({ where: "translate", message: `${a.problems} ${a.problems === 1 ? "sentence has" : "sentences have"} Welsh with tags that don't match the English. ${a.problems === 1 ? "It stays" : "They stay"} in English until fixed.` });
    return out;
  };

  const open = ({ welsh = false } = {}) => {
    welshMode = welsh;
    title.textContent = welsh ? "Get Welsh code" : "Get code";
    how.textContent = welsh
      ? "Paste all of this into the Welsh version of the page in the platform. It is the same page with the Welsh swapped in. The platform looks after the language switcher."
      : "Paste all of this into the page in the platform. It has the page's style and behaviour tags, then the page itself.";
    const page = store.page;
    const stops = stopsPublishing(page);
    const problems = stops.length ? stops : welsh ? welshProblems(page) : checkPage(page);
    checks.replaceChildren();
    const h = document.createElement("p");
    h.className = problems.length ? "export-warn" : "export-ok";
    h.textContent = stops.length ? `You can't get the code yet. Finish ${stops.length === 1 ? "this programme" : "these programmes"} first. Your work is still saved.` : problems.length ? `${problems.length} ${problems.length === 1 ? "thing needs" : "things need"} a look before you publish:` : welsh ? "Every sentence has Welsh. The Welsh page is ready to publish." : "Nothing needs a look. This page is ready to publish.";
    checks.append(h);
    if (problems.length) {
      const ul = document.createElement("ul");
      for (const p of problems) {
        const li = document.createElement("li");
        const b = document.createElement("button");
        b.type = "button";
        b.className = "link-button";
        b.textContent = p.message;
        b.addEventListener("click", () => { dialog.close(); onGo(p.where === "page" || p.where === "translate" || findNode(page, p.where) ? p.where : "page", { edit: stops.length > 0 }); });
        li.append(b);
        ul.append(li);
      }
      checks.append(ul);
    }
    for (const el of dialog.querySelectorAll(".export-how, #export-code, .export-actions")) el.hidden = stops.length > 0;
    if (stops.length) { area.value = ""; dialog.showModal(); return; }
    try { area.value = welsh ? welshForPlatform(page, releases, { parse: parseHtml }) : pageForPlatform(page, releases); } catch (e) { area.value = ""; checks.append(Object.assign(document.createElement("p"), { className: "export-warn", textContent: e.message })); }
    dialog.showModal();
  };

  dialog.querySelector('[data-act="copy"]').addEventListener("click", async () => {
    try { await navigator.clipboard.writeText(area.value); toast("Copied. Paste it into the page in the platform."); }
    catch { area.select(); toast("Press Ctrl+C (or Cmd+C) to copy the selected code."); }
  });
  dialog.querySelector('[data-act="download"]').addEventListener("click", () => {
    const a = Object.assign(document.createElement("a"), { href: URL.createObjectURL(new Blob([area.value], { type: "text/html" })), download: welshMode ? "page-cy.html" : "page.html" });
    a.click();
    URL.revokeObjectURL(a.href);
  });
  return { open };
}
