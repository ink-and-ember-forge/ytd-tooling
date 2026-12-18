// Code the editor pastes in as it is. Also what the importer keeps for anything it can't turn into a block without changing it.
export default {
  id: "html",
  label: "Custom code",
  description: "Your own code, used exactly as you paste it. Use it only when no other block does the job.",
  group: "Advanced",
  placement: "content",
  accepts: null,
  uses: [],
  fields: [{ type: "code", id: "html", label: "Code" }],
  defaults: () => ({ html: "" }),
  generateHTML: (v) => v.html,
  match: () => false,
  parse: (els) => ({ values: { html: els.map((e) => e.outerHTML).join("") } }),
};
