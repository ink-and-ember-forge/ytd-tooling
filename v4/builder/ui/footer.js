// The footer editor, a page of its own. The shared footer is content, not part of any one page: this edits v4/footer/<theme>.json and
// hands back the file to paste into GitHub. Changes are kept in this browser until the file on GitHub matches them.
// The English view lists every link on one line and opens one at a time. The Welsh view shows every Welsh box beside its English,
// to be filled in one pass from the translation.
import { MAX_GROUPS, blankGroup, blankLink, normaliseFooter, renderFooter, checkFooter, linkProblems } from "../core/footer.js";
import { VENDOR } from "../core/vendor.js";
import { toast } from "./toast.js";

const NAMES = { gwella: "Gwella", ytydysgu: "Y Tŷ Dysgu" };
const EDIT_AT = "https://github.com/ink-and-ember-forge/ytd-tooling/edit/main/v4/footer/";
const fileUrl = (theme) => new URL(`../../footer/${theme}.json`, import.meta.url).href;
const draftKey = (theme) => `ytd-v4-footer:${theme}`;
const toFile = (data) => `${JSON.stringify(normaliseFooter(data), null, 2)}\n`;

const $ = (s) => document.querySelector(s);
const all = (s) => document.querySelectorAll(s);
const tree = $("#footer-tree");
const look = $(".footer-look");
const stage = $(".footer-stage");
const note = $(".footer-note");

let theme = new URLSearchParams(location.search).get("theme") === "ytydysgu" ? "ytydysgu" : "gwella";
let lang = "en";
let width = 1200;
let data = normaliseFooter();
let published = null;
let openLink = null; // the one link being edited
const openGroups = new Set([0]); // group numbers, and "bar" for the bottom links
const openCyUrl = new Set(); // links whose Welsh address box is showing
let refreshers = []; // bring the list's labels and warnings up to date without redrawing it, so typing keeps its place

function el(tag, props = {}, ...kids) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) if (k.includes("-")) node.setAttribute(k, v); else node[k] = v;
  node.append(...kids.filter((k) => k != null));
  return node;
}

// ---- preview --------------------------------------------------------------------------------------------------------------
function fit() {
  const room = stage.clientWidth - 32;
  const scale = Math.min(1, room / width);
  const body = look.contentDocument?.getElementById("page-container");
  const height = body ? body.scrollHeight : 400;
  look.style.width = `${width}px`;
  look.style.height = `${height}px`;
  look.style.transform = `scale(${scale})`;
  look.style.marginLeft = `${Math.max(0, (room - width * scale) / 2)}px`;
  look.style.marginBottom = `${height * (scale - 1)}px`;
  look.style.marginRight = `${Math.min(0, room - width)}px`;
}
function drawPreview() {
  const slot = look.contentDocument?.querySelector(".site-footer");
  if (!slot) return;
  slot.innerHTML = renderFooter(data, lang);
  fit();
}
function loadPreview() {
  look.srcdoc = `<!doctype html><html lang="en"><head><meta charset="utf-8" /><meta name="viewport" content="width=device-width, initial-scale=1" /><link rel="stylesheet" href="${new URL("../../dist/ytd-template.css", import.meta.url).href}" /><link rel="stylesheet" href="${VENDOR.bootstrapCss.url}" /><style>html,body{margin:0;overflow:hidden}#page-container{padding:0}</style></head><body><div id="page-container" data-theme="${theme}"><div class="site-footer"></div></div></body></html>`;
}
look.addEventListener("load", () => {
  look.contentDocument.addEventListener("click", (e) => { if (e.target.closest("a")) e.preventDefault(); }); // nothing in a preview should navigate away
  drawPreview();
});
new ResizeObserver(fit).observe(stage);

// ---- keeping ----------------------------------------------------------------------------------------------------------------
const say = (text) => { note.textContent = text; note.hidden = !text; };

function keep() {
  try {
    if (published && toFile(data) === toFile(published)) localStorage.removeItem(draftKey(theme));
    else localStorage.setItem(draftKey(theme), JSON.stringify({ data, from: published && toFile(published) }));
  } catch { /* storage blocked: the changes are still on screen */ }
}

function summarise() {
  const n = checkFooter(data).length;
  $(".footer-count").textContent = n ? `${n} ${n === 1 ? "thing needs" : "things need"} a look before you publish. They are marked in the list.` : "Nothing needs a look.";
  refreshers.forEach((fn) => fn());
}

// An edit to words or an address: keep it and bring the screen up to date, without redrawing the boxes.
function changed() {
  keep();
  summarise();
  drawPreview();
}
// Something added, removed, moved, opened or closed: redraw the list and put the keyboard back.
function redraw(focus) {
  drawTree();
  drawPreview();
  if (focus) tree.querySelector(`[data-k="${focus}"]`)?.focus();
}
function restructure(focus, fn) {
  fn();
  keep();
  openCyUrl.clear();
  redraw(focus);
}

// ---- the list ---------------------------------------------------------------------------------------------------------------
function field(label, object, key, id) {
  return el("label", {}, label, el("input", { type: "text", value: object[key], "data-k": id, oninput: (e) => { object[key] = e.target.value; changed(); } }));
}
const mini = (text, label, id, onclick, disabled = false) => el("button", { type: "button", className: "mini", textContent: text, "aria-label": label, "data-k": id, onclick, disabled });
const move = (list, from, to) => list.splice(to, 0, ...list.splice(from, 1));

function englishLink(links, i, group) {
  const link = links[i];
  const id = `${group}-${i}`;
  const name = el("span", { className: "fl-name" });
  const warn = el("span", { className: "fl-warn" });
  refreshers.push(() => {
    name.textContent = link.label || "(no words)";
    const short = linkProblems(link).filter((p) => p.lang === "en").map((p) => p.short);
    warn.textContent = short.length ? `⚠ ${short.join(". ")}` : "";
  });
  const open = openLink === link;
  const box = el("div", { className: "fl" },
    el("button", { type: "button", className: "fl-row", "aria-expanded": String(open), "data-k": `row-${id}`, onclick: () => { openLink = open ? null : link; redraw(`row-${id}`); } },
      el("span", { textContent: open ? "▾" : "▸", "aria-hidden": "true" }), name, warn));
  if (!open) return box;
  const tick = el("input", { type: "checkbox", checked: link.newTab, onchange: (e) => { link.newTab = e.target.checked; changed(); } });
  box.append(el("div", { className: "fl-edit" },
    field("Words", link, "label", `label-${id}`),
    field("Web address", link, "url", `url-${id}`),
    el("label", { className: "check" }, tick, "Opens in a new tab"),
    el("div", { className: "list-tools" },
      mini("Up", `Move up: ${link.label}`, `up-${id}`, () => restructure(`row-${group}-${i - 1}`, () => move(links, i, i - 1)), i === 0),
      mini("Down", `Move down: ${link.label}`, `down-${id}`, () => restructure(`row-${group}-${i + 1}`, () => move(links, i, i + 1)), i === links.length - 1),
      mini("Remove", `Remove: ${link.label}`, `remove-${id}`, () => restructure(`add-${group}`, () => links.splice(i, 1))))));
  return box;
}

function welshLink(links, i, group) {
  const link = links[i];
  const id = `${group}-${i}`;
  const box = el("div", { className: "fl fl-cy" },
    el("span", { className: "fl-english", textContent: `English: ${link.label || "(no words)"}` }),
    field("Welsh words", link, "labelCy", `labelCy-${id}`));
  if (link.urlCy || openCyUrl.has(link)) box.append(field("Welsh web address", link, "urlCy", `urlCy-${id}`), el("span", { className: "fl-english", textContent: "Leave blank to use the English address." }));
  else box.append(el("div", {}, el("button", { type: "button", className: "link-button", textContent: "Use a different web address in Welsh", onclick: () => { openCyUrl.add(link); redraw(`urlCy-${id}`); } })));
  return box;
}

// A group of links, or the bottom links (group "bar").
function section(group, links, title, head) {
  const open = lang === "cy" || openGroups.has(group);
  const name = el("span");
  const count = el("small");
  refreshers.push(() => {
    name.textContent = title();
    const problems = links.filter((l) => linkProblems(l).some((p) => p.lang === lang)).length;
    count.textContent = `${links.length} ${links.length === 1 ? "link" : "links"}${problems ? ` · ⚠ ${problems}` : ""}`;
  });
  // The Welsh view has every group open, so its headings are not buttons.
  const box = el("div", { className: "fg" }, lang === "cy"
    ? el("h2", { className: "fg-toggle" }, name, count)
    : el("button", { type: "button", className: "fg-toggle", "aria-expanded": String(open), "data-k": `group-${group}`, onclick: () => { openGroups.has(group) ? openGroups.delete(group) : openGroups.add(group); redraw(`group-${group}`); } }, name, count));
  if (!open) return box;
  const body = el("div", { className: "fg-body" }, head);
  links.forEach((_, i) => body.append((lang === "cy" ? welshLink : englishLink)(links, i, group)));
  if (lang === "en") body.append(el("button", { type: "button", className: "mini footer-add", textContent: "+ Add a link", "data-k": `add-${group}`, onclick: () => { const link = blankLink(); openLink = link; restructure(`label-${group}-${links.length}`, () => links.push(link)); } }));
  box.append(body);
  return box;
}

function drawTree() {
  refreshers = [];
  const cy = lang === "cy";
  tree.replaceChildren();
  const heading = cy
    ? el("div", { className: "fl-cy" }, el("span", { className: "fl-english", textContent: `English: ${data.title || "(no heading)"}` }), field("Heading above the groups, in Welsh", data, "titleCy", "titleCy"))
    : el("div", { className: "fl-cy" }, field("Heading above the groups", data, "title", "title"), el("span", { className: "fl-english", textContent: "Type *asterisks* round words to highlight them." }));
  tree.append(heading);
  data.groups.forEach((g, i) => {
    const groups = data.groups;
    const head = cy
      ? el("div", { className: "fl-cy" }, el("span", { className: "fl-english", textContent: `English: ${g.heading}` }), field("Group heading in Welsh", g, "headingCy", `headingCy-${i}`))
      : el("div", { className: "fg-head" }, field("Group heading", g, "heading", `heading-${i}`),
        mini("Up", `Move group ${i + 1} up`, `gup-${i}`, () => restructure(`group-${i - 1}`, () => { move(groups, i, i - 1); openGroups.clear(); openGroups.add(i - 1); }), i === 0),
        mini("Down", `Move group ${i + 1} down`, `gdown-${i}`, () => restructure(`group-${i + 1}`, () => { move(groups, i, i + 1); openGroups.clear(); openGroups.add(i + 1); }), i === groups.length - 1),
        mini("Remove", `Remove group ${i + 1} and its links`, `gremove-${i}`, () => {
          if (!confirm(`Remove "${g.heading.replace(/\*/g, "") || "this group"}" and its ${g.links.length} links?`)) return;
          restructure("add-group", () => { groups.splice(i, 1); openGroups.clear(); });
        }));
    tree.append(section(i, g.links, () => (cy ? g.headingCy || g.heading : g.heading).replace(/\*/g, "") || `Group ${i + 1}`, head));
  });
  if (!cy && data.groups.length < MAX_GROUPS) tree.append(el("p", {}, el("button", { type: "button", className: "btn-secondary", textContent: "+ Add a group", "data-k": "add-group", onclick: () => { const i = data.groups.length; openGroups.add(i); restructure(`heading-${i}`, () => data.groups.push(blankGroup())); } })));
  const barName = el("div", { className: "fl-cy" }, field(cy ? "Name of the bar for screen readers, in Welsh" : "Name of the bar for screen readers", data, cy ? "barLabelCy" : "barLabel", "barLabel"));
  tree.append(section("bar", data.bar, () => "Bottom links", barName));
  summarise();
}

// ---- loading and the buttons ------------------------------------------------------------------------------------------------
async function load() {
  document.documentElement.dataset.theme = theme;
  all("[data-theme-choice]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.themeChoice === theme)));
  $('[data-act="github"]').href = `${EDIT_AT}${theme}.json`;
  say("");
  const wanted = theme;
  let next = null;
  try {
    const response = await fetch(fileUrl(wanted), { cache: "no-store" });
    if (response.ok) next = normaliseFooter(await response.json());
  } catch { /* offline or a broken file: said below */ }
  if (wanted !== theme) return; // the other theme was chosen while this one was loading
  published = next;
  let draft = null;
  try { draft = JSON.parse(localStorage.getItem(draftKey(theme))); } catch { /* none */ }
  if (draft?.data && published && toFile(draft.data) === toFile(published)) draft = null;
  data = normaliseFooter(draft?.data ?? published);
  if (!published) say("The footer on GitHub could not be read. Check the file there before you paste over it.");
  else if (draft) say(draft.from && draft.from !== toFile(published) ? "You have changes that are not published, and the footer on GitHub has changed since you made them. Drop your changes to start from the new one." : "You have changes that are not published yet.");
  openLink = null;
  openGroups.clear();
  openGroups.add(data.groups.length ? 0 : "bar");
  drawTree();
  loadPreview();
}

const press = (selector, pick) => all(selector).forEach((b) => b.addEventListener("click", () => {
  pick(b);
  all(selector).forEach((x) => x.setAttribute("aria-pressed", String(x === b)));
}));
press("[data-theme-choice]", (b) => { theme = b.dataset.themeChoice; history.replaceState(null, "", `?theme=${theme}`); load(); });
press("[data-lang]", (b) => { lang = b.dataset.lang; redraw(); });
press("[data-width]", (b) => { width = Number(b.dataset.width); fit(); });

$('[data-act="copy"]').addEventListener("click", async () => {
  try { await navigator.clipboard.writeText(toFile(data)); toast(`Copied the ${NAMES[theme]} footer. Now paste it over the file on GitHub.`); }
  catch { toast("Your browser would not copy. Use Download instead.", { timeout: 8000 }); }
});
$('[data-act="download"]').addEventListener("click", () => {
  const a = el("a", { href: URL.createObjectURL(new Blob([toFile(data)], { type: "application/json" })), download: `${theme}.json` });
  a.click();
  URL.revokeObjectURL(a.href);
});
$('[data-act="reset"]').addEventListener("click", () => {
  if (!published || toFile(data) === toFile(published) || !confirm("Drop your changes and go back to the footer on GitHub?")) return;
  try { localStorage.removeItem(draftKey(theme)); } catch { /* blocked */ }
  load();
});

load();
