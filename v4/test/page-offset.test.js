// The scroll offset script (v4/src/js/10-page-offset.js): how far anchored sections sit below the platform header and a sticky sub-nav.
// It runs here against a small fake page, because the measuring (offsetHeight, getComputedStyle) is the browser's job; what is tested is the arithmetic and the fallbacks.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const src = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../src/js");
const code = ["00-core.js", "10-page-offset.js"].map((f) => fs.readFileSync(path.join(src, f), "utf8")).join("\n");

// page: { width, chrome: { selector, height } | null, subnav: { height, position } | null, placeholder: element | undefined }
// An element is { selector, offsetHeight, position, top, children, shadowRoot }.
const element = (selector, offsetHeight, position = "static", extra = {}) => ({
  selector, offsetHeight, position, top: 0, children: [], shadowRoot: null,
  tagName: "DIV", id: "", classList: [selector.replace(/^\W+/, "")], closest: () => null,
  getBoundingClientRect() { return { top: 0, height: this.offsetHeight }; },
  ...extra,
});
const PLACEHOLDER = "[data-cms-block='site-chrome']";

function run({ width, chrome = null, subnav = null, placeholder = null }) {
  const nodes = [];
  if (chrome) nodes.push(element(chrome.selector, chrome.height, "fixed"));
  if (placeholder) nodes.push(placeholder);
  if (subnav) nodes.push(element(".subnav--sticky", subnav.height, subnav.position));
  const vars = {}, logs = [], listeners = {}, timers = [], watching = [];
  const document = {
    readyState: "complete",
    documentElement: { style: { setProperty: (k, v) => (vars[k] = v) } },
    querySelector: (s) => nodes.find((n) => n.selector === s) ?? null,
    querySelectorAll: () => [],
  };
  const window = {
    innerWidth: width,
    addEventListener: (t, fn) => (listeners[t] = fn),
    requestAnimationFrame: (fn) => fn(),
    MutationObserver: class { constructor(fn) { watching.push(fn); } observe() {} },
  };
  const getComputedStyle = (n) => ({ position: n.position, top: `${n.top}px` });
  new Function("window", "document", "getComputedStyle", "console", "setTimeout", code)(window, document, getComputedStyle, { log: (m) => logs.push(m) }, (fn) => timers.push(fn));
  return {
    vars, logs, timers, watching,
    resize: (w) => { window.innerWidth = w; listeners.resize(); },
    runTimers: () => timers.splice(0).forEach((fn) => fn()),
    changed: () => watching.forEach((fn) => fn()), // what the browser does when the watched header changes
  };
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
  assert.match(found.logs[0], /measured div\.public-site-header using its own offsetHeight/);
  assert.match(found.logs[0], /header height measured: 55px/);
});

test("the live platform: an empty placeholder at first, the header drawn into it later", () => {
  const placeholder = element(PLACEHOLDER, 0);
  const page = run({ width: 1280, placeholder });
  assert.equal(page.vars["--thinqi-navbar-height"], "95px", "not drawn yet: the fallback");
  assert.match(page.logs[0], /matched but has no height yet/);
  assert.ok(page.timers.length, "it looks again shortly");
  // the platform script draws a fixed 55px header (a fixed child takes no room in the placeholder itself)
  placeholder.children.push(element("thinqi-header", 55, "fixed"));
  page.changed();
  assert.equal(page.vars["--thinqi-navbar-height"], "55px");
  assert.equal(page.vars["--anchor-section-offset"], "55px");
  assert.match(page.logs.at(-1), /using a child, div\.thinqi-header \(fixed, 55px tall\)/);
});

test("a fixed header that does not start at the very top counts its offset; a sticky one counts too", () => {
  const placeholder = element(PLACEHOLDER, 0, "static", { children: [element("banner", 55, "fixed", { top: 10 })] });
  assert.equal(run({ width: 1280, placeholder }).vars["--thinqi-navbar-height"], "65px");
  const sticky = element(PLACEHOLDER, 0, "static", { children: [element("bar", 48, "sticky")] });
  assert.equal(run({ width: 1280, placeholder: sticky }).vars["--thinqi-navbar-height"], "48px");
});

test("a header with its own height, one nested a level down, and one in a shadow root are all measured", () => {
  assert.equal(run({ width: 1280, placeholder: element(PLACEHOLDER, 55) }).vars["--thinqi-navbar-height"], "55px");
  const nested = element(PLACEHOLDER, 0, "static", { children: [element("wrap", 0, "static", { children: [element("bar", 55, "fixed")] })] });
  assert.equal(run({ width: 1280, placeholder: nested }).vars["--thinqi-navbar-height"], "55px");
  const shadow = element(PLACEHOLDER, 0, "static", { shadowRoot: { children: [element("bar", 55, "fixed")] } });
  assert.equal(run({ width: 1280, placeholder: shadow }).vars["--thinqi-navbar-height"], "55px");
});

test("the live header plus a sticky sub-nav: the anchor offset clears both", () => {
  const placeholder = element(PLACEHOLDER, 0, "static", { children: [element("bar", 55, "fixed")] });
  const page = run({ width: 1280, placeholder, subnav: { height: 50, position: "sticky" } });
  assert.equal(page.vars["--thinqi-navbar-height"], "55px");
  assert.equal(page.vars["--anchor-section-offset"], "105px");
});

test("it stops looking again after ten seconds when there is never a header", () => {
  const page = run({ width: 1280 });
  let rounds = 0;
  while (page.timers.length && rounds < 100) { page.runTimers(); rounds++; }
  assert.equal(rounds, 40);
  assert.equal(page.logs.length, 1, "the same result is not logged again");
});
