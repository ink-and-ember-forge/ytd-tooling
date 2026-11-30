## What changed and why

## Checks

- [ ] `npm test` passes (it includes the wording rules in `test/styleguide.test.js`).
- [ ] Any words a person reads, new or changed, follow [docs/STYLEGUIDE.md](../docs/STYLEGUIDE.md): plain language, tab names not code names, every message ends with what to do.
- [ ] If the generated page code changed: changelog entry and release ([docs/RELEASING.md](../docs/RELEASING.md)), with the entry written in plain language.
- [ ] If only words changed: `npm run snapshot:update` was run and the diff shows only words.
- [ ] If the interface changed: `npm run test:e2e` passes, with a check for any new interaction.
- [ ] If a wording rule changed: the style guide and `test/styleguide.test.js` were updated together.
