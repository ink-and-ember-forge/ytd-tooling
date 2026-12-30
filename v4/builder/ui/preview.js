// The live preview: the whole page in a frame, using the real central CSS and JS from this checkout. The page is always laid out at a real
// screen width (desktop 1200, tablet 768, phone 375), so the layout is the true one on any monitor; if the pane is narrower it is scaled
// down to fit (or shown at real size on request). It can also open in its own window. Clicking a block in it selects the block;
// selecting a block in the outline outlines it here.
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
  kind === "css" ? `<link rel="stylesheet" href="${v.url}" integrity="${v.integrity}" crossorigin="anonymous"${v.referrerpolicy ? ` referrerpolicy="${v.referrerpolicy}"` : ""} />` : `<script src="${v.url}" integrity="${v.integrity}" crossorigin="anonymous"></script>`;

// One card on its own, for the programme window: the page's styles and theme, no scripts. The window fills the grid.
export function cardDocument(page) {
  return `<!doctype html><html lang="en"><head><meta charset="utf-8" /><base href="${baseHref}" /><meta name="viewport" content="width=device-width, initial-scale=1" />
<link rel="stylesheet" href="${dist("ytd-template.css")}" />
${lib(VENDOR.bootstrapCss, "css")}
${lib(VENDOR.fontAwesomeCss, "css")}
<style>html,body{margin:0}#page-container{padding:8px}#page-container .card-grid{display:block}img[src=""]{visibility:hidden}</style>
</head><body><div id="page-container" data-theme="${page.theme === "ytydysgu" ? "ytydysgu" : "gwella"}"><div class="card-grid"></div></div></body></html>`;
}

// `css` ({ template, bootstrap }) puts stylesheet text in the page instead of a link, so that "Explain this code" can change it.
export function previewDocument(page, { scroll = 0, selected = "page", bodyHtml = null, css = {} } = {}) {
  const sheet = (name, link) => (css[name] ? `<style id="ex-${name}">${css[name]}</style>` : link);
  return `<!doctype html><html lang="en"><head><meta charset="utf-8" /><base href="${baseHref}" /><meta name="viewport" content="width=device-width, initial-scale=1" />
${sheet("template", `<link rel="stylesheet" href="${dist("ytd-template.css")}" />`)}
${sheet("bootstrap", lib(VENDOR.bootstrapCss, "css"))}
${lib(VENDOR.fontAwesomeCss, "css")}
<style>html,body{margin:0}.preview-chrome{padding:10px 16px;background:#f1f1f1;border-bottom:1px solid #ddd;font:13px sans-serif;color:#555}.ytd-selected{outline:3px solid #0a7d6c;outline-offset:3px}.card--pathway.ytd-selected[hidden]{display:flex!important}</style>
</head><body>
<div class="public-site-header preview-chrome">The platform's own header (not part of your page)</div>
${lib(VENDOR.bootstrapJs, "js")}
${(bodyHtml ?? renderPage(page, BLOCKS, { mark: true })).replace(' data-ytd-footer=""', "") /* the preview shows the copy in the code, so its script has nothing to fetch */}
<script src="${dist("ytd-template.js")}"></script>
<script>window.__ytdScroll=${Number(scroll) || 0};window.__ytdSelected=${JSON.stringify(selected)};${GLUE}</script>
</body></html>`;
}

const DEVICES = [["Desktop", 1200], ["Tablet", 768], ["Phone", 375]];

// The page that fills the preview window: one frame, the same sandbox as the side preview. It passes the editor's messages to the frame
// and the frame's messages (a click on a block, the scroll position) back to the editor.
const WINDOW_HOST = `<!doctype html><html lang="en"><head><meta charset="utf-8" /><title>Page preview</title>
<style>html,body{margin:0;height:100%;background:#e8eaf0}iframe{display:block;border:0;width:100%;height:100%;background:#fff}</style></head><body>
<iframe id="f" title="Preview of your page" sandbox="allow-scripts"></iframe>
<script>
var f = document.getElementById("f");
window.addEventListener("message", function (e) {
  var d = e.data || {};
  if (e.source === window.opener) {
    if (d.ytd === "doc") f.srcdoc = d.html;
    else if (d.ytd === "highlight" && f.contentWindow) f.contentWindow.postMessage(d, "*");
  } else if (e.source === f.contentWindow && d.ytd && window.opener) window.opener.postMessage(d, "*");
});
if (window.opener) window.opener.postMessage({ ytd: "window-ready" }, "*");
</script></body></html>`;

// While someone is typing, the preview waits for this long without a key before it redraws, so it does not flash and jump under them.
export const TYPING_PAUSE = 1500;
const AUTO_KEY = "ytd-v4-preview-auto";

export function createPreview(root, store, onSelect, { onWindowChange = () => {} } = {}) {
  root.innerHTML = `
    <div class="preview-bar">
      <h2>Preview</h2>
      <label class="preview-auto"><input type="checkbox" checked /> Update automatically</label>
      <button type="button" class="preview-reload" hidden title="Show your latest changes in the preview">Refresh preview</button>
      <span class="preview-pending" hidden></span>
      <div class="device-switch" role="group" aria-label="Preview size"></div>
      <button type="button" class="preview-real" aria-pressed="false" title="Show the page at its true size instead of shrinking it to fit">Real size</button>
      <button type="button" class="preview-popout" title="Open the preview in its own window, for a second screen or the full width of this one">Open in a window</button>
    </div>
    <p class="preview-note" hidden></p>
    <div class="preview-scroll"><div class="preview-stage"><iframe class="preview-frame" title="Preview of your page" sandbox="allow-scripts"></iframe></div></div>`;
  const frame = root.querySelector("iframe");
  const stage = root.querySelector(".preview-stage");
  const scroller = root.querySelector(".preview-scroll");
  const note = root.querySelector(".preview-note");
  const pendingNote = root.querySelector(".preview-pending");
  const autoBox = root.querySelector(".preview-auto input");
  const reloadBtn = root.querySelector(".preview-reload");
  let auto = true; // false: the preview only changes when "Refresh preview" is pressed
  let dirty = false; // changes the preview has not shown yet
  let waiting = false; // a redraw is booked (the typing pause)
  try { auto = globalThis.localStorage?.getItem(AUTO_KEY) !== "off"; } catch { /* storage may be blocked */ }
  autoBox.checked = auto;
  const say = (text) => { pendingNote.textContent = text ?? ""; pendingNote.hidden = !text; };
  const switcher = root.querySelector(".device-switch");
  const realBtn = root.querySelector(".preview-real");
  const popBtn = root.querySelector(".preview-popout");
  let scroll = 0;
  let timer;
  let device = 0;
  let real = false;
  let win = null; // the preview window, while there is one
  let watch = null;
  let provider = null; // when set, the preview shows this HTML (the Welsh page) instead of the editable page

  // The frame is as wide as the screen it stands for, scaled to fit the pane; its height fills the pane.
  const layout = () => {
    const room = scroller.clientWidth - 32, tall = scroller.clientHeight - 32;
    if (room < 50 || tall < 50) return; // the pane is hidden
    const screen = DEVICES[device][1];
    const wide = real && device === 0 ? room : screen; // real size on "Desktop" simply fills the pane
    const scale = real ? 1 : Math.min(1, room / screen);
    stage.style.width = `${Math.round(wide * scale)}px`;
    stage.style.height = `${tall}px`;
    frame.style.width = `${wide}px`;
    frame.style.height = `${Math.round(tall / scale)}px`;
    frame.style.transform = scale < 1 ? `scale(${scale})` : "";
    note.hidden = scale === 1 && device === 0;
    note.textContent = scale < 1 ? `A ${screen}px wide screen, shown at ${Math.round(scale * 100)}% to fit. Choose Real size for text at its true size.`
      : device ? `A ${screen}px wide screen at its real size.` : "";
  };
  new ResizeObserver(layout).observe(scroller);

  DEVICES.forEach(([label], i) => {
    const b = document.createElement("button");
    b.type = "button";
    b.textContent = label;
    b.setAttribute("aria-pressed", i === device ? "true" : "false");
    b.addEventListener("click", () => {
      device = i;
      switcher.querySelectorAll("button").forEach((x) => x.setAttribute("aria-pressed", String(x === b)));
      layout();
    });
    switcher.append(b);
  });
  realBtn.addEventListener("click", () => { real = !real; realBtn.setAttribute("aria-pressed", String(real)); layout(); });

  const selected = () => (store.selection === "page" ? "page" : store.selection);
  const open = () => win && !win.closed;
  const render = () => {
    clearTimeout(timer);
    dirty = false;
    waiting = false;
    say(null);
    let bodyHtml = null;
    try { bodyHtml = provider ? provider() : null; } catch (e) { bodyHtml = `<p style="padding:1rem">The Welsh preview could not be made: ${String(e.message).replace(/[<&]/g, "")}</p>`; }
    const html = previewDocument(store.page, { scroll, selected: selected(), bodyHtml });
    if (open()) win.postMessage({ ytd: "doc", html }, "*");
    else frame.srcdoc = html;
  };
  // Most changes show at once (a short wait lets a burst of them draw once). Typing passes a longer wait.
  const schedule = (wait = 150) => {
    clearTimeout(timer);
    if (!auto) { dirty = true; say("Changes not shown yet"); return; }
    say(wait > 500 ? "Updates when you stop typing" : null);
    waiting = true;
    timer = setTimeout(render, wait);
  };
  const paintAuto = () => { reloadBtn.hidden = auto; };
  paintAuto();
  autoBox.addEventListener("change", () => {
    auto = autoBox.checked;
    try { globalThis.localStorage?.setItem(AUTO_KEY, auto ? "on" : "off"); } catch { /* storage may be blocked */ }
    paintAuto();
    if (auto && dirty) render(); // switching automatic updates back on brings the preview up to date
    else if (!auto && waiting) { clearTimeout(timer); waiting = false; dirty = true; say("Changes not shown yet"); } // a booked redraw is cancelled, not lost
    else if (!auto) say(null);
  });
  reloadBtn.addEventListener("click", render);

  window.addEventListener("message", (e) => {
    if (!e.data?.ytd) return;
    if (win && e.source === win) {
      if (e.data.ytd === "window-ready") return render();
    } else if (e.source !== frame.contentWindow) return;
    if (e.data.ytd === "scroll") scroll = e.data.y;
    if (e.data.ytd === "select") onSelect(e.data.uid);
  });

  // ---- the preview window ---------------------------------------------------------------------------------------------
  const gone = () => {
    clearInterval(watch); watch = null; win = null;
    popBtn.disabled = false;
    onWindowChange(false);
    render();
    layout();
  };
  const popOut = () => {
    if (open()) { win.focus(); return true; }
    const w = window.open("", "ytd-preview", `popup,width=${Math.min(1280, screen.availWidth - 80)},height=${Math.min(900, screen.availHeight - 80)}`);
    if (!w) return false; // the browser blocked it
    win = w;
    win.document.open(); win.document.write(WINDOW_HOST); win.document.close();
    watch = setInterval(() => { if (win.closed) gone(); }, 400);
    onWindowChange(true);
    return true;
  };
  const bringBack = () => { if (open()) win.close(); gone(); };
  popBtn.addEventListener("click", () => { if (!popOut()) onWindowChange("blocked"); });
  window.addEventListener("pagehide", () => { if (open()) win.close(); });

  return {
    render,
    schedule,
    layout,
    popOut,
    bringBack,
    focusWindow() { if (open()) win.focus(); },
    // A window of this many page pixels wide (the tablet and phone presets), where the browser allows resizing.
    resizeWindow(width) { if (open()) win.resizeTo(width + (win.outerWidth - win.innerWidth), win.outerHeight); },
    get isWindow() { return open(); },
    useHtml(fn) { provider = fn; render(); },
    highlight(scrollTo = true) { (open() ? win : frame.contentWindow)?.postMessage({ ytd: "highlight", uid: selected(), scroll: scrollTo }, "*"); },
  };
}
