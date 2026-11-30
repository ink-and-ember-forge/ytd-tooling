// Small, non-blocking messages ("Copied", "Removed card 2 — Undo"). Replaces alert().
let region;

function getRegion() {
  if (!region) {
    region = document.createElement("div");
    region.className = "toasts";
    region.setAttribute("role", "status");
    region.setAttribute("aria-live", "polite");
    document.body.appendChild(region);
  }
  return region;
}

// toast("Copied"), or toast("Removed", { actionLabel: "Undo", onAction: () => ... })
export function toast(message, { actionLabel, onAction, timeout = 6000 } = {}) {
  const el = document.createElement("div");
  el.className = "toast";
  el.appendChild(document.createTextNode(message));
  let timer = null;
  const dismiss = () => { clearTimeout(timer); el.remove(); };
  if (actionLabel && onAction) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "toast-action";
    btn.textContent = actionLabel;
    btn.addEventListener("click", () => { onAction(); dismiss(); });
    el.appendChild(btn);
    const close = document.createElement("button");
    close.type = "button";
    close.className = "toast-close";
    close.setAttribute("aria-label", "Dismiss this message");
    close.textContent = "×";
    close.addEventListener("click", dismiss);
    el.appendChild(close);
  }
  getRegion().appendChild(el);
  // A message with Undo stays long enough to be used, and waits while the mouse or keyboard is on it.
  const life = actionLabel ? Math.max(timeout, 20000) : Math.min(timeout, 2500);
  const start = (ms) => { clearTimeout(timer); timer = setTimeout(dismiss, ms); };
  start(life);
  el.addEventListener("mouseenter", () => clearTimeout(timer));
  el.addEventListener("focusin", () => clearTimeout(timer));
  el.addEventListener("mouseleave", () => start(5000));
  return dismiss;
}
