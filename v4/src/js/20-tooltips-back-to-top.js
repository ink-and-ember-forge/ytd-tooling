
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
