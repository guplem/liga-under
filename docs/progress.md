# State of the work

Written on 2026-12-30, at night. A new session can continue from here.

**Done:** every part of section 5 of `spec.md` is published, in production with an empty Sheet and in test with invented people. Nothing of the build is left half done.

**Next step:** the organiser fills the settings. Then a rehearsal in the hall with its laptops, and real files of the scoreboard.

## The lost result

In the rehearsal 52600346870 a typed final (JM-51-B) was not saved. The script never accepted it: the log of the test Sheet only had its files.

1. One finalist was marked absent before the result of the final arrived.
2. The script answered with a conflict against an empty walkover.
3. The result stayed in the desk, behind the button "Decidir", and the robot closed the page.

The form that closes by itself, of pull request 8, was another fault. Pull request 10 corrects this one: a walkover is not somebody's result, so a fought final goes in. A review then found six more orders of events that hid, moved or lost a result. Pull request 11 corrects them. Each one is a test that failed first: `site/src/desk/final.test.ts`, `outbox.ts` and `e2e/event.spec.ts`.

## Rehearsals on the real Google

100 invented people of 16 clubs, 7 desks at once. A rehearsal passes when the champions match an independent calculation, no result is lost, and ten saves at once, undo, a cell changed by hand, archive and deletion work.

| Run | Code | Result | Bouts | Saves | Half in | 95 % in | Slowest |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 52614219911 | pull request 10 | passed | 160 | 329 | 10.7 s | 18.7 s | 27.7 s |
| 52626692755 | pull request 12 | failed: 7 results still waiting after 15 minutes | | | | | |
| 52637062952 | pull request 15 | passed | 160 | 336 | 10.4 s | 19.2 s | 28.3 s |
| 52639754061 | pull request 15 | passed | 158 | 336 | 10.6 s | 19.5 s | 28.9 s |
| 52642743861 | pull request 15 | passed | 162 | 336 | 10.1 s | 18.9 s | 29.0 s |

A robot types without rest, so the saves wait for each other: a save holds the lock about 1.5 s, so the script accepts about 40 a minute. A real event needs about 2.

One save alone, 15 times after the three rehearsals: from 3.3 to 5.8 s, half of them in 4.0 s, and two over 5 s. The first save after ten quiet minutes, or after a change of the panel, reads everything again: about 5 to 6 s.

With 431 bouts and 260 people (run 52642772554), nine saves alone took from 3.5 to 5.8 s, eight of them under 5 s.

## The slow saves

Run 52626692755 failed because the saves became slower and slower. The cause was a fault of the script. It was not pull request 11, and not a limit of Google.

1. The log passed its last row, 1200, while seven desks were saving.
2. Google remembers the size of a tab from before the wait for the lock. So each save thought that rows were missing and added them in the middle, twice as many as the save before.
3. In 43 seconds the log had 635,000 blank rows. No line was lost.
4. Each save looked for its key in that whole column: 4 to 7 of its 9 to 14 seconds.

A real event can also reach that row: 400 bouts are two lines each, plus files, absences and the work of the weeks before. Pull request 14 corrects both parts: a save looks at the size again after the lock, and reads only the newest 2000 keys. The two tests of "a long log" in `script/save.test.ts` failed first. Pull request 15 then removed the reads of what almost never changes: a save reads the private Sheet three times instead of six.

The 635,000 blank rows of the test log were deleted, after checking that every column of each one was empty. Its 1307 lines stayed (run 52634701490). After the three rehearsals, with about 1000 lines more, the panel reads the whole log in 2 s. With the blank rows it took 22 to 24 s (run 52646237027).

Runs: 52632063233 (time of each part), 52632444432 (what the rows were), 52633856687 (Google repeats the fault in a tab of its own).

## Other checks on the real thing

| What | Run | Result |
| --- | --- | --- |
| Load, up to 500 readers | 52619858865 | no error, `load.md` |
| Go back to an earlier version | 52622856259 | production answered with the earlier version, site and script |
| Newest version again | 52625216626 | production answered with it |
| The version of pull request 15 in production | 52635849223 | production answers with it, script and site |
| Weekly check | 52626484097 | production answers, and a test result was public 0.2 s after its save |
| Pictures of every screen, three widths and three languages | 52627054392 | looked at each screen at each width: phone in Spanish, tablet in English, laptop in Catalan |
| First edition | 52619858865 and later | it still works, linked at the foot of the page |

A deployment failed twice with "No artifacts named pages-test", although the package existed. It was a fault of GitHub. The deployment now tries again by itself.

## The Daedo reader on real files

On 2026-12-30 it read 1434 of 1434 real bouts of 2019 to 2023, and 1041 of 1041 of 2022 and 2023 (two of them have an empty items file, so the points are typed by hand). Before, it refused 24 whose clocks do not agree. 26 bouts of 2022 and 2023 have a tie with different points, and the desk now asks for the winner.

## What is weak

- **A save goes over 5 s now and then,** when Google is slow or the script reads everything again. The desk never waits for it.
- **Registration takes 3 to 4 s to appear** on a slow phone. The aim was 2.5 s. It waits for the script of Google.
- **The limit of readers is unknown.** 500 for one minute gave no error, and the address of Google is not an official service.
- **A cell of the private Sheet with a wrong value** takes the default value, and only the panel says it. An ID with a typing error is not reported.
- **Two absent rivals who fought everything else:** nobody wins their bout.
- **Files of the scoreboard** that come alone or are too big are not always kept.
- **A Daedo round that was cut, without its end,** is left out, so the next one takes its place. Of the 1041 bouts, 7 have this in a round that is not the last. The referee must look at the points.
- **Somebody who tries passwords** makes the entry of new devices slower. The devices already inside go on.
- **Copies before a risky change stay in the Drive** with private data, until a person deletes them.
- **In the Catalan panel, the log and some notices are in Spanish,** because the script writes them in the Sheet. The settings are in Catalan since pull request 13.

## Not tested

- The files of the Daedo version that will be used in 2027.
- Real laptops and phones, the wifi of the hall, and real people.
- The load of many hours.
