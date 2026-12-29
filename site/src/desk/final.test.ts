// The desk and the real script together. A result that a referee typed is saved, or the desk asks about it. It never
// disappears, never goes to other people, and never covers a result that the referee did not see.
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { completeBout } from '../../../shared/publicBout.ts';
import { PUBLIC_TABS, readRows, type PublicBout } from '../../../shared/tabs.ts';
import type { BoutStatus } from '../../../shared/model.ts';
import { rounds } from '../../../shared/testing.ts';
import { fightLeague, good, published, type Event } from '../../../script/testing/event.ts';
import { deskBouts } from './board.ts';
import { createOutbox } from './outbox.ts';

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
      outbox.add({
        kind: 'save', boutId: seen.id, leagueId: seen.leagueId, number: seen.number, tatami: seen.tatami, isFinal: seen.kind === 'final', blueId: seen.blueId, redId: seen.redId,
        version: seen.version, status, rounds: rounds(...result), origin: 'manual', stats: null, overwrite: false,
      });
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
