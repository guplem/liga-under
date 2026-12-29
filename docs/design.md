# Design guide

The same event as June 2026, one year more serious. `site/src/styles/base.css` has the tokens and the pieces: use them before you write a new style.

## Five rules

1. **One angle.** `--slant` is the slant of the letter U of the logo. It cuts the hero, the two halves of a bout, the buttons and the active menu item. Never tables, panels or text.
2. **Blue is on the left, red on the right.** Always with the word AZUL or ROJO, or a coloured edge on that side. A score is blue first: "2–0" means that blue won.
3. **Brand blue is not competitor blue.** `--brand` and `--navy` are for the shell and the actions. `--blue` and `--red` are only for the two sides.
4. **Yellow (`--live`) means now.** The bout on the mat and the champions. Nothing else.
5. **Concrete words.** "Combate 14, tatami 3". No slogans, no exclamation marks, no emoji. Say what happens and what to do next.

## Pieces

- `ui/Shell.tsx`: header, footer, languages. `ui/Icon.tsx`: the icons, always next to a word. `ui/words.ts`: the words that all screens share. Each part has its own `texts.ts`, with Spanish first and the same shape for the other languages.
- `BoutCard`: a bout that matters now. `BoutLine` inside `.lines`: a bout in a long list. Do not make a third one.
- `.button` (one main action for each screen), `.button--second`, `.link-button`, `.field`, `.choice`, `.check`, `.note` (`--warn`, `--error`, `--ok`), `.tag`, `.panel`, `.table-wrap > .table`, `.empty` (a `<strong>` title and a sentence that says what will appear and when), `.ghost` for loading, `.arrive` for a new result.
- Titles are Oswald capitals. Data is the system font. Numbers that change use `.num`.

## Limits

- Phone first: 390 pixels, then 768 and 1366. No sideways scroll of the page, only inside `.table-wrap`.
- Targets of 44 pixels or more. Text of 14 pixels or more. Contrast AA. Everything works with the keyboard, and the focus moves to the new content.
- An error says what went wrong and how to fix it, next to its place.
- Admin and desk: the same identity, calm and dense, with no hero.
- Look at the captures: `npm run build:site && node tools/captures.ts [filter] [es,ca,en]`, or the workflow *Captures* when this computer has no browser.
