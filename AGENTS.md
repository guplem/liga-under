# Liga UNDER, for agents

Registration, draw, referee desk and live results of a taekwondo tournament. Read `docs/spec.md` for the product and `docs/decisions.md` for what was decided later.

## Parts

- `shared/`: types and pure rules, with no network and no screen. `model.ts` has the words, `tabs.ts` the Sheets, `api.ts` the requests.
- `script/`: the Google Apps Script. It is the only writer. `site/`: the pages (Preact). `tools/`: build, local server, checks. `e2e/`: whole journeys in a browser.

## Checks

`npm run types`, `npm test`, `npm run build`, `npm run e2e`. `npm run dev` starts everything on this computer, with a Google made of memory.
Without Node: `bun install --no-save`, `bunx tsc --noEmit -p .`, `bunx --bun vitest run`. The browser tests and the pictures (*Captures*) run in GitHub Actions.

## How to work

- **Red-green TDD:** one failing test of a behaviour that a person would miss, then the least code, then clean. A bug starts with a test that shows it.
- **Few tests of high value,** through the public surface: the rule, the request, what the person sees. Never a test of a constant, a style or a mock.
- Imports carry the `.ts` ending. Types only, no `enum`. Texts of the pages live in the translations.

## From a change to production

1. Work in a branch and open a pull request. `main` accepts it only with green *Types and tests*, *Build* and *Browser*. No person has to approve it.
2. The merge runs *Deploy*: test environment, a trial with the real Google, then production, site and script. Follow it to the end. If the trial fails, production does not change.
3. With the variable `FREEZE_PRODUCTION` on, production waits: do not turn it off during an event.
4. *Go back* returns production to the version before. *Rehearsal* plays a whole event on the real test environment. *Load* measures how many readers it bears. `docs/recovery.md` has the rest.

Nobody has a login of Google here: only GitHub uploads the script.

## Never

- Add or change a scope in `script/appsscript.json`, or create a new deployment of the script: the address must stay.
- Put a real person, a secret, a bank account or the address of a private Sheet in the repository, an issue or a log.
- Send a field to the public Sheet that `PUBLIC_TABS` in `shared/tabs.ts` does not list.
- Skip a check or weaken a test to merge.
