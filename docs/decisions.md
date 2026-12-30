# Decisions

**[S]** comes from Steve and is fixed. **[A]** was decided while building: it can change, and `docs/change-a-rule.md` says where.

## Competition

- **[S]** One league for each age, sex, weight and level. 3 league bouts of 2 rounds for everybody, and a draw is allowed. 1 league point for each round won. Order: rounds won, then point difference. Final between the first two, best of 3, apart from the table. The rival of an absent person wins. Bout numbers never move. Blue left, red right. The public never sees a time.
- **[A]** After the point difference: points scored, then the direct bout, then Steve. With 3 or more people level, the direct bouts decide only when all of them met.
- **[A]** In an odd league one person has a fourth bout, always the last one of that person. It counts only for the rival. For the direct bout of a tie it counts for both, because it did happen.
- **[A]** 3 people: 5 bouts, with repeated rivals. 2 people: only the final. 1 person: the draw cannot be published.
- **[A]** First of the league in blue. The third of the table gets the bronze. In a league of 2 there is no bronze.
- **[A]** A walkover is 2 rounds to 0, and 0-0 in points. A bout that already started but has no result is also a walkover when somebody is marked absent. With two absent rivals nobody wins and both count a loss, except when only one of them was there for that bout: they fought a later one, or everything in the league that could be fought. So a finalist who gets injured before the final keeps the place, and the other one wins the final.
- **[A]** The absence is never written inside the bouts: it is applied when they are read. So it can always be undone.
- **[A]** A bout that was fought counts, also when the organiser marked one of the two as absent while the referee was typing. The form stays open. The same for a final that arrives late, after one of the two was marked absent.
- **[A]** A desk never writes over a result that it did not show, and never saves a final for other people than the ones on its screen: it asks.
- **[A]** A final that already started keeps its two people, even if a correction changes the table. The panel shows it as a problem.
- **[A]** A tie is shown to Steve only when it decides a finalist or the bronze.
- **[A]** The draw avoids rivals of the same club when it can, never repeats a rival from 4 people up, and keeps each league connected.
- **[A]** The age comes from the year of birth and the year of the event date. While there is no date, from the cell "Año de la competición" (2027).

## Data and access

- **[A]** The desk reads the public Sheet, like everybody, and only writes through the script. It is faster, and it keeps working while the script is busy.
- **[A]** The version of a row is a hash of its content and not a counter. So a cell changed by hand also counts as a change.
- **[A]** Statistics of a Daedo file are public with the bout. The files are not.
- **[A]** Two Daedo files with the same original name are of one bout, whatever their clocks say. With a changed name, the clocks decide.
- **[A]** A round that Daedo calls a tie although the points differ has no winner until the referee says it.
- **[A]** The archive has the results and the names, and nothing private: no phone, email, note, birth date, licence or log of changes. The copies made before a risky change keep everything, and are deleted by hand.
- **[A]** Each save says which people and which result its page showed. The script refuses it when the bout has others now, and "save mine" is no exception.
- **[A]** From the day after the event the home page shows the champions, also when a bout has no result.
- **[A]** The price is public. The bank account is not: a club sees it when it finishes its registration.
- **[A]** Wrong passwords wait longer each time, up to 20 seconds, and the page tries again by itself. A longer block would let anybody keep the referees out.
- **[A]** The privacy text of the competitors is `privacidad.html`. `privacy.html` and `terms.html` belong to the deployment app, and Google needs them.

- **[A]** A save remembers the settings, the leagues and the competitors for 10 minutes at most, in the memory of the script. Every change from the panel or in a cell makes it read them again. Only a row deleted by hand can take those 10 minutes to be noticed by a save.
- **[A]** A repeated key is looked for in the newest 2000 lines of the log. A whole event has fewer.
- **[A]** Test and production share one web address, so everything that a browser keeps carries the name of its environment.
- **[A]** A cell that cannot be read keeps its text until somebody changes it. The panel says which cell it is.
- **[A]** Publishing closes the registration. A person added later appears in the summary as somebody without a league.
- **[A]** The real registration does not open while there are invented clubs in it.

## Work

- **[A]** The trial of each deployment only deletes the invented event that it made. If a person is rehearsing in the test environment, it leaves everything as it was.
- **[A]** Agents work in one checkout with separate files, not in worktrees: the sandbox of this computer does not allow the second.
- **[A]** The site of production is built again from its tag in each deployment, because GitHub Pages is one package for both environments. No built file is stored in Git.
