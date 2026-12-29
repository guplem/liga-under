# Build the Liga UNDER platform, second edition

You are the lead engineer and the orchestrator. Build, test, deploy and document the complete platform described here in one run. Everything that needs a human is done, and section 3 lists it. Ask me nothing: work alone until everything in **Done means** is true. When something is unclear, choose the simplest option that respects this text, and record it in `docs/decisions.md`.

## 1. Why this exists

Liga UNDER is a taekwondo tournament for young competitors, organised by Steve, a referee and a friend of mine. Its idea is more experience and more fighting: everybody fights several bouts, instead of losing once and going home.

The first edition (June 2026: 248 competitors, 36 clubs, 7 tatamis, 368 bouts) had a live website that people loved. Behind it, Steve did everything by hand: he received registrations by WhatsApp, made the groups, ordered the bouts, and typed every result that somebody shouted to him.

**The goal:** on the day, Steve walks around the hall and does not type results. Before the day, he does not copy data from WhatsApp. Families still see who fights next on their phone.

When this document does not cover a case, choose what serves that goal, and prefer the simpler option.

**Who uses it:**

| Person | Situation | Needs |
| --- | --- | --- |
| Family or competitor | Phone, bad signal, noisy hall | "When do we fight, and where?" in 5 seconds |
| Coach | Phone or computer, weeks before | Register 10 children without errors, and know what to pay |
| Referee at the table | Shared laptop, in a hurry, sometimes poor with computers | Enter a result without thinking |
| Steve, the admin | Computer before the event, phone during it | See problems early, and fix anything |

## 2. Read first

- **First edition:** `https://github.com/guplem/guplem.github.io`, folder `web-projects/liga-under-tkd/`. Read all of it. Live at `https://triunitystudios.com/web-projects/liga-under-tkd/`. Reuse the ideas and tests of `engine.js`, the texts of `i18n.js`, the look of `style.css` and `logo.png`. Never modify that repository or its Sheet: it stays online as the archive of the first edition.
- **Daedo CSV files:** `https://github.com/guplem/TaekwondoStats` (private), `demo_data/` and `api/src/application/services/logService.ts`. Those samples name real people: make invented fixtures from them, and never copy them.

**What must change from the first edition:**

- Red is on the left. It must be **blue left, red right** in every card, table, result, form and print. The result text ("2-0") and the cross-table are also written from red's side.
- 3-1-0 points become 1 point for each round won.
- "Deportista", "esportista" and "athlete" become "competidor", "competidor/a" and "competitor".
- The search already covers clubs, but its placeholder hides it, and it fails on accents.
- Event data (date, place, numbers, sponsors) is written in the code. It must come from the configuration.
- A bout marked finished with an undecided round was silently ignored in the table. It must be impossible to save.

## 3. What is ready

**Checked with a real write on 2026-12-29, in both environments.** Do not create any of it again.

- **Repository:** `guplem/liga-under`, public. `gh` is logged in, with rights to push, merge, run workflows and change the settings of the repository.
- **Site:** GitHub Pages serves `main` at `https://triunitystudios.com/liga-under/`. Change it to deploy from a workflow. `privacy.html` and `terms.html` must keep answering at the same addresses, with their text about the "Liga UNDER deploy" app: Google requires them. The privacy text for the competitors is a separate page.
- **Google:** a private, a public and a CSV Sheet for each environment, `TEST` and `PRODUCTION`. A first script is bound to each private Sheet, authorised by me, and published as a web app.
- **Workflow:** `deploy-script.yml` uploads `script/` and keeps the same address. Extend it. It writes `script/config.js` from the secrets.
- **Secrets, with the names only:** `CLASPRC_JSON`, `PRIVATE_SHEET_ID_*`, `CSV_SHEET_ID_*`. **Variables:** `PUBLIC_SHEET_ID_*`, `SCRIPT_ID_*`, `DEPLOYMENT_ID_*`. Only GitHub Actions can upload the script. You have no Google login, so do not look for one.
- **Permissions of the script:** `spreadsheets`, `script.container.ui` and `script.scriptapp`. **Never add another scope or change these:** I would have to authorise again, and everything would stop. Services with no scope, such as `LockService`, `PropertiesService`, `CacheService` and `Utilities`, are free to use.
- **Admin password:** I set one in each environment. Its salted hash is in the script property `ADMIN_PASSWORD`, in the format of `hashPassword` in `script/main.js`. Keep reading that format, and keep the menu that changes it. You do not know the passwords.
- **Automation access, only in TEST:** to log in from the tests, make a random password with a command, without printing it. Save it as the secret `E2E_PASSWORD_TEST`, and in the `.env.local` of your clone, which Git ignores. The deployment to TEST adds it as a second admin login. A test must prove that PRODUCTION never accepts such a login.
- **This computer:** Linux, with `bun`, `docker` and `gh`. There is no `node`, and the local Chromium of Playwright lacks system libraries. Use the Docker image of Playwright, or GitHub Actions. Change nothing on the system outside your clone: other services run here.

**Not known yet, so use these defaults.** All of them are cells of the `Configuración` tab, which Steve fills later:

- Date, place, map link, sponsors, Instagram and Steve's contact: a visible "to be announced" text, or a hidden block. Never invent a fact.
- Price 40 €. The bank account is empty, and the payment page then says that the organiser will send the payment details.
- Categories open: cadet and junior.
- **Registration in PRODUCTION starts closed.** Steve opens it. The panel refuses to open it while the date, the price or the bank account is missing.

## 4. Rules of the competition

**[S]** comes from Steve and is fixed. **[A]** is a proposal: implement it, keep it easy to change, and list it in `docs/decisions.md`.

### Divisions and leagues

- A **division** is age category, sex, weight and level (A or B). All the competitors of a division form **one league**. [S]
- Everybody fights **3 league bouts**, whatever the size of the league. [S]
- Pairing, for N competitors: `ceil(3N/2)` bouts. No repeated rival while N ≥ 4. Avoid rivals of the same club when possible. The same seed always gives the same draw. [A]
- With N odd, one competitor has a fourth bout. It counts for the rival and **not** for that competitor. Show it as "extra bout". [A]
- N = 3 gives 5 bouts, with repeated rivals, as in June. N = 2 gives only the final. N = 1 cannot be published. [A]
- **Warn** when a division has fewer than 4 people, and propose to join it with a neighbouring weight of the same age, sex and level. Steve decides. After a join, list the affected clubs with a WhatsApp link and a message ready to send. [S for the warning, A for the message]
- Steve can move any competitor by hand. Never undo a manual change without asking.

### Results

- **League bout:** 2 rounds, and 1-1 is a valid draw. **1 league point for each round won.** [S]
- **Round winner:** more points wins. The referee can choose another winner (disqualification, withdrawal), and the real points stay. When the points are level, choosing a winner is **required**: it happened in 110 of 736 rounds in June. [S]
- **Ranking:** rounds won, then point difference [S], then points scored, then the direct bout, then a manual decision by Steve [A]. When a tie that only he can break decides who reaches the final, show it to him as a problem.
- **Final:** first against second, best of 3, no draw. The third round exists only at 1-1. Its winner is the champion. It is its own type of bout and never touches the league table. [S]
- First of the league wears blue. Third in the league gets the bronze. [A]
- **Absent:** marked on the day. Each bout not yet fought becomes a win for the rival: 2 rounds, 0-0 in points. Bouts already fought stay. Two absent rivals: nobody wins. If a finalist is absent, the other wins the final. The mark can be undone. [S for the win, A for the numbers]
- **Numbers never move:** a bout that is not fought keeps its number, and the others keep theirs. [S]

### Tatami planner

Input: number of tatamis (6 or more by default), the protector sizes of each one, and bouts an hour for each age category (10 for pre-cadet and cadet, 6.5 for junior and senior).

**Hard rules:** a league stays on one tatami that has its size. No competitor has two bouts in a row, so there is always at least 1 bout between them. A final comes after all the bouts of its league, with at least 2 bouts in between.

**Goals, in this order:** 2 bouts of rest or more; each league ends soon after it starts, so interleave 2 or 3 leagues and not more; at most 2 protector sizes for each tatami; similar total time on each tatami.

If the hard rules cannot be met, explain why in plain words. Never publish a broken plan. A small division can make a perfect order impossible: propose which league to interleave with it.

**Capacity check:** always show the estimated hours of each tatami to the admin, also while the registration is open, from the current entries. 500 competitors on 6 tatamis is 750 league bouts, which is more than 12 hours. These hours are for the admin only: the public never sees a time. [S]

**Publishing** locks the draw. Later changes need a confirmation that says who is affected.

### Default weights and protector sizes

Taken from official results of Spanish events of 2025 and 2026 on UPTKD. Editable in the Sheet. That site prints size 0 as "6". "+65" means over 65 kg.

| Category | Weight (size) |
| --- | --- |
| Cadet, male | -33 (0), -37 (1), -41 (1), -45 (1), -49 (2), -53 (2), -57 (3), -61 (3), -65 (3), +65 (3) |
| Cadet, female | -29 (0), -33 (0), -37 (1), -41 (1), -44 (1), -47 (2), -51 (2), -55 (2), -59 (3), +59 (3) |
| Junior, male | -45 (1), -48 (2), -51 (2), -55 (2), -59 (3), -63 (3), -68 (3), -73 (4), -78 (4), +78 (4) |
| Junior, female | -42 (1), -44 (1), -46 (1), -49 (2), -52 (2), -55 (2), -59 (3), -63 (3), -68 (3), +68 (4) |
| Senior, male | -54 (2), -58 (3), -63 (3), -68 (3), -74 (4), -80 (4), -87 (4), +87 (5) |
| Senior, female | -46 (2), -49 (2), -53 (2), -57 (3), -62 (3), -67 (3), -73 (4), +73 (4) |

The senior sizes come from an under-21 event. Events disagree by one size in a few cadet and junior weights. Pre-cadet weights change from event to event, so that category starts closed until Steve gives his. The birth years of each category are also configuration: cadet 12 to 14, junior 15 to 17, by year of birth.

## 5. The product

Languages: Catalan, Spanish and English, as today, with browser detection. The admin panel and the referee desk need only Catalan and Spanish.

### Public site

- **Home:** changes with the moment. Registration open: a button to register. Draw published: find your competitor. Event day: what is on now on each tatami. After it: the champions.
- **Bouts by tatami:** on now, next, upcoming, finished, with a filter by tatami.
- **Leagues:** table, bouts, cross-table, and the final in its own block, so that nobody reads the league leader as the champion. Explain the ranking rule in one sentence.
- **Competitors:** one search for name, club or ID, that ignores accents and case. A club shows all its competitors.
- **Profile:** the next bout with its tatami, its number and **"N bouts before yours"**, not counting bouts that will not be fought. Then the league position and the past bouts. A link to share.
- **Clubs:** one page for each club with all its next bouts, for a coach with ten children.
- **Live:** new data in 15 seconds or less, stopping while the page is hidden. Keep the last good data and say how old it is.
- Pages of a person carry `noindex`: most are minors.

### Club registration

1. Choose a club from the list, or add a new one: name, contact person, phone (required), email. Warn when the new name looks like an existing one, ignoring accents, case, and words such as "Club", "Taekwondo" and "Tkd".
2. For an existing club, show the last 3 digits of its phone and ask for the whole number. Accept spaces and prefixes. Limit the attempts.
3. Add competitors one after another: name, surname, sex, birth date, weight category, belt, level, licence (optional). The age category comes from the birth date, and only its weights appear.
4. Level B asks for a declaration: no medal in this season or the last one.
5. Review, accept the conditions and the privacy text, finish.
6. **Payment page:** number of competitors, total, account, holder, and concept (the club name), each with a copy button. A later addition shows only the new amount. It can be printed.

A gym's phone is public information, so it is a weak proof. It lets a coach **add** competitors and see the names and the amount of the club, never birth dates or licences, and never edit or delete. Keep the unfinished list on the device, so that a closed tab loses nothing.

### Admin panel

- **Overview:** what needs attention now, such as small divisions, unpaid clubs, duplicated competitors, unbreakable ties, tatamis without news, or a failed save.
- **Registrations:** open and close, edit, delete, join two clubs, mark a club as paid, WhatsApp link, export.
- **Level check:** the level B list, each with a link to search the federation's results and a "checked" mark.
- **Leagues**, **Tatamis** and **Bouts:** as in section 4, with a preview before publishing.
- **Event day:** turn the referee access on and off and change its password, mark absences, correct any result, see who changed what, undo.
- **Test data:** one button fills the test Sheet with invented clubs, and one clears it. Both refuse to run on the real Sheet once it has real registrations.
- **After the event:** archive the results, and delete phones, birth dates and licences.

### Referee desk

This screen decides whether the project succeeds. Design it for a referee who is nervous and bad with computers.

- Password, then choose the tatami. It stays chosen. It can be changed.
- **A list of all the bouts of that tatami in order, like a spreadsheet.** Not a search. Each row: number, league, blue name on the left, red name on the right, status, and one large button. The current bout is always obvious.
- **Enter a result:** two or three rounds, each with the blue points on the left and the red points on the right. The winner of each round appears by itself. Level points ask for a choice. The total and the winner are shown in words before saving: "Gana AZUL, Aina Roca, 2-0".
- One tap starts a bout. Saving finishes it and goes to the next one. Editing a finished bout is always possible.
- **CSV, optional:** drop the files on a bout. Show what was understood, let the referee correct it, then save. If it cannot be read, store the file, say so calmly, and leave the manual form ready. The names in the file must match the bout: warn when they do not, or when blue and red look swapped.
- **No internet:** keep working, save on the device, show "pending" clearly, and send later without duplicates.
- Two people editing the same bout: the second one sees the other result before overwriting it.
- Works with the keyboard alone, on a 1366×768 laptop, and on a phone.
- A printable list for each tatami, for the day when everything fails.

### Daedo CSV

- Two files for each bout: `<timestamp>-<number>-matchLog.csv` (one row of settings and result) and `<timestamp>-<number>-matchLogItems.csv` (one row for each event). Some column names repeat, so do not read them only by name.
- Points of each round: the `score` of the last `END_ROUND` of that round, in the order **blue-red**. It starts again at 0-0 each round.
- `roundsWinners` is like `1:RED;2:BLUE;3:RED;`. A third round that was not fought appears as `3:TIE;`. So `TIE` never means a draw by itself.
- Statistics: use `*_HEAD_POINT`, `*_BODY_POINT`, `*_PUNCH_POINT` and `*_ADD_GAME_JEON` (penalties). `*_HIT` is a contact that may give no point, and `OT_*` happens before the bout starts.
- These samples are from 2023, and Daedo plans new software in 2027. Keep the reader behind one small interface with a version. Nothing else may depend on it.
- Show the statistics of a competitor only with the number of bouts that they cover.

## 6. Architecture

Free, and with as few parts as possible. Do not add another service.

```
Public pages  --read-->  Public Sheet
Coach, referee, admin  --write-->  Apps Script  -->  Private Sheet  -->  Public Sheet
GitHub Actions  --update-->  GitHub Pages and Apps Script
```

- **One repository, TypeScript in strict mode,** with three parts: `site/`, `script/` and `shared/` (types and pure rules used by both). Suggested: Preact and Vite for the pages, Zod for the types, Vitest and Playwright for the tests. Bundle the script into files that Apps Script accepts.
- **The private Sheet is the source of truth.** Steve can edit any cell by hand. The script then copies the allowed fields to the public Sheet, on each edit and again every 5 minutes on the event day. Nobody edits the public Sheet.
- **The public pages never call the script.** They read the public Sheet through the *gviz* address, as the first edition does. Ask only for the bouts every 15 seconds, with a small random delay, and for the rest every few minutes. Wait longer after each error. Keep the reader in one module: the address is unofficial, and the published CSV is the fallback.
- **The script is the only writer.** For each write: check the access, take the lock (`LockService`), check the version of the row, write, add a line to the `Registro` tab (who, when, before, after), then copy to the public Sheet. A failed copy is repeated later and never undoes the save.
- **Each write has a unique key** made on the device, so a retry never saves twice. The page shows "saved" only when the script confirms it.
- **Limits of a free Google account:** 30 executions at once, 6 minutes for each one, 90 minutes a day of automatic triggers, and 200 saved versions of a script. Read and write whole ranges, never cell by cell.
- **Quirks of Apps Script:** it does not answer the browser's CORS check, so send a `POST` with `text/plain`. It always answers with HTTP 200, so put the error in the body. It does not see the visitor's IP address, so limit attempts by club and by role, with a growing delay that cannot lock out a real referee.
- **CSV files** go in a third, private Sheet, split into cells of less than 50,000 characters. This avoids a permission over the whole Drive.
- **A row is found by its ID, never by its position,** because Steve can sort the Sheet.
- **Bad cells:** a wrong value never breaks the site. Keep the last good value and show the exact cell to the admin.
- **Public data** goes through a list of allowed fields. A phone, email, birth date, licence, belt or payment can never reach the public Sheet, and a test proves it.
- **Pure logic apart:** pairing, ranking, planner, CSV and import are pure functions with no network and no screen, tested first. The planner runs in the admin's browser.
- **Access:** a login gives a random token that expires. The page sends it in the body of each request. Roles: admin and referee. Turning the referee access off ends its sessions. Passwords are stored only as salted hashes, in the script properties.
- **The repository is public.** It holds only invented people, and no secret, bank account or private Sheet address.

### Updates with GitHub Actions

After the setup, nobody uploads anything by hand.

- **Pull request:** types, tests and build. It never receives the secrets.
- **Merge to `main`:** repeat the checks, update the **test** environment, try it for real (log in, save one result, see it in public), and then update **production**. If the trial fails, production does not change. In production the trial only reads: the script answers with the new version, and the pages load. It never writes a result or a registration.
- **No human approval.** An agent opens a pull request, waits for the green checks, merges it and follows the deployment to the end. Protect `main` with the required checks, and with no required review. Never skip a check or weaken a test to merge.
- **Two environments:** production at the root of the site, and test in `/test/`. Each one has its own script and its own Sheets.
- **The script goes first, then the site.** The new script must still accept the site version before it, because phones keep old pages open.
- **Keep the address:** update the existing deployment of the script (`clasp update-deployment <id>`), and never create a new one. Prove in phase 1 that the address stays the same.
- **Upload the script only when it changed,** to save versions. Warn at 150 of the 200.
- **Changes in the tabs of the Sheet** are numbered steps that the script applies after an update. They never delete data, and a copy of the Sheet is made first.
- **Freeze:** with the repository variable `FREEZE_PRODUCTION` on, production changes only with a manual run. The guide tells Steve and me to turn it on 2 days before the event.
- **Go back:** a manual workflow puts the previous version of the site and the script in production.
- **Weekly check:** proves that Google's key and both environments still work, and opens an issue that says how to fix it. It can also run by hand.
- **Content needs no update.** Date, price, sponsors, categories and texts of the event live in the `Configuración` tab.

**Tabs of the Sheet,** with readable headers in Spanish, notes and dropdowns: Configuración, Categorías, Clubes, Competidores, Ligas, Tatamis, Combates, Registro. A script creates and repairs them.

## 7. Look and feel

It must read as the same event, one year more serious: the same family, better made.

**Keep:** the U logo with the kick, the navy-to-blue canvas (`#16205f`, `#1b2a8a`, `#2746c7`, `#2f9fe0`), the condensed Oswald capitals, the stacked "LIGA / UNDER" title, the slogan "Más experiencia. Más combate. Más taekwondo.", and bright clean surfaces for data.

**Improve:**

- **The diagonal is the signature.** The logo is cut by a sharp slash. Use that one angle for section edges, the split between blue and red, and the active state. Use it with restraint, and nowhere as decoration on tables.
- **The bout card is the hero.** Blue half, red half, the names large, the score in tabular figures. It must be readable at arm's length in a bright hall.
- **Brand blue is not competitor blue.** The brand is blue and so is one side. Always join the colour with the position and the word AZUL or ROJO, also for colour-blind people.
- **Real icons** instead of the emoji 📍 and 📷. A smaller logo file: the current one is 359 KB. Make a clean SVG version only if it is faithful. Otherwise use optimised images.
- **Own the details:** a loading state with the shape of the content, empty states that say what will appear and when, a new result that arrives softly, and a champion moment for each league. Respect reduced motion.
- Host the fonts in the site. Load no outside resource.
- **Admin and referee desk:** same identity, calm and dense, with large targets. No marketing look.

**Avoid** the generic look of generated sites: purple gradients, glass cards, three equal boxes with icons, and vague slogans. Write concrete texts, such as "Combate 14, tatami 3", never "Vive la experiencia".

Targets: WCAG 2.2 AA. On a mid-range phone with slow 4G, the main content in under 2.5 seconds.

## 8. How to work: orchestrate and save tokens

You are Opus 5.6. Your context is the most valuable resource: spend it on decisions, not on typing code.

**You do yourself:** the architecture, the shared types, the design direction, the acceptance tests of the competition rules, the integration, and each decision that crosses modules.

**You delegate,** with these agents, which you create first in `.claude/agents/`. If the session does not load them, give the same role and model to a general subagent:

| Agent | Model | Effort | For |
| --- | --- | --- | --- |
| `implementer` | `claude-sonnet-5-6` | `medium` | A closed task with a known answer: a module with its types and tests given, a screen with its design given, translations, scripts |
| `solver` | `claude-opus-5-6` | `high` | The planner, the write path of the script, and anything that an implementer failed twice |
| `reviewer` | `claude-opus-5-6` | `medium` | A fresh read of a finished phase, with read-only tools |

Use a workflow for the phases with several independent tasks. If workflows are not available, use parallel subagents.

**Rules:**

- **Contracts before code.** Shared types and function signatures are merged before any parallel work.
- **A brief fits on one page:** the goal, the files it may touch, the types to follow, the tests that must pass, and what is out of scope. Point to a section of `docs/spec.md`. Never paste this prompt or whole files.
- **Two tasks in parallel never touch the same file.** Use a worktree for each. At most 4 at once.
- **A worker returns five lines at most:** what changed, the test result, doubts.
- **Trust the checks, not the report.** Run the tests yourself. Read a diff only when it touches the rules, the security or the write path, or when something looks wrong.
- **Do not delegate** what takes you less than the brief would. Do not poll. Do not send reviewers to review reviewers.
- **Two failures** of the same task mean a bad brief or a hard problem: rewrite the brief or give it to `solver`.
- Save the state in `docs/progress.md` after each phase, so that a new session can continue from there.

**Red-green TDD, for you and for each worker:**

1. **Red:** write one test of a behaviour that a person would miss if it broke. Run it, and see it fail for the expected reason.
2. **Green:** write the least code that passes it.
3. **Refactor** with the tests green.

- **A bug starts with a test that shows it.** Then comes the fix.
- **Test behaviour through the public surface:** the rule, the request to the script, or what the person sees and does. A test must survive a rewrite of the inside.
- **Write few tests of high value.** No test of a constant, a getter, a style, a library or a mock. No large snapshots. Before you keep one, ask which real failure it catches.
- **Prefer the real thing to a mock.** Only Google's services get a fake in memory, and the trial on TEST proves that the fake is right.
- **Prove the important tests:** break the rule on purpose once, and see the test fail.
- **Where TDD does not fit,** such as the visual design, look at captures instead.
- **The whole fast suite runs in under 1 minute,** so that nobody avoids it.

**Later agents:** the `AGENTS.md` of the repository must let an agent with no other context make any change and publish it alone. It says how to run each check, this TDD rule, the path from a pull request to production, how to go back, and what never to touch (scopes, addresses, real data). Keep it under 150 lines.

## 9. Order of the work

Each phase ends with green tests, a commit and a deployment to the test environment.

1. **Base.** This prompt as `docs/spec.md`, a short `AGENTS.md`, the agents, **all the workflows of section 6**, the shared types, the tabs of the Sheet, invented data, and an empty page. *Check:* a merge updates the site and the script with no manual step, the address stays the same, and going back works. A cell changed in the private test Sheet, outside the normal write path, appears on the page.
2. **Rules.** Pairing, ranking, finals, absences, planner, CSV, all pure and in parallel. *Check:* the tests of section 10.
3. **Write path and access.** The script, its lock, the change log, retries, roles, public field list. *Check:* with the script cut off, no result is lost, and ten saves at once all arrive.
4. **Design.** Build the bout card, the referee list and the home page first, look at them as images on a phone and a laptop, and correct them. Only then write the short design guide that the implementers follow.
5. **Screens,** in parallel: public, registration, admin, referee desk.
6. **Full rehearsal,** as in section 10. Correct what it finds.
7. **Delivery.** Production, guides, final report.

## 10. Tests that matter

- **Rules:** leagues of 1 to 20 people. Everybody has 3 counted bouts for N ≥ 3. An odd league. Level rounds. A chosen winner against the points. Absences before, during and at the final. The final never changes the table.
- **Planner:** 200 random events of 50 to 600 people, with 6 to 12 tatamis. Zero broken hard rules in each published plan. It takes under 10 seconds.
- **Comparison with June:** load the public results of the first edition at test time, without saving them in the repository or printing a name. All 60 groups must keep the same order with the new points.
- **Privacy:** no private field in any public answer, page or log.
- **Whole event, automatic:** 40 invented clubs register 260 people, two of them late. Close, make the leagues, plan, publish. Seven desks enter every result at the same time, some by CSV, one without internet for a while, with 5 absences and 3 corrections. All the finals are fought. The champions match an independent calculation.
- **Load:** from GitHub Actions, never from this computer, raise the readers of the public test Sheet step by step, up to 500, and stop at the first sign of a block. In a hall, many phones share one address, so measure that case too. Write down the real limit and what the page does beyond it. Measure also how long a save takes with seven desks.
- **By eye:** captures of each screen at 390, 768 and 1366 pixels, in the three languages. Look at them yourself.

## 11. Done means

- Everything in section 5 works in production with the real, empty Sheet, and the test event is a separate environment.
- A small change of text, merged to `main`, reaches production by itself, in the site and in the script.
- All the tests of section 10 pass in CI, except the load test, which has a written result.
- `docs/` holds: the decisions with [S] and [A], how to change a rule, how to recover from each failure, and how to renew Google's key.
- A guide for Steve in Spanish, two pages at most: before, during and after the event. A one-page sheet for referees, ready to print.
- The first edition is linked as the archive, and it still works.
- A final report to me in Spanish, one page, as your last message: the addresses, what you decided alone, what is weak or was not tested, and what I must do by hand.

Do not say that something works unless you saw it work. If something could not be done, say it in the first line of the report.

**Do not end your turn before that.** Your turn is the whole job: when it ends, the work stops. Wait for your subagents and for the workflows inside it. If you must stop, write in `docs/progress.md` what is done, what is left and the next step, push it, and say it in the first line.
