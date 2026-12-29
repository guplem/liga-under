# Liga UNDER, for agents

Registration, draw, referee desk and live results of a taekwondo tournament. Read `docs/spec.md` for the product and `docs/decisions.md` for what was decided later.

## Parts

- `shared/`: types and pure rules, with no network and no screen. `model.ts` has the words, `tabs.ts` the Sheets, `api.ts` the requests.
- `script/`: the Google Apps Script. It is the only writer. `site/`: the pages (Preact). `tools/`: build, local server, checks. `e2e/`: whole journeys in a browser.

## Checks

`npm run types`, `npm test`, `npm run build`, `npm run e2e`. `npm run dev` starts everything on this computer, with a Google made of memory.

## How to work

- **Red-green TDD:** one failing test of a behaviour that a person would miss, then the least code, then clean. A bug starts with a test that shows it.
- **Few tests of high value,** through the public surface: the rule, the request, what the person sees. Never a test of a constant, a style or a mock.
- Imports carry the `.ts` ending. Types only, no `enum`. Texts of the pages live in the translations.

## Never

- Add or change a scope in `script/appsscript.json`, or create a new deployment of the script: the address must stay.
- Put a real person, a secret, a bank account or the address of a private Sheet in the repository, an issue or a log.
- Send a field to the public Sheet that `PUBLIC_TABS` in `shared/tabs.ts` does not list.
- Skip a check or weaken a test to merge.
