// Homepage: a programme whose closing date has passed is hidden, not shown as closed. With none left, the whole band is hidden.
// (Programmes that are closed or open later are already hidden in the page's HTML.) isClosed is the pathway card's, in 65-pathways.js.
ready(() => {
  const band = document.querySelector(".home-programmes");
  if (!band) return;
  const cards = [...band.querySelectorAll(".home-programme")];
  cards.filter(isClosed).forEach((card) => card.setAttribute("hidden", ""));
  if (cards.every((card) => card.hidden)) band.setAttribute("hidden", "");
});
