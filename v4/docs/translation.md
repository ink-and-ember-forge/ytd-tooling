# Welsh translation

The Welsh translation view (button at the top of the builder) follows the job: **send** the page's sentences to the translation team, **bring back** their Welsh, and **check** what is left. It then makes the Welsh copy of the page's HTML. It translates nothing itself.

## The view

Progress, three menus (**Download for translation**, **Bring back the Welsh**, **More**), then either **To check** or **All sentences**. To check lists only sentences with no Welsh, with tags that don't match, or marked **Please check** after an import, plus Welsh whose English was edited. When there is nothing, it says so. A page with no Welsh at all shows no list until All sentences is chosen. In All sentences, every section starts closed (**Open all sections** and **Close all sections** work them together), and two tick boxes hide standard wording and sentences that already have Welsh. A sentence stays in the list while you type its Welsh.

## The round trip with the translation team

`translate/document.js` writes a landscape Word document laid out like those the team has used: English and Cymraeg side by side, one sentence to a row, under an orange band for each section, then a table of web addresses. Orange marks what is not for translating (the labels such as PARAGRAPH:, and the numbered tags); link words are blue and bold words bold. Standard wording and repeats are left out. It holds what is missing or changed, or the whole page.

Uploading what comes back does not rely on the layout being unchanged. In each table, the English column is the one whose cells are sentences of the page (labels, spacing, capitals, curly quotes and spaces inside tags are ignored; a box holding a whole paragraph or list is paired line by line and sentence by sentence where both languages have the same number); the Welsh column is the one headed Welsh or Cymraeg, or else the other one with words in it. With no usable table, English and Welsh paragraphs that follow each other are paired. Tracked changes are read as accepted. Nothing is applied until the summary has been seen; existing Welsh is never replaced by an empty cell; applying is one undo step. Welsh with no matching English is kept in `page.translations.unplaced` for copying by hand. If a translator has deleted the numbered tags, a tick box on the upload summary (on by default) puts them back from the formatting: blue or hyperlinked words for links, bold and italic for bold and italic. It does so only when every tag has its own formatted words, and marks each one **Please check**. `.doc` files are not read.

## Welsh web addresses

A link's Welsh address is kept by its English one (`page.translations.links`) and set from the **Link** control of the sentence it is in, so links add no rows. Blank means the English address is used, and addresses don't count towards progress. Links within the page and the shared footer are left out.

## What is listed

Everything a reader or a screen reader meets, in page order:

- the words on the page, split into sentences;
- text only screen readers get (such as "(opens in a new tab)");
- picture descriptions, screen reader labels, tooltips, hints, button words that change, and the search words that find a profession group (not those on resource cards, which nothing on a built page searches);
- the date after "Webpage last updated on" (give the date in Welsh form).

Links, bold text and similar inside a sentence appear as numbered tags, `<1>policy</1>`, so the Welsh can put them where Welsh word order needs them. Each Welsh sentence must keep the same tags, closed in order; a sentence that doesn't is flagged "Needs checking" and stays in English until fixed.

Sentences are grouped by the part of the page they are in: the top of the page (banner or hero, contents list), each titled section in turn, anything loose between sections, and the bottom (the date and Back to Top). Each phrase is listed once, ignoring capital letters, in the first titled section it appears in (so a section's heading sits in its own section and the contents-list link to it counts as a repeat), or the first place it appears if it is in no section ("Back to Top" and "Back to top" are one phrase); the row says how many times it appears and where else, and its Welsh is used in all of those places. A sentence with no Welsh yet stays in English on the Welsh page, so the page never has holes. A sentence can also be typed or corrected in its box. If the automatic split into sentences is wrong, "Keep this whole paragraph as one piece" joins it.

## What is written

**Get Welsh code** gives the page's usual style and script tags, then the same page with the Welsh swapped in and `lang="cy"` on `#page-container`. Ids and anchors are unchanged, web addresses change only where a Welsh one is set, and the platform looks after the language switcher. The Welsh is saved with the page (`page.translations`), so it travels in the project file and comes back after English edits: only changed sentences are "To do".

## Standard wording

Words the template writes itself are in `v4/builder/translate/terms.js` (list for the translation team: `welsh-terms.md`). Once an entry has its `cy`, every page fills it in as "Standard wording".

## Welsh that was written for the English (the baseline)

`translate/diff.js` keeps, in `page.translations.baseline`, every sentence that has Welsh together with the English it had when the Welsh was written, grouped by the block (uid) it was in. When the English is edited, each sentence is found again by what it belongs to: first inside the same block, by exactly the same words, then by the closest wording (at least 40% of the words in common), then, one for one in order, whatever is left in that block. A sentence that matches but whose English differs and which has no Welsh of its own yet is "Welsh to check". A sentence the block no longer has, and that is nowhere else on the page, is "English that has gone", listed with its Welsh until taken off the list. A new sentence is simply "To do". The same edit in several places (a heading and the contents link to it) is one item.

The baseline is brought up to date whenever Welsh is typed, when "The Welsh is right for the new English" is pressed, when a Welsh page is imported and by "Mark all Welsh as up to date". A sentence waiting to be checked keeps its old entry so that it stays listed.

**Importing a Welsh page** pairs the units of the Welsh page with those of the English page being edited (the kind of text and the tags inside it, in page order; extra or missing parts are listed, not guessed at). A paragraph whose Welsh has a different number of sentences is kept as one piece. Numbered tags are matched by the tag and a link's address, so a link keeps its number where Welsh word order moves it. The same English with two different Welsh keeps the first and lists the clash. The builder takes the Welsh page to be an accurate translation and says so on the import screen. Addresses that differ from the English are taken too (`translate/links.js` pairs them), and an address with a stray space or quote mark is reported. Where the two pages are laid out differently, or a sentence has more than one changed link, the sentence is marked **Please check**.

## Code

`translate/segments.js` (find text, write the Welsh copy; pure, runs in Node), `translate/translate.js` (the page-level layer), `translate/diff.js` (the baseline and importing a Welsh page), `translate/links.js` (web addresses), `translate/docx.js` (reading and writing Word files, no library), `translate/document.js` (the round trip), `ui/translate.js` (the view), `ui/upload.js`. `v4/test/translate.test.js` includes a coverage test: every letter of every test page and every template is swapped for an x, and the test fails if any text was missed.

## Known limits

- Words the central script writes while a page runs (the "N resources shown" count and the default "Show filters / Hide filters") are English only until the script is changed.
- Text inside a Custom code block is found like any other text, but its markup is not checked.
