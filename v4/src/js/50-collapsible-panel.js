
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
