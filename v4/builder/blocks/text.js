// Loose text: headings, paragraphs and lists, as the editor wrote them. It has no wrapper of its own, so on import any run of
// text elements that no other block claims becomes one of these.
export const TEXT_TAGS = new Set(["P", "UL", "OL", "H3", "H4", "H5", "H6", "BLOCKQUOTE"]);

export default {
  id: "text",
  label: "Text",
  description: "Paragraphs, sub-headings and lists.",
  group: "Text",
  placement: "content",
  accepts: null,
  uses: [],
  fields: [{ type: "rich-text", id: "html", label: "Your text" }],
  defaults: () => ({ html: "<p></p>" }),
  generateHTML: (values) => values.html,
  // Matches nothing by itself: the importer groups loose elements into it.
  match: () => false,
  parse: (els) => ({ values: { html: els.map((e) => e.outerHTML).join("") } }),
};
