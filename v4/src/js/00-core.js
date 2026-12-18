// Core helpers and the behaviours every page gets. Each module below registers itself with ready().
// Nothing here knows about themes: a page's styling is the data-theme attribute on #page-container, read by the CSS only.

const MOBILE_MAX_WIDTH = 768;

const isMobile = () => window.innerWidth <= MOBILE_MAX_WIDTH;
const prefersReducedMotion = () =>
  window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const scrollBehavior = () => (prefersReducedMotion() ? "auto" : "smooth");

// Runs fn once the page is parsed, whether this file loads in the head or at the end of the body.
function ready(fn) {
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", fn, { once: true });
  } else {
    fn();
  }
}
