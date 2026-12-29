// The outline: the page's settings, then every block in order, with the controls to add, move, copy and remove them.
import { BLOCKS } from "../blocks/index.js";
import { addNode, moveNode, duplicateNode, removeNode, findNode, allowedOn, canRemove, isLocked, isOptional, canContain, putBackAt } from "../core/page.js";
import { SHELLS, FIXED } from "../core/shells.js";
import { resolveDrop, outdent, indent } from "../core/drag.js";
import { summarise } from "./summary.js";
import { toast } from "./toast.js";

export function createOutline(root, store, library, { onEditProgramme = () => {} } = {}) {
  const select = (uid) => store.select(uid);

  const add = (parentUid, type) => {
    let uid;
    store.apply((p) => { const r = addNode(p, parentUid, type, { values: parentUid === null ? undefined : BLOCKS[findNode(p, parentUid).node.type].addValues?.() }); uid = r.uid; return r.page; }, { source: "outline" });
    store.select(uid);
    if (type === "pathway") onEditProgramme(uid);
  };

  const askAdd = (parentUid) => {
    const def = parentUid === null ? null : BLOCKS[findNode(store.page, parentUid).node.type];
    // A block that can hold only one kind of thing (an accordion holds items) adds it straight away.
    if (def && Array.isArray(def.accepts) && def.accepts.length === 1) return add(parentUid, def.accepts[0]);
    library.open(store.page, parentUid, (type) => add(parentUid, type));
  };

  const addLabel = (def) => def?.addLabel ?? (def && Array.isArray(def.accepts) && def.accepts.length === 1 ? `+ Add ${BLOCKS[def.accepts[0]].label.toLowerCase()}` : "+ Add block");

  const collapsed = new Set(); // uids of containers folded shut in the outline (only this view, never saved)
  let dragUid = null;

  const row = (node, siblings, index, depth) => {
    const def = BLOCKS[node.type];
    const li = document.createElement("li");
    li.className = "outline-block" + (def.accepts !== null ? " is-container" : "") + (collapsed.has(node.uid) ? " is-collapsed" : "");
    li.dataset.uid = node.uid;
    const selected = store.selection === node.uid;
    const locked = isLocked(store.page, node, findNode(store.page, node.uid).parent);
    const head = document.createElement("div");
    head.className = "outline-head";
    if (!locked) {
      const grip = document.createElement("span");
      grip.className = "outline-grip";
      grip.draggable = true;
      grip.title = "Drag to move this block";
      grip.setAttribute("aria-hidden", "true");
      grip.textContent = "⠿";
      grip.addEventListener("dragstart", (e) => {
        dragUid = node.uid;
        e.dataTransfer.effectAllowed = "move";
        e.dataTransfer.setData("text/plain", String(node.uid));
        e.dataTransfer.setDragImage(li, 12, 12);
        setTimeout(() => li.classList.add("is-dragging"), 0); // after the browser has taken its picture of the block
      });
      grip.addEventListener("dragend", endDrag);
      head.append(grip);
    } else head.classList.add("is-locked");
    if (def.accepts !== null) {
      const toggle = document.createElement("button");
      toggle.type = "button";
      toggle.className = "outline-toggle";
      const paint = () => {
        const shut = collapsed.has(node.uid);
        toggle.textContent = shut ? "▸" : "▾";
        toggle.setAttribute("aria-expanded", String(!shut));
        toggle.setAttribute("aria-label", `${shut ? "Show" : "Hide"} what is inside ${summarise(node) || def.label}`);
        li.classList.toggle("is-collapsed", shut);
      };
      toggle.addEventListener("click", () => { collapsed.has(node.uid) ? collapsed.delete(node.uid) : collapsed.add(node.uid); paint(); });
      paint();
      head.append(toggle);
    }
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "outline-item" + (selected ? " is-selected" : "");
    btn.style.setProperty("--depth", depth);
    if (selected) btn.setAttribute("aria-current", "true");
    const kind = document.createElement("span");
    kind.className = "outline-kind";
    kind.textContent = def.label;
    const name = document.createElement("span");
    name.className = "outline-name";
    name.textContent = summarise(node);
    btn.append(kind, name);
    btn.addEventListener("click", () => select(node.uid));
    head.append(btn);
    li.append(head);

    if (selected) {
      const tools = document.createElement("div");
      tools.className = "outline-tools";
      tools.style.setProperty("--depth", depth);
      const tool = (label, fn, disabled = false) => {
        const b = document.createElement("button");
        b.type = "button"; b.className = "mini"; b.textContent = label; b.disabled = disabled;
        b.addEventListener("click", fn);
        tools.append(b);
      };
      if (node.type === "pathway") tool("Edit", () => onEditProgramme(node.uid));
      const parent = findNode(store.page, node.uid).parent;
      const parentUid = parent ? parent.uid : null;
      if (!locked) tool("Move up", () => store.apply((p) => moveNode(p, node.uid, parentUid, index - 1), { source: "outline" }), index === 0);
      if (!locked) tool("Move down", () => store.apply((p) => moveNode(p, node.uid, parentUid, index + 1), { source: "outline" }), index === siblings.length - 1);
      const moveTo = (to) => store.apply((p) => moveNode(p, node.uid, to.parentUid, to.index), { source: "outline" });
      const out = locked ? null : outdent(store.page, node.uid), into = locked ? null : indent(store.page, node.uid);
      if (out) tool("Move out", () => moveTo(out));
      if (into) tool("Move into the block above", () => { collapsed.delete(into.parentUid); moveTo(into); });
      if (!locked && allowedOn(store.page, node.type)) tool("Copy", () => { let u; store.apply((p) => { const r = duplicateNode(p, node.uid); u = r.uid; return r.page; }, { source: "outline" }); store.select(u); });
      if (!locked || isOptional(store.page, node.type)) tool("Remove", () => {
        const label = summarise(node) || def.label;
        store.apply((p) => removeNode(p, node.uid), { source: "outline" });
        toast(`Removed "${label}".`, { actionLabel: "Undo", onAction: () => store.undo() });
      }, !canRemove(store.page, node.uid));
      if (!locked && !canRemove(store.page, node.uid)) {
        const why = document.createElement("p");
        why.className = "help";
        why.textContent = `This page needs at least one ${BLOCKS[SHELLS[store.page.shell.preset].needs].label} block, so you can't remove this.`;
        tools.append(why);
      }
      li.append(tools);
    }

    if (def.accepts !== null) {
      const kids = document.createElement("ul");
      kids.className = "outline-children";
      node.children.forEach((c, i) => kids.append(row(c, node.children, i, depth + 1)));
      const addBtn = document.createElement("button");
      addBtn.type = "button";
      addBtn.className = "add-block";
      addBtn.style.setProperty("--depth", depth + 1);
      addBtn.textContent = addLabel(def);
      addBtn.setAttribute("aria-label", `${addLabel(def)} inside ${summarise(node) || def.label}`);
      addBtn.addEventListener("click", () => askAdd(node.uid));
      addBtn.dataset.parent = node.uid;
      const addLi = document.createElement("li");
      addLi.className = "outline-add";
      addLi.append(addBtn);
      kids.append(addLi);
      li.append(kids);
    }
    return li;
  };

  // ---- dragging -------------------------------------------------------------------------------------------------
  // The drop target under the pointer: a block's header (before / after it, or inside it when it can hold blocks) or an "Add" button (the end of that list).
  let hoverTimer = null, shown = null;
  const clearMarks = () => {
    clearTimeout(hoverTimer); hoverTimer = null;
    root.querySelectorAll(".drop-before, .drop-after, .drop-inside").forEach((e) => e.classList.remove("drop-before", "drop-after", "drop-inside"));
    shown = null;
  };
  function endDrag() {
    dragUid = null;
    clearMarks();
    root.querySelectorAll(".is-dragging").forEach((e) => e.classList.remove("is-dragging"));
  }
  const targetAt = (e) => {
    const add = e.target.closest?.(".add-block");
    if (add && root.contains(add)) return { el: add, target: { uid: add.dataset.parent ? Number(add.dataset.parent) : null, zone: "end" }, mark: "drop-inside" };
    const head = e.target.closest?.(".outline-head");
    if (!head || !root.contains(head)) return null;
    const li = head.closest("li[data-uid]");
    const uid = Number(li.dataset.uid);
    const box = head.getBoundingClientRect();
    const f = (e.clientY - box.top) / Math.max(1, box.height);
    if (!li.classList.contains("is-container")) return { el: head, target: { uid, zone: f < 0.5 ? "before" : "after" }, mark: f < 0.5 ? "drop-before" : "drop-after" };
    if (f < 0.3) return { el: head, target: { uid, zone: "before" }, mark: "drop-before" };
    if (li.classList.contains("is-collapsed") && f > 0.7) return { el: head, target: { uid, zone: "after" }, mark: "drop-after" };
    return { el: head, target: { uid, zone: li.classList.contains("is-collapsed") ? "end" : "start" }, mark: "drop-inside", li };
  };
  root.addEventListener("dragover", (e) => {
    if (dragUid === null) return;
    const hit = targetAt(e);
    const drop = hit && resolveDrop(store.page, dragUid, hit.target);
    if (!drop) { if (shown) clearMarks(); return; }
    e.preventDefault();
    e.dataTransfer.dropEffect = "move";
    const key = `${hit.target.uid}:${hit.target.zone}`;
    if (key === shown) return;
    clearMarks();
    shown = key;
    hit.el.classList.add(hit.mark);
    // Hovering over a closed container for a moment opens it, so you can drop deeper inside.
    if (hit.li?.classList.contains("is-collapsed")) hoverTimer = setTimeout(() => {
      collapsed.delete(hit.target.uid);
      hit.li.classList.remove("is-collapsed");
      hit.li.querySelector(":scope > .outline-head .outline-toggle")?.setAttribute("aria-expanded", "true");
      shown = null; // so the next move over it marks the open container afresh
    }, 600);
  });
  root.addEventListener("dragleave", (e) => { if (!root.contains(e.relatedTarget)) clearMarks(); });
  root.addEventListener("drop", (e) => {
    if (dragUid === null) return;
    const hit = targetAt(e);
    const drop = hit && resolveDrop(store.page, dragUid, hit.target);
    const uid = dragUid;
    endDrag();
    if (!drop) return;
    e.preventDefault();
    if (drop.parentUid !== null) collapsed.delete(drop.parentUid);
    store.apply((p) => moveNode(p, uid, drop.parentUid, drop.index), { source: "outline" });
    store.select(uid);
  });

  const openAround = (uid) => { // a selected block is never hidden inside a closed container
    const path = (nodes, trail) => { for (const n of nodes) { if (n.uid === uid) return trail; const t = path(n.children, [...trail, n.uid]); if (t) return t; } return null; };
    (path(store.page.children, []) ?? []).forEach((u) => collapsed.delete(u));
  };

  const draw = () => {
    const page = store.page;
    if (typeof store.selection === "number") openAround(store.selection);
    const active = root.contains(document.activeElement) ? document.activeElement : null;
    const focusUid = active?.closest("li[data-uid]")?.dataset.uid;
    const focusText = active?.textContent;
    root.replaceChildren();
    const settings = document.createElement("button");
    settings.type = "button";
    settings.className = "outline-item outline-settings" + (store.selection === "page" ? " is-selected" : "");
    if (store.selection === "page") settings.setAttribute("aria-current", "true");
    settings.innerHTML = `<span class="outline-kind">Page</span><span class="outline-name">Page settings</span>`;
    settings.addEventListener("click", () => select("page"));
    root.append(settings);

    const ul = document.createElement("ul");
    ul.className = "outline-children outline-root";
    page.children.forEach((n, i) => ul.append(row(n, page.children, i, 0)));
    const addLi = document.createElement("li");
    const addBtn = document.createElement("button");
    addBtn.type = "button";
    addBtn.className = "add-block add-block--page";
    const adds = page.shell.fixed ? FIXED[page.shell.preset].adds : null;
    addBtn.textContent = adds ? `+ Add a ${BLOCKS[adds].label.toLowerCase()}` : "+ Add block";
    addBtn.addEventListener("click", () => (adds ? add(null, adds) : askAdd(null)));
    addLi.className = "outline-add";
    addLi.append(addBtn);
    if (!page.shell.fixed || adds) ul.append(addLi);
    // A section that was removed from a fixed layout can be put back, after the first block.
    (page.shell.fixed ? FIXED[page.shell.preset].optional ?? [] : []).filter((type) => canContain(page, null, type)).forEach((type) => {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "add-block add-block--page";
      b.textContent = `+ Add the ${BLOCKS[type].label}`;
      b.addEventListener("click", () => {
        let uid;
        store.apply((p) => { const r = addNode(p, null, type, { index: putBackAt(p, type) }); uid = r.uid; return r.page; }, { source: "outline" });
        store.select(uid);
      });
      const li = document.createElement("li");
      li.className = "outline-add";
      li.append(b);
      ul.append(li);
    });
    root.append(ul);

    if (active) {
      const scope = focusUid ? root.querySelector(`li[data-uid="${focusUid}"]`) : root;
      const same = scope && [...scope.querySelectorAll("button")].find((b) => b.textContent === focusText);
      (same ?? scope?.querySelector("button") ?? root.querySelector("button"))?.focus();
    }
  };

  return { draw };
}
