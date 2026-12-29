// The programme window: everything about one programme, with its card drawn beside it and what is still missing underneath.
// Two pages: the details, then the framework mapping (Done is on both, so it can be left for later).
// Changes are saved as they are typed (Done only closes it; Escape does the same), and Undo covers mistakes.
import { findNode, updateValues } from "../core/page.js";
import { missingFromProgramme } from "../core/checks.js";
import { BLOCKS } from "../blocks/index.js";
import { renderFields } from "./fields.js";
import { cardDocument } from "./preview.js";
import { mappingSection } from "./mapping.js";

const GROUPS = [
  { label: "The programme", ids: ["title", "description", "image", "url"] },
  { label: "Who and when", ids: ["audience", "staffGroups", "organisations", "provider", "duration", "delivery", "eligibility", "applications", "closes", "opensText"] },
];

// The fields in the window's order, under their two headings, without the ones this kind of page hides.
function windowFields(preset) {
  const fields = BLOCKS.pathway.fields.filter((f) => !f.hideOn?.includes(preset));
  return GROUPS.flatMap((g) => [{ type: "heading", label: g.label }, ...g.ids.map((id) => fields.find((f) => f.id === id)).filter(Boolean)]);
}

export function createProgrammeWindow(store, { onClose = () => {} } = {}) {
  const dialog = document.createElement("dialog");
  dialog.className = "programme-window";
  dialog.setAttribute("aria-labelledby", "programme-window-title");
  dialog.innerHTML = `
    <header class="programme-window-head"><h2 id="programme-window-title">Programme</h2><p class="help">Your changes are saved as you type.</p></header>
    <div class="programme-window-body">
      <div class="programme-window-form"><div data-page="details"></div><div data-page="mapping" hidden></div></div>
      <div class="programme-window-card"><h3>How the card looks</h3></div>
    </div>
    <footer class="programme-window-foot"><p class="programme-window-missing" role="status"></p><div class="programme-window-actions"><button type="button" class="btn-secondary" data-act="turn"></button><button type="button" class="btn-primary" data-act="done">Done</button></div></footer>`;
  document.body.append(dialog);
  const form = dialog.querySelector(".programme-window-form");
  const holder = dialog.querySelector(".programme-window-card");
  let frame = null; // the card's frame, there only while the window is open
  const missing = dialog.querySelector(".programme-window-missing");
  const details = form.querySelector('[data-page="details"]');
  const mapping = form.querySelector('[data-page="mapping"]');
  const turn = dialog.querySelector('[data-act="turn"]');
  const heading = dialog.querySelector("h2");
  let uid = null;

  const show = (second) => {
    details.hidden = second;
    mapping.hidden = !second;
    heading.textContent = second ? "Programme: framework mapping" : "Programme";
    turn.textContent = second ? "Back to details" : "Map to the framework";
    form.scrollTop = 0;
  };

  const node = () => (uid === null ? null : findNode(store.page, uid)?.node);

  const paint = () => {
    const n = node();
    if (!n) return;
    const list = missingFromProgramme(n.values, { hub: !!store.page.hub });
    const text = list.length ? `Still to add: ${list.join(", ")}.` : "Everything needed is filled in.";
    if (missing.textContent !== text) missing.textContent = text; // so it is only read out when it changes
    missing.classList.toggle("is-complete", !list.length);
    const grid = frame?.contentDocument?.querySelector(".card-grid");
    if (!grid) return;
    grid.innerHTML = BLOCKS.pathway.generateHTML(n.values);
    grid.querySelector("[data-framework]")?.removeAttribute("hidden"); // the editor sees the stages the public page is still hiding
  };

  turn.addEventListener("click", () => {
    show(mapping.hidden);
    (mapping.hidden ? details : mapping).querySelector("input, button")?.focus();
  });
  dialog.querySelector('[data-act="done"]').addEventListener("click", () => dialog.close());
  dialog.addEventListener("close", () => { const was = uid; uid = null; details.replaceChildren(); mapping.replaceChildren(); frame?.remove(); frame = null; onClose(was); });

  return {
    open(next) {
      uid = next;
      const n = node();
      const fields = windowFields(store.page.shell.preset);
      const save = (patch) => {
        store.apply((p) => updateValues(p, next, patch), { key: `block-${next}`, source: "form" });
        paint();
      };
      details.replaceChildren(
        // Only the form's own values are saved from it, so it can't undo what the mapping below has set.
        renderFields(fields, n.values, (values) => save(Object.fromEntries(fields.filter((f) => f.id).map((f) => [f.id, values[f.id]])))),
      );
      mapping.replaceChildren(mappingSection(() => node().values, save, { hub: !!store.page.hub }));
      show(false);
      frame = Object.assign(document.createElement("iframe"), { title: "How the card looks", tabIndex: -1, srcdoc: cardDocument(store.page) });
      frame.setAttribute("sandbox", "allow-same-origin");
      frame.addEventListener("load", paint);
      holder.append(frame);
      dialog.showModal();
      paint();
      form.querySelector("input")?.focus();
      form.scrollTop = 0;
    },
  };
}
