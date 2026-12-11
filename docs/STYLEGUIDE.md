# Style guide: the words the builder shows

Everything a person reads in the builder follows this guide. That means labels, help lines, warnings, descriptions, buttons, messages, tours, the "How it works" pages, the Explain notes and the "What's changed" list.

It does not cover code comments, docs for developers, or the developer-only tools (Upgrade, Validate, Migrate). Those can be technical.

## Who we write for

Editors who build pages in thinqi. They are good at their subject and at writing. They are **not** web developers. They have never needed to know what an "id", a "class" or "CSS" is, and they should not have to learn it to use the builder.

The aim: **a ten-year-old could follow it.** If a sentence needs a second read, rewrite it.

If someone wants to learn the technical side, that is what the explanations in Get code and the "Extra detail" parts of the guides are for. Those are optional. Nothing the editor must do should depend on them.

## The ten rules

1. **Short sentences.** Aim for 15 words or fewer. Never go past 30. One idea per sentence.
2. **Plain words.** Use the word you would use out loud. Say "use", not "utilise". Say "check", not "verify". Say "start", not "initiate".
3. **Say "you".** Talk to the person. "Type your title here" beats "The title should be entered".
4. **Say what happens, and what to do.** A message that only says what is wrong leaves people stuck. End with the next step.
5. **Never blame.** Not "You entered an invalid address". Say "This doesn't look like a web address. It should start with https://".
6. **Use the names people see.** The tab says "Text around media", so the text says "Text around media". Never the code name (`image-text-section`). See the glossary below.
7. **Explain a hard word once, in the same breath.** "Alt text is a short description of the picture, for people who can't see it." After that, use the word freely.
8. **Put the detail in help text, not in the label.** A label is a few words. If it needs a bracket longer than a few words, move the bracket into a help line.
9. **Examples beat rules.** "e.g. Putting into practice" teaches faster than a paragraph.
10. **British English, sentence case.** "colour", "centred", "Open in a new tab". No Title Case Headings. Avoid em dashes: use a full stop or a colon.

## Words we use, and words we don't

Use the first column. The second column is code or jargon, so it stays out of anything an editor reads. (Code samples inside `<pre>` and `<code>` are fine, because showing the real code is the point.)

| Say | Not |
|---|---|
| picture | image (in prose), graphic, media (unless it means "picture or video") |
| web address (URL) | URL on its own, link target, href |
| contents list | table of contents, ToC, TOC |
| heading row, heading column | header row, header cell |
| alt text (a short description for people who can't see the picture) | alt attribute, ARIA label |
| the main part of your page | `.content-body`, content column (say `.content-body` only as a bracketed pointer next to the plain words) |
| style code (CSS), behaviour code (JS) | stylesheet, script, scripting |
| a name (that matches) | id, identifier, selector |
| the button, the box, the card | element, component, widget, node |
| turns into, becomes, makes | renders, outputs, generates (OK in "Nothing to generate yet") |
| screen reader | assistive technology (OK once, in an Explain note) |
| paste | inject, embed (except "YouTube video") |

### Block names

Always the name on the tab, never the id.

| Tab name | Code name (never in prose) |
|---|---|
| Section | `section` |
| At a glance | `at-a-glance` |
| Intro text | `hero-text` |
| Text around media | `image-text-section` |
| Equal columns | `flex-section` |
| Media beside text | `two-column` |
| Figure | `figure` |
| Table | `table` |
| Accordion | `accordion` |
| Icon panels | `icon-toggle` |
| Navigation cards | `nav-cards` |
| Resource cards | `resource-cards` |
| Buttons | `buttons` |

When you add a block, add its tab name here. `test/styleguide.test.js` already blocks every block id from appearing in prose, so a new block is covered the moment it exists.

## How to write each kind of text

### Block description (under the block's title)

Two to four sentences. The **first sentence is also the tooltip** on the tab, so it must make sense alone, fit in about 100 characters, and not contain "e.g.". Say what the block is, then when to use it, then what it can't do. If another block does the job better, name it by its tab name.

> A list of titles that open and close when you click them. Click a title and a box opens underneath it with more information. Open another one and the first closes. …

Put any important limit near the front, not at the end. ("You can only use one set of Icon panels on each page" is a rule people hit, so it must not hide where the text is cut off.)

### Field label

A short noun phrase: "Caption", "Button text", "Row style". Add "(optional)" when it is. No full stops. If you must explain, use the `help` option.

### Help line (`help`)

One or two short sentences under the field. Say what the field does and what to do if unsure. "If you're not sure, leave it blank" is a good ending.

### Placeholder

An example, not an instruction. "e.g. Digital literacy resources". Don't repeat the label.

### Buttons and links

Start with the verb: "Copy HTML", "Add card", "Save project to a file". Name the thing: not "Submit", not "OK".

### Warnings

Shown above the code when the block can't make anything yet, or when something will hurt readers.

- **Nothing made yet:** start with "Nothing to generate yet." and then say what to do. "Nothing to generate yet. Type something into the table."
- **Something to improve:** say what to do first, then why, in one sentence. "Add alt text that says what the picture shows. Without it, people who use a screen reader get nothing from this picture."
- Never write "X, so nothing was generated". The cause and effect are the wrong way round.

### Confirmations, messages and toasts

- Say what will happen in the first sentence. Name the way back if there is one.
- Buttons in a confirmation repeat the action: "Clear everything", not "OK".
- Toasts are short and in the past tense: "Block reset", "HTML copied". If the action can be undone, the toast has an **Undo** button.

### Tour steps

A title of two to four words, then two or three short paragraphs. Point at one thing per step. Say what to do with it, not how it is built.

### "How it works" pages

In this order:

1. `guide-tldr`: "In 30 seconds". Two or three sentences, with a picture in the reader's head (a chest of drawers, a newspaper, an open book).
2. `guide-try`: one line pointing at the explanation in Get code, if the block has one.
3. Short sections, each with a plain heading ("Why matching names matter"). Show the real code, then say what it means in plain words.
4. `<details>` named "Extra detail: …" for anything technical. Optional reading only.

Don't use a code word (`float`, `flexbox`, `aria-label`) without a plain sentence next to it saying what it does.

### Explain notes (`explain.json`)

Each part has three layers. Write them in this order of difficulty:

- `what`: one plain sentence anyone can follow. No code words, or one code word explained in the sentence.
- `how`: how it is built. Code words are fine here, always with a plain gloss on first use.
- `deep`: developer detail. Technical, but still short.

Attribute notes: say what it does in a sentence, then what goes wrong if it is wrong.

### "What's changed" entries

Editors read these, so write them as a news item, not a commit message.

- **Release summary:** one sentence per main change, in plain words. "New Table block. Tables also get a tidy default look."
- **Change summary:** what is different for the reader of the page or the editor using the builder. No CSS property names, no tag names, no `class="…"`. If the change matters, say who it matters to.
- **Notes:** what to do, as short steps. This is where exact code can go (`<div class="main-grid …">`), because someone may need to copy it.
- Don't say "fix" without saying what was broken. Say "Accordion buttons now show a clear outline when you reach them with the keyboard", not "focus ring fix".
- Version numbers follow `changelog/SCHEMA.md`. Wording follows this guide.

## Before and after

| Before | After | Why |
|---|---|---|
| Add an image URL, so nothing was generated. | Nothing to generate yet. Add an image web address. | Starts with the situation; ends with what to do. |
| Heading level (one below the heading this accordion sits under: h3 under an h2, h4 under an h3) | **Heading level**, with help: "Pick the level that comes right after the heading above this accordion…" | Label stays short; the explanation lives in help. |
| Clear every block's form and start again? | Clear everything and start again? This empties every block. … | Says what will be lost. |
| The block removed Bootstrap's own focus shadow, which left nothing visible. | Accordion buttons now show a clear outline when you use the keyboard. | Says what the reader sees. |
| Use it when the writing is the main thing and the media is a supporting extra. | Use it when the words matter most and the picture is a bonus. | Plain words. |

## Checklist before you merge

- [ ] I used tab names, not code names.
- [ ] No sentence is longer than 30 words, and most are under 20.
- [ ] Every hard word is explained the first time it appears.
- [ ] Every warning or message ends with what to do.
- [ ] Labels are short; the detail is in `help`.
- [ ] I read it aloud. It sounds like a person.
- [ ] `npm test` passes (this runs `test/styleguide.test.js`).

## How this guide is kept up to date

This guide only works if the code follows it, so the rules are checked by a test and the process points here.

- **`test/styleguide.test.js`** checks what a machine can: banned phrases, code names in prose, sentence length, the tooltip rule, and that every change type has a plain label. If a rule here changes, change the test in the same commit.
- **Adding a block:** `docs/ADDING-A-BLOCK.md` tells you to write the text to this guide and add the block to the glossary above.
- **Changelog entries:** `docs/RELEASING.md` and `changelog/SCHEMA.md` point to the "What's changed" rules above.
- **Pull requests:** `.github/pull_request_template.md` has a line for this guide.
- **`CLAUDE.md`** tells AI helpers to follow it.
- **Found a word that confuses people?** Add it to the table above (and to the test's banned list if a machine can catch it), then fix the places it appears. Prefer fixing the guide and the code together.

Wording changes don't alter any page code, so they are builder-only changes and need no release (see `docs/RELEASING.md`). They do change the golden snapshots, because the snapshots record labels, descriptions, guides and warnings. Run `npm run snapshot:update` and check the diff shows only words.
