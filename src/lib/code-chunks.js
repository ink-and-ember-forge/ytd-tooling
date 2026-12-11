// Splits a block's CSS and JS into parts that can be explained one at a time,
// the same way code-map.js does for HTML. The code is never changed: every character of the
// input belongs to exactly one piece, so the pieces joined together are the original text.
//
// Pure (no DOM, no browser APIs), so it runs in Node tests against every block.
// It only needs to cope with the code our blocks contain: plain CSS with native nesting
// (`&`, @media, @supports), and plain JS made of top-level functions.

// Walks code and calls on(char index, char) for every character that is real code,
// skipping over comments and strings. Returns the comment and string ranges too.
function scan(code, { jsRegex = false } = {}) {
  const skip = []; // [start, end) of comments and strings
  let i = 0;
  while (i < code.length) {
    const c = code[i], n = code[i + 1];
    if (c === "/" && n === "*") {
      const end = code.indexOf("*/", i + 2);
      const to = end < 0 ? code.length : end + 2;
      skip.push([i, to, "comment"]); i = to;
    } else if (c === "/" && n === "/" && jsRegex) {
      const end = code.indexOf("\n", i);
      const to = end < 0 ? code.length : end;
      skip.push([i, to, "comment"]); i = to;
    } else if (c === '"' || c === "'" || (c === "`" && jsRegex)) {
      let j = i + 1;
      while (j < code.length && code[j] !== c) j += code[j] === "\\" ? 2 : 1;
      skip.push([i, j + 1, "string"]); i = j + 1;
    } else i++;
  }
  const isSkipped = new Uint8Array(code.length);
  skip.forEach(([a, b]) => isSkipped.fill(1, a, Math.min(b, code.length)));
  return { skip, isSkipped };
}

const stripComments = (s) => s.replace(/\/\*[\s\S]*?\*\//g, "").replace(/\s+/g, " ").trim();

// Top-level commas only (not the ones inside (...) or [...]).
function splitList(sel) {
  const out = []; let depth = 0, cur = "";
  for (const ch of sel) {
    if (ch === "(" || ch === "[") depth++;
    else if (ch === ")" || ch === "]") depth--;
    if (ch === "," && depth === 0) { out.push(cur.trim()); cur = ""; } else cur += ch;
  }
  if (cur.trim()) out.push(cur.trim());
  return out;
}

// A nested selector written inside a parent: "&:hover" or ".b" become "A:hover" or "A .b".
function resolveNested(child, parent) {
  if (!parent) return child;
  const parents = splitList(parent);
  return splitList(child).flatMap((c) => parents.map((p) => (c.includes("&") ? c.replace(/&/g, p) : p + " " + c))).join(", ");
}

// -> [{ id, kind: "rule" | "at", selector, context, resolved, hasDeclarations, depth, parent, segments, text }]
//   selector:  as written ("&:hover .title")
//   context:   the @media / @supports lines it sits inside, outermost first ("@media (max-width: 768px)")
//   resolved:  the full selector with the nesting worked out (".card:hover .title"); at-rules inside a rule take the rule's
//   segments:  the [start, end) pieces of the CSS that are THIS rule's own (its selector, its declarations, its closing brace),
//              leaving out the rules nested inside it
//   text:      the whole rule including nested ones, as written
export function splitCSS(css) {
  const { isSkipped } = scan(css);
  const rules = [];
  const stack = [];
  let preludeStart = 0; // where the text since the last ; { } begins
  let ownStart = 0;     // where the current rule's own text resumes after a nested rule
  const closeSeg = (rule, to) => { if (to > rule.segStart) rule.segments.push([rule.segStart, to]); };

  for (let i = 0; i < css.length; i++) {
    if (isSkipped[i]) continue;
    const c = css[i];
    if (c === "{") {
      const prelude = stripComments(css.slice(preludeStart, i));
      const parent = stack.length ? stack[stack.length - 1] : null;
      const isAt = prelude.startsWith("@");
      // A rule's own text starts at its first non-blank character.
      const first = preludeStart + (css.slice(preludeStart, i).search(/\S/) < 0 ? 0 : css.slice(preludeStart, i).search(/\S/));
      // Anything the parent had written before this point (its declarations) is the parent's own.
      if (parent) closeSeg(parent, first);
      const context = [...(parent ? parent.context : []), ...(isAt ? [prelude] : [])];
      const nearestStyle = (() => { for (let k = stack.length - 1; k >= 0; k--) if (stack[k].kind === "rule") return stack[k]; return null; })();
      const rule = {
        id: rules.length, kind: isAt ? "at" : "rule", selector: prelude, context,
        resolved: isAt ? (nearestStyle ? nearestStyle.resolved : "") : resolveNested(prelude, nearestStyle ? nearestStyle.resolved : ""),
        hasDeclarations: false, depth: stack.length, parent: parent ? parent.id : -1,
        segments: [], segStart: first, start: first, end: css.length, text: "",
      };
      rules.push(rule);
      stack.push(rule);
      preludeStart = i + 1;
    } else if (c === "}") {
      const rule = stack.pop();
      if (rule) {
        const tail = css.slice(preludeStart, i);
        if (/[:]/.test(stripComments(tail)) && stripComments(tail)) rule.hasDeclarations = true;
        closeSeg(rule, i + 1);
        rule.end = i + 1;
        rule.text = css.slice(rule.start, rule.end);
        const parent = stack.length ? stack[stack.length - 1] : null;
        if (parent) parent.segStart = i + 1; // the parent's own text resumes after this child
      }
      preludeStart = i + 1;
    } else if (c === ";") {
      // a declaration (or an @import-style statement) ends here
      if (stack.length && /:/.test(stripComments(css.slice(preludeStart, i))) && !css.slice(preludeStart, i).trim().startsWith("@")) stack[stack.length - 1].hasDeclarations = true;
      preludeStart = i + 1;
    }
  }
  return rules;
}

// A flat, readable name for a rule, used to match it to an explanation:
// "@media (max-width: 768px) | .nav-cards-grid" ("" before the bar when there is no context).
export function ruleKey(rule) {
  return (rule.context.length ? rule.context.join(" ") + " | " : "") + rule.resolved;
}

// -> [{ id, name, kind: "function", start, end, text }]  the top-level functions of a block's JS, in order
export function splitJS(js) {
  const { isSkipped } = scan(js, { jsRegex: true });
  const fns = [];
  let depth = 0;
  const re = /\bfunction\s+([A-Za-z_$][\w$]*)\s*\(/g;
  const starts = [];
  for (let i = 0; i < js.length; i++) {
    if (isSkipped[i]) continue;
    if (depth === 0) { // only functions at the top level
      re.lastIndex = i;
      const m = re.exec(js);
      if (m && m.index === i) { starts.push({ name: m[1], start: i, open: -1 }); }
    }
    if (js[i] === "{") depth++;
    else if (js[i] === "}") depth--;
  }
  // end of each function = the brace that closes its body
  starts.forEach((f) => {
    let d = 0, started = false, i = f.start;
    for (; i < js.length; i++) {
      if (isSkipped[i]) continue;
      if (js[i] === "{") { d++; started = true; } else if (js[i] === "}") { d--; if (started && d === 0) { i++; break; } }
    }
    fns.push({ id: fns.length, name: f.name, kind: "function", start: f.start, end: i, text: js.slice(f.start, i) });
  });
  return fns;
}
