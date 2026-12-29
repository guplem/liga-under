import { expect, it } from 'vitest';
import { completeBout } from '../../../shared/publicBout.ts';
import type { PublicBout } from '../../../shared/tabs.ts';
import { bout, league, rounds } from '../../../shared/testing.ts';
import { deskBouts, stillNewer } from './board.ts';
import type { Item, SaveWork } from './outbox.ts';

const shown = (item: ReturnType<typeof bout>, version = 'v0'): PublicBout => completeBout({ ...item, walkover: false, blueWins: 0, redWins: 0, winner: null, version });
const at = (second: number) => new Date(Date.UTC(2027, 5, 26, 10, 0, second)).toISOString();

it('shows the answer of the script until the public Sheet has it, and then trusts the Sheet', () => {
  const old = shown(bout('C1', 'C2', [], { id: 'B1', updatedAt: at(0) }));
  const mine = shown(bout('C1', 'C2', ['5-1', '4-1'], { id: 'B1', updatedAt: at(9) }), 'v2');
  const answer = { bout: mine, older: ['v0'] };
  const see = (sheet: PublicBout) => deskBouts({ bouts: [sheet], leagues: [], competitors: [] }, [], { B1: answer })[0]!;
  expect(see(old).status).toBe('finished');
  // A step in between, such as the start of the bout.
  expect(see({ ...old, status: 'ongoing', version: 'v1', updatedAt: at(5) }).status).toBe('finished');
  // The organiser corrected it after us, in the panel or by hand in the Sheet.
  const corrected = { ...mine, rounds: rounds('1-5', '1-4'), version: 'v3' };
  expect(see({ ...corrected, updatedAt: at(20) }).rounds).toEqual(rounds('1-5', '1-4'));
  expect(see(corrected).rounds).toEqual(rounds('1-5', '1-4'));
  // The organiser took our result back: the row is the old one again, but the Sheet has much later saves.
  const later = shown(bout('C3', 'C4', ['1-0', '1-0'], { id: 'B2', updatedAt: at(9 + 600) }));
  expect(stillNewer(answer, old, [old, later])).toBe(false);
});

it('fills a final on the device when the last bout of its league is still not sent', () => {
  const people = ['C1', 'C2', 'C3'].map((id) => ({ id, name: id, surname: '', clubId: 'K', leagueId: 'CM-33-A' }));
  const bouts = [
    shown(bout('C1', 'C2', ['5-1', '4-1'], { id: 'B1' })), shown(bout('C1', 'C3', ['5-1', '4-1'], { id: 'B2' })), shown(bout('C2', 'C3', [], { id: 'B3' })),
    shown(bout('', '', [], { id: 'F1', kind: 'final' })),
  ];
  const work: SaveWork = {
    kind: 'save', boutId: 'B3', leagueId: 'CM-33-A', number: 3, tatami: 1, isFinal: false, blueId: 'C2', redId: 'C3', version: 'v0',
    status: 'finished', rounds: rounds('1-6', '1-6'), origin: 'manual', stats: null, overwrite: false, saw: { status: 'scheduled', rounds: [], walkover: false },
  };
  const item: Item = { seq: 1, key: 'k', at: 0, state: 'waiting', rebased: 0, work };
  const rivals = (items: Item[]) => {
    const final = deskBouts({ bouts, leagues: [league()], competitors: people }, items, {}).find((one) => one.id === 'F1')!;
    return [final.blueId, final.redId];
  };
  expect(rivals([])).toEqual(['', '']);
  expect(rivals([item])).toEqual(['C1', 'C3']);
});
