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
