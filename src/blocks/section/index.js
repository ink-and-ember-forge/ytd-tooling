import { loadBlockAsset } from "../../lib/assets.js";
import { escapeHTML, slugify } from "../../lib/html.js";

export default {
  id: "section",
  label: "Section",
  // How the block appears in the builder's tab bar (display only).
  group: "Structure",
  tabLabel: "Section",
  description: "Start here for every new part of your page. It makes a section with a title, and a matching link for the contents list at the top of the page. The two always match, so the link always goes to the right place.",
  fields: [
    { type: "text", id: "title", label: "Section title", placeholder: "e.g. Putting into practice" },
    { type: "checkbox", id: "tightHeading", label: "This section comes directly below the page title",
      help: "Tick this if this is the first section and there is no “At a glance” box above it. It removes the big gap under the page title." }
  ],
  warnings: (values) => (values.title || "").trim()
    ? []
    : ["Give your section a title. Until you do, the code uses a placeholder name, and the contents list entry will have no words."],
  htmlOutputLabel: "Code for this section. Paste it into the main part of your page (.content-body). Then paste your other blocks where it says “Content goes here”.",
  generateHTML: (values) => {
    const title = values.title.trim();
    const headingClass = values.tightHeading ? ' class="tight-heading"' : "";
    return `<section id="${slugify(title)}">
  <h2${headingClass}>${escapeHTML(title)}</h2>

  <!-- Content goes here -->

</section>`;
  },
  secondaryHTML: {
    label: "Contents list entry. Paste it inside the <nav id=\"table-of-contents\"> part of your page (the contents list at the top).",
    generate: (values) => {
      const title = values.title.trim();
      return `<li><a href="#${slugify(title)}" class="toc-link">${escapeHTML(title)}</a></li>`;
    }
  },
  explain: JSON.parse(await loadBlockAsset(import.meta.url, "explain.json")),
  guide: await loadBlockAsset(import.meta.url, "how-it-works.html"),
};
