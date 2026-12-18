// Freezes the contract of the version in VERSION into contract/<version>.json. Run it once, when you cut the release
// (after `node scripts/build-central.mjs`). It refuses to overwrite an existing file: a frozen contract never changes.
//
//   node scripts/freeze-contract.mjs
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { contractFor } from "./lib/contract.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const version = fs.readFileSync(path.join(root, "VERSION"), "utf8").trim();
const file = path.join(root, "contract", `${version}.json`);
if (fs.existsSync(file)) {
  console.error(`contract/${version}.json already exists. A frozen contract never changes: bump VERSION for a new release.`);
  process.exit(1);
}
fs.mkdirSync(path.dirname(file), { recursive: true });
fs.writeFileSync(file, JSON.stringify({ version, ...contractFor(root) }, null, 2) + "\n");
console.log(`Froze contract/${version}.json`);
