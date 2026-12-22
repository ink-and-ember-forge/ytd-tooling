# Welsh translation

The Translate view (button at the top of the builder) lists every sentence of the page beside a box for its Welsh, and makes the Welsh copy of the page's HTML. It translates nothing itself: the Welsh is copied in from the Welsh translation team's document.

## What is listed

Everything a reader or a screen reader meets, in page order:

- the words on the page, split into sentences;
- text only screen readers get (such as "(opens in a new tab)");
- picture descriptions, screen reader labels, tooltips, hints, button words that change, and the search words that find a card;
- the date after "Webpage last updated on" (give the date in Welsh form).

Links, bold text and similar inside a sentence appear as numbered tags, `<1>policy</1>`, so the Welsh can put them where Welsh word order needs them. Each Welsh sentence must keep the same tags, closed in order; a sentence that doesn't is flagged "Needs checking" and stays in English until fixed.

Sentences are grouped by the part of the page they are in: the top of the page (banner or hero, contents list), each titled section in turn, anything loose between sections, and the bottom (the date and Back to Top). Each phrase is listed once, ignoring capital letters, in the first titled section it appears in (so a section's heading sits in its own section and the contents-list link to it counts as a repeat), or the first place it appears if it is in no section ("Back to Top" and "Back to top" are one phrase); the row says how many times it appears and where else, and its Welsh is used in all of those places. A sentence with no Welsh yet stays in English on the Welsh page, so the page never has holes. Each Welsh sentence is copied in by hand, one box at a time. If the automatic split into sentences is wrong, "Keep this whole paragraph as one piece" joins it.

## What is written

**Get Welsh code** gives the page's usual style and script tags, then the same page with the Welsh swapped in and `lang="cy"` on `#page-container`. Ids, anchors and links are unchanged, and the platform looks after the language switcher. The Welsh is saved with the page (`page.translations`), so it travels in the project file and comes back after English edits: only changed sentences are "To do".

## Standard wording

Words the template writes itself are in `v4/builder/translate/terms.js` (list for the translation team: `welsh-terms.md`). Once an entry has its `cy`, every page fills it in as "Standard wording".

## Welsh that was written for the English (the baseline)

`translate/diff.js` keeps, in `page.translations.baseline`, every sentence that has Welsh together with the English it had when the Welsh was written, grouped by the block (uid) it was in. When the English is edited, each sentence is found again by what it belongs to: first inside the same block, by exactly the same words, then by the closest wording (at least 40% of the words in common), then, one for one in order, whatever is left in that block. A sentence that matches but whose English differs and which has no Welsh of its own yet is "Welsh to check". A sentence the block no longer has, and that is nowhere else on the page, is "English that has gone", listed with its Welsh until taken off the list. A new sentence is simply "To do". The same edit in several places (a heading and the contents link to it) is one item.

The baseline is brought up to date whenever Welsh is typed, when "The Welsh is right for the new English" is pressed, when a Welsh page is imported and by "Mark all Welsh as up to date". A sentence waiting to be checked keeps its old entry so that it stays listed.

**Importing a Welsh page** pairs the units of the Welsh page with those of the English page being edited (the kind of text and the tags inside it, in page order; extra or missing parts are listed, not guessed at). A paragraph whose Welsh has a different number of sentences is kept as one piece. Numbered tags are matched by the tag and a link's address, so a link keeps its number where Welsh word order moves it. The same English with two different Welsh keeps the first and lists the clash. The builder takes the Welsh page to be an accurate translation and says so on the import screen.

## Code

`translate/segments.js` (find text, write the Welsh copy; pure, runs in Node), `translate/translate.js` (the page-level layer), `translate/diff.js` (the baseline and importing a Welsh page), `ui/translate.js` (the view). `v4/test/translate.test.js` includes a coverage test: every letter of every test page and every template is swapped for an x, and the test fails if any text was missed.

## Known limits

- Words the central script writes while a page runs (the "N resources shown" count and the default "Show filters / Hide filters") are English only until the script is changed.
- Text inside a Custom code block is found like any other text, but its markup is not checked.
