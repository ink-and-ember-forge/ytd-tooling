// YTD template JS · version 4.1.0
(function () {
"use strict";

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
// Tooltips (Bootstrap). A page without Bootstrap simply gets no tooltips.
ready(() => {
  if (!window.bootstrap) return;
  document
    .querySelectorAll('[data-bs-toggle="tooltip"]')
    .forEach((el) => new bootstrap.Tooltip(el, { container: el }));
});

// Back to top: appears after half a screen (a whole screen on phones).
ready(() => {
  const backToTopBtn = document.querySelector(".back-to-top");
  if (!backToTopBtn) return;
  window.addEventListener("scroll", () => {
    const threshold = isMobile() ? window.innerHeight : window.innerHeight / 2;
    backToTopBtn.style.display = window.scrollY < threshold ? "none" : "flex";
  });
  backToTopBtn.addEventListener("click", (e) => {
    e.stopPropagation();
    window.scrollTo({ top: 0, behavior: scrollBehavior() });
  });
});
// Icon-toggle accordion: one panel open at a time. The "active" class on the
// panel and on the tile is the single source of truth; CSS shows and hides.
// openAccordion and openAccordionKey are global because the markup calls them from onclick and onkeydown.
function setTileActive(tile, active) {
  tile.classList.toggle("active", active);
  // The tile's parent is the trigger, which may carry aria-expanded.
  const trigger = tile.parentElement;
  if (trigger && trigger.hasAttribute("aria-expanded")) {
    trigger.setAttribute("aria-expanded", String(active));
  }
}

function openAccordion(tileColumn, contentId) {
  const tile = tileColumn.querySelector(".data-icon-card");
  const content = document.getElementById(contentId);
  const opening = !content.classList.contains("active");

  document.querySelectorAll(".content-display.active").forEach((panel) => {
    if (panel !== content) panel.classList.remove("active");
  });
  document.querySelectorAll(".data-icon-card.active").forEach((other) => {
    if (other !== tile) setTileActive(other, false);
  });

  content.classList.toggle("active", opening);
  setTileActive(tile, opening);
  if (!opening) return;

  // On mobile the panel opens directly under its tile.
  if (isMobile()) tileColumn.insertAdjacentElement("afterend", content);
  content.scrollIntoView({ behavior: scrollBehavior(), block: "start" });
}

function openAccordionKey(event, tileColumn, contentId) {
  if (event.key === "Enter" || event.key === " ") {
    event.preventDefault(); // Space would otherwise scroll the page
    openAccordion(tileColumn, contentId);
  }
}

window.openAccordion = openAccordion;
window.openAccordionKey = openAccordionKey;
// Info callout: a .info-toggle button opens the callout named by its aria-controls.
// It closes on a second click on the toggle, a click anywhere else, or Escape.
// One set of listeners serves every toggle on the page.
ready(() => {
  const toggles = document.querySelectorAll(".info-toggle");
  if (!toggles.length) return;

  const setOpen = (toggle, callout, open) => {
    callout.toggleAttribute("hidden", !open);
    toggle.setAttribute("aria-expanded", String(open));
  };
  const calloutFor = (toggle) =>
    document.getElementById(toggle.getAttribute("aria-controls"));

  document.addEventListener("click", (e) => {
    const clicked = e.target.closest(".info-toggle");
    toggles.forEach((toggle) => {
      const callout = calloutFor(toggle);
      if (!callout) return;
      if (toggle === clicked) {
        setOpen(toggle, callout, callout.hasAttribute("hidden"));
      } else if (!callout.contains(e.target)) {
        setOpen(toggle, callout, false);
      }
    });
  });

  document.addEventListener("keydown", (e) => {
    if (e.key !== "Escape") return;
    toggles.forEach((toggle) => {
      const callout = calloutFor(toggle);
      if (callout) setOpen(toggle, callout, false);
    });
  });
});
// Collapsible panel: <button data-panel-toggle aria-controls="panel-id" aria-expanded="true"> shows and hides the panel.
// The button's text switches between data-label-show and data-label-hide (default "Show filters" / "Hide filters").
ready(() => {
  document.querySelectorAll("[data-panel-toggle]").forEach((toggle) => {
    const panel = document.getElementById(toggle.getAttribute("aria-controls"));
    if (!panel) return;
    const showLabel = toggle.dataset.labelShow || "Show filters";
    const hideLabel = toggle.dataset.labelHide || "Hide filters";

    toggle.addEventListener("click", () => {
      const open = panel.hasAttribute("hidden");
      panel.toggleAttribute("hidden", !open);
      toggle.textContent = open ? hideLabel : showLabel;
      toggle.setAttribute("aria-expanded", String(open));
    });
  });
});
// Resource filter: a search box and a row of chips narrow a list of cards.
//   <input data-filter-search>               free text, matched against each card's data-filter words
//   <button class="pill pill--chip" data-chip="pdf">    one kind at a time; data-chip="" means all
//   <li data-filter="welcome pack pdf">      the words a card can be found by
//   <p class="filter-bar__count">            "3 resources shown"
ready(() => {
  const search = document.querySelector("[data-filter-search]");
  if (!search) return;

  const chips = document.querySelectorAll(".pill--chip[data-chip]");
  const cards = document.querySelectorAll("[data-filter]");
  const count = document.querySelector(".filter-bar__count");
  let kind = "";

  function applyFilter() {
    const text = search.value.trim().toLowerCase();
    let shown = 0;
    cards.forEach((card) => {
      const tags = card.dataset.filter;
      const visible = tags.includes(text) && (!kind || tags.includes(kind));
      card.style.display = visible ? "" : "none";
      if (visible) shown++;
    });
    if (count) count.textContent = `${shown} resources shown`;
  }

  search.addEventListener("input", applyFilter);
  chips.forEach((chip) => {
    chip.addEventListener("click", () => {
      chips.forEach((other) => other.classList.remove("is-on"));
      chip.classList.add("is-on");
      kind = chip.dataset.chip;
      applyFilter();
    });
  });
  applyFilter();
});
// Programme cards (pathways directory and organisation hubs): closed programmes say so and move to the end.
// Pathways directory: the filters narrow the programme cards as they are changed, and closed programmes move to the end.
// On phones the filters start closed, behind a "Filters (2)" button that says how many are applied.
// Every word shown is already in the page's HTML (so it can be translated); this only shows, hides and reorders.
//   <section class="pathways__filters" hidden>   hidden until this runs, so without JavaScript every programme simply shows
//   <select data-filter-by="staff-group">        matched against each card's data-staff-group (or data-organisation)
//   <input type="checkbox" data-filter-non-nhs>  programmes with data-non-nhs-provider="true" are hidden unless ticked
//   data-closes="2027-03-14", "open", "later"    a date closes after the end of that day, UK time
//               or "closed"                      closed now, with no new date yet
//   ?staff-group=dental&organisation=...&non-nhs=on   the filters are read from the address and kept in it, so a filtered link works
// Closed programmes say so, and go after the open ones; otherwise the order the page was written in.
//
// The Leadership and Management Framework is written into the page hidden ([data-framework]) and shown only when the address has
// ?framework=on. This hides it from view; it is not a security measure. With it on, the directory also has:
//   ?stage=2              programmes whose main stage it is ("Best fit"), then those for which it is an extra one ("Also suitable")
//   ?develop=teams,quality-1   programmes covering any of the chosen domains or competencies, most matches first
const frameworkOn = () => new URLSearchParams(window.location.search).get("framework") === "on";

const todayInUk = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/London", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
const isClosed = (card) => card.dataset.closes === "closed" || (/^\d{4}-\d{2}-\d{2}$/.test(card.dataset.closes) && todayInUk > card.dataset.closes);

ready(() => {
  if (frameworkOn()) document.querySelectorAll("[data-framework]").forEach((el) => el.removeAttribute("hidden"));
  const cards = [...document.querySelectorAll(".card--pathway")];
  cards.filter(isClosed).forEach((card) => {
    card.querySelector("[data-until]")?.setAttribute("hidden", "");
    card.querySelector("[data-closed]")?.removeAttribute("hidden");
    card.parentElement.append(card);
  });
});

ready(() => {
  const root = document.querySelector(".pathways");
  const filters = root?.querySelector(".pathways__filters");
  if (!filters) return;

  const grid = root.querySelector(".card-grid--pathways");
  const cards = [...grid.querySelectorAll(".card--pathway")];
  const selects = [...filters.querySelectorAll("select[data-filter-by]")];
  const nonNhs = filters.querySelector("[data-filter-non-nhs]");
  const panel = filters.querySelector(".filters__panel");
  const still = root.querySelector(".pathways__still");
  const none = root.querySelector(".pathways__none");
  const status = root.querySelector(".pathways__status");
  const counts = root.querySelectorAll("[data-results-count]");
  const opener = filters.querySelector("[data-filters-open]");
  const toggle = filters.querySelector("[data-panel-toggle]");

  const framework = frameworkOn();
  const alsoGrid = root.querySelector(".card-grid--also");
  const stageButtons = framework ? [...document.querySelectorAll(".pathways__stages [data-stage]")] : [];
  const boxes = framework ? [...filters.querySelectorAll("input[data-develop]")] : [];
  const developOpen = filters.querySelector("[data-develop-open]");
  const developList = filters.querySelector(".pathways__develop-list");
  const words = (card, name) => (card.getAttribute(`data-${name}`) || "").split(" ").filter(Boolean);
  const inDomain = (id, domain) => id.startsWith(`${domain}-`);
  const order = new Map(cards.map((card, i) => [card, i]));
  const domainRows = new Map(cards.map((card) => [card, [...card.querySelectorAll(".card__domains li")]]));
  let stage = "";

  // What the reader has chosen to develop. A ticked domain is one choice; once competencies inside it are ticked, they count instead.
  function choices() {
    const ticked = boxes.filter((b) => b.checked).map((b) => b.dataset.develop);
    return ticked.filter((id) => !ticked.some((other) => inDomain(other, id)));
  }
  // The programme's competencies for the chosen stage (an extra stage may have fewer than the main one).
  const competenciesFor = (card) => words(card, stage && stage !== card.dataset.stagePrimary ? `competencies-stage-${stage}` : "competencies");
  const covers = (have, choice) => have.some((id) => id === choice || inDomain(id, choice));

  // "Covers 2 of your 3", up to three domains (the matching ones first), and the competencies for the chosen stage.
  function describe(card, have, chosen) {
    card.querySelectorAll(".card__competencies [data-competency]").forEach((li) => li.toggleAttribute("hidden", !have.includes(li.dataset.competency)));
    card.querySelectorAll(".card__competencies [data-domain]").forEach((d) => d.toggleAttribute("hidden", !have.some((id) => inDomain(id, d.dataset.domain))));
    const coverage = card.querySelector(".card__coverage");
    if (!coverage) return;
    coverage.toggleAttribute("hidden", !chosen.length);
    coverage.querySelector("[data-covered]").textContent = String(chosen.filter((c) => covers(have, c)).length);
    coverage.querySelector("[data-chosen]").textContent = String(chosen.length);
    const rows = domainRows.get(card).map((li) => {
      const mine = have.filter((id) => inDomain(id, li.dataset.domain));
      return { li, n: mine.length, matched: chosen.some((c) => (c === li.dataset.domain ? mine.length > 0 : mine.includes(c))) };
    });
    rows.sort((a, b) => b.matched - a.matched);
    let listed = 0, more = 0;
    rows.forEach(({ li, n, matched }) => {
      li.querySelector("[data-n]").textContent = String(n);
      li.classList.toggle("is-matched", matched);
      const show = n > 0 && listed < 3;
      if (show) listed++;
      else if (n > 0) more++;
      li.toggleAttribute("hidden", !show);
      li.parentElement.append(li);
    });
    const moreLine = coverage.querySelector(".card__more");
    moreLine.querySelector("[data-more]").textContent = String(more);
    moreLine.toggleAttribute("hidden", !more);
  }

  function setDevelop(open) {
    developList.toggleAttribute("hidden", !open);
    developOpen.setAttribute("aria-expanded", String(open));
  }

  // Anything else in the address (the platform's own, or the framework switch) is left as it is.
  const fromAddress = () => {
    const query = new URLSearchParams(window.location.search);
    selects.forEach((s) => {
      const value = query.get(s.dataset.filterBy);
      if ([...s.options].some((o) => o.value === value)) s.value = value;
    });
    nonNhs.checked = query.get("non-nhs") === "on";
    if (!framework) return;
    const wanted = query.get("stage") || "";
    stage = stageButtons.some((b) => b.dataset.stage === wanted) ? wanted : "";
    const develop = (query.get("develop") || "").split(",");
    boxes.forEach((b) => (b.checked = develop.includes(b.dataset.develop)));
    boxes.filter((b) => b.checked).forEach((b) => b.closest("details")?.setAttribute("open", ""));
  };
  const toAddress = () => {
    const url = new URL(window.location.href);
    const set = (name, value) => (value ? url.searchParams.set(name, value) : url.searchParams.delete(name));
    selects.forEach((s) => set(s.dataset.filterBy, s.value));
    set("non-nhs", nonNhs.checked ? "on" : "");
    if (framework) {
      set("stage", stage);
      set("develop", boxes.filter((b) => b.checked).map((b) => b.dataset.develop).join(","));
    }
    if (url.href !== window.location.href) window.history.replaceState(window.history.state, "", url.href);
  };

  const listed = (card, name, value) => (card.getAttribute(`data-${name}`) || "").split(" ").includes(value);

  // While the filters are hidden, say what is still being applied.
  function showStill() {
    const applied = selects.filter((s) => s.value).map((s) => s.options[s.selectedIndex].textContent.trim());
    if (nonNhs.checked) applied.push(nonNhs.parentElement.textContent.trim());
    boxes.filter((b) => choices().includes(b.dataset.develop)).forEach((b) => applied.push(b.parentElement.textContent.trim()));
    still.querySelector("span").textContent = applied.join(", ");
    still.toggleAttribute("hidden", !(panel.hasAttribute("hidden") && applied.length));
    opener.querySelector("[data-filters-count]").textContent = applied.length ? `(${applied.length})` : "";
  }

  function setOpen(open) {
    panel.toggleAttribute("hidden", !open);
    opener.setAttribute("aria-expanded", String(open));
    toggle.setAttribute("aria-expanded", String(open));
    toggle.textContent = toggle.getAttribute(open ? "data-label-hide" : "data-label-show");
    showStill();
  }

  function apply() {
    const chosen = choices();
    const found = cards.map((card) => {
      const have = framework ? competenciesFor(card) : [];
      const best = !stage || card.dataset.stagePrimary === stage;
      const matches = chosen.filter((c) => covers(have, c)).length;
      const match =
        selects.every((s) => !s.value || listed(card, s.dataset.filterBy, s.value)) &&
        (nonNhs.checked || card.dataset.nonNhsProvider !== "true") &&
        (best || words(card, "stage-secondary").includes(stage)) &&
        (!chosen.length || matches > 0);
      card.toggleAttribute("hidden", !match);
      if (framework) describe(card, have, chosen);
      return { card, match, best, matches };
    });
    if (framework) {
      // Most matches first, then open before closed, then the order the page was written in (which already has closed ones last).
      found.sort((a, b) => b.matches - a.matches || isClosed(a.card) - isClosed(b.card) || order.get(a.card) - order.get(b.card));
      found.forEach(({ card, match, best }) => (match && !best ? alsoGrid : grid).append(card));
    }
    const shown = found.filter((f) => f.match);
    const also = shown.filter((f) => !f.best).length;
    root.querySelector('[data-group="all"]').toggleAttribute("hidden", !!stage);
    root.querySelectorAll('[data-group="best"]').forEach((h) => h.toggleAttribute("hidden", h.dataset.stage !== stage || shown.length === also));
    root.querySelector('[data-group="also"]').toggleAttribute("hidden", !also);
    alsoGrid.toggleAttribute("hidden", !also);
    stageButtons.forEach((button) => button.setAttribute("aria-pressed", String(button.dataset.stage === stage)));
    if (developOpen) filters.querySelector("[data-develop-count]").textContent = String(chosen.length);
    counts.forEach((el) => (el.textContent = String(shown.length)));
    none.toggleAttribute("hidden", shown.length > 0);
    showStill();
  }

  function changed() {
    apply();
    toAddress();
  }

  fromAddress();
  apply();
  status.setAttribute("role", "status"); // from here on, so that only the reader's own changes are announced
  filters.removeAttribute("hidden");
  filters.addEventListener("change", changed);
  root.querySelectorAll("[data-clear-filters]").forEach((button) =>
    button.addEventListener("click", () => {
      selects.forEach((s) => (s.value = ""));
      nonNhs.checked = false;
      boxes.forEach((b) => (b.checked = false));
      changed();
      if (button.closest(".pathways__still")) (isMobile() ? opener : toggle).focus(); // the line it was in has gone
    })
  );
  opener.addEventListener("click", () => setOpen(panel.hasAttribute("hidden")));
  filters.querySelector("[data-filters-done]").addEventListener("click", () => {
    setOpen(false);
    opener.focus();
  });
  // Closed to start with on a phone, open on a wider screen, also when the window crosses from one to the other.
  const phone = window.matchMedia(`(max-width: ${MOBILE_MAX_WIDTH}px)`);
  phone.addEventListener("change", () => setOpen(!phone.matches));
  if (phone.matches) setOpen(false);
  // On a phone the long development list folds behind its own button.
  if (developOpen) {
    phone.addEventListener("change", () => setDevelop(!phone.matches));
    if (phone.matches) setDevelop(false);
    developOpen.addEventListener("click", () => setDevelop(developList.hasAttribute("hidden")));
  }
  stageButtons.forEach((button) =>
    button.addEventListener("click", () => {
      stage = button.dataset.stage;
      changed();
    })
  );
  // The panel's own script (50-collapsible-panel) has hidden or shown it by the time this runs.
  toggle.addEventListener("click", showStill);
});
// Homepage: a programme whose closing date has passed is hidden, not shown as closed. With none left, the whole band is hidden.
// (Programmes that are closed or open later are already hidden in the page's HTML.) isClosed is the pathway card's, in 65-pathways.js.
ready(() => {
  const band = document.querySelector(".home-programmes");
  if (!band) return;
  const cards = [...band.querySelectorAll(".home-programme")];
  cards.filter(isClosed).forEach((card) => card.setAttribute("hidden", ""));
  if (cards.every((card) => card.hidden)) band.setAttribute("hidden", "");
});
// The shared footer. A page opts in with <div class="site-footer" data-ytd-footer></div> inside #page-container. The words and
// addresses are fetched from v4/footer/<theme>.json as the page loads, so a change to that file reaches every page with no release.
// Whatever is already in the div is the fallback: it stays if the file can't be read.
// The Welsh footer is shown when the address starts /cy/ (the CMS puts the language there).
// builder/core/footer.js writes the same markup from the same data, and a test holds the two together.
const FOOTER_BASE = "https://ink-and-ember-forge.github.io/ytd-tooling/v4/footer/";

const footerLang = () => {
  const first = window.location.pathname.split("/")[1] || "";
  return /^cy(-|$)/i.test(first) || /^cy(-|$)/i.test(document.documentElement.lang) ? "cy" : "en";
};

const footerEsc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

function footerHtml(data, lang) {
  const text = (v) => (typeof v === "string" ? v : "");
  const list = (v) => (Array.isArray(v) ? v : []);
  const pick = (o, key) => (lang === "cy" && text(o[`${key}Cy`]).trim() ? text(o[`${key}Cy`]) : text(o[key]));
  const highlight = (s) => footerEsc(s).replace(/\*([^*]+)\*/g, "<strong>$1</strong>");
  const isLocal = (url) => {
    try {
      const u = new URL(url.trim(), "https://local.invalid/");
      if (u.hostname === "local.invalid") return true;
      if (u.protocol !== "https:" && u.protocol !== "http:") return false;
      return u.hostname === "ytydysgu.heiw.wales" || u.hostname.endsWith(".ytydysgu.heiw.wales");
    } catch (e) {
      return false;
    }
  };
  const anchor = (l) => {
    let url = pick(l, "url");
    if (/^\s*(javascript|data|vbscript):/i.test(url) || !url.trim()) url = "#placeholder";
    const opens = l.newTab === true ? ` target="_blank" rel="${isLocal(url) ? "noopener" : "noopener noreferrer"}"` : "";
    const tail = l.newTab === true ? `<span class="visually-hidden"> ${lang === "cy" ? "(yn agor mewn tab newydd)" : "(opens in a new tab)"}</span><i class="fa-solid fa-up-right-from-square button-icon" aria-hidden="true"></i>` : "";
    return `<a href="${footerEsc(url)}"${opens}>${footerEsc(pick(l, "label"))}${tail}</a>`;
  };
  const items = (links) => list(links).filter((l) => l && text(l.label).trim()).map((l) => `<li>${anchor(l)}</li>`).join("");
  const title = pick(data, "title");
  const groups = list(data.groups).slice(0, 4).map((g) => `<div class="site-footer__group"><h3>${highlight(pick(g, "heading"))}</h3><ul>${items(g.links)}</ul></div>`).join("");
  const journey = title || groups ? `<div class="site-footer__journey"><div class="site-footer__inner">${title ? `<h2>${highlight(title)}</h2>` : ""}<div class="site-footer__grid">${groups}</div></div></div>` : "";
  const bar = items(data.bar);
  return `${journey}${bar ? `<nav class="site-footer__bar" aria-label="${footerEsc(pick(data, "barLabel") || "More about this site")}"><ul>${bar}</ul></nav>` : ""}`;
}

ready(() => {
  const slot = document.querySelector("#page-container [data-ytd-footer]");
  if (!slot || !window.fetch) return;
  const theme = slot.closest("#page-container").getAttribute("data-theme") === "ytydysgu" ? "ytydysgu" : "gwella";
  window
    .fetch(`${slot.getAttribute("data-ytd-footer") || FOOTER_BASE}${theme}.json`)
    .then((response) => (response.ok ? response.json() : Promise.reject(new Error(`HTTP ${response.status}`))))
    .then((data) => {
      const html = footerHtml(data, footerLang());
      if (html) slot.innerHTML = html;
    })
    .catch((error) => console.warn("The footer could not be loaded, so the page shows its own copy.", error));
});
// Profession guidance page: the search box over the profession groups and professions, and one open panel at a time.
// Acts only on [data-ytd-role-search], so it never touches an older page that carries its own script.
// Every word shown or read out is already in the page's HTML (#search-messages), so a translated page needs no other script.
ready(() => {
  const root = document.querySelector("[data-ytd-role-search]");
  const search = root?.querySelector(".roles__search");
  if (!search) return;

  const input = search.querySelector("input");
  const list = search.querySelector("[role='listbox']");
  const status = search.querySelector("[aria-live]");
  const results = root.querySelector(".roles__result");
  const content = root.querySelector(".roles__content");
  const message = (id) => search.querySelector(`[data-search-message="${id}"]`)?.textContent.trim() ?? "";
  const words = (el) => (el?.textContent ?? "").replace(/\s+/g, " ").trim();
  const links = [...root.querySelectorAll(".roles__links a")];

  // What can be searched for, in page order: each group (by its heading, the name in the list of groups, or one of the other
  // words given for it in data-filter, separated by commas), then its professions.
  const items = [];
  content.querySelectorAll(".roles__group").forEach((group) => {
    const label = words(group.querySelector(":scope > h2"));
    const link = links.find((a) => a.getAttribute("href") === `#${group.id}`);
    const others = (group.dataset.filter ?? "").split(",").map((word) => word.trim());
    items.push({ label, names: [label, words(link), ...others], source: group });
    group.querySelectorAll(".accordion-button[data-searchable]").forEach((button) => {
      const name = words(button);
      items.push({ label: name, names: [name], source: button.closest(".roles__profession") });
    });
  });

  let shown = [];
  let active = -1;
  const hidden = new Map(); // what was hidden to show a result, and whether it was hidden before

  const announce = (text) => {
    status.textContent = text;
  };
  const close = () => {
    shown = [];
    active = -1;
    list.replaceChildren();
    input.setAttribute("aria-expanded", "false");
    input.removeAttribute("aria-activedescendant");
  };
  const restore = () => {
    results.replaceChildren();
    hidden.forEach((was, el) => {
      el.hidden = was;
    });
    hidden.clear();
  };
  const reset = () => {
    input.value = "";
    close();
    restore();
    announce("");
  };

  // A copy of what was picked, with ids of its own so that nothing on the page is doubled.
  const copyOf = (source) => {
    const copy = source.cloneNode(true);
    const all = [copy, ...copy.querySelectorAll("*")];
    const ids = new Set(all.map((el) => el.id).filter(Boolean));
    all.forEach((el) => {
      if (el.id) el.id += "-result";
      for (const name of ["data-bs-target", "href"]) {
        const value = el.getAttribute(name);
        if (value?.startsWith("#") && ids.has(value.slice(1))) el.setAttribute(name, `${value}-result`);
      }
      for (const name of ["aria-controls", "aria-labelledby"]) if (ids.has(el.getAttribute(name))) el.setAttribute(name, `${el.getAttribute(name)}-result`);
    });
    return copy;
  };

  const show = (item) => {
    close();
    restore();
    input.value = item.label;
    const copy = copyOf(item.source);
    let target;
    if (copy.matches(".roles__group")) {
      // A group is shown as it first is on the page: its panels closed.
      copy.querySelectorAll(".accordion-collapse").forEach((p) => p.classList.remove("show"));
      copy.querySelectorAll(".accordion-button").forEach((b) => {
        b.classList.add("collapsed");
        b.setAttribute("aria-expanded", "false");
      });
      target = copy.querySelector("h2");
      target.tabIndex = -1;
    } else {
      target = copy.querySelector(".accordion-button");
      target.classList.remove("collapsed");
      target.setAttribute("aria-expanded", "true");
      copy.querySelector(".accordion-collapse").classList.add("show");
      content.querySelectorAll(".accordion-collapse.show").forEach(shut);
    }
    results.append(copy);
    for (let el = search.nextElementSibling; el; el = el.nextElementSibling) {
      if (el === results) continue;
      hidden.set(el, el.hidden);
      el.hidden = true;
    }
    announce(`${message("showing")} ${item.label || message("selected")}`);
    target.focus();
  };

  const highlight = (index) => {
    active = index;
    [...list.children].forEach((li, i) => {
      li.classList.toggle("is-active", i === active);
      li.setAttribute("aria-selected", String(i === active));
    });
    const li = list.children[active];
    if (!li) return input.removeAttribute("aria-activedescendant");
    input.setAttribute("aria-activedescendant", li.id);
    li.scrollIntoView({ block: "nearest" });
  };

  const suggest = () => {
    const query = input.value.trim().toLowerCase();
    close();
    if (!query) return announce("");
    shown = items.filter((item) => item.names.some((name) => name.toLowerCase().includes(query)));
    const option = (text, className) => {
      const li = document.createElement("li");
      li.className = className;
      li.setAttribute("role", "option");
      li.textContent = text;
      list.append(li);
      return li;
    };
    input.setAttribute("aria-expanded", "true");
    if (!shown.length) {
      option(message("none"), "roles__option roles__option--none").setAttribute("aria-disabled", "true");
      return announce(message("none"));
    }
    shown.forEach((item, i) => {
      const li = option(item.label, "roles__option");
      li.id = `suggestion-${i}`;
      li.setAttribute("aria-selected", "false");
      li.addEventListener("click", () => show(item));
      li.addEventListener("mousemove", () => highlight(i));
    });
    announce(`${message("available")} ${shown.length}. ${message("browse")}`);
  };

  input.addEventListener("input", () => {
    restore();
    suggest();
  });
  input.addEventListener("focus", () => input.select());
  input.addEventListener("keydown", (e) => {
    const open = input.getAttribute("aria-expanded") === "true";
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      if (!open) suggest();
      if (!shown.length) return;
      const step = e.key === "ArrowDown" ? 1 : -1;
      highlight(active < 0 ? (step > 0 ? 0 : shown.length - 1) : (active + step + shown.length) % shown.length);
    } else if (e.key === "Enter") {
      e.preventDefault();
      if (shown.length) show(shown[Math.max(active, 0)]);
    } else if (e.key === "Escape") {
      e.preventDefault();
      if (open) close();
      else reset();
    } else if (e.key === "Tab") close();
  });
  document.addEventListener("click", (e) => {
    if (!search.contains(e.target)) close();
  });
  links.forEach((a) => a.addEventListener("click", reset));

  // Only one panel open at a time, across the whole page.
  function shut(panel) {
    if (window.bootstrap) return window.bootstrap.Collapse.getOrCreateInstance(panel, { toggle: false }).hide();
    panel.classList.remove("show");
  }
  root.addEventListener("show.bs.collapse", (e) => {
    root.querySelectorAll(".accordion-collapse.show").forEach((panel) => panel !== e.target && shut(panel));
  });

  search.hidden = false;
});
// References: a small box with the title of the source opens when a marker is pointed at or reached with Tab. The marker itself is
// an ordinary link to the list, so everything still works without this. Escape closes the box; the pointer can move on to it.
ready(() => {
  const links = document.querySelectorAll("a.ref__link");
  if (!links.length) return;
  let box = null;
  let owner = null;
  let timer;

  const close = () => {
    clearTimeout(timer);
    if (!box) return;
    box.remove();
    owner.removeAttribute("aria-describedby");
    box = owner = null;
  };
  const closeSoon = () => {
    clearTimeout(timer);
    timer = setTimeout(close, 150);
  };

  const open = (link) => {
    clearTimeout(timer);
    if (owner === link) return;
    close();
    const item = document.getElementById(link.getAttribute("href").slice(1));
    const title = item?.querySelector("a")?.cloneNode(true);
    if (!title) return;
    title.querySelectorAll(".visually-hidden, i").forEach((n) => n.remove());
    const host = link.closest("#page-container") || document.body;
    box = document.createElement("span");
    box.className = "ref-pop";
    box.id = "ref-pop";
    box.setAttribute("role", "tooltip");
    box.textContent = title.textContent.trim();
    box.addEventListener("mouseenter", () => clearTimeout(timer));
    box.addEventListener("mouseleave", closeSoon);
    host.appendChild(box);
    owner = link;
    link.setAttribute("aria-describedby", box.id);

    // Above the marker, kept inside the screen; below it when there is no room above.
    const at = link.getBoundingClientRect();
    const size = box.getBoundingClientRect();
    const room = document.documentElement.clientWidth;
    const left = Math.max(8, Math.min(at.left + at.width / 2 - size.width / 2, room - size.width - 8));
    const top = at.top - size.height - 6 < 8 ? at.bottom + 6 : at.top - size.height - 6;
    const base = box.offsetParent ? box.offsetParent.getBoundingClientRect() : { left: -window.scrollX, top: -window.scrollY };
    box.style.left = `${left - base.left}px`;
    box.style.top = `${top - base.top}px`;
  };

  links.forEach((link) => {
    link.addEventListener("mouseenter", () => open(link));
    link.addEventListener("mouseleave", closeSoon);
    link.addEventListener("focus", () => open(link));
    link.addEventListener("blur", close);
    link.addEventListener("click", close);
  });
  document.addEventListener("keydown", (e) => e.key === "Escape" && close());
});
// Icon tabs: the chosen button's panel is the only one shown. Arrow keys, Home and End move between the buttons, and Tab goes
// from the chosen button into its panel. Each set of tabs works on its own.
ready(() => {
  document.querySelectorAll(".icon-tabs").forEach((set) => {
    const tabs = [...set.querySelectorAll(":scope > .icon-tabs__list > [role='tab']")];
    const show = (chosen) => {
      tabs.forEach((tab) => {
        const on = tab === chosen;
        tab.setAttribute("aria-selected", String(on));
        tab.tabIndex = on ? 0 : -1;
        const panel = document.getElementById(tab.getAttribute("aria-controls"));
        if (panel) panel.hidden = !on;
      });
    };
    tabs.forEach((tab, i) => {
      tab.addEventListener("click", () => show(tab));
      tab.addEventListener("keydown", (e) => {
        const to = { ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: tabs.length - 1 }[e.key];
        if (to === undefined) return;
        e.preventDefault();
        const next = tabs[(to + tabs.length) % tabs.length];
        show(next);
        next.focus();
      });
    });
    show(tabs.find((t) => t.getAttribute("aria-selected") === "true") || tabs[0]);
  });
});
})();
