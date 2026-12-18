
// Publish the heights of the platform navbar and the optional sticky subnav as CSS
// variables, so the page container and anchored sections clear them.
function updateScrollOffset() {
  const mobile = isMobile();
  const navbar =
    document.querySelector("div.app-chrome") ||
    document.querySelector(".public-site-header");
  const subnav = document.querySelector(".subnav--sticky");

  const navbarHeight = navbar ? navbar.offsetHeight : 0;
  // The subnav only takes up space beside the navbar on wider screens.
  const subnavHeight = subnav && !mobile ? subnav.offsetHeight : 0;

  // Fallbacks for pages with no measurable navbar.
  const anchorOffset = navbarHeight + subnavHeight || (mobile ? 137 : 145);
  const navbarOffset = navbarHeight || (mobile ? 137 : 95);

  const root = document.documentElement.style;
  root.setProperty("--anchor-section-offset", `${anchorOffset}px`);
  root.setProperty("--thinqi-navbar-height", `${navbarOffset}px`);
}
ready(updateScrollOffset);
window.addEventListener("resize", updateScrollOffset);
