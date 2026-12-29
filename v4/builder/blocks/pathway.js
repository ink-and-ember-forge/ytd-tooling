// One programme on the pathways directory. The page is a fixed layout (see core/shells.js), so this belongs to it alone:
// `page: "directory-pathways"` keeps it out of the block library and out of the importer on every other page.
import { esc } from "./util.js";
import { has, textOf } from "../core/dom.js";
import { mapping, stageName, STAGES, AREAS } from "../core/framework.js";
import { STAFF_GROUPS, ORGANISATIONS, DELIVERY, isDate, dateText } from "../core/pathways.js";

const icon = (name) => `<i class="fa-solid ${name}" aria-hidden="true"></i>`;
const fact = (name, text, attrs = "") => `<li${attrs}>${icon(name)} ${text}</li>`;
const options = (list) => list.map(([value, label]) => ({ value, label }));
// Ticked values are written in the list's order, so the same choices always give the same page.
const ticked = (list, chosen) => list.map(([value]) => value).filter((v) => (chosen ?? []).includes(v)).join(" ");
const words = (el, name) => (el.getAttribute(name) ?? "").split(/\s+/).filter(Boolean);
// What the programme develops: "See competencies", and the coverage the page's script shows while the reader filters by development
// area. All the words are here, so they can be translated; the script only counts, hides and reorders.
function developed(competencies) {
  const domains = AREAS.flatMap((a) => a.domains)
    .map((d) => ({ ...d, has: d.competencies.filter(([id]) => competencies.includes(id)) }))
    .filter((d) => d.has.length);
  const counts = domains.map((d) => `<li data-domain="${d.id}">${d.name}: <span data-n>${d.has.length}</span> of ${d.competencies.length}</li>`).join("");
  const lists = domains.map((d) => `<div data-domain="${d.id}"><p><strong>${d.name}</strong></p><ul>${d.has.map(([id, text]) => `<li data-competency="${id}">${text}</li>`).join("")}</ul></div>`).join("");
  return `<div class="card__framework" data-framework hidden><div class="card__coverage" hidden><p class="card__covers">Covers <strong data-covered></strong> of your <strong data-chosen></strong></p><ul class="card__domains">${counts}</ul><p class="card__more" hidden>+ <span data-more></span> more domains</p></div><details class="card__competencies"><summary>See competencies</summary>${lists}</details></div>`;
}
const factText = (card, name) => textOf(card.querySelector(`.card__facts i.${name}`)?.parentElement);

export default {
  id: "pathway",
  page: "directory-pathways",
  label: "Programme",
  description: "One leadership or management programme, shown as a card.",
  group: "Pathways",
  placement: "pathways",
  accepts: null,
  uses: ["card", "btn"],
  fields: [
    { type: "text", id: "title", label: "Title" },
    { type: "textarea", id: "description", label: "Description", help: "The card shows the first three lines." },
    { type: "text", id: "image", label: "Picture web address", help: "The picture is decoration, so it has no description." },
    { type: "text", id: "url", label: "Web address of the programme's page" },
    { type: "text", id: "audience", label: "Who it is for", help: "A few words, for example Clinical staff." },
    { type: "ticks", id: "staffGroups", hideOn: ["organisation-hub"], label: "Staff groups", options: options(STAFF_GROUPS) },
    { type: "ticks", id: "organisations", hideOn: ["organisation-hub"], label: "Organisations", options: options(ORGANISATIONS) },
    { type: "select", id: "provider", hideOn: ["organisation-hub"], label: "Provider", options: [{ value: "nhs", label: "NHS" }, { value: "non-nhs", label: "Not NHS" }] },
    { type: "text", id: "duration", label: "Duration", help: "For example 9 months." },
    { type: "select", id: "delivery", label: "Delivery", options: [{ value: "", label: "Choose one" }, ...DELIVERY.map((d) => ({ value: d, label: d }))] },
    { type: "text", id: "eligibility", label: "Who can apply", help: "For example Open to NHS Wales and Social Care Wales." },
    { type: "select", id: "applications", label: "Applications", options: [{ value: "date", label: "Open until a closing date" }, { value: "open", label: "Open all year" }, { value: "later", label: "Opens later" }, { value: "closed", label: "Closed, with no new date yet" }] },
    { type: "date", id: "closes", label: "Closing date", help: "The page says Applications closed after the end of this day.", showIf: (v) => v.applications === "date" },
    { type: "text", id: "opensText", label: "When they open", help: "A short line, for example Nominations start Spring/Summer 2027.", showIf: (v) => v.applications === "later" },
    // The framework mapping has its own controls in the programme window (ui/mapping.js).
    { type: "framework", id: "stagePrimary", label: "Primary stage" },
    { type: "framework", id: "stageSecondary", label: "Secondary stages" },
    { type: "framework", id: "competencies", label: "Competencies" },
    { type: "framework", id: "dropped", label: "Competencies taken off a secondary stage" },
  ],
  defaults: () => ({ title: "New programme", description: "", image: "", url: "#placeholder", audience: "", staffGroups: [], organisations: [], provider: "nhs", duration: "", delivery: "", eligibility: "", applications: "date", closes: "", opensText: "", stagePrimary: "", stageSecondary: [], competencies: [], dropped: {} }),
  generateHTML: (v) => {
    const closes = ["open", "later", "closed"].includes(v.applications) ? v.applications : isDate(v.closes) ? v.closes : "";
    const how = [v.duration, v.delivery].filter(Boolean).join(" · ");
    const facts = [
      v.audience && fact("fa-user-check", esc(v.audience)),
      how && fact("fa-clock", esc(how)),
      v.eligibility && fact("fa-briefcase", esc(v.eligibility)),
      closes === "open" && fact("fa-clipboard-check", "<strong>Open for applications all year</strong>"),
      closes === "later" && v.opensText && fact("fa-hourglass-start", `<strong>${esc(v.opensText)}</strong>`),
      closes === "closed" && fact("fa-circle-xmark", "<strong>Applications closed</strong>"),
      // Both are written, so both can be translated; the page's script shows the second once the date has passed.
      isDate(closes) && fact("fa-clipboard-check", `<strong>Applications close ${dateText(closes)}</strong>`, " data-until"),
      isDate(closes) && fact("fa-circle-xmark", "<strong>Applications closed</strong>", " data-closed hidden"),
    ].filter(Boolean).join("");
    // Nothing about the framework shows until it is switched on: the pills are written hidden.
    const m = mapping(v);
    const attr = (name, value) => (value ? ` data-${name}="${value}"` : "");
    const framework = attr("stage-primary", m.primary) + attr("stage-secondary", m.secondary.join(" ")) + attr("competencies", m.competencies.join(" ")) + m.secondary.map((s) => attr(`competencies-stage-${s}`, m.stages[s].join(" "))).join("");
    const pill = (text, also = "") => `<span class="card__stage${also}">${text}</span>`;
    const pills = m.primary ? `<p class="card__stages" data-framework hidden>${[pill(stageName(m.primary)), ...m.secondary.map((s) => pill(`Also ${stageName(s)}`, " card__stage--also"))].join(" ")}</p>` : "";
    return `<div class="card card--pathway" data-staff-group="${ticked(STAFF_GROUPS, v.staffGroups)}" data-organisation="${ticked(ORGANISATIONS, v.organisations)}" data-non-nhs-provider="${v.provider === "non-nhs"}" data-closes="${closes}"${framework}><img src="${esc(v.image)}" alt="" class="card__img card__img--banner" /><div class="card__body">${pills}<h3>${esc(v.title)}</h3><p class="card__desc">${esc(v.description)}</p><ul class="card__facts">${facts}</ul>${m.competencies.length ? developed(m.competencies) : ""}<a href="${esc(v.url)}" class="btn btn--block btn--sm">Find out more<span class="visually-hidden">: ${esc(v.title)}</span></a></div></div>`;
  },
  match: (el) => has(el, "card--pathway"),
  parse: (el) => {
    const closes = el.getAttribute("data-closes") ?? "";
    const how = factText(el, "fa-clock").split("·").map((s) => s.trim()).filter(Boolean);
    const delivery = DELIVERY.includes(how[how.length - 1]) ? how.pop() : "";
    const stagePrimary = el.getAttribute("data-stage-primary") ?? "";
    const stageSecondary = words(el, "data-stage-secondary");
    const competencies = words(el, "data-competencies");
    const dropped = Object.fromEntries(STAGES.filter(([s]) => el.hasAttribute(`data-competencies-stage-${s}`))
      .map(([s]) => [s, competencies.filter((c) => !words(el, `data-competencies-stage-${s}`).includes(c))])
      .filter(([, gone]) => gone.length));
    return {
      values: {
        stagePrimary,
        stageSecondary,
        competencies,
        dropped,
        title: textOf(el.querySelector("h3")),
        description: textOf(el.querySelector(".card__desc")),
        image: el.querySelector("img")?.getAttribute("src") ?? "",
        url: el.querySelector("a.btn")?.getAttribute("href") ?? "",
        audience: factText(el, "fa-user-check"),
        staffGroups: words(el, "data-staff-group"),
        organisations: words(el, "data-organisation"),
        provider: el.getAttribute("data-non-nhs-provider") === "true" ? "non-nhs" : "nhs",
        duration: how.join(" · "),
        delivery,
        eligibility: factText(el, "fa-briefcase"),
        applications: ["open", "later", "closed"].includes(closes) ? closes : "date",
        closes: isDate(closes) ? closes : "",
        opensText: factText(el, "fa-hourglass-start"),
      },
    };
  },
};
