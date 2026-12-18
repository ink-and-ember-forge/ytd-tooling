// The first screen: choose a template. Each one has a drawing and one sentence about when to use it.
import { SHELLS, FIXED, COMING_SOON } from "../core/shells.js";
import { templateThumbnail } from "./thumbnail.js";

export function drawPicker(root, { theme, saved, canCancel, onPick, onContinue, onCancel, onLoadFile }) {
  root.replaceChildren();
  const wrap = document.createElement("div");
  wrap.className = "picker";
  wrap.innerHTML = `<h2 id="picker-title">Choose a template</h2><p class="lead">Start from what the reader needs to do. You can change the template later and keep your blocks.</p>`;

  const actions = document.createElement("div");
  actions.className = "picker-actions";
  if (saved) {
    const b = document.createElement("button");
    b.type = "button"; b.className = "btn-secondary"; b.dataset.act = "continue";
    b.textContent = `Carry on with "${saved.meta.title || "your unfinished page"}"`;
    b.addEventListener("click", onContinue);
    actions.append(b);
  }
  if (canCancel) {
    const b = document.createElement("button");
    b.type = "button"; b.className = "btn-secondary"; b.dataset.act = "cancel";
    b.textContent = "Go back to my page";
    b.addEventListener("click", onCancel);
    actions.append(b);
  }
  const load = document.createElement("button");
  load.type = "button"; load.className = "btn-secondary"; load.textContent = "Open a saved page from a file";
  load.addEventListener("click", onLoadFile);
  actions.append(load);
  wrap.append(actions);

  const grid = document.createElement("ul");
  grid.className = "template-grid";
  grid.setAttribute("aria-labelledby", "picker-title");
  const card = (id, label, use, soon) => {
    const li = document.createElement("li");
    const b = document.createElement("button");
    b.type = "button";
    b.className = "template-card";
    b.dataset.template = id;
    b.disabled = !!soon;
    b.innerHTML = `<span class="thumb">${templateThumbnail(id, theme)}</span><strong></strong><span class="use"></span>${soon ? '<span class="soon">Coming soon</span>' : ""}`;
    b.querySelector("strong").textContent = label;
    b.querySelector(".use").textContent = use;
    if (!soon) b.addEventListener("click", () => onPick(id));
    li.append(b);
    grid.append(li);
  };
  for (const [id, s] of Object.entries(SHELLS)) card(id, s.label, s.use, false);
  for (const [id, s] of Object.entries(FIXED)) card(id, s.label, s.use, false);
  for (const s of COMING_SOON) card(s.id, s.label, s.use, true);
  wrap.append(grid);
  root.append(wrap);
}
