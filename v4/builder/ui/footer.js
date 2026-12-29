// The footer form. The shared footer is content, not part of any one page: this edits v4/footer/<theme>.json and hands back the
// file to paste into GitHub. Changes are kept in this browser until the file on GitHub matches them.
import { renderFields } from "./fields.js";
import { MAX_GROUPS, blankGroup, blankLink, normaliseFooter, renderFooter, checkFooter } from "../core/footer.js";
import { VENDOR } from "../core/vendor.js";
import { toast } from "./toast.js";

const NAMES = { gwella: "Gwella", ytydysgu: "Y Tŷ Dysgu" };
const EDIT_AT = "https://github.com/ink-and-ember-forge/ytd-tooling/edit/main/v4/footer/";
const fileUrl = (theme) => new URL(`../../footer/${theme}.json`, import.meta.url).href;
const draftKey = (theme) => `ytd-v4-footer:${theme}`;
const toFile = (data) => `${JSON.stringify(normaliseFooter(data), null, 2)}\n`;

const link = [
  { type: "text", id: "label", label: "Words" },
  { type: "text", id: "labelCy", label: "Welsh words" },
  { type: "text", id: "url", label: "Web address" },
  { type: "text", id: "urlCy", label: "Welsh web address", help: "Leave blank to use the same address on Welsh pages." },
  { type: "checkbox", id: "newTab", label: "Opens in a new tab" },
];
const links = (id, label) => ({ type: "list", id, label, item: link, itemLabel: "Link", addLabel: "+ Add a link", blank: blankLink });
const FIELDS = [
  { type: "heading", label: "Groups of links" },
  { type: "text", id: "title", label: "Heading above the groups", help: "Type *asterisks* round words to highlight them. Leave blank for none." },
  { type: "text", id: "titleCy", label: "Heading in Welsh" },
  {
    type: "list", id: "groups", label: "Groups", itemLabel: "Group", addLabel: "+ Add a group", max: MAX_GROUPS, blank: blankGroup,
    item: [{ type: "text", id: "heading", label: "Group heading" }, { type: "text", id: "headingCy", label: "Group heading in Welsh" }, links("links", "Links")],
  },
  { type: "heading", label: "Bottom links" },
  links("bar", "Links in the coloured bar"),
  { type: "text", id: "barLabel", label: "Name of the bar for screen readers" },
  { type: "text", id: "barLabelCy", label: "Name of the bar in Welsh" },
];

export function createFooterEditor({ onPublished }) {
  const dialog = document.createElement("dialog");
  dialog.className = "footer-editor";
  dialog.setAttribute("aria-labelledby", "footer-title");
  dialog.innerHTML = `
    <form method="dialog" class="library-head"><h2 id="footer-title"></h2><button class="mini" value="close">Close</button></form>
    <div>
      <p class="help">This footer is at the bottom of every page with this theme. A change here reaches the pages only after you save it on GitHub.</p>
      <p class="export-warn footer-note" role="status" hidden></p>
      <div class="footer-form"></div>
      <h3>How it looks</h3>
      <div class="device-switch" role="group" aria-label="Language of the look">
        <button type="button" data-lang="en" aria-pressed="true">English</button><button type="button" data-lang="cy" aria-pressed="false">Welsh</button>
      </div>
      <iframe class="footer-look" title="How the footer looks" sandbox=""></iframe>
      <h3>Publish it</h3>
      <div class="export-checks"></div>
      <ol class="footer-steps">
        <li><button type="button" class="btn-primary" data-act="copy">Copy the footer file</button></li>
        <li><a data-act="github" target="_blank" rel="noopener">Open the file on GitHub (opens in a new tab)</a></li>
        <li>Select everything in the box, paste, then choose <strong>Commit changes</strong>. Pages show the new footer after about ten minutes.</li>
      </ol>
      <div class="export-actions"><button type="button" class="btn-secondary" data-act="download">Download as a file</button><button type="button" class="btn-secondary" data-act="reset">Drop my changes</button></div>
    </div>`;
  const form = dialog.querySelector(".footer-form");
  const look = dialog.querySelector(".footer-look");
  const checks = dialog.querySelector(".export-checks");
  const note = dialog.querySelector(".footer-note");
  let theme = "gwella";
  let data = null;
  let published = null;
  let lang = "en";

  const draw = () => {
    look.srcdoc = `<!doctype html><html lang="${lang}"><head><meta charset="utf-8" /><meta name="viewport" content="width=device-width, initial-scale=1" /><link rel="stylesheet" href="${new URL("../../dist/ytd-template.css", import.meta.url).href}" /><link rel="stylesheet" href="${VENDOR.bootstrapCss.url}" /><style>html,body{margin:0}</style></head><body><div id="page-container" data-theme="${theme}"><div class="site-footer">${renderFooter(data, lang)}</div></div></body></html>`;
    const problems = checkFooter(data);
    const h = Object.assign(document.createElement("p"), { className: problems.length ? "export-warn" : "export-ok", textContent: problems.length ? `${problems.length} ${problems.length === 1 ? "thing needs" : "things need"} a look before you publish:` : "Nothing needs a look." });
    const ul = document.createElement("ul");
    ul.append(...problems.map((textContent) => Object.assign(document.createElement("li"), { textContent })));
    checks.replaceChildren(h, ul);
  };

  const keep = () => {
    try {
      if (published && toFile(data) === toFile(published)) localStorage.removeItem(draftKey(theme));
      else localStorage.setItem(draftKey(theme), JSON.stringify({ data, from: published && toFile(published) }));
    } catch { /* storage blocked: the changes are still on screen */ }
  };

  const drawForm = () => form.replaceChildren(renderFields(FIELDS, data, (next) => { data = next; keep(); draw(); }));

  const say = (text) => { note.textContent = text; note.hidden = !text; };

  const open = async (forTheme) => {
    theme = forTheme;
    if (!dialog.isConnected) document.body.append(dialog); // added when first used, so there is one frame on the page until then
    dialog.querySelector("#footer-title").textContent = `Footer for ${NAMES[theme]}`;
    dialog.querySelector('[data-act="github"]').href = `${EDIT_AT}${theme}.json`;
    say("");
    published = null;
    try {
      const response = await fetch(fileUrl(theme), { cache: "no-store" });
      if (response.ok) published = normaliseFooter(await response.json());
    } catch { /* offline or a broken file: said below */ }
    if (published) onPublished(theme, published);
    let draft = null;
    try { draft = JSON.parse(localStorage.getItem(draftKey(theme))); } catch { /* none */ }
    if (draft?.data && published && toFile(draft.data) === toFile(published)) draft = null;
    data = normaliseFooter(draft?.data ?? published);
    if (!published) say("The footer on GitHub could not be read. Check the file there before you paste over it.");
    else if (draft) say(draft.from && draft.from !== toFile(published) ? "You have changes that are not published, and the footer on GitHub has changed since you made them. Drop your changes to start from the new one." : "You have changes that are not published yet.");
    drawForm();
    draw();
    dialog.showModal();
  };

  dialog.querySelectorAll("[data-lang]").forEach((b) => b.addEventListener("click", () => {
    lang = b.dataset.lang;
    dialog.querySelectorAll("[data-lang]").forEach((x) => x.setAttribute("aria-pressed", String(x === b)));
    draw();
  }));
  dialog.querySelector('[data-act="copy"]').addEventListener("click", async () => {
    try { await navigator.clipboard.writeText(toFile(data)); toast("Copied. Now paste it over the file on GitHub."); }
    catch { toast("Your browser would not copy. Use Download as a file instead.", { timeout: 8000 }); }
  });
  dialog.querySelector('[data-act="download"]').addEventListener("click", () => {
    const a = Object.assign(document.createElement("a"), { href: URL.createObjectURL(new Blob([toFile(data)], { type: "application/json" })), download: `${theme}.json` });
    a.click();
    URL.revokeObjectURL(a.href);
  });
  dialog.querySelector('[data-act="reset"]').addEventListener("click", () => {
    if (!published) return;
    data = normaliseFooter(published);
    keep();
    say("");
    drawForm();
    draw();
  });
  return { open };
}
