// The release gate for the central CSS and JS (see docs/release-workflow.md).
// Pages on a major version float to every later release of that major, so a release may add to the contract
// (classes, custom properties, window functions) but never remove from it.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { contractFor, cssContract, jsContract, missingFrom } from "../scripts/lib/contract.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const current = contractFor(root);
const version = fs.readFileSync(path.join(root, "VERSION"), "utf8").trim();
const major = version.split(".")[0];
const frozen = fs
  .readdirSync(path.join(root, "contract"))
  .filter((f) => f.endsWith(".json"))
  .map((f) => JSON.parse(fs.readFileSync(path.join(root, "contract", f), "utf8")));

test("the extractor reads selectors, not values, strings or comments", () => {
  const c = cssContract(`
    /* .in-comment { } */
    #page-container { --a: 0.5; .nested:hover { margin: 1.5px; } }
    @media (max-width: 768px) { #page-container .card--link[href$=".pdf"] { background: url(x.png) } }
  `);
  assert.deepEqual(c.classes, ["card--link", "nested"]);
  assert.deepEqual(c.variables, ["--a"]);
  assert.deepEqual(jsContract("window.openAccordion = f; const window2 = 1;").globals, ["openAccordion"]);
});

test("missingFrom reports what a release dropped", () => {
  const gone = missingFrom({ classes: ["a", "b"], variables: ["--x"], globals: [] }, { classes: ["a"], variables: ["--x"], globals: [] });
  assert.deepEqual(gone, { classes: ["b"] });
});

test("the current version has a frozen contract that matches its built files", () => {
  const file = path.join(root, "contract", `${version}.json`);
  assert.ok(fs.existsSync(file), `contract/${version}.json is missing: run node scripts/freeze-contract.mjs when you cut the release`);
  const { version: v, ...frozenNow } = JSON.parse(fs.readFileSync(file, "utf8"));
  assert.equal(v, version);
  assert.deepEqual(frozenNow, current, `dist/ no longer matches the contract frozen for ${version}`);
});

test("no release of this major version is missing anything an earlier one promised", () => {
  for (const earlier of frozen.filter((f) => f.version.split(".")[0] === major)) {
    assert.deepEqual(missingFrom(earlier, current), {}, `dist/ dropped names that ${earlier.version} promised to pages`);
  }
});
