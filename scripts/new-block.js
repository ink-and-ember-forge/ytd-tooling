#!/usr/bin/env node
// Scaffolds a new block: npm run new-block -- my-block "My block"
// Creates src/blocks/<id>/ and adds it to src/blocks/index.js. See docs/ADDING-A-BLOCK.md.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const [id, label] = process.argv.slice(2);
if (!id || !/^[a-z][a-z0-9-]*$/.test(id) || !label) {
  console.error('Usage: npm run new-block -- <kebab-case-id> "Label"');
  process.exit(1);
}
const root = (p) => fileURLToPath(new URL("../" + p, import.meta.url));
const dir = root(`src/blocks/${id}/`);
if (existsSync(dir)) { console.error(`src/blocks/${id}/ already exists`); process.exit(1); }
mkdirSync(dir, { recursive: true });

const root_class = id;
writeFileSync(dir + "index.js", `import { loadBlockAsset } from "../../lib/assets.js";
import { escapeHTML } from "../../lib/html.js";

export default {
  id: "${id}",
  label: ${JSON.stringify(label)},
  // Words people read follow docs/STYLEGUIDE.md. The FIRST sentence of the description is the tab's tooltip:
  // make it work alone, keep it short, no "e.g.". Say what the block is, when to use it, and what it can't do.
  description: "Say in one short sentence what this block is. Then say when to use it, in plain words.",
  tabLabel: ${JSON.stringify(label)}, // the name on the tab: what an editor would say out loud (add it to the block names table in docs/STYLEGUIDE.md)
  // Field types: text, bullet-list, select, media-picker, rich-text, button-items, nav-card-items,
  // resource-card-items, icon-toggle-items, item-list (see src/ui/fields.js).
  fields: [
    // Short label; put any explanation in "help". The placeholder is an example, not an instruction.
    { type: "text", id: "title", label: "Title", placeholder: "e.g. A title", help: "One short sentence: what this box does, and what to do if you're not sure." }
  ],
  generateHTML: (values) => {
    return \`<div class="${root_class}">
  <h3>\${escapeHTML(values.title.trim())}</h3>
</div>\`;
  },
  css: await loadBlockAsset(import.meta.url, "block.css"),
  // js: await loadBlockAsset(import.meta.url, "block.js"),   // only if the block needs script (add block.js)
  guide: await loadBlockAsset(import.meta.url, "how-it-works.html"),
};
`);
writeFileSync(dir + "block.css", `  .${root_class} {
    /* Block CSS is nested inside #page-container in the assembled template. */
  }
`);
writeFileSync(dir + "how-it-works.html", `<!-- Write to docs/STYLEGUIDE.md: short sentences, plain words, a picture in the reader's head. -->
<div class="guide-tldr">
  <strong>In 30 seconds</strong>
  <p>Two or three sentences: what this block makes, and what it is like (a chest of drawers, a newspaper, an open book).</p>
</div>

<h4>A plain heading</h4>
<p>Say what happens, then show the real code, then say what the code means in plain words.</p>

<details>
  <summary>Extra detail: the code</summary>
  <p>Anything technical goes in here. Nobody has to read it to use the block.</p>
</details>
`);

// register
const reg = root("src/blocks/index.js");
let s = readFileSync(reg, "utf8");
const name = id.replace(/-(\w)/g, (_, c) => c.toUpperCase());
s = s.replace(/\nexport const BLOCK_LIST = \[/, `\nimport ${name} from "./${id}/index.js";\n\nexport const BLOCK_LIST = [`);
s = s.replace(/\n\];/, `\n  ${name},\n];`);
writeFileSync(reg, s);
console.log(`Created src/blocks/${id}/ and registered it.\nNext: write all the text to docs/STYLEGUIDE.md and add the block to its block names table, add fixtures in test/fixtures.js, an example in template/index.html, run npm run build && npm run snapshot:update && npm test.`);
