// "Explain this code": a window that teaches. Pick the page or a block, read its code, and choose any tag, setting or
// class to learn what it does. A small preview outlines what the chosen line draws. It changes nothing on the page.
import { explainTarget, listBlocks, tagNote, attributeNote, classNote } from "../explain/engine.js";
import { INTRO } from "../explain/words.js";
import { previewDocument } from "./preview.js";

const el = (tag, props = {}, ...children) => {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children.filter((c) => c !== null && c !== undefined && c !== false));
  return node;
};

// Numbers the elements that belong to the lines on screen, in the order the code writes them, then outlines the one asked for.
const finder = (shown, whole) => `<script>(function(){
var shown=${JSON.stringify(shown)},whole=${whole},list=[],stack=[];
(function walk(p){for(var n=p.firstChild;n;n=n.nextSibling){
 if(n.nodeType===8){var m=/^ytd:(\\d+)$/.exec(n.data);if(m)stack.push(Number(m[1]));else if(/^\\/ytd:\\d+$/.test(n.data))stack.pop();}
 else if(n.nodeType===1){var top=stack[stack.length-1];if(top===undefined?whole:shown.indexOf(top)>-1)list.push(n);walk(n);}
}})(document.getElementById("explain-root"));
window.addEventListener("message",function(e){if(!e.data||e.data.ytd!=="explain")return;
 document.querySelectorAll(".ytd-explain").forEach(function(x){x.classList.remove("ytd-explain")});
 var x=list[e.data.el];if(x){x.classList.add("ytd-explain");x.scrollIntoView({block:"nearest"});}});
})();</script><style>.ytd-explain{outline:3px solid #0a7d6c!important;outline-offset:2px}${whole ? "" : ".preview-chrome{display:none}"}</style>`;

export function createExplain(store) {
  const dialog = el("dialog", { id: "explain" });
  dialog.setAttribute("aria-labelledby", "explain-title");
  dialog.innerHTML = `
    <div class="explain-head"><h2 id="explain-title">Explain this code</h2>
      <label>Explain <select id="explain-target"></select></label>
      <button type="button" class="mini" id="explain-close">Close</button></div>
    <div class="explain-body">
      <div class="explain-code" role="region" aria-label="The code" tabindex="0"></div>
      <div class="explain-side">
        <div class="explain-note" aria-live="polite"></div>
      </div>
    </div>`;
  document.body.append(dialog);
  const select = dialog.querySelector("#explain-target");
  const code = dialog.querySelector(".explain-code");
  const note = dialog.querySelector(".explain-note");
  let frame = null; // only there while the window is open

  const point = (index) => frame?.contentWindow?.postMessage({ ytd: "explain", el: index }, "*");

  const say = (title, entry, extra) => {
    // filtered: replaceChildren would write a missing part as the word "null"
    note.replaceChildren(...[
      el("h3", { textContent: title }),
      el("p", { className: "explain-name", textContent: entry.name }),
      el("p", { textContent: entry.what }),
      ...[["How it works", entry.how], ["Without it", entry.without]].filter(([, t]) => t).flatMap(([h, t]) => [el("h4", { textContent: h }), el("p", { textContent: t })]),
      extra ? el("p", { className: "help", textContent: extra }) : null,
    ].filter(Boolean));
    note.scrollTop = 0;
  };

  const overview = (target) => {
    const n = target.note;
    note.replaceChildren(
      el("h3", { textContent: target.label }),
      ...(n
        ? [el("p", { textContent: n.what }), el("h4", { textContent: "How it works" }), el("p", { textContent: n.how }), el("h4", { textContent: "Try reading it" }), el("p", { textContent: n.try })]
        : [el("p", { textContent: "There is no walk-through for this block yet. You can still choose any tag, setting or class." })]),
      el("h4", { textContent: "Start here" }),
      el("p", { textContent: INTRO.tag }),
      el("p", { textContent: INTRO.attribute }),
      el("p", { className: "help", textContent: "Choose any coloured word in the code to learn what it does." }),
    );
  };

  // one coloured, choosable word of code
  const word = (text, kind, choose) => {
    const b = el("button", { type: "button", className: `code-${kind}`, textContent: text });
    b.addEventListener("click", () => {
      code.querySelectorAll(".is-chosen").forEach((x) => x.classList.remove("is-chosen"));
      b.classList.add("is-chosen");
      choose();
    });
    return b;
  };

  const attributeParts = (piece, index) => {
    // each class name is its own word; other values are plain
    if (piece.name !== "class") return [el("span", { className: "code-val", textContent: piece.text })];
    const quote = piece.text[0];
    const names = piece.text.slice(1, -1).split(/(\s+)/);
    return [quote, ...names.map((name) => (name.trim()
      ? word(name, "class", () => { point(index); say(name, classNote(name) ?? { name: "A class", what: "There is no note for this one yet." }, `A class. ${attributeNote("class").how}`); })
      : name)), quote];
  };

  const draw = (uid) => {
    const target = explainTarget(store.page, uid);
    const rows = target.lines.map((line) => {
      const row = el("div", { className: "code-line" });
      row.style.paddingLeft = `${line.depth * 1.25 + 0.5}rem`;
      if (line.kind === "text") row.append(el("span", { className: "code-text", textContent: line.text }));
      else if (line.kind === "block") {
        row.append(word(`${line.text}: open its code`, "block", () => { select.value = String(line.uid); draw(line.uid); code.focus(); }));
      } else if (line.kind === "close") {
        row.append("</", word(line.tag, "tag", () => { point(line.el); say(`</${line.tag}>`, tagNote(line.tag), "This closes the box that the matching opening tag started."); }), ">");
      } else {
        for (const piece of line.pieces) {
          if (piece.kind === "tag") row.append(word(piece.text, "tag", () => { point(line.el); say(`<${line.tag}>`, tagNote(line.tag)); }));
          else if (piece.kind === "attr") row.append(word(piece.text, "attr", () => { point(line.el); say(piece.name, attributeNote(piece.name) ?? { name: "A setting", what: "There is no note for this one yet." }, "A setting on this tag."); }));
          else if (piece.kind === "val") row.append(...attributeParts(piece, line.el));
          else row.append(piece.text);
        }
      }
      return row;
    });
    code.replaceChildren(...rows);
    code.scrollTop = 0;
    overview(target);
    const whole = uid === "page";
    // the whole page keeps its layout; a single block is drawn by itself inside the same theme
    const theme = store.page.theme === "ytydysgu" ? "ytydysgu" : "gwella";
    const body = whole ? target.marked : `<div id="page-container" data-theme="${theme}" style="padding:12px">${target.html}</div>`;
    frame.srcdoc = previewDocument(store.page, { bodyHtml: `<div id="explain-root">${body}</div>${finder(target.shown, whole)}` });
  };

  select.addEventListener("change", () => draw(select.value === "page" ? "page" : Number(select.value)));
  dialog.querySelector("#explain-close").addEventListener("click", () => dialog.close());
  dialog.addEventListener("close", () => { frame?.remove(); frame = null; });

  return {
    // opens on the chosen block, or on the whole page
    open() {
      const blocks = listBlocks(store.page);
      select.replaceChildren(
        el("option", { value: "page", textContent: "The whole page" }),
        ...blocks.map((b) => el("option", { value: String(b.uid), textContent: `${"\u00a0\u00a0".repeat(b.depth)}${b.label}` })),
      );
      const uid = blocks.some((b) => b.uid === store.selection) ? store.selection : "page";
      select.value = String(uid);
      frame?.remove();
      frame = el("iframe", { className: "explain-preview", title: "What the code draws" });
      frame.setAttribute("sandbox", "allow-scripts");
      dialog.querySelector(".explain-side").append(frame);
      dialog.showModal();
      draw(uid);
    },
  };
}
