// Heading order for the code a block makes. Pure: no DOM, so it runs in the builder and in Node tests.
//
// A block is built on its own, so it cannot see the rest of the page. What it can do is say which heading levels
// it adds, so the editor knows what must sit above it, and spot a skipped level inside its own code.
// (The Validate view, for developers, checks a whole pasted page: `template/heading-skip` in src/validate.)

export function headingLevels(html) {
  return [...String(html || "").matchAll(/<h([1-6])[\s>]/gi)].map((m) => +m[1]);
}

// -> { levels, note, warnings }. `note` is the standing reminder (empty when the block adds no headings);
// `warnings` are problems inside the block's own code.
export function headingAdvice(html) {
  const levels = headingLevels(html);
  if (!levels.length) return { levels, note: "", warnings: [] };

  const first = Math.min(...levels);
  const above = first - 1;
  const warnings = [];
  if (levels.includes(1)) warnings.push("This block makes a level 1 heading. A page has only one, and the page title already uses it. Use a lower level.");
  let prev = levels[0];
  for (const level of levels.slice(1)) {
    if (level > prev + 1) { warnings.push(`This block jumps from a level ${prev} heading to a level ${level} one. Don't skip a level: screen readers use the levels to move around the page.`); break; }
    prev = level;
  }

  const where = first <= 2
    ? "It belongs straight under the page title."
    : `Put it straight under a level ${above} heading${above === 2 ? " (a Section title)" : ""}, with nothing deeper in between.`;
  const note = `Heading order: this block adds ${levels.length === 1 ? "a heading" : "headings"} at level ${first}${levels.some((l) => l !== first) ? " and below" : ""}. ${where}`;
  return { levels, note, warnings };
}
