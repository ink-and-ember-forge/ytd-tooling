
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
