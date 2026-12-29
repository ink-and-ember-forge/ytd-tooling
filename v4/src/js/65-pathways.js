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
ready(() => {
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/London", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
  const isClosed = (card) => card.dataset.closes === "closed" || (/^\d{4}-\d{2}-\d{2}$/.test(card.dataset.closes) && today > card.dataset.closes);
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

  // Anything else in the address (the platform's own, or the framework switch) is left as it is.
  const fromAddress = () => {
    const query = new URLSearchParams(window.location.search);
    selects.forEach((s) => {
      const value = query.get(s.dataset.filterBy);
      if ([...s.options].some((o) => o.value === value)) s.value = value;
    });
    nonNhs.checked = query.get("non-nhs") === "on";
  };
  const toAddress = () => {
    const url = new URL(window.location.href);
    const set = (name, value) => (value ? url.searchParams.set(name, value) : url.searchParams.delete(name));
    selects.forEach((s) => set(s.dataset.filterBy, s.value));
    set("non-nhs", nonNhs.checked ? "on" : "");
    if (url.href !== window.location.href) window.history.replaceState(window.history.state, "", url.href);
  };

  const listed = (card, name, value) => (card.getAttribute(`data-${name}`) || "").split(" ").includes(value);

  // While the filters are hidden, say what is still being applied.
  function showStill() {
    const applied = selects.filter((s) => s.value).map((s) => s.options[s.selectedIndex].textContent.trim());
    if (nonNhs.checked) applied.push(nonNhs.parentElement.textContent.trim());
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
    let shown = 0;
    cards.forEach((card) => {
      const match =
        selects.every((s) => !s.value || listed(card, s.dataset.filterBy, s.value)) &&
        (nonNhs.checked || card.dataset.nonNhsProvider !== "true");
      card.toggleAttribute("hidden", !match);
      if (match) shown++;
    });
    counts.forEach((el) => (el.textContent = String(shown)));
    none.toggleAttribute("hidden", shown > 0);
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
  // The panel's own script (50-collapsible-panel) has hidden or shown it by the time this runs.
  toggle.addEventListener("click", showStill);
});
