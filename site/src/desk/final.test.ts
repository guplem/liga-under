// The desk and the real script together. A result that a referee typed is saved, or the desk asks about it. It never
// disappears, never goes to other people, and never covers a result that the referee did not see.
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { completeBout } from '../../../shared/publicBout.ts';
import { PUBLIC_TABS, readRows, type PublicBout } from '../../../shared/tabs.ts';
import type { BoutStatus } from '../../../shared/model.ts';
import { randomFrom } from '../../../shared/random.ts';
import { rounds } from '../../../shared/testing.ts';
import { fightLeague, good, published, type Event } from '../../../script/testing/event.ts';
import { deskBouts } from './board.ts';
import { createOutbox, saveWork } from './outbox.ts';

const LEAGUE = 'CF-29-A';
const FINAL = `${LEAGUE}.F`;
let event: Event;
beforeEach(() => { vi.useFakeTimers(); event = published(); });
afterEach(() => void vi.useRealTimers());

/** A table. Its public Sheet stays as it was when it opened, until `read`. */
function table() {
  let online = true;
  let sheet = event.bouts().map(completeBout);
  const { leagues, competitors } = PUBLIC_TABS;
  const others = () => ({ leagues: readRows(leagues, event.google.publicTabs().Ligas!).items, competitors: readRows(competitors, event.google.publicTabs().Competidores!).items });
  const outbox = createOutbox({
    random: () => 0.5, sheetVersion: (id) => sheet.find((bout) => bout.id === id)?.version,
    async send(action, data, key) {
      if (!online) throw new Error('offline');
      const answer = event.google.request(action, data, { token: event.referee, key });
      if (!answer.ok) throw Object.assign(new Error(answer.error.code), { error: answer.error });
      return structuredClone(answer.data) as never;
    },
  });
  outbox.start();
  return {
    outbox,
    offline() { online = false; },
    online() { online = true; outbox.now(); },
    read() { sheet = event.bouts().map(completeBout); },
    bout: (id: string): PublicBout => deskBouts({ bouts: sheet, ...others() }, outbox.items.value, outbox.answers.value).find((bout) => bout.id === id)!,
    add(seen: PublicBout, status: BoutStatus, ...result: string[]) {
      outbox.add(saveWork(seen, status, rounds(...result)));
    },
  };
}
const settle = () => vi.advanceTimersByTimeAsync(600_000);
const rivals = (bout: PublicBout) => [bout.blueId, bout.redId];

/** Without internet, the table fights the league and the final. The first of the list wins every bout. */
function fightAlone(desk: ReturnType<typeof table>, people: string[]): void {
  desk.offline();
  for (const { id } of event.bouts().filter((bout) => bout.leagueId === LEAGUE && bout.kind === 'league')) {
    const bout = desk.bout(id);
    desk.add(bout, 'finished', ...(people.indexOf(bout.blueId) < people.indexOf(bout.redId) ? ['5-0', '5-0'] : ['0-5', '0-5']));
  }
  const final = desk.bout(FINAL);
  expect(rivals(final)).toEqual(people.slice(0, 2));
  desk.add(final, 'ongoing');
  desk.add(final, 'finished', '9-1', '9-1');
}

// The rehearsal 52600346870 on the real Google.
it('a final that was fought counts, also when one of the two was marked absent before it reached the script', async () => {
  const desk = table();
  fightAlone(desk, ['X001', 'X002', 'X003', 'X004']);
  const { version, ...person } = event.as('admin.load', {}).competitors.find((one) => one.id === 'X002')!;
  good(event.google.request('admin.save', { changes: [{ tab: 'competitors', id: person.id, version, record: { ...person, absent: true } }], summary: 'Ausente' }, { token: event.admin, key: 'absence-0001' }));
  desk.online();
  await settle();
  expect(desk.outbox.problems.value).toEqual([]);
  expect(event.bout(FINAL)).toMatchObject({ status: 'finished', blueId: 'X001', redId: 'X002', rounds: rounds('9-1', '9-1') });
});

it('a result typed after somebody else finished the bout does not cover the other one in silence', async () => {
  const desk = table();
  const seen = desk.bout(`${LEAGUE}.1`);
  good(event.save(seen.id, ['1-9', '1-9']));
  desk.add(seen, 'ongoing'); // The table has not read it yet, and starts the bout.
  await settle();
  desk.add(seen, 'finished', '5-1', '4-2'); // The form was open all the time.
  await settle();
  expect(event.bout(seen.id).rounds).toEqual(rounds('1-9', '1-9'));
  expect(desk.outbox.problems.value).toMatchObject([{ kind: 'conflict', mine: { rounds: rounds('5-1', '4-2') }, current: { rounds: rounds('1-9', '1-9') } }]);
});

it('a final typed for two people is never saved for other two, when a correction of the same table changes them', async () => {
  const desk = table();
  fightLeague(event, LEAGUE, ['X001', 'X002', 'X003', 'X004']);
  desk.read();
  const final = desk.bout(FINAL);
  expect(rivals(final)).toEqual(['X001', 'X002']);
  for (const id of event.bouts().filter((one) => one.leagueId === LEAGUE && one.kind === 'league' && rivals(one).includes('X002')).map((one) => one.id)) {
    const bout = desk.bout(id);
    desk.add(bout, 'finished', ...(bout.blueId === 'X002' ? ['0-9', '0-9'] : ['9-0', '9-0']));
  }
  await settle();
  expect(rivals(event.bout(FINAL))).not.toContain('X002');
  desk.add(final, 'finished', '9-1', '9-1');
  await settle();
  expect(event.bout(FINAL)).toMatchObject({ status: 'scheduled', rounds: [] });
  expect(desk.outbox.problems.value).toMatchObject([{ kind: 'conflict', otherRivals: true, mine: { boutId: FINAL } }]);
});

const other = (id: string, ...result: string[]) => good(event.save(id, result));
const question = (desk: ReturnType<typeof table>) => desk.outbox.problems.value.map((problem) => problem.kind === 'conflict' && { mine: problem.mine.rounds, current: problem.current.rounds, otherRivals: problem.otherRivals });
/** Every bout of X002 is now lost: it leaves the final. */
const loseX002 = (save: (bout: PublicBout, ...result: string[]) => void) => {
  for (const bout of event.bouts().filter((one) => one.leagueId === LEAGUE && one.kind === 'league' && rivals(one).includes('X002'))) save(bout, ...(bout.blueId === 'X002' ? ['0-9', '0-9'] : ['9-0', '9-0']));
};

it('"save mine" covers only the result that was on the screen', async () => {
  const desk = table();
  const seen = desk.bout(`${LEAGUE}.1`);
  other(seen.id, '1-9', '1-9');
  desk.add(seen, 'finished', '5-1', '4-2');
  await settle();
  other(seen.id, '2-8', '2-8'); // Steve corrects it while the referee compares.
  desk.outbox.resolve(seen.id, 'mine');
  await settle();
  expect(event.bout(seen.id).rounds).toEqual(rounds('2-8', '2-8'));
  expect(question(desk)).toEqual([{ mine: rounds('5-1', '4-2'), current: rounds('2-8', '2-8'), otherRivals: false }]);
  desk.outbox.resolve(seen.id, 'mine');
  await settle();
  expect(event.bout(seen.id).rounds).toEqual(rounds('5-1', '4-2'));
});

it('a start that was not sent does not hide the result of somebody else', async () => {
  const desk = table();
  const { id } = desk.bout(`${LEAGUE}.1`);
  desk.offline();
  desk.add(desk.bout(id), 'ongoing');
  other(id, '1-9', '1-9');
  desk.read();
  const seen = desk.bout(id); // The form opens empty.
  desk.online();
  await settle();
  desk.add(seen, 'finished', '5-1', '4-2');
  await settle();
  expect(event.bout(id).rounds).toEqual(rounds('1-9', '1-9'));
  expect(question(desk)).toMatchObject([{ current: rounds('1-9', '1-9') }]);
});

it('correcting a refused result does not cover the one that somebody saved after it', async () => {
  const desk = table();
  const { id } = desk.bout(`${LEAGUE}.1`);
  event.as('admin.publish', { published: false });
  desk.add(desk.bout(id), 'finished', '5-1', '4-2');
  await settle();
  expect(desk.outbox.problems.value).toMatchObject([{ kind: 'refused' }]);
  event.as('admin.publish', { published: true });
  other(id, '1-9', '1-9');
  desk.read();
  desk.add(desk.bout(id), 'finished', '6-1', '4-2');
  await settle();
  expect(event.bout(id).rounds).toEqual(rounds('1-9', '1-9'));
  expect(question(desk)).toMatchObject([{ mine: rounds('6-1', '4-2'), current: rounds('1-9', '1-9') }]);
});

it('a final fought without internet for the wrong people is not saved for the right ones', async () => {
  const desk = table();
  fightLeague(event, LEAGUE, ['X001', 'X002', 'X003', 'X004']);
  desk.read();
  desk.offline();
  loseX002((bout, ...result) => desk.add(desk.bout(bout.id), 'finished', ...result));
  const final = desk.bout(FINAL);
  expect(rivals(final)).not.toContain('X002');
  desk.add(final, 'finished', '9-1', '9-1');
  // The same bouts are corrected in another place, and the finalists stay.
  for (const bout of event.bouts().filter((one) => one.leagueId === LEAGUE && one.kind === 'league' && rivals(one).includes('X002'))) other(bout.id, ...bout.rounds.map((round) => `${round.blue * 2}-${round.red * 2}`));
  desk.online();
  await settle();
  for (const problem of desk.outbox.problems.value) if (problem.item.work.boutId !== FINAL) desk.outbox.resolve(problem.item.work.boutId, 'other');
  await settle();
  expect(event.bout(FINAL)).toMatchObject({ status: 'scheduled', blueId: 'X001', redId: 'X002' });
  expect(question(desk)).toMatchObject([{ mine: rounds('9-1', '9-1'), otherRivals: true }]);
});

it('a final that is taken back and typed again is not saved for other people', async () => {
  const desk = table();
  fightLeague(event, LEAGUE, ['X001', 'X002', 'X003', 'X004']);
  desk.read();
  desk.add(desk.bout(FINAL), 'ongoing');
  await settle();
  desk.offline();
  loseX002((bout, ...result) => other(bout.id, ...result));
  const started = desk.bout(FINAL);
  desk.add(started, 'scheduled');
  desk.add({ ...started, status: 'scheduled' }, 'finished', '9-1', '9-1');
  desk.online();
  await settle();
  expect(event.bout(FINAL).status).toBe('scheduled');
  expect(question(desk)).toMatchObject([{ mine: rounds('9-1', '9-1'), otherRivals: true }]);
});

it('whatever a table fights without internet is saved, with any results and absences that it did not know', async () => {
  for (let seed = 1; seed <= 12; seed++) {
    event = published();
    const random = randomFrom(seed);
    const people = ['X001', 'X002', 'X003', 'X004'];
    const one = (list: string[]) => list[Math.floor(random() * list.length)]!;
    const mark = (id: string) => {
      const { version, ...person } = event.as('admin.load', {}).competitors.find((other) => other.id === id)!;
      good(event.google.request('admin.save', { changes: [{ tab: 'competitors', id, version, record: { ...person, absent: true } }], summary: 'Ausente' }, { token: event.admin, key: `absence-${id}` }));
    };
    const gone = one(people);
    mark(gone);
    const desk = table();
    desk.offline();
    const fought: [string, ReturnType<typeof rounds>][] = [];
    const points = () => { const [blue, red] = [Math.floor(random() * 5), Math.floor(random() * 5)]; return `${blue}-${red}${blue === red ? 'b' : ''}`; };
    for (const { id, kind } of event.bouts().filter((bout) => bout.leagueId === LEAGUE).sort((a, b) => a.number - b.number)) {
      const bout = desk.bout(id);
      if (bout.status === 'finished' || !bout.blueId) continue; // An absence, or a tie that waits for Steve.
      const result = kind === 'final' ? ['5-1', '5-1'] : [points(), points()];
      desk.add(bout, 'ongoing');
      desk.add(desk.bout(id), 'finished', ...result);
      fought.push([id, rounds(...result)]);
    }
    const final = desk.bout(FINAL);
    if (final.blueId) mark(one(rivals(final)));
    desk.online();
    await settle();
    expect(desk.outbox.problems.value, `seed ${seed}`).toEqual([]);
    for (const [id, result] of fought) expect(event.bout(id), `seed ${seed}, ${id}`).toMatchObject({ status: 'finished', rounds: result });
  }
}, 60_000);
