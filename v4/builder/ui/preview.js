// The live preview: the whole page in a frame, using the real central CSS and JS from this checkout. It is never scaled, so text is
// its true size. Clicking a block in it selects the block; selecting a block in the outline outlines it here.
import { BLOCKS } from "../blocks/index.js";
import { renderPage } from "../core/serialize.js";
import { VENDOR } from "../core/vendor.js";

const dist = (f) => new URL(`../../dist/${f}`, import.meta.url).href;
const baseHref = new URL("../", import.meta.url).href; // v4/builder/, so ../assets/... in a page means the same here as on the test pages

const GLUE = `
(function () {
  var stack = [];
  function walk(p) {
    for (var n = p.firstChild; n; n = n.nextSibling) {
      if (n.nodeType === 8) {
        var m = /^ytd:(\\d+)$/.exec(n.data);
        if (m) stack.push(m[1]); else if (/^\\/ytd:\\d+$/.test(n.data)) stack.pop();
      } else if (n.nodeType === 1) {
        if (stack.length) n.setAttribute("data-ytd-uid", stack[stack.length - 1]);
        walk(n);
      }
    }
  }
  walk(document.getElementById("page-container"));
  function highlight(uid, scroll) {
    document.querySelectorAll(".ytd-selected").forEach(function (e) { e.classList.remove("ytd-selected"); });
    if (uid === "page") return;
    var first = null;
    document.querySelectorAll('[data-ytd-uid="' + uid + '"]').forEach(function (e) {
      var up = e.parentElement;
      if (!up || up.getAttribute("data-ytd-uid") !== String(uid)) { e.classList.add("ytd-selected"); first = first || e; }
    });
    if (first && scroll) first.scrollIntoView({ block: "nearest" });
  }
  document.addEventListener("click", function (e) {
    var a = e.target.closest("a");
    if (a) {
      e.preventDefault(); // nothing in a preview should navigate away
      var href = a.getAttribute("href") || "";
      if (href.charAt(0) === "#" && href.length > 1) { var t = document.getElementById(href.slice(1)); if (t) t.scrollIntoView(); }
    }
    var el = e.target.closest("[data-ytd-uid]");
    if (el) parent.postMessage({ ytd: "select", uid: Number(el.getAttribute("data-ytd-uid")) }, "*");
    else if (!e.target.closest(".content-body") && !e.target.closest(".preview-chrome")) parent.postMessage({ ytd: "select", uid: "page" }, "*");
  });
  var timer;
  window.addEventListener("scroll", function () {
    clearTimeout(timer);
    timer = setTimeout(function () { parent.postMessage({ ytd: "scroll", y: window.scrollY }, "*"); }, 120);
  });
  window.addEventListener("message", function (e) { if (e.data && e.data.ytd === "highlight") highlight(e.data.uid, e.data.scroll); });
  window.scrollTo(0, window.__ytdScroll || 0);
  highlight(window.__ytdSelected, false);
})();`;

const lib = (v, kind) =>
  kind === "css" ? `<link rel="stylesheet" href="${v.url}" integrity="${v.integrity}" crossorigin="anonymous" />` : `<script src="${v.url}" integrity="${v.integrity}" crossorigin="anonymous"></script>`;

export function previewDocument(page, { scroll = 0, selected = "page", bodyHtml = null } = {}) {
  return `<!doctype html><html lang="en"><head><meta charset="utf-8" /><base href="${baseHref}" /><meta name="viewport" content="width=device-width, initial-scale=1" />
<link rel="stylesheet" href="${dist("ytd-template.css")}" />
${lib(VENDOR.bootstrapCss, "css")}
${lib(VENDOR.fontAwesomeCss, "css")}
<style>html,body{margin:0}.preview-chrome{padding:10px 16px;background:#f1f1f1;border-bottom:1px solid #ddd;font:13px sans-serif;color:#555}.ytd-selected{outline:3px solid #0a7d6c;outline-offset:3px}</style>
</head><body>
<div class="public-site-header preview-chrome">The platform's own header (not part of your page)</div>
${lib(VENDOR.bootstrapJs, "js")}
${bodyHtml ?? renderPage(page, BLOCKS, { mark: true })}
<script src="${dist("ytd-template.js")}"></script>
<script>window.__ytdScroll=${Number(scroll) || 0};window.__ytdSelected=${JSON.stringify(selected)};${GLUE}</script>
</body></html>`;
}

const DEVICES = [["Desktop", null], ["Tablet", 768], ["Phone", 375]];

export function createPreview(root, store, onSelect) {
  root.innerHTML = `
    <div class="preview-bar">
      <h2>Preview</h2>
      <div class="device-switch" role="group" aria-label="Preview size"></div>
    </div>
    <p class="preview-note" hidden></p>
    <div class="preview-scroll"><iframe class="preview-frame" title="Preview of your page" sandbox="allow-scripts"></iframe></div>`;
  const frame = root.querySelector("iframe");
  const note = root.querySelector(".preview-note");
  const switcher = root.querySelector(".device-switch");
  let scroll = 0;
  let timer;
  let provider = null; // when set, the preview shows this HTML (the Welsh page) instead of the editable page

  DEVICES.forEach(([label, width], i) => {
    const b = document.createElement("button");
    b.type = "button";
    b.textContent = label;
    b.setAttribute("aria-pressed", i === 0 ? "true" : "false");
    b.addEventListener("click", () => {
      switcher.querySelectorAll("button").forEach((x) => x.setAttribute("aria-pressed", String(x === b)));
      frame.style.width = width ? `${width}px` : "100%";
      note.hidden = !width;
      note.textContent = width ? `Showing a ${width}px wide screen. The preview is never shrunk, so text is its real size.` : "";
    });
    switcher.append(b);
  });

  const selected = () => (store.selection === "page" ? "page" : store.selection);
  const render = () => {
    let bodyHtml = null;
    try { bodyHtml = provider ? provider() : null; } catch (e) { bodyHtml = `<p style="padding:1rem">The Welsh preview could not be made: ${String(e.message).replace(/[<&]/g, "")}</p>`; }
    frame.srcdoc = previewDocument(store.page, { scroll, selected: selected(), bodyHtml });
  };
  const schedule = () => { clearTimeout(timer); timer = setTimeout(render, 150); };

  window.addEventListener("message", (e) => {
    if (e.source !== frame.contentWindow || !e.data?.ytd) return;
    if (e.data.ytd === "scroll") scroll = e.data.y;
    if (e.data.ytd === "select") onSelect(e.data.uid);
  });

  return {
    render,
    schedule,
    useHtml(fn) { provider = fn; render(); },
    highlight(scrollTo = true) { frame.contentWindow?.postMessage({ ytd: "highlight", uid: selected(), scroll: scrollTo }, "*"); },
  };
}
