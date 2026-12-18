// Builds the central stylesheet and script from src/ into dist/, and records their integrity hashes in releases.json.
//
//   src/css/*.css  ->  dist/ytd-template.css
//   src/js/*.js    ->  dist/ytd-template.js
//
// Files are joined in file-name order (hence the 00-, 10-, ... prefixes). The version comes from the VERSION file.
// dist/ is committed: pages load it from a tagged GitHub release through jsDelivr, so the tag has to contain it.
//
//   node scripts/build-central.mjs           rebuild dist/ and releases.json
//   node scripts/build-central.mjs --check   exit 1 if dist/ or releases.json is out of date (used in CI)
//
// A version that has been tagged must never be rebuilt: change the source, bump VERSION, build again.
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const checkOnly = process.argv.includes("--check");
const version = fs.readFileSync(path.join(root, "VERSION"), "utf8").trim();
if (!/^\d+\.\d+\.\d+$/.test(version)) throw new Error(`VERSION must look like 4.0.0, not "${version}"`);

const parts = (dir, ext) =>
  fs
    .readdirSync(path.join(root, "src", dir))
    .filter((f) => f.endsWith(ext))
    .sort()
    .map((f) => fs.readFileSync(path.join(root, "src", dir, f), "utf8").trim());

const css = `/* YTD template CSS · version ${version} */\n\n${parts("css", ".css").join("\n\n")}\n`;
const js = `// YTD template JS · version ${version}\n(function () {\n"use strict";\n\n${parts("js", ".js").join("\n")}\n})();\n`;

const hash = (text) => "sha384-" + crypto.createHash("sha384").update(text).digest("base64");
const releasesFile = path.join(root, "releases.json");
const releases = fs.existsSync(releasesFile) ? JSON.parse(fs.readFileSync(releasesFile, "utf8")) : {};
const entry = { css: hash(css), js: hash(js) };
const nextReleases = { ...releases, [version]: entry };

const outputs = [
  ["dist/ytd-template.css", css],
  ["dist/ytd-template.js", js],
  ["releases.json", JSON.stringify(nextReleases, null, 2) + "\n"],
];

let stale = 0;
for (const [rel, content] of outputs) {
  const file = path.join(root, rel);
  if (fs.existsSync(file) && fs.readFileSync(file, "utf8") === content) continue;
  stale++;
  if (checkOnly) console.error(`out of date: ${rel}`);
  else {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, content);
  }
}

if (checkOnly && stale) {
  console.error("Run `node scripts/build-central.mjs` and commit the result.");
  process.exit(1);
}
console.log(checkOnly ? `dist/ is up to date (version ${version}).` : `Built version ${version}: ${stale} file(s) written.`);
