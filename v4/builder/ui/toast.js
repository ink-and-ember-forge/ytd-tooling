// A short message at the bottom of the screen, with an optional action (Undo). It never steals focus.
export function toast(message, { actionLabel, onAction, timeout = 6000 } = {}) {
  const region = document.getElementById("toasts");
  const el = document.createElement("div");
  el.className = "toast";
  const text = document.createElement("span");
  text.textContent = message;
  el.append(text);
  const close = () => el.remove();
  if (actionLabel) {
    const b = document.createElement("button");
    b.type = "button";
    b.textContent = actionLabel;
    b.addEventListener("click", () => { onAction?.(); close(); });
    el.append(b);
  }
  region.append(el);
  if (timeout) setTimeout(close, timeout);
  return close;
}
