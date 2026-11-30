// Plain-language names for the changelog's technical terms, for the editor-facing views
// (What's changed, What's new). The developer-only Upgrade report keeps the technical names.
// Wording rules: docs/STYLEGUIDE.md. test/styleguide.test.js fails if a change type has no entry here.
import { BLOCK_LIST } from "../blocks/index.js";

export const PLAIN_TYPE = {
  additive: "New",
  visual: "Looks different",
  behaviour: "Works differently",
  fix: "Fix",
  breaking: "Important change",
  "tool-only": "Builder only",
};

// Shown as a tooltip on the label, so nobody has to guess.
export const PLAIN_TYPE_HELP = {
  additive: "Something new you can use. Your existing pages don't change.",
  visual: "Pages look a bit different after this change.",
  behaviour: "Works a little differently behind the scenes. Pages look the same.",
  fix: "Something that was broken now works properly.",
  breaking: "A name changed. Pages may need updating so they keep working.",
  "tool-only": "A change to the builder itself. Your pages are not affected.",
};

export const PLAIN_ACTION = {
  copy: "Paste in the new code",
  "hand-edit": "Make a small edit by hand",
  rebuild: "Rebuild it in the builder",
};

export function plainScope(scope) {
  if (scope === "base-css") return "Base style code (CSS)";
  if (scope === "base-js") return "Base behaviour code (JS)";
  if (scope === "base-html") return "Base HTML";
  if (scope === "tool") return "The builder itself";
  if (scope.startsWith("block:")) {
    const block = BLOCK_LIST.find((b) => b.id === scope.slice(6));
    return (block ? block.tabLabel || block.label : scope.slice(6)) + " block";
  }
  return scope;
}

// "27 Nov 2026". Falls back to the text as written if it isn't a date.
export function plainDate(iso) {
  const d = new Date(iso);
  return isNaN(d) ? String(iso) : d.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
}
