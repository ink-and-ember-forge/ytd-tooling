// A change from the changelog, as a card. Used by the Changelog tab and the Upgrade report.
import { makeEl, copyToClipboard } from "../lib/dom.js";
import { PLAIN_TYPE, PLAIN_TYPE_HELP, plainScope } from "./plain-labels.js";

export const ACTION_LABELS = {
  copy: "Copy the new code in",
  "hand-edit": "Hand edit the page",
  rebuild: "Rebuild in the tool",
};

export function copyTargetFor(scope) {
  if (scope === "base-css") return "Replace the base CSS";
  if (scope === "base-js") return "Replace the base JS";
  if (scope === "base-html") return "Replace the base HTML";
  if (scope.startsWith("block:")) return "Replace the CSS of the " + scope.slice(6) + " block";
  return "Replace the affected code";
}

// `replacement` is optional: { label, text } adds a button that copies the new code.
// `checkable` adds a "Done" tick box (the upgrade checklist); `onToggle` hears about it.
// `compact` shows just the summary (no scope tags or copy instructions), for changes already done for the author.
// `plain` is for editors: plain-language labels, no change id, and "Affects" in place of the technical scope.
export function changeCard(change, label, replacement, { checkable = false, onToggle, compact = false, plain = false } = {}) {
  const card = makeEl("div", "change-card");
  const head = makeEl("div", "change-card-head");
  if (!plain) head.appendChild(makeEl("span", "change-id", change.id));
  const typePill = makeEl("span", "change-type change-type--" + change.type, plain ? PLAIN_TYPE[change.type] || change.type : change.type);
  if (plain && PLAIN_TYPE_HELP[change.type]) typePill.title = PLAIN_TYPE_HELP[change.type];
  head.appendChild(typePill);
  if (label) head.appendChild(makeEl("span", "change-type change-type--action", label));
  card.appendChild(head);
  card.appendChild(makeEl("p", "change-summary", change.summary));
  if (!compact) {
    if (plain) {
      card.appendChild(makeEl("p", "change-meta", "Affects: " + plainScope(change.scope)));
      if (change.notes) {
        const notes = makeEl("p", "change-notes");
        notes.append(makeEl("strong", "", "For your page: "), change.notes);
        card.appendChild(notes);
      }
    } else {
      const meta = [change.scope];
      if (change.blocks && change.blocks.length) meta.push("blocks: " + change.blocks.join(", "));
      card.appendChild(makeEl("p", "change-meta", meta.join(" · ")));
      if (change.notes) card.appendChild(makeEl("p", "change-notes", change.notes));
    }
  }
  if (replacement) {
    const btn = makeEl("button", "copy-btn copy-btn--inline", replacement.label);
    btn.type = "button";
    btn.addEventListener("click", () => copyToClipboard(replacement.text, btn));
    card.appendChild(btn);
  }
  if (checkable) {
    const tick = makeEl("label", "change-done");
    const box = document.createElement("input");
    box.type = "checkbox";
    box.addEventListener("change", () => {
      card.classList.toggle("is-done", box.checked);
      if (onToggle) onToggle();
    });
    tick.append(box, " Done");
    card.appendChild(tick);
  }
  return card;
}
