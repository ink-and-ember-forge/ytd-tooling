// "Open a page from its code": paste the HTML of a page that is already live, see what the builder makes of it, decide what to do with each
// part that does not fit the template, and open it as a page to edit. The reading is core/import.js; this is only the screen.
import { importPage } from "../core/import.js";
import { importWelsh } from "../translate/diff.js";
import { welshReport } from "./import-welsh.js";
import { SHELLS, FIXED } from "../core/shells.js";
import { parseHtml } from "./html.js";
import { toast } from "./toast.js";


const ASK = {
  lossy: [
    { id: "template", label: "Use the template's version", help: "You can edit it with the template's fields. It is written the template's way, so it may change a little (see Before and After)." },
    { id: "custom", label: "Keep it as it is (Custom code)", help: "The code stays exactly as it is, but you can only change it as code." },
  ],
  unreadable: [{ id: "custom", label: "Keep it as it is (Custom code)", help: "The code stays exactly as it is, but you can only change it as code." }],
};
const LEAVE = {
  blank: { id: "leave", label: "Start this section blank", help: "Use the template's empty section here. What the page had in it is left out." },
  remove: { id: "leave", label: "Leave it out", help: "It does not go into the page." },
};

const el = (tag, props = {}, ...kids) => {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...kids.filter((k) => k != null));
  return node;
};
const clip = (s, n = 3000) => (s.length > n ? `${s.slice(0, n)}\n… (cut short here)` : s);

export function createImport(store, { onOpened = () => {} } = {}) {
  const dialog = document.createElement("dialog");
  dialog.className = "import";
  dialog.id = "import-page";
  dialog.setAttribute("aria-labelledby", "import-title");
  dialog.innerHTML = `
    <form method="dialog" class="library-head"><h2 id="import-title">Open a page from its code</h2><button class="mini" value="close">Close</button></form>
    <div class="import-body">
      <div class="import-paste">
        <p class="help">Paste the code of a page that is already on the platform, starting at <code>&lt;div id="page-container"</code>. The builder reads it into blocks you can edit.</p>
        <label for="import-code">The page's code</label>
        <textarea id="import-code" class="code-box" rows="10" spellcheck="false"></textarea>
        <p class="import-error" role="alert" hidden></p>
        <label for="import-page-welsh">The Welsh version of this page (optional)</label>
        <p class="help">If you have the Welsh page too, paste it here. The Welsh is then kept with the page as it is now, before you edit anything, so that later edits to the English can show which Welsh needs checking. The builder takes the Welsh page to be an accurate translation of the English page and cannot check this.</p>
        <textarea id="import-page-welsh" class="code-box" rows="5" spellcheck="false" lang="cy"></textarea>
        <div class="export-actions"><button type="button" class="btn-primary" data-act="read">Read the page</button></div>
      </div>
      <div class="import-review" hidden></div>
    </div>`;
  document.body.append(dialog);
  const area = dialog.querySelector("#import-code");
  const welshArea = dialog.querySelector("#import-page-welsh");
  const errorBox = dialog.querySelector(".import-error");
  const paste = dialog.querySelector(".import-paste");
  const review = dialog.querySelector(".import-review");
  let container = null;
  let welshContainer = null; // the Welsh page, if one was pasted

  const fail = (message) => {
    errorBox.textContent = message;
    errorBox.hidden = false;
  };

  // The page-container in what was pasted (it may come with the style and script tags, or inside a whole document).
  const containerOf = (text) => parseHtml(text).querySelector("#page-container");

  const read = () => {
    errorBox.hidden = true;
    if (!area.value.trim()) return fail("Paste the page's code first.");
    container = containerOf(area.value);
    if (!container) return fail('I could not find the page in that. The code needs to include <div id="page-container" …>, and everything inside it.');
    welshContainer = null;
    if (welshArea.value.trim()) {
      welshContainer = containerOf(welshArea.value);
      if (!welshContainer) return fail('I could not find the Welsh page in what you pasted in the Welsh box. The code needs to include <div id="page-container" …>, and everything inside it. Leave the box empty to open the English page without Welsh.');
    }
    let result;
    try {
      result = importPage(container, { parse: parseHtml });
    } catch (e) {
      return fail("I could not read that page. Check that you pasted all of it, to the end.");
    }
    if (!result.ok) return fail(`I could not open this page. ${result.reason}`);
    showReview(result);
  };

  const choicesFrom = () => {
    const out = {};
    review.querySelectorAll("fieldset[data-id]").forEach((f) => {
      out[f.dataset.id] = f.querySelector("input:checked")?.value;
    });
    return out;
  };

  const showReview = (result) => {
    paste.hidden = true;
    review.hidden = false;
    review.replaceChildren();
    const blocks = Object.values(result.blocks).reduce((a, b) => a + b, 0);
    const name = (SHELLS[result.page.shell.preset] ?? FIXED[result.page.shell.preset]).label;
    review.append(el("p", {}, el("strong", { textContent: result.page.meta.title || "(no title)" }), ` opens with the "${name}" template. The builder found ${blocks} blocks in it.`));
    if (result.same && !result.problems.length) review.append(el("p", { className: "import-ok", textContent: "✓ This page comes back identical. Opening it and getting the code again changes nothing." }));
    else if (!result.problems.length) review.append(el("p", { className: "import-note", textContent: "The blocks come back as they are. A few small details around them would be written slightly differently." }));
    else review.append(el("p", { className: "import-note", textContent: `${result.problems.length} ${result.problems.length === 1 ? "part does" : "parts do"} not fit the template exactly. Choose what to do with ${result.problems.length === 1 ? "it" : "each one"}.` }));

    // Follows the choices below: what would not be in the page once it is opened.
    const lostBox = el("p", { className: "import-note import-lost" });
    lostBox.setAttribute("role", "status");
    const showLost = (lost) => {
      lostBox.hidden = !lost.length;
      lostBox.textContent = `This would be left out of the page: ${clip(lost.join(" "), 500)}. Check the code, or keep a copy of it, before you open the page.`;
    };
    review.append(lostBox);
    const recheck = () => showLost(importPage(container, { parse: parseHtml, choices: choicesFrom() }).lost);

    result.problems.forEach((p, i) => {
      const options = [...ASK[p.kind], LEAVE[p.leave]];
      const chosen = p.kind === "lossy" ? "template" : "custom";
      const set = el("fieldset", { className: "import-problem" });
      set.dataset.id = p.id;
      set.append(el("legend", { textContent: `Part ${i + 1}: ${p.label ?? "Something the template has no block for"}` }));
      set.append(el("p", { className: "help", textContent: `${p.reason} It starts with: "${p.text || p.tag}"` }));
      options.forEach((o) => {
        const id = `${p.id}-${o.id}`;
        const input = el("input", { type: "radio", name: p.id, value: o.id, id, checked: o.id === chosen });
        set.append(el("div", { className: "import-option" }, input, el("label", { htmlFor: id, textContent: o.label }), el("p", { className: "help", textContent: o.help })));
      });
      const show = el("details", {}, el("summary", { textContent: p.after ? "Before and after" : "The code" }), el("p", { className: "help", textContent: "Before (what is on the page now):" }), el("pre", { className: "import-code", textContent: clip(p.before) }));
      if (p.after) show.append(el("p", { className: "help", textContent: "After (what the template would write):" }), el("pre", { className: "import-code", textContent: clip(p.after) }));
      set.append(show);
      review.append(set);
    });

    review.onchange = recheck;
    // The Welsh is paired with the page as it will open, so it follows the choices above.
    if (welshContainer) {
      const welshBox = el("div", { className: "import-welsh-result" });
      review.append(el("h3", { textContent: "The Welsh page" }), welshBox);
      const pairWelsh = () => {
        const mine = importPage(container, { parse: parseHtml, choices: choicesFrom() });
        const paired = importWelsh(mine.page, welshContainer, { parse: parseHtml });
        welshBox.replaceChildren();
        if (paired.error) welshBox.append(el("p", { className: "import-error", textContent: `${paired.error} The page will open without Welsh.` }));
        else welshBox.append(...welshReport(paired.report));
        return paired.error ? null : paired.page;
      };
      pairWelsh();
      review.onchange = () => { recheck(); pairWelsh(); };
    }

    review.append(el("p", { className: "help", textContent: "Opening this replaces the page you are working on. To keep that one, use Project, then Save to a file, first." }));
    const actions = el("div", { className: "export-actions" });
    const open = el("button", { type: "button", className: "btn-primary", textContent: "Open the page" });
    const back = el("button", { type: "button", className: "btn-secondary", textContent: "Back" });
    open.addEventListener("click", () => {
      const final = importPage(container, { parse: parseHtml, choices: choicesFrom() });
      const withWelsh = welshContainer ? importWelsh(final.page, welshContainer, { parse: parseHtml }) : null;
      store.open(withWelsh && !withWelsh.error ? withWelsh.page : final.page);
      dialog.close();
      onOpened();
      toast(`Opened "${final.page.meta.title || "your page"}"${withWelsh && !withWelsh.error ? " with its Welsh" : ""}.`);
    });
    back.addEventListener("click", () => {
      review.hidden = true;
      paste.hidden = false;
    });
    actions.append(open, back);
    review.append(actions);
    recheck(); // once the choices are on the screen
  };

  dialog.querySelector('[data-act="read"]').addEventListener("click", read);
  return {
    open() {
      paste.hidden = false;
      review.hidden = true;
      errorBox.hidden = true;
      dialog.showModal();
      area.focus();
    },
  };
}
