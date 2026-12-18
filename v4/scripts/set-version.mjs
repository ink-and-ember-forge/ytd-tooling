// Moves pages to a different release of the central CSS and JS by changing their data-base-version.
//
//   node scripts/set-version.mjs 4.1.0                      every page
//   node scripts/set-version.mjs 4.1.0 pages/about.html     only the pages you name
//   node scripts/set-version.mjs 4                          float: every 4.x.x release, no integrity hash
//
// The version must already be in releases.json (see docs/release-workflow.md). Then run `node scripts/build.mjs`
// to point each page's <link> and <script> at that release.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const [version, ...named] = process.argv.slice(2);
const releases = JSON.parse(fs.readFileSync(path.join(root, "releases.json"), "utf8"));
const known = (v) => releases[v] || (/^\d+$/.test(v) && Object.keys(releases).some((r) => r.split(".")[0] === v));
if (!version || !known(version)) {
  console.error(`Usage: node scripts/set-version.mjs <version> [page...]\nKnown versions: ${Object.keys(releases).join(", ")}`);
  process.exit(1);
}

const pages = named.length
  ? named
  : ["pages", "library"].flatMap((dir) => fs.readdirSync(path.join(root, dir)).filter((f) => f.endsWith(".html")).map((f) => `${dir}/${f}`));

let changed = 0;
for (const rel of pages) {
  const file = path.join(root, rel);
  const html = fs.readFileSync(file, "utf8");
  const next = html.replace(/data-base-version="[^"]*"/g, `data-base-version="${version}"`);
  if (next !== html) {
    fs.writeFileSync(file, next);
    changed++;
  }
}
if (!named.length && !/^\d+$/.test(version)) { // the gallery shows an exact release, never a floating major
  const file = path.join(root, "index.html");
  const html = fs.readFileSync(file, "utf8");
  fs.writeFileSync(file, html.replace(/(<span data-template-version>)[^<]*/g, `$1${version}`));
}
console.log(`${changed} page(s) now on ${version}. Run \`node scripts/build.mjs\` next.`);
