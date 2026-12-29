// The second page of the programme window: primary stage, secondary stages, then one grid of competencies with a tick column
// for each chosen stage. It is redrawn after every change, keeping what was open and where the keyboard was.
import { STAGES, AREAS, FRAMEWORK_REQUIRED, stageName, mapping, canToggleSecondary } from "../core/framework.js";

const el = (tag, props = {}, ...kids) => {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...kids);
  return node;
};
const hidden = (text) => el("span", { className: "visually-hidden", textContent: text });

// `read()` gives the programme's values now; `write(patch)` saves a change to them.
export function mappingSection(read, write, { hub = false } = {}) {
  const root = el("div", { className: "mapping" });
  const open = new Set(); // the domains opened in the grid

  const change = (patch) => { write(patch); draw(); };

  const choosePrimary = (stage) => {
    const m = mapping(read());
    if (stage === m.primary) return;
    if (m.secondary.length && !window.confirm("Changing the primary stage removes the secondary stages. Change it?")) return;
    change({ stagePrimary: stage, stageSecondary: [], dropped: {} });
  };

  const stageButtons = (legend, choices, pressed, disabled, onPick) =>
    el("fieldset", { className: "stage-buttons" }, el("legend", { textContent: legend }),
      ...choices.map(([id, name]) => {
        const b = el("button", { type: "button", className: "mini", textContent: name, disabled: disabled(id), onclick: () => onPick(id) });
        b.dataset.key = `${legend}-${id}`;
        b.setAttribute("aria-pressed", String(pressed(id)));
        return b;
      }));

  function grid(m) {
    const columns = [m.primary, ...m.secondary];
    const body = el("tbody");
    const ticks = (stage) => (stage === m.primary ? m.competencies : m.stages[stage]);
    for (const area of AREAS) {
      body.append(el("tr", { className: "mapping-area" }, el("th", { colSpan: columns.length + 1, scope: "colgroup", textContent: area.name })));
      for (const d of area.domains) {
        const isOpen = open.has(d.id);
        const toggle = el("button", { type: "button", className: "mapping-domain", onclick: () => { open.has(d.id) ? open.delete(d.id) : open.add(d.id); draw(); } },
          el("span", { textContent: isOpen ? "▾" : "▸", ariaHidden: "true" }), ` ${d.name}`);
        toggle.dataset.key = d.id;
        toggle.setAttribute("aria-expanded", String(isOpen));
        body.append(el("tr", {}, el("th", { scope: "row" }, toggle),
          ...columns.map((s) => el("td", { textContent: `${d.competencies.filter(([id]) => ticks(s).includes(id)).length} of ${d.competencies.length}` }))));
        if (!isOpen) continue;
        for (const [id, text] of d.competencies) {
          body.append(el("tr", { className: "mapping-competency" }, el("th", { scope: "row", textContent: text }),
            ...columns.map((s) => {
              const primary = s === m.primary;
              if (!primary && !m.competencies.includes(id)) return el("td", {}, el("span", { textContent: "–", ariaHidden: "true" }), hidden("Not in the primary stage"));
              const box = el("input", { type: "checkbox", checked: ticks(s).includes(id), ariaLabel: `${text}: ${stageName(s)}` });
              box.dataset.key = `${id}-${s}`;
              box.disabled = !primary && box.checked && ticks(s).length === 1; // a stage keeps at least one
              box.addEventListener("change", () => {
                const v = read();
                if (primary) return change({ competencies: box.checked ? [...m.competencies, id] : m.competencies.filter((c) => c !== id) });
                const dropped = new Set(v.dropped?.[s] ?? []);
                box.checked ? dropped.delete(id) : dropped.add(id);
                change({ dropped: { ...v.dropped, [s]: [...dropped] } });
              });
              return el("td", {}, box);
            })));
        }
      }
    }
    return el("table", { className: "mapping-grid" },
      el("thead", {}, el("tr", {}, el("th", { scope: "col", textContent: "Competency" }), ...columns.map((s) => el("th", { scope: "col", textContent: stageName(s) })))),
      body);
  }

  function draw() {
    const key = root.contains(document.activeElement) ? document.activeElement.dataset.key : null;
    const m = mapping(read());
    root.replaceChildren(
      el("h3", { className: "field-heading", textContent: "Framework mapping" }),
      el("p", { className: "help", textContent: hub || !FRAMEWORK_REQUIRED ? "You can leave this for now and choose Done. Until it is filled in, the card shows no stage when the framework is switched on." : "Every programme needs a primary stage and at least one competency before you can get the page's code. You can choose Done and come back to it." }),
      stageButtons("Primary stage", [["", "Not mapped yet"], ...STAGES], (id) => id === m.primary, () => false, choosePrimary),
    );
    if (m.primary) {
      root.append(
        stageButtons("Secondary stages (up to two)", STAGES.filter(([id]) => id !== m.primary), (id) => m.secondary.includes(id), (id) => !canToggleSecondary(m.primary, m.secondary, id), (id) => {
          const v = read();
          const on = !m.secondary.includes(id);
          const dropped = { ...v.dropped };
          delete dropped[id]; // a stage that is added starts with all of the primary's
          change({ stageSecondary: on ? [...m.secondary, id] : m.secondary.filter((s) => s !== id), dropped });
        }),
        el("p", { className: "help", textContent: "Stages must follow on from each other. A secondary stage starts with the primary stage's competencies, and you can take some away." }),
        grid(m),
      );
    }
    if (key) root.querySelector(`[data-key="${key}"]`)?.focus();
  }
  draw();
  return root;
}
