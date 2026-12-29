// "Import the Welsh page": paste the code of the Welsh version of the page being edited. Its Welsh is paired with the English sentence by
// sentence and kept with the page, along with the English it was written for, so that later edits to the English can be pointed out.
// The reading is translate/diff.js; this is only the screen.
import { importWelsh } from "../translate/diff.js";
import { parseHtml } from "./html.js";
import { toast } from "./toast.js";

const el = (tag, props = {}, ...kids) => {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...kids.filter((k) => k != null));
  return node;
};
const SHOWN = 12;

// The lines that say how a Welsh page was paired: what lined up, and every part that did not. Shared with "Open a page from its code".
export function welshReport(r) {
  const list = (summary, items, show) => {
    if (!items.length) return null;
    const more = items.length > SHOWN ? el("li", { textContent: `… and ${items.length - SHOWN} more` }) : null;
    return el("details", {}, el("summary", { textContent: summary }), el("ul", { className: "import-list" }, ...items.slice(0, SHOWN).map((x) => el("li", {}, show(x))), more));
  };
  const out = [];
  out.push(el("p", {}, el("strong", { textContent: `${r.paired} ${r.paired === 1 ? "sentence" : "sentences"}` }), " have their Welsh from the Welsh page."));
  if (r.links) out.push(el("p", {}, el("strong", { textContent: `${r.links} Welsh ${r.links === 1 ? "web address" : "web addresses"}` }), " will be used in place of the English."));
  if (r.unsure) out.push(el("p", { className: "import-note", textContent: `${r.unsure} ${r.unsure === 1 ? "sentence is" : "sentences are"} marked “Please check”, because the builder is not certain. Look at ${r.unsure === 1 ? "it" : "them"} in the Welsh view.` }));
  const trouble = r.clashes.length + r.noWelsh.length + r.noEnglish.length + r.linkClashes.length + r.brokenLinks.length;
  if (!trouble && !r.kept && !r.differs.length) out.push(el("p", { className: "import-ok", textContent: "✓ The two pages line up sentence for sentence." }));
  const parts = [
    list(`${r.brokenLinks.length} Welsh web ${r.brokenLinks.length === 1 ? "address looks" : "addresses look"} broken: check before publishing`, r.brokenLinks, (x) => x),
    list(`${r.linkClashes.length} English web ${r.linkClashes.length === 1 ? "address has" : "addresses have"} two different Welsh ones (the first is kept)`, r.linkClashes, (c) => `${c.english} (kept: ${c.kept}; not used: ${c.other})`),
    r.kept ? el("p", { className: "help", textContent: `${r.kept} ${r.kept === 1 ? "paragraph has" : "paragraphs have"} a different number of sentences in Welsh, so ${r.kept === 1 ? "it is" : "they are"} kept as one piece (you can split ${r.kept === 1 ? "it" : "them"} again in the Welsh view).` }) : null,
    list(`${r.noWelsh.length} English ${r.noWelsh.length === 1 ? "part has" : "parts have"} nothing to pair with in the Welsh page`, r.noWelsh, (x) => x),
    list(`${r.noEnglish.length} Welsh ${r.noEnglish.length === 1 ? "part has" : "parts have"} nothing to pair with in the English page`, r.noEnglish, (x) => x),
    list(`${r.clashes.length} English ${r.clashes.length === 1 ? "sentence has" : "sentences have"} two different Welsh in this page (the first is kept)`, r.clashes, (c) => `${c.english} — kept: "${c.kept}"; not used: "${c.other}"`),
    list(`${r.differs.length} ${r.differs.length === 1 ? "sentence differs" : "sentences differ"} from the agreed wording (this page's Welsh is used)`, r.differs, (d) => `${d.english} — agreed: "${d.agreed}"; this page: "${d.found}"`),
    list(`${r.tagProblems.length} ${r.tagProblems.length === 1 ? "sentence has" : "sentences have"} links or bold text that do not match the English (they show as "Needs checking")`, r.tagProblems, (x) => x),
    r.same ? el("p", { className: "help", textContent: `${r.same} ${r.same === 1 ? "piece is" : "pieces are"} the same in both pages (names, perhaps). They count as done.` }) : null,
  ];
  parts.forEach((p) => p && out.push(p));
  return out;
}

export function createWelshImport(store, { onImported = () => {} } = {}) {
  const dialog = document.createElement("dialog");
  dialog.className = "import import-welsh";
  dialog.id = "import-welsh";
  dialog.setAttribute("aria-labelledby", "import-welsh-title");
  dialog.innerHTML = `
    <form method="dialog" class="library-head"><h2 id="import-welsh-title">Import the Welsh page</h2><button class="mini" value="close">Close</button></form>
    <div class="import-body">
      <div class="import-paste">
        <p class="help">Open the English page first: this is the page you are editing now. Then paste the code of its Welsh version, starting at <code>&lt;div id="page-container"</code>. The builder pairs each Welsh sentence with its English sentence and keeps the Welsh with the page.</p>
        <p class="import-note"><strong>The builder takes the Welsh page to be an accurate translation of the English page.</strong> It cannot check this, so it trusts the Welsh as it is. It is also what later edits to the English are compared with, to show which Welsh needs checking.</p>
        <p class="help">Welsh you have already written for the same English sentences is replaced.</p>
        <p class="import-note"><strong>Import the Welsh before you edit the English.</strong> The Welsh is compared with the English as it is now. If you have edited the English since you opened this page, Welsh that was written for the earlier wording could look up to date.</p>
        <label for="import-welsh-code">The Welsh page's code</label>
        <textarea id="import-welsh-code" class="code-box" rows="10" spellcheck="false" lang="cy"></textarea>
        <p class="import-error" role="alert" hidden></p>
        <div class="export-actions"><button type="button" class="btn-primary" data-act="read">Read the Welsh page</button></div>
      </div>
      <div class="import-review" hidden></div>
    </div>`;
  document.body.append(dialog);
  const area = dialog.querySelector("#import-welsh-code");
  const errorBox = dialog.querySelector(".import-error");
  const paste = dialog.querySelector(".import-paste");
  const review = dialog.querySelector(".import-review");

  const fail = (message) => {
    errorBox.textContent = message;
    errorBox.hidden = false;
  };

  const showReport = (result) => {
    const r = result.report;
    paste.hidden = true;
    review.hidden = false;
    review.replaceChildren();
    welshReport(r).forEach((n) => review.append(n));
    review.append(el("p", { className: "help", textContent: "Using this replaces the Welsh already on this page for the same English sentences. You can undo it." }));
    const actions = el("div", { className: "export-actions" });
    const use = el("button", { type: "button", className: "btn-primary", textContent: "Use this Welsh" });
    const back = el("button", { type: "button", className: "btn-secondary", textContent: "Back" });
    use.addEventListener("click", () => {
      store.apply(() => result.page, { source: "translate-split" });
      dialog.close();
      onImported();
      toast(`Welsh added for ${r.paired} ${r.paired === 1 ? "sentence" : "sentences"}.`);
    });
    back.addEventListener("click", () => {
      review.hidden = true;
      paste.hidden = false;
    });
    actions.append(use, back);
    review.append(actions);
  };

  const read = () => {
    errorBox.hidden = true;
    if (!area.value.trim()) return fail("Paste the Welsh page's code first.");
    const container = parseHtml(area.value).querySelector("#page-container");
    if (!container) return fail('I could not find the page in that. The code needs to include <div id="page-container" …>, and everything inside it.');
    let result;
    try {
      result = importWelsh(store.page, container, { parse: parseHtml });
    } catch (e) {
      return fail("I could not read that page. Check that you pasted all of it, to the end.");
    }
    if (result.error) return fail(result.error);
    showReport(result);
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
