# How many readers it bears

Measured on 2026-12-29 with the workflow *Load* (run 52619858865), only from GitHub Actions. The public test Sheet had an invented event of 500 people: 98 KB for each read of the bouts. Each reader behaves like the page, with a read every 12 to 15 seconds.

| Case | Readers at once | Reads in a minute | Errors | Half of the reads in | 95 % in |
| --- | --- | --- | --- | --- | --- |
| One address, like the wifi of a hall | 500 | 2204 | 0 | 169 ms | 239 ms |
| Ten addresses with 50 each | 500 | about 2190 | 0 | 130 to 175 ms | 190 to 240 ms |

A phone downloads 17 KB for each read, compressed: about 5 MB an hour with the page open.

**The real limit was not found.** The test stops at 500, and Google refused nothing. Each step lasted one minute, so a limit that needs hours to appear was not seen. The address is not an official service: Google can change it or limit it without notice.

**Beyond the limit** the page keeps the last good data and says how old it is. It tries the second address of Google, and waits twice as long after each error, up to 3 minutes. The desks do not depend on it to save.

## How long a save takes

On the real script, in the same day:

| Case | Time |
| --- | --- |
| One save alone, five in a row (run 52637062952) | 4.7, 5.8, 3.9, 3.3 and 3.3 s, and public less than 1 s later |
| Ten saves in the same instant | the first in 4 s, half in 14 s, the last in 21 s |
| A robot at 7 tables that types without rest | see the rehearsals in `progress.md` |

A real event needs about 2 saves a minute in the whole hall. The robot makes about 40, so a queue like that should not appear. The referee never waits: the desk goes on and sends by itself.
