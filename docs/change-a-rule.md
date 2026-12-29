# How to change a rule

Change the test first, see it fail, then change the rule. Every rule has one place, and the pages and the script share it.

| To change | Where | Its test |
| --- | --- | --- |
| Date, place, price, account, sponsors, ages, pace, open categories | The tab `Configuración`. No code. | |
| Weights and protector sizes | The tab `Categorías`. No code. The first values are in `shared/weights.ts`. | |
| Who wins a round or a bout, what can be saved | `shared/results.ts` | `shared/rules.test.ts` |
| Points and order of the table, ties | `shared/ranking.ts` | `shared/rules.test.ts` |
| Absences, finalists, medals | `shared/effective.ts` | `shared/rules.test.ts` |
| Bouts of each person, rivals, colours | `shared/pairing.ts`, and `BOUTS_EACH`, `LEAGUE_ROUNDS` in `shared/model.ts` | `shared/rules.test.ts` |
| Small leagues, joining weights | `shared/leagues.ts` | `shared/leagues.test.ts` |
| Rest, order and tatamis | `shared/planner.ts`. `checkPlan` holds the hard rules. | `shared/planner.test.ts` |
| What is public | `PUBLIC_TABS` and `isPublic` in `shared/tabs.ts` | `script/**/*.test.ts` |
| A new column or tab | `shared/tabs.ts`, and a new numbered step in `script/src/setup.ts` | `script/**/*.test.ts` |
| A new Daedo format | A new file in `shared/daedo/`, added to the list in `index.ts` | `shared/daedo/daedo.test.ts` |

After a merge to `main`, the change goes to the test environment, is tried there, and reaches production alone.
A change of a rule also changes its sentence in the texts of the public site and in `docs/guia-steve.md`.
