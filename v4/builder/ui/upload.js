// "Upload the returned Word document": read it, say what was found, then put it in as one step (so one Undo takes it back).
import { readDocx } from "../translate/docx.js";
import { applyDocument, compareDocument } from "../translate/document.js";
import { parseHtml } from "./html.js";
import { toast } from "./toast.js";

const el = (tag, props = {}, ...kids) => {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...kids.filter((k) => k != null));
  return node;
};

export function createUpload(store, { onApplied = () => {} } = {}) {
  const dialog = el("dialog", { className: "import upload-welsh", id: "upload-welsh" });
  dialog.setAttribute("aria-labelledby", "upload-welsh-title");
  dialog.innerHTML = `
    <form method="dialog" class="library-head"><h2 id="upload-welsh-title">Upload the returned document</h2><button class="mini" value="close">Close</button></form>
    <div class="import-body">
      <p class="help">Choose the Word document (.docx) that came back from the translation team. Nothing changes until you have seen what was found.</p>
      <label for="upload-welsh-file">The returned document</label>
      <input type="file" id="upload-welsh-file" accept=".docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document" />
      <p class="import-error" role="alert" hidden></p>
      <div class="import-review" role="status"></div>
    </div>`;
  document.body.append(dialog);
  const input = dialog.querySelector("input[type=file]");
  const errorBox = dialog.querySelector(".import-error");
  const review = dialog.querySelector(".import-review");
  const fail = (message) => { errorBox.textContent = message; errorBox.hidden = false; };
  const count = (n, one, many) => `${n} ${n === 1 ? one : many}`;
  const list = (summary, items, show, open) => (items.length ? el("details", { open: !!open }, el("summary", { textContent: summary }), el("ul", { className: "import-list" }, ...items.map((x) => el("li", {}, ...[show(x)].flat())))) : null);

  // `restore` is the tick box: put back numbered tags the translator deleted, using their bold and blue text
  const report = (read, restore = true) => {
    const opts = { parse: parseHtml };
    const found = compareDocument(store.page, read, opts, { restore });
    const could = restore ? found.restored.length : compareDocument(store.page, read, opts).restored.length;
    const ticks = found.differs.map((d) => [d.english, el("input", { type: "checkbox", checked: true })]);
    const tick = new Map(ticks);
    const nothing = !found.filled.length && !found.differs.length && !found.links.length && !found.gone.length;
    review.replaceChildren(
      el("ul", { className: "upload-counts" },
        el("li", { textContent: `${count(found.filled.length, "sentence", "sentences")} to fill in` }),
        el("li", { textContent: `${found.unchanged} unchanged` }),
        el("li", { textContent: `${count(found.links.length, "Welsh web address", "Welsh web addresses")}` }),
        el("li", { textContent: `${count(found.empty, "row", "rows")} left empty (any Welsh already there is kept)` })),
      ...[
        could ? el("label", { className: "check" }, el("input", { type: "checkbox", id: "upload-restore", checked: restore, onchange: (e) => { report(read, e.target.checked); review.querySelector("#upload-restore")?.focus(); } }), `Put back missing numbered tags using the bold and blue text (${count(could, "sentence", "sentences")})`) : null,
        list(`${count(found.restored.length, "sentence has", "sentences have")} had tags put back (they will show as “Please check”)`, found.restored, (p) => `${p.english} / ${p.welsh}`),
        list(`Welsh that is different from what you have (${found.differs.length}). Untick to keep yours.`, found.differs, (d) => el("label", { className: "check" }, tick.get(d.english), el("span", {}, el("span", { lang: "en", textContent: d.english }), el("br"), "Now: ", el("span", { lang: "cy", textContent: d.now }), el("br"), "Document: ", el("span", { lang: "cy", textContent: d.welsh }))), true),
        list(`${count(found.problems.length, "sentence has", "sentences have")} tags that do not match (they will show as “Needs checking”)`, found.problems, (p) => [`${p.english} `, el("strong", { textContent: p.problem })]),
        list(`${count(found.gone.length, "row", "rows")} with English that is not on the page (the Welsh is kept in a list for you)`, found.gone, (g) => `${g.english} / ${g.welsh}`),
        list(`${count(found.badLinks.length, "entry", "entries")} in the links table that are not web addresses (not used)`, found.badLinks, (l) => l.welsh),
        list(`${count(found.links.filter((l) => l.broken).length, "web address looks", "web addresses look")} broken: check before publishing`, found.links.filter((l) => l.broken), (l) => l.welsh, true),
      ].filter(Boolean),
      nothing
        ? el("p", { className: "import-note", textContent: found.matched ? "There is nothing new in this document." : "I could not find any of this page's sentences in that document. Check that it is the document for this page. It needs the English beside the Welsh." })
        : el("div", { className: "export-actions" }, el("button", {
          type: "button", className: "btn-primary", textContent: "Use this Welsh",
          onclick: () => {
            const replace = new Set(ticks.filter(([, box]) => box.checked).map(([english]) => english));
            store.apply((p) => applyDocument(p, found, opts, { replace }), { source: "translate-split" });
            dialog.close();
            onApplied();
            toast("Welsh added. Undo takes it all back.");
          },
        })));
  };

  input.addEventListener("change", async () => {
    errorBox.hidden = true;
    review.replaceChildren();
    const file = input.files[0];
    if (!file) return;
    let read;
    try {
      read = await readDocx(new Uint8Array(await file.arrayBuffer()));
    } catch {
      return fail("I could not read that file. It needs to be a Word document ending in .docx. If it ends in .doc, open it in Word and use Save As to make a .docx.");
    }
    report(read);
  });

  return {
    open() {
      input.value = "";
      errorBox.hidden = true;
      review.replaceChildren();
      dialog.showModal();
      input.focus();
    },
  };
}
