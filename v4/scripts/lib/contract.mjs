// The class contract: what a released CSS/JS promises to pages built for its major version.
//
// A release's contract is the set of names pages can rely on:
//   classes   every class that appears in a selector of the CSS
//   variables every custom property the CSS declares (pages may set or read them, e.g. style="--columns: 3")
//   globals   every function the JS puts on window (pages call them from onclick)
//
// The rule (docs/release-workflow.md): inside one major version a release may add to the contract but never remove
// from it. contract/<version>.json freezes each release; test/contract.test.js checks that the current dist/ still
// covers every earlier release of the same major.
import fs from "node:fs";
import path from "node:path";

// Drops comments, string contents and url(...) so that ".pdf" in [href$=".pdf"] or "0.5" in a value is not a class.
const clean = (css) =>
  css
    .replace(/\/\*[\s\S]*?\*\//g, " ")
    .replace(/url\([^)]*\)/g, "url()")
    .replace(/"(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'/g, '""');

export function cssContract(css) {
  const text = clean(css);
  const classes = new Set();
  const variables = new Set();
  // Everything before a "{" and after the previous ";", "{" or "}" is a selector (or an at-rule line).
  let start = 0;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (ch !== "{" && ch !== "}" && ch !== ";") continue;
    const segment = text.slice(start, i);
    start = i + 1;
    if (ch === "{" && !segment.trim().startsWith("@")) {
      for (const m of segment.matchAll(/\.(-?[_a-zA-Z][\w-]*)/g)) classes.add(m[1]);
    }
    if (ch === ";" || ch === "}") {
      const decl = segment.match(/^\s*(--[\w-]+)\s*:/);
      if (decl) variables.add(decl[1]);
    }
  }
  return { classes: [...classes].sort(), variables: [...variables].sort() };
}

export function jsContract(js) {
  const globals = new Set([...js.matchAll(/\bwindow\.([A-Za-z_$][\w$]*)\s*=/g)].map((m) => m[1]));
  return { globals: [...globals].sort() };
}

export function contractFor(root) {
  const read = (f) => fs.readFileSync(path.join(root, "dist", f), "utf8");
  return { ...cssContract(read("ytd-template.css")), ...jsContract(read("ytd-template.js")) };
}

// What `current` is missing compared with a frozen contract.
export function missingFrom(frozen, current) {
  const gone = {};
  for (const key of ["classes", "variables", "globals"]) {
    const have = new Set(current[key]);
    const lost = (frozen[key] ?? []).filter((name) => !have.has(name));
    if (lost.length) gone[key] = lost;
  }
  return gone;
}
