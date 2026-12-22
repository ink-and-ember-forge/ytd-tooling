// The scroll offset script (v4/src/js/10-page-offset.js): how far anchored sections sit below the platform header and a sticky sub-nav.
// It runs here against a small fake page, because the measuring (offsetHeight, getComputedStyle) is the browser's job; what is tested is the arithmetic and the fallbacks.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const src = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../src/js");
const code = ["00-core.js", "10-page-offset.js"].map((f) => fs.readFileSync(path.join(src, f), "utf8")).join("\n");

// page: { width, chrome: { selector, height } | null, subnav: { height, position } | null }
function run({ width, chrome = null, subnav = null }) {
  const el = (selector, height, position = "static") => ({ selector, offsetHeight: height, position, tagName: "DIV", id: "", classList: [selector.replace(/^\W+/, "")], closest: () => null, getBoundingClientRect: () => ({ top: 0, height }) });
  const nodes = [];
  if (chrome) nodes.push(el(chrome.selector, chrome.height, "fixed"));
  if (subnav) nodes.push(el(".subnav--sticky", subnav.height, subnav.position));
  const vars = {}, logs = [], listeners = {};
  const document = {
    readyState: "complete",
    documentElement: { style: { setProperty: (k, v) => (vars[k] = v) } },
    querySelector: (s) => nodes.find((n) => n.selector === s) ?? null,
    querySelectorAll: () => [],
  };
  const window = { innerWidth: width, addEventListener: (t, fn) => (listeners[t] = fn), matchMedia: () => ({ matches: false }) };
  const getComputedStyle = (n) => ({ position: n.position });
  new Function("window", "document", "getComputedStyle", "console", code)(window, document, getComputedStyle, { log: (m) => logs.push(m) });
  return { vars, logs, resize: (w) => { window.innerWidth = w; listeners.resize(); } };
}

test("with no platform header at a width between 577px and 768px, the phone fallback (137px) is used", () => {
  for (const width of [577, 700, 768]) {
    const { vars } = run({ width });
    assert.equal(vars["--thinqi-navbar-height"], "137px", `at ${width}px`);
    assert.equal(vars["--anchor-section-offset"], "137px", `at ${width}px`);
  }
});

test("with no platform header on a wide screen, the desktop fallback (95px) is used", () => {
  assert.equal(run({ width: 1280 }).vars["--thinqi-navbar-height"], "95px");
});

test("a sticky sub-nav adds its height to the anchor offset, with or without a platform header, at any width", () => {
  const sticky = { height: 60, position: "sticky" };
  assert.equal(run({ width: 700, subnav: sticky }).vars["--anchor-section-offset"], "197px"); // 137 + 60
  assert.equal(run({ width: 1280, subnav: sticky }).vars["--anchor-section-offset"], "155px"); // 95 + 60
  const chrome = { selector: ".public-site-header", height: 55 };
  const r = run({ width: 1280, chrome, subnav: sticky });
  assert.equal(r.vars["--thinqi-navbar-height"], "55px");
  assert.equal(r.vars["--anchor-section-offset"], "115px"); // 55 + 60
});

test("a sub-nav that is not sticky adds nothing", () => {
  assert.equal(run({ width: 700, subnav: { height: 60, position: "static" } }).vars["--anchor-section-offset"], "137px");
});

test("a measured header wins over the fallback, and div.app-chrome is tried first", () => {
  assert.equal(run({ width: 1280, chrome: { selector: "div.app-chrome", height: 72 } }).vars["--thinqi-navbar-height"], "72px");
  assert.equal(run({ width: 700, chrome: { selector: ".public-site-header", height: 55 } }).vars["--thinqi-navbar-height"], "55px");
});

test("the console message says what was looked for, what was found and the height used, and is not repeated for the same result", () => {
  const none = run({ width: 1280 });
  assert.equal(none.logs.length, 1);
  assert.match(none.logs[0], /div\.app-chrome/);
  assert.match(none.logs[0], /\.public-site-header/);
  assert.match(none.logs[0], /nothing matched, so the fallback 95px is used/);
  none.resize(1281); // the width is part of the message, so this is news
  none.resize(1281); // the same result again is not
  assert.equal(none.logs.length, 2);

  const found = run({ width: 1280, chrome: { selector: ".public-site-header", height: 55 } });
  assert.match(found.logs[0], /measured the first match, div\.public-site-header, with offsetHeight/);
  assert.match(found.logs[0], /header height measured: 55px/);
});
