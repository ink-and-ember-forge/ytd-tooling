// Stamps the shared shell files (shell/*.html) into every page between matching markers:
//   <!-- shell:header --> ... <!-- /shell:header -->        uses shell/header.html
//   <!-- shell:library-header --> ... <!-- /shell:library-header -->
// A shell file can include shell/theme-switcher.html with {{theme-switcher}}.
// Everything below the header stays in each page, so pages remain standalone HTML.
//
// It also stamps the central CSS and JS between
//   <!-- central:css --> ... <!-- /central:css -->     (in the head)
//   <!-- central:js -->  ... <!-- /central:js -->      (before the mockup script)
// In this repo the pages load dist/ from the checkout (a relative path), so they always show the latest code on the branch
// and can be reviewed, and reverted with git, before a release is tagged. Releases are what live pages load.
// --cdn stamps the URL a live page would use, built from the page's data-base-version. A major ("4") floats to the newest
// 4.x.x release, with no integrity hash; an exact version ("4.1.0") pins that release:
//   https://cdn.jsdelivr.net/gh/<repo>@v<version>/v4/dist/ytd-template.css
// with the integrity hash recorded in releases.json for that version.
//
//   node scripts/build.mjs           rewrite pages (local dist/)
//   node scripts/build.mjs --check   exit 1 if any page is out of date (used in CI)
//   node scripts/build.mjs --cdn     stamp release URLs, to test a published release on real pages
//                                    (never commit the result; --check rejects it)
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const checkOnly = process.argv.includes("--check");
const cdn = process.argv.includes("--cdn");
const local = !cdn;
if (cdn && checkOnly) throw new Error("--cdn cannot be combined with --check");
const REPO = "ink-and-ember-forge/ytd-tooling";
const PAGE_DIRS = ["pages", "library"];

const readShell = (name) => fs.readFileSync(path.join(root, "shell", `${name}.html`), "utf8").trim();
const shellContent = (name) =>
  readShell(name).replace(/\{\{([\w-]+)\}\}/g, (_, include) => readShell(include));

const marker = /<!-- shell:([\w-]+) -->[\s\S]*?<!-- \/shell:\1 -->/g;
const centralMarker = /<!-- central:(css|js) -->[\s\S]*?<!-- \/central:\1 -->/g;

const releases = JSON.parse(fs.readFileSync(path.join(root, "releases.json"), "utf8"));
const centralTag = (kind, version, dir) => {
  const file = `ytd-template.${kind}`;
  if (local) {
    const href = path.posix.join(path.relative(path.join(root, dir), path.join(root, "dist")).split(path.sep).join("/"), file);
    return kind === "css" ? `<link href="${href}" rel="stylesheet" />` : `<script src="${href}"></script>`;
  }
  if (/^\d+$/.test(version)) {
    // A major version ("4") floats: jsDelivr serves the newest 4.x.x tag. A moving file can't carry an integrity hash.
    if (!Object.keys(releases).some((v) => v.split(".")[0] === version)) throw new Error(`No ${version}.x.x release in releases.json`);
    const floating = `https://cdn.jsdelivr.net/gh/${REPO}@${version}/v4/dist/${file}`;
    return kind === "css" ? `<link href="${floating}" rel="stylesheet" crossorigin="anonymous" />` : `<script src="${floating}" crossorigin="anonymous"></script>`;
  }
  const integrity = releases[version]?.[kind];
  if (!integrity) throw new Error(`No release ${version} in releases.json (run scripts/build-central.mjs for that version)`);
  const url = `https://cdn.jsdelivr.net/gh/${REPO}@v${version}/v4/dist/${file}`;
  return kind === "css"
    ? `<link href="${url}" rel="stylesheet" integrity="${integrity}" crossorigin="anonymous" />`
    : `<script src="${url}" integrity="${integrity}" crossorigin="anonymous"></script>`;
};

let stale = 0;
for (const dir of PAGE_DIRS) {
  for (const name of fs.readdirSync(path.join(root, dir)).filter((f) => f.endsWith(".html"))) {
    const file = path.join(root, dir, name);
    const html = fs.readFileSync(file, "utf8");
    const version = html.match(/data-base-version="([^"]+)"/)?.[1];
    const next = html
      .replace(marker, (_, shell) => `<!-- shell:${shell} -->\n${shellContent(shell)}\n<!-- /shell:${shell} -->`)
      .replace(centralMarker, (_, kind) => {
        if (!version) throw new Error(`${dir}/${name}: central:${kind} marker but no data-base-version`);
        return `<!-- central:${kind} -->${centralTag(kind, version, dir)}<!-- /central:${kind} -->`;
      });
    if (next === html) continue;
    stale++;
    if (checkOnly) console.error(`out of date: ${dir}/${name}`);
    else fs.writeFileSync(file, next);
  }
}

if (checkOnly && stale) {
  console.error("Run `node scripts/build.mjs` and commit the result.");
  process.exit(1);
}
console.log(checkOnly ? "Shell is up to date." : `Updated ${stale} page(s).`);
