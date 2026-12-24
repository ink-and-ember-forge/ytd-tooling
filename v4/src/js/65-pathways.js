// Pathways directory: the filters narrow the programme cards as they are changed, and closed programmes move to the end.
// Every word shown is already in the page's HTML (so it can be translated); this only shows, hides and reorders.
//   <section class="pathways__filters" hidden>   hidden until this runs, so without JavaScript every programme simply shows
//   <select data-filter-by="staff-group">        matched against each card's data-staff-group (or data-organisation)
//   <input type="checkbox" data-filter-non-nhs>  programmes with data-non-nhs-provider="true" are hidden unless ticked
//   data-closes="2027-03-14" or "open"           closed after the end of that day, UK time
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
  const count = root.querySelector("[data-results-count]");

  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/London", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
  const isClosed = (card) => /^\d{4}-\d{2}-\d{2}$/.test(card.dataset.closes) && today > card.dataset.closes;
  cards.forEach((card) => {
    if (!isClosed(card)) return;
    card.querySelector("[data-until]")?.setAttribute("hidden", "");
    card.querySelector("[data-closed]")?.removeAttribute("hidden");
  });
  // Open before closed; otherwise the order the page was written in.
  [...cards].sort((a, b) => isClosed(a) - isClosed(b)).forEach((card) => grid.append(card));

  const listed = (card, name, value) => (card.getAttribute(`data-${name}`) || "").split(" ").includes(value);

  // While the filters are hidden, say what is still being applied.
  function showStill() {
    const applied = selects.filter((s) => s.value).map((s) => s.options[s.selectedIndex].textContent.trim());
    if (nonNhs.checked) applied.push(nonNhs.parentElement.textContent.trim());
    still.querySelector("span").textContent = applied.join(", ");
    still.toggleAttribute("hidden", !(panel.hasAttribute("hidden") && applied.length));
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
    count.textContent = String(shown);
    none.toggleAttribute("hidden", shown > 0);
    showStill();
  }

  apply();
  status.setAttribute("role", "status"); // from here on, so that only the reader's own changes are announced
  filters.removeAttribute("hidden");
  filters.addEventListener("change", apply);
  filters.querySelector("[data-clear-filters]").addEventListener("click", () => {
    selects.forEach((s) => (s.value = ""));
    nonNhs.checked = false;
    apply();
  });
  // The panel's own script (50-collapsible-panel) has hidden or shown it by the time this runs.
  filters.querySelector("[data-panel-toggle]").addEventListener("click", showStill);
});
