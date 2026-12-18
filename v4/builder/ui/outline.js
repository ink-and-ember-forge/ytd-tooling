// The outline: the page's settings, then every block in order, with the controls to add, move, copy and remove them.
import { BLOCKS } from "../blocks/index.js";
import { addNode, moveNode, duplicateNode, removeNode, findNode } from "../core/page.js";
import { summarise } from "./summary.js";
import { toast } from "./toast.js";

export function createOutline(root, store, library) {
  const select = (uid) => store.select(uid);

  const add = (parentUid, type) => {
    let uid;
    store.apply((p) => { const r = addNode(p, parentUid, type, { values: parentUid === null ? undefined : BLOCKS[findNode(p, parentUid).node.type].addValues?.() }); uid = r.uid; return r.page; }, { source: "outline" });
    store.select(uid);
  };

  const askAdd = (parentUid) => {
    const def = parentUid === null ? null : BLOCKS[findNode(store.page, parentUid).node.type];
    // A block that can hold only one kind of thing (an accordion holds items) adds it straight away.
    if (def && Array.isArray(def.accepts) && def.accepts.length === 1) return add(parentUid, def.accepts[0]);
    library.open(store.page, parentUid, (type) => add(parentUid, type));
  };

  const addLabel = (def) => def?.addLabel ?? (def && Array.isArray(def.accepts) && def.accepts.length === 1 ? `+ Add ${BLOCKS[def.accepts[0]].label.toLowerCase()}` : "+ Add block");

  const row = (node, siblings, index, depth) => {
    const def = BLOCKS[node.type];
    const li = document.createElement("li");
    li.dataset.uid = node.uid;
    const selected = store.selection === node.uid;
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
    li.append(btn);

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
      const parent = findNode(store.page, node.uid).parent;
      const parentUid = parent ? parent.uid : null;
      const locked = !parent && store.page.shell.fixed; // the sections of a fixed layout stay where they are
      if (!locked) tool("Move up", () => store.apply((p) => moveNode(p, node.uid, parentUid, index - 1), { source: "outline" }), index === 0);
      if (!locked) tool("Move down", () => store.apply((p) => moveNode(p, node.uid, parentUid, index + 1), { source: "outline" }), index === siblings.length - 1);
      if (!locked) tool("Copy", () => { let u; store.apply((p) => { const r = duplicateNode(p, node.uid); u = r.uid; return r.page; }, { source: "outline" }); store.select(u); });
      if (!locked) tool("Remove", () => {
        const label = summarise(node) || def.label;
        store.apply((p) => removeNode(p, node.uid), { source: "outline" });
        toast(`Removed "${label}".`, { actionLabel: "Undo", onAction: () => store.undo() });
      });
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
      const addLi = document.createElement("li");
      addLi.append(addBtn);
      kids.append(addLi);
      li.append(kids);
    }
    return li;
  };

  const draw = () => {
    const page = store.page;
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
    addBtn.textContent = "+ Add block";
    addBtn.addEventListener("click", () => askAdd(null));
    addLi.append(addBtn);
    if (!page.shell.fixed) ul.append(addLi);
    root.append(ul);

    if (active) {
      const scope = focusUid ? root.querySelector(`li[data-uid="${focusUid}"]`) : root;
      const same = scope && [...scope.querySelectorAll("button")].find((b) => b.textContent === focusText);
      (same ?? scope?.querySelector("button") ?? root.querySelector("button"))?.focus();
    }
  };

  return { draw };
}
