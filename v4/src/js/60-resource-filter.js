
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
