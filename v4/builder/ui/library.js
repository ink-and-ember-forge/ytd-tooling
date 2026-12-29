// The block library: a dialog opened by an Add block button. It lists only the blocks that can go where the button is.
import { BLOCK_LIST } from "../blocks/index.js";
import { canAdd } from "../core/page.js";
import { blockThumbnail } from "./block-thumbnail.js";

const GROUP_ORDER = ["Structure", "Professions", "Text", "Content", "Links", "Interactive", "Advanced"];

export function createLibrary() {
  const dialog = document.createElement("dialog");
  dialog.className = "library";
  dialog.setAttribute("aria-labelledby", "library-title");
  dialog.innerHTML = `
    <form method="dialog" class="library-head">
      <h2 id="library-title">Add a block</h2>
      <button class="mini" value="close" aria-label="Close the block library">Close</button>
    </form>
    <label class="visually-hidden" for="library-search">Search the blocks</label>
    <input id="library-search" type="search" placeholder="Search the blocks, for example button or picture" />
    <div class="library-list"></div>
    <p class="library-empty" hidden>No block matches that. Try a different word.</p>`;
  document.body.append(dialog);
  const search = dialog.querySelector("#library-search");
  const list = dialog.querySelector(".library-list");
  const empty = dialog.querySelector(".library-empty");
  let choices = [];
  let onPick = null;
  let theme = "gwella";

  const draw = () => {
    const q = search.value.trim().toLowerCase();
    list.replaceChildren();
    let shown = 0;
    const groups = [...new Set(choices.map((b) => b.group))].sort((a, b) => GROUP_ORDER.indexOf(a) - GROUP_ORDER.indexOf(b));
    for (const group of groups) {
      const blocks = choices.filter((b) => b.group === group && (!q || `${b.label} ${b.description} ${group}`.toLowerCase().includes(q)));
      if (!blocks.length) continue;
      const section = document.createElement("section");
      section.className = "library-group";
      const h = document.createElement("h3");
      h.textContent = group;
      section.append(h);
      const grid = document.createElement("div");
      grid.className = "library-grid";
      section.append(grid);
      for (const b of blocks) {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "library-block";
        btn.dataset.block = b.id;
        btn.innerHTML = `<span class="thumb">${blockThumbnail(b.id, theme)}</span><strong></strong><span class="use"></span>`;
        btn.querySelector("strong").textContent = b.label;
        btn.querySelector(".use").textContent = b.description;
        btn.addEventListener("click", () => { dialog.close(); onPick?.(b.id); });
        grid.append(btn);
        shown++;
      }
      list.append(section);
    }
    empty.hidden = shown > 0;
  };
  search.addEventListener("input", draw);
  dialog.addEventListener("click", (e) => e.target === dialog && dialog.close()); // a click on the dim area closes it

  return {
    // Show the blocks that fit inside `parentUid` (null = the page's content). `pick(blockId)` runs when one is chosen.
    open(page, parentUid, pick) {
      theme = page.theme;
      choices = BLOCK_LIST.filter((b) => canAdd(page, parentUid, b.id));
      onPick = pick;
      search.value = "";
      draw();
      dialog.showModal();
      search.focus();
    },
  };
}
