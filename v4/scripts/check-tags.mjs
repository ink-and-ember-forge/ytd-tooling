// Released files must never change. For every release tag (v4.0.0, v4.1.0, ...) this checks that:
//   1. dist/ytd-template.css and .js inside the tag match the hashes recorded in releases.json, and
//   2. if VERSION has already been tagged, the dist/ in this checkout is identical to the tagged one
//      (otherwise: bump VERSION before changing src/).
// Needs the tags: in CI use actions/checkout with fetch-depth: 0.
import { execFileSync } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const git = (...args) => execFileSync("git", args, { cwd: root, maxBuffer: 64 * 1024 * 1024 });
const hash = (buf) => `sha384-${crypto.createHash("sha384").update(buf).digest("base64")}`;
const releases = JSON.parse(fs.readFileSync(path.join(root, "releases.json"), "utf8"));
const version = fs.readFileSync(path.join(root, "VERSION"), "utf8").trim();
const tags = git("tag", "--list", "v*").toString().split("\n").filter(Boolean);
const errors = [];

for (const tag of tags) {
  const v = tag.slice(1);
  if (!releases[v]) {
    errors.push(`${tag} exists but releases.json has no ${v} entry`);
    continue;
  }
  for (const kind of ["css", "js"]) {
    const file = `dist/ytd-template.${kind}`;
    const tagged = git("show", `${tag}:./${file}`);
    if (hash(tagged) !== releases[v][kind]) errors.push(`${tag}: ${file} in the tag does not match releases.json`);
    if (v === version && !tagged.equals(fs.readFileSync(path.join(root, file)))) {
      errors.push(`${file} has changed since ${tag} was published. A tagged version must never change: set VERSION to the next version, then run node scripts/build-central.mjs`);
    }
  }
}
if (errors.length) {
  console.error(errors.map((e) => `✗ ${e}`).join("\n"));
  process.exit(1);
}
console.log(`OK: ${tags.length} release tag(s) match releases.json${tags.includes(`v${version}`) ? ` and dist/ matches v${version}` : ` (v${version} is not tagged yet)`}.`);
