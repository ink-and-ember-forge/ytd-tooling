// Runs the v4 repo scripts as tests, so `npm run test:v4` is the whole gate: dist/ is built from src/, every page is
// stamped with the right links, and the pages pass the content checks (links, assets, placeholders, noindex, integrity).
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const run = (script, ...args) => {
  try {
    return execFileSync("node", [path.join("scripts", script), ...args], { cwd: root, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
  } catch (e) {
    assert.fail(`${script} ${args.join(" ")} failed:\n${e.stderr || e.stdout}`);
  }
};

test("dist/ and releases.json are built from src/", () => run("build-central.mjs", "--check"));
test("the shell header and the central CSS and JS links are stamped into every page", () => run("build.mjs", "--check"));
test("links, assets, placeholders, versions, noindex and integrity attributes", () => run("check.mjs"));
test("tagged releases are unchanged (needs the git tags; none is fine)", () => run("check-tags.mjs"));
