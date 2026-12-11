// "What's changed" view: release notes for editors.
import { makeEl } from "../lib/dom.js";
import { changeCard } from "./change-card.js";
import { PLAIN_ACTION, plainDate } from "./plain-labels.js";
import { CHANGELOG, BUILDER_VERSION } from "../changelog/index.js";
import { validateChangelog } from "../changelog/checker.js";

export function buildChangelogPanel() {
  const panel = makeEl("div", "view");
  panel.id = "view-changelog";
  panel.appendChild(makeEl("h2", "view-title", "What's changed"));
  panel.appendChild(makeEl("p", "panel-desc",
    "Every update to the page builder, newest first. You are on version " + BUILDER_VERSION + ". Each update says what is new or different, and what (if anything) you need to do."));
  // The latest few stay open on the page; the older ones fold away so the page stays short.
  const SHOWN = 3;
  const older = makeEl("details", "release-older");
  const olderSummary = makeEl("summary", "release-older-summary", "Older updates (" + Math.max(0, CHANGELOG.releases.length - SHOWN) + ")");
  older.appendChild(olderSummary);
  CHANGELOG.releases.forEach((rel, i) => {
    const section = makeEl("section", "release");
    section.appendChild(makeEl("h3", "release-title", "Version " + rel.version + " · " + plainDate(rel.date)));
    if (!rel.origin) section.appendChild(makeEl("p", "release-summary", rel.summary));
    rel.changes.forEach(c => {
      section.appendChild(changeCard(c, c.action === "none" ? null : PLAIN_ACTION[c.action], null, { plain: true }));
    });
    (i < SHOWN ? panel : older).appendChild(section);
  });
  if (CHANGELOG.releases.length > SHOWN) panel.appendChild(older);
  // The schema and the passing check are maintainers' business (see changelog/SCHEMA.md
  // and `npm test`); editors only need to hear if the data is somehow broken.
  const errors = validateChangelog(CHANGELOG);
  if (errors.length) {
    panel.appendChild(makeEl("p", "changelog-check changelog-check--fail", "Something is wrong with the list of updates, so it may be incomplete. Please tell the people who look after the builder. Details: " + errors.join("; ")));
  }
  return panel;
}
