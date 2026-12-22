// Publish the heights of the platform navbar and the optional sticky subnav as CSS
// variables, so the page container and anchored sections clear them.

// Where the platform's own header (its "chrome") is looked for, in this order. The first one found is measured.
const CHROME_SELECTORS = ["div.app-chrome", ".public-site-header"];
const SUBNAV_SELECTOR = ".subnav--sticky";

const describeElement = (el) =>
  el.tagName.toLowerCase() + (el.id ? "#" + el.id : "") + (el.classList.length ? "." + [...el.classList].join(".") : "");

// Things at the top of the page that look like a header but are not what we measure. This is only for the console message,
// so you can see what the real chrome is called when the selectors above match nothing.
function chromeCandidates() {
  const found = [];
  const likely = "header, nav, [id*='chrome' i], [class*='chrome' i], [id*='header' i], [class*='header' i], [id*='navbar' i], [class*='navbar' i]";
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

function updateScrollOffset() {
  const mobile = isMobile();
  let navbar = null;
  let matched = null;
  for (const selector of CHROME_SELECTORS) {
    navbar = document.querySelector(selector);
    if (navbar) {
      matched = selector;
      break;
    }
  }
  const subnav = document.querySelector(SUBNAV_SELECTOR);

  const navbarHeight = navbar ? navbar.offsetHeight : 0;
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
      ? `measured the first match, ${describeElement(navbar)}, with offsetHeight`
      : `${describeElement(navbar)} matched but its offsetHeight is 0 (hidden?), so the fallback ${navbarOffset}px is used`;
  const report = [
    "[ytd-template] platform header height",
    `  looked for (first match wins): ${CHROME_SELECTORS.join("  then  ")}`,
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
}
ready(updateScrollOffset);
window.addEventListener("resize", updateScrollOffset);
