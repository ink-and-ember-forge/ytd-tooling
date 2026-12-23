// Draws a form from a block's field list. Every kind of field lives here, so a new block never needs form code.
//
//   renderFields(defs, values, onChange)  ->  an element. onChange(newValues) is called with the whole set of values on every edit.
//
// Field kinds: text, checkbox, select, picture ({ src, alt }), code, rich-text (Quill when it loaded, a plain box when it didn't),
// list (a repeating group, or a list of plain strings when `item` is "text"), heading (a label that groups fields).
// A field with `showIf(values)` is shown only while that is true.
import { cleanQuillHTML } from "../../../src/lib/richtext.js";
import { tidyTypedLinks } from "../blocks/util.js";

let counter = 0;
const uid = (p) => `${p}-${++counter}`;

function el(tag, props = {}, ...kids) {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...kids.filter((k) => k != null));
  return node;
}

function help(text) {
  return text ? el("p", { className: "help", textContent: text }) : document.createDocumentFragment();
}

// Quill writes <p>…</p>; a field that is only a line of words inside a paragraph wants just the inside.
const unwrap = (html) => {
  const m = /^<p>([\s\S]*)<\/p>$/.exec(html.trim());
  return m && !/<\/p>|<p[ >]/.test(m[1]) ? m[1] : html;
};

function richText(def, value, set, labelId) {
  const holder = el("div", { className: "rich" });
  if (typeof Quill === "undefined") {
    holder.append(
      help("The text editor couldn't load, so this box holds the code for this text. Reload the page to try again."),
      el("textarea", { className: "code-box", rows: 6, value, "aria-labelledby": labelId, oninput: (e) => set(e.target.value) }),
    );
    return holder;
  }
  const mount = el("div");
  holder.append(mount);
  const toolbar = def.inline ? [["bold", "italic"], ["link"], ["clean"]] : [[{ header: [3, false] }], ["bold", "italic"], [{ list: "ordered" }, { list: "bullet" }], ["link"], ["clean"]];
  const quill = new Quill(mount, { theme: "snow", modules: { toolbar } });
  const allowed = def.inline ? ["bold", "italic", "link"] : ["bold", "italic", "link", "header", "list"];
  // Keep only formats the toolbar offers: guards against pasted Word and Outlook styling.
  quill.clipboard.addMatcher(Node.ELEMENT_NODE, (node, delta) => {
    delta.ops.forEach((op) => op.attributes && Object.keys(op.attributes).forEach((k) => !allowed.includes(k) && delete op.attributes[k]));
    return delta;
  });
  quill.clipboard.dangerouslyPasteHTML(value || "");
  quill.root.setAttribute("aria-labelledby", labelId);
  quill.on("text-change", (_d, _o, source) => {
    if (source === "api") return; // loading the value is not an edit
    const clean = tidyTypedLinks(cleanQuillHTML(quill.root.innerHTML)); // v3's clean-up, then v4's one new-tab link structure
    set(def.inline ? unwrap(clean) : clean);
  });
  return holder;
}

function listField(def, value, set, block) {
  const wrap = el("div", { className: "list" });
  const simple = def.item === "text";
  let items = value.map((v) => (simple ? v : { ...v }));
  const blank = () => (simple ? "" : Object.fromEntries(def.item.map((f) => [f.id, f.type === "checkbox" ? false : f.type === "picture" ? { src: "", alt: "" } : f.type === "list" ? [] : ""])));

  const commit = () => set(items.map((v) => (simple ? v : { ...v })));
  const draw = () => {
    wrap.replaceChildren();
    items.forEach((item, i) => {
      const card = el("div", { className: "list-item" });
      const title = simple ? item : item[def.item.find((f) => f.type === "text")?.id] || "";
      const head = el("div", { className: "list-item-head" }, el("strong", { textContent: `${def.itemLabel ?? "Item"} ${i + 1}${title ? `: ${title.slice(0, 40)}` : ""}` }));
      const tools = el("div", { className: "list-tools" });
      const tool = (label, fn, disabled) => tools.append(el("button", { type: "button", className: "mini", textContent: label, disabled, onclick: fn }));
      tool("Up", () => { [items[i - 1], items[i]] = [items[i], items[i - 1]]; commit(); draw(); }, i === 0);
      tool("Down", () => { [items[i + 1], items[i]] = [items[i], items[i + 1]]; commit(); draw(); }, i === items.length - 1);
      tool("Remove", () => { items.splice(i, 1); commit(); draw(); }, false);
      head.append(tools);
      card.append(head);
      if (simple) {
        const id = uid("f");
        card.append(el("label", { htmlFor: id, className: "visually-hidden", textContent: `${def.itemLabel ?? "Item"} ${i + 1}` }), el("input", { id, type: "text", value: item, oninput: (e) => { items[i] = e.target.value; commit(); } }));
      } else {
        card.append(renderFields(def.item, item, (next) => { items[i] = next; commit(); }, block));
      }
      wrap.append(card);
    });
    wrap.append(el("button", { type: "button", className: "btn-secondary", textContent: def.addLabel ?? "+ Add", onclick: () => { items.push(blank()); commit(); draw(); } }));
  };
  draw();
  wrap.redraw = draw;
  return wrap;
}

// `block` is set for the fields inside a list: the values of the block that holds them, for their showIf.
export function renderFields(defs, values, onChange, block) {
  const root = el("div", { className: "fields" });
  const current = structuredClone(values);
  const rows = [];
  const refresh = () => rows.forEach(({ def, row }) => (row.hidden = def.showIf ? !def.showIf(current, block ?? current) : false));
  const lists = [];
  const set = (id, v) => {
    current[id] = v;
    refresh();
    if (defs.find((d) => d.id === id)?.type === "select") lists.forEach((redraw) => redraw());
    onChange(structuredClone(current));
  };

  for (const def of defs) {
    const row = el("div", { className: `field field-${def.type}` });
    const fid = uid("f");
    const labelId = `${fid}-label`;
    const label = (text = def.label, forId = fid) => el("label", { id: labelId, htmlFor: forId, textContent: text });

    if (def.type === "heading") {
      row.append(el("h3", { className: "field-heading", textContent: def.label }), help(def.help));
    } else if (def.type === "text") {
      row.append(label(), el("input", { id: fid, type: "text", value: current[def.id] ?? "", oninput: (e) => set(def.id, e.target.value) }), help(def.help));
    } else if (def.type === "checkbox") {
      row.append(el("div", { className: "check" }, el("input", { id: fid, type: "checkbox", checked: !!current[def.id], onchange: (e) => set(def.id, e.target.checked) }), label()), help(def.help));
    } else if (def.type === "select") {
      const select = el("select", { id: fid, onchange: (e) => set(def.id, e.target.value) }, ...def.options.map((o) => el("option", { value: o.value, textContent: o.label, selected: o.value === current[def.id] })));
      row.append(label(), select, help(def.help));
    } else if (def.type === "textarea") {
      row.append(label(), el("textarea", { id: fid, rows: 4, value: current[def.id] ?? "", oninput: (e) => set(def.id, e.target.value) }), help(def.help));
    } else if (def.type === "code") {
      row.append(label(), el("textarea", { id: fid, className: "code-box", rows: 8, value: current[def.id] ?? "", oninput: (e) => set(def.id, e.target.value) }), help(def.help));
    } else if (def.type === "picture") {
      const pic = current[def.id] ?? { src: "", alt: "" };
      const setPic = (patch) => { Object.assign(pic, patch); set(def.id, { ...pic }); };
      const altId = uid("f");
      row.append(
        el("fieldset", {}, el("legend", { id: labelId, textContent: def.label }),
          el("label", { htmlFor: fid, textContent: "Web address of the picture" }), el("input", { id: fid, type: "text", value: pic.src, oninput: (e) => setPic({ src: e.target.value }) }),
          el("label", { htmlFor: altId, textContent: "Alt text" }), el("input", { id: altId, type: "text", value: pic.alt, oninput: (e) => setPic({ alt: e.target.value }) }),
          help("Alt text is a short description of the picture, for people who can't see it. Leave it blank if the picture is only decoration.")),
      );
    } else if (def.type === "rich-text") {
      row.append(label(def.label, labelId), richText(def, current[def.id] ?? "", (v) => set(def.id, v), labelId), help(def.help));
      row.firstChild.removeAttribute("for");
    } else if (def.type === "list") {
      row.append(el("div", { className: "list-label", id: labelId, textContent: def.label }), listField(def, current[def.id] ?? [], (v) => set(def.id, v), block ?? current), help(def.help));
      lists.push(row.children[1].redraw);
    } else {
      throw new Error(`Unknown field type "${def.type}"`);
    }
    rows.push({ def, row });
    root.append(row);
  }
  refresh();
  return root;
}
