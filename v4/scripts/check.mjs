// Repo checks, run on every pull request.
//
//   node scripts/check.mjs            offline checks
//   node scripts/check.mjs --online   also verify CDN and release integrity hashes against the live files
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const online = process.argv.includes("--online");
const errors = [];
const fail = (message) => errors.push(message);

const PAGE_DIRS = ["pages", "library"];
const htmlFiles = [
  "index.html",
  ...PAGE_DIRS.flatMap((dir) =>
    fs.readdirSync(path.join(root, dir)).filter((f) => f.endsWith(".html")).map((f) => `${dir}/${f}`),
  ),
];
const read = (rel) => fs.readFileSync(path.join(root, rel), "utf8");
const idsIn = (html) => new Set([...html.matchAll(/\sid=["']([^"']+)["']/g)].map((m) => m[1]));

const externalResources = new Map(); // url -> integrity
const referencedFiles = new Set();

for (const rel of htmlFiles) {
  const html = read(rel);
  const dir = path.dirname(rel);

  // Page-level requirements
  if (!/<meta name="robots" content="noindex/.test(html)) fail(`${rel}: missing noindex meta tag`);
  if (!/<link rel="icon"/.test(html)) fail(`${rel}: missing icon link`);
  if (rel !== "index.html" && !/<!-- shell:[\w-]*header -->/.test(html)) {
    fail(`${rel}: pages need a shell header (it carries the preview theme switch)`);
  }
  if (/href="#"/.test(html)) fail(`${rel}: bare href="#"; use href="#placeholder" for a placeholder link`);

  // External scripts and stylesheets need integrity hashes
  for (const tag of html.match(/<(?:link|script)\b[^>]*>/g) ?? []) {
    const url = tag.match(/(?:href|src)=["'](https?:\/\/[^"']+)["']/)?.[1];
    if (!url) continue;
    const integrity = tag.match(/integrity=["']([^"']+)["']/)?.[1];
    if (!integrity) fail(`${rel}: ${url} has no integrity attribute`);
    else externalResources.set(url, integrity);
  }

  // Local links, assets and fragments
  const ids = idsIn(html);
  for (const [, , ref] of html.matchAll(/\b(href|src)=["']([^"']*)["']/g).map((m) => m)) {
    if (/^(https?:|mailto:|tel:|data:|javascript:)/.test(ref) || ref === "") continue;
    const [target, fragment] = ref.split("#");
    if (!target) {
      if (fragment && fragment !== "placeholder" && !ids.has(fragment)) fail(`${rel}: #${fragment} does not exist on this page`);
      continue;
    }
    const resolved = path.normalize(path.join(dir, target));
    referencedFiles.add(resolved);
    if (!fs.existsSync(path.join(root, resolved))) {
      fail(`${rel}: ${ref} points to a missing file`);
    } else if (fragment && fragment !== "placeholder" && resolved.endsWith(".html") && !idsIn(read(resolved)).has(fragment)) {
      fail(`${rel}: ${ref} points to a missing id`);
    }
  }
}

// Every page and the library are linked from the gallery, every placeholder image is used
const gallery = read("index.html");
for (const rel of htmlFiles.filter((f) => f !== "index.html")) {
  if (!gallery.includes(`href="${rel}"`)) fail(`index.html does not link to ${rel}`);
}
for (const name of fs.readdirSync(path.join(root, "assets/placeholders"))) {
  const variants = [name, name.replace(/-gwella\.svg$/, "-ytydysgu.svg"), name.replace(/-ytydysgu\.svg$/, "-gwella.svg")];
  if (!variants.some((variant) => referencedFiles.has(`assets/placeholders/${variant}`))) {
    fail(`assets/placeholders/${name} is not used by any page`);
  }
}

// Central CSS and JS: every template page names a theme and a release that exists, and carries no block CSS of its own
const releases = JSON.parse(read("releases.json"));
const currentVersion = read("VERSION").trim();
if (!releases[currentVersion]) fail(`releases.json has no entry for VERSION ${currentVersion}; run node scripts/build-central.mjs`);
const THEMES = ["gwella", "ytydysgu"];
for (const rel of htmlFiles.filter((f) => f !== "index.html")) {
  const html = read(rel);
  const container = html.match(/<div id="page-container"[^>]*>/)?.[0];
  if (!container) {
    fail(`${rel}: no <div id="page-container">; every page uses the template`);
    continue;
  }
  const theme = container.match(/data-theme="([^"]*)"/)?.[1];
  if (!THEMES.includes(theme)) fail(`${rel}: #page-container needs data-theme="gwella" or data-theme="ytydysgu" (found ${theme ?? "none"})`);
  if (/\sclass="[^"]*\b(gwella|ytydysgu)\b/.test(container)) fail(`${rel}: the theme is the data-theme attribute now, not a class`);
  const version = container.match(/data-base-version="([^"]*)"/)?.[1];
  const isMajor = /^\d+$/.test(version ?? "");
  if (!version || !(isMajor ? Object.keys(releases).some((v) => v.split(".")[0] === version) : releases[version])) fail(`${rel}: data-base-version "${version}" is not in releases.json`);
  for (const kind of ["css", "js"]) {
    const marker = html.match(new RegExp(`<!-- central:${kind} -->([\\s\\S]*?)<!-- /central:${kind} -->`))?.[1];
    if (marker === undefined) fail(`${rel}: missing the central:${kind} markers`);
    else {
      const url = marker.match(/(?:href|src)="([^"]+)"/)?.[1];
      if (!url || /^https?:/.test(url) || !url.endsWith(`dist/ytd-template.${kind}`)) fail(`${rel}: central ${kind} must load dist/ from this repo (run node scripts/build.mjs, not --cdn)`);
    }
  }
  for (const [, css] of html.matchAll(/<style>([\s\S]*?)<\/style>/g)) {
    if (rel.startsWith("pages/") && css.includes("#page-container")) fail(`${rel}: block CSS belongs in src/css/, not inline in the page`);
  }
  if (/<script>[\s\S]*?<\/script>/.test(html)) fail(`${rel}: inline script; behaviour belongs in src/js/`);
}
const galleryVersion = gallery.match(/<span data-template-version>([^<]*)/)?.[1];
if (galleryVersion !== currentVersion) fail(`index.html shows template version ${galleryVersion}, VERSION is ${currentVersion}`);

// Optional: compare integrity hashes with what the CDNs serve today
if (online) {
  for (const [url, integrity] of externalResources) {
    const [algorithm, expected] = integrity.split("-");
    const response = await fetch(url);
    if (!response.ok) {
      fail(`${url}: HTTP ${response.status}`);
      continue;
    }
    const actual = crypto.createHash(algorithm).update(Buffer.from(await response.arrayBuffer())).digest("base64");
    if (actual !== expected) fail(`${url}: integrity mismatch (live file is ${algorithm}-${actual})`);
  }
  // Every release in releases.json must be served unchanged by the CDN. The one being prepared has no tag yet.
  for (const [version, hashes] of Object.entries(releases)) {
    for (const kind of ["css", "js"]) {
      const url = `https://cdn.jsdelivr.net/gh/ink-and-ember-forge/ytd-tooling@v${version}/v4/dist/ytd-template.${kind}`;
      const response = await fetch(url);
      if (!response.ok) {
        if (response.status === 404 && version === currentVersion) console.warn(`! ${url} is not published yet (tag v${currentVersion} after merging)`);
        else fail(`${url}: HTTP ${response.status}`);
        continue;
      }
      const actual = crypto.createHash("sha384").update(Buffer.from(await response.arrayBuffer())).digest("base64");
      if (`sha384-${actual}` !== hashes[kind]) fail(`${url}: does not match releases.json (live file is sha384-${actual})`);
    }
  }
}

if (errors.length) {
  console.error(errors.map((e) => `✗ ${e}`).join("\n"));
  process.exit(1);
}
console.log(`OK: ${htmlFiles.length} pages checked${online ? `, ${externalResources.size} CDN hashes verified` : ""}.`);
