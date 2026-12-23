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
