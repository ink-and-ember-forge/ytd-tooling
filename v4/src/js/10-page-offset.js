// Publish the heights of the platform navbar and the optional sticky subnav as CSS
// variables, so the page container and anchored sections clear them.

// Where the platform's own header (its "chrome") is looked for. The first one that has a height wins.
//   [data-cms-block='site-chrome']  the live platform: an empty placeholder at the top of <body> that the platform script fills in
//                                   AFTER this script has run, usually with a fixed or sticky header
//   div.app-chrome, .public-site-header   older platform markup and the mock header on this repo's test pages
const CHROME_SELECTORS = ["[data-cms-block='site-chrome']", "div.app-chrome", ".public-site-header"];
const SUBNAV_SELECTOR = ".subnav--sticky";

const describeElement = (el) =>
  el.tagName.toLowerCase() + (el.id ? "#" + el.id : "") + (el.classList.length ? "." + [...el.classList].join(".") : "");

// The height an element's header takes from the top of the screen. Its own height when it has one. When it has none, the
// platform has drawn the header as fixed or sticky children, which take no room in the element, so the lowest edge of
// those is used (their top offset plus their height, which does not change as the page scrolls).
function measureChrome(el) {
  if (el.offsetHeight) return { height: el.offsetHeight, via: "its own offsetHeight" };
  let bottom = 0;
  let via = null;
  const visit = (parent, depth) => {
    for (const child of parent.children || []) {
      const style = getComputedStyle(child);
      const box = child.getBoundingClientRect();
      if ((style.position === "fixed" || style.position === "sticky") && box.height > 0) {
        const edge = (parseFloat(style.top) || 0) + box.height;
        if (edge > bottom) {
          bottom = edge;
          via = `${describeElement(child)} (${style.position}, ${Math.round(box.height)}px tall)`;
        }
      } else if (depth < 3) visit(child, depth + 1);
    }
  };
  visit(el, 0);
  if (el.shadowRoot) visit(el.shadowRoot, 0);
  return bottom ? { height: Math.round(bottom), via: `a child, ${via}` } : { height: 0, via: null };
}

// Things at the top of the page that look like a header but are not what we measure. This is only for the console message,
// so you can see what the real chrome is called when the selectors above match nothing.
function chromeCandidates() {
  const found = [];
  const likely = "header, nav, [id*='chrome' i], [class*='chrome' i], [id*='header' i], [class*='header' i], [id*='navbar' i], [class*='navbar' i], [data-cms-block]";
  document.querySelectorAll(likely).forEach((el) => {
    if (found.length >= 8 || el.closest("#page-container")) return;
    const box = el.getBoundingClientRect();
    const position = getComputedStyle(el).position;
    if (box.height > 0 && (position === "fixed" || position === "sticky" || box.top <= 5)) {
      found.push(`${describeElement(el)} (position ${position}, top ${Math.round(box.top)}px, height ${Math.round(box.height)}px)`);
    }
  });
  return found;
}

let lastChromeReport = "";
const watched = new WeakSet();
let mutations = null;
let resizes = null;
let queued = false;
let retries = 0;

// The platform script draws its header after this one has run, and may change it later, so measure again when it does.
function watchChrome(el) {
  if (!el) return;
  if (el.shadowRoot) watchChrome(el.shadowRoot); // a header drawn inside a shadow root is invisible to observers on its host
  if (watched.has(el)) return;
  watched.add(el);
  const again = () => {
    if (queued) return;
    queued = true;
    (window.requestAnimationFrame || ((fn) => setTimeout(fn, 16)))(() => {
      queued = false;
      updateScrollOffset();
    });
  };
  if (window.MutationObserver) {
    mutations = mutations || new window.MutationObserver(again);
    mutations.observe(el, { childList: true, subtree: true, attributes: true, attributeFilter: ["style", "class", "hidden"] });
  }
  if (window.ResizeObserver && el.nodeType === 1) {
    resizes = resizes || new window.ResizeObserver(again);
    resizes.observe(el);
  }
}

function updateScrollOffset() {
  const mobile = isMobile();
  let navbar = null;
  let matched = null;
  let measured = { height: 0, via: null };
  const tried = [];
  for (const selector of CHROME_SELECTORS) {
    const el = document.querySelector(selector);
    if (!el) {
      tried.push(`${selector}: not on the page`);
      continue;
    }
    watchChrome(el);
    const result = measureChrome(el);
    tried.push(`${selector}: found, ${result.height ? result.height + "px" : "height 0 (empty, or not drawn yet)"}`);
    if (!navbar) {
      navbar = el;
      matched = selector;
      measured = result;
    }
    if (result.height) {
      navbar = el;
      matched = selector;
      measured = result;
      break;
    }
  }
  const subnav = document.querySelector(SUBNAV_SELECTOR);

  const navbarHeight = measured.height;
  // Fallback for pages with no measurable navbar.
  const navbarOffset = navbarHeight || (mobile ? 137 : 95);
  // The subnav is only added when it is sticky, so it only takes up space when it is.
  const subnavHeight =
    subnav && getComputedStyle(subnav).position === "sticky" ? subnav.offsetHeight : 0;
  const anchorOffset = navbarOffset + subnavHeight;

  const root = document.documentElement.style;
  root.setProperty("--anchor-section-offset", `${anchorOffset}px`);
  root.setProperty("--thinqi-navbar-height", `${navbarOffset}px`);

  // Tells you how the header height was found. Logged when something changes, not on every resize event.
  const how = !navbar
    ? `nothing matched, so the fallback ${navbarOffset}px is used (${mobile ? "width 768px or less" : "wider than 768px"})`
    : navbarHeight
      ? `measured ${describeElement(navbar)} using ${measured.via}`
      : `${describeElement(navbar)} matched but has no height yet (hidden, empty, or the platform has not drawn it), so the fallback ${navbarOffset}px is used until it changes`;
  const report = [
    "[ytd-template] platform header height",
    `  looked for, in order: ${tried.join("  |  ")}`,
    `  result: ${how}`,
    `  header height measured: ${navbarHeight}px   used as --thinqi-navbar-height: ${navbarOffset}px`,
    `  sticky sub-nav (${SUBNAV_SELECTOR}): ${subnav ? `found, counts ${subnavHeight}px (position ${getComputedStyle(subnav).position})` : "none on this page"}`,
    `  --anchor-section-offset: ${anchorOffset}px   window width: ${window.innerWidth}px`,
    `  other header-like elements at the top of the page: ${chromeCandidates().join("; ") || "none found"}`,
  ].join("\n");
  if (report !== lastChromeReport) {
    lastChromeReport = report;
    console.log(report);
  }
  // While no header has been measured, look again a few times a second for the first ten seconds: the platform may draw it late,
  // in a place that cannot be observed.
  if (!navbarHeight && retries < 40) {
    retries++;
    setTimeout(updateScrollOffset, 250);
  }
}
ready(updateScrollOffset);
window.addEventListener("resize", updateScrollOffset);
window.addEventListener("load", updateScrollOffset); // the platform script is added at the end of the page
