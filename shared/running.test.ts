import { describe, expect, it } from 'vitest';
import { resolveEvent } from './effective.ts';
import { defaultConfig } from './tabs.ts';
import { boutsBefore, eventMoment, nextBoutOf, tatamiBoard } from './running.ts';
import { bout, competitor, ids, league } from './testing.ts';

const [a, b, c, d, e, f] = ids(6) as [string, string, string, string, string, string];
const at = (number: number, tatami = 1) => ({ number, tatami });
const resolve = (bouts: ReturnType<typeof bout>[], absent: string[] = []) =>
  resolveEvent({ leagues: [league()], competitors: ids(6).map((id) => competitor(id, { absent: absent.includes(id) })), bouts }).bouts;

describe('the home page', () => {
  it('shows the champions from the day after, also when one bout never got its result', () => {
    const bouts = resolve([bout(a, b, ['1-0', '1-0']), bout(c, d)]);
    const config = { date: '2027-06-26', published: true, registrationOpen: false };
    expect(eventMoment(config, bouts, '2027-06-26')).toBe('live');
    expect(eventMoment(config, bouts, '2027-06-27')).toBe('finished');
  });
});

describe('bouts before yours', () => {
  const day = () => [bout(a, b, ['1-0', '1-0'], at(1)), bout(c, d, [], { ...at(2), status: 'ongoing' }), bout(a, e, [], at(3)), bout(d, f, [], at(4)), bout(b, c, [], at(5)), bout(a, f, [], at(1, 2))];

  it('counts only the bouts of that tatami that will be fought first', () => {
    const bouts = resolve(day());
    const next = nextBoutOf(b, bouts)!;
    expect(next.number).toBe(5);
    expect(boutsBefore(next, bouts)).toBe(2);
    expect(boutsBefore(nextBoutOf(e, bouts)!, bouts)).toBe(0);
  });

  it('does not count a bout that an absence already decided, and the numbers stay', () => {
    const bouts = resolve(day(), [f]);
    expect(nextBoutOf(b, bouts)).toMatchObject({ number: 5 });
    expect(boutsBefore(nextBoutOf(b, bouts)!, bouts)).toBe(1);
  });

  it('puts the bout on the mat first, whatever its number', () => {
    expect(nextBoutOf(d, resolve(day()))).toMatchObject({ number: 2, status: 'ongoing' });
  });
});

it('shows on each tatami what is on now, and then what comes next', () => {
  const bouts = resolve([bout(a, b, ['1-0', '1-0'], at(1)), bout(c, d, [], { ...at(2), status: 'ongoing' }), bout(a, e, [], at(3)), bout(b, f, [], at(1, 2))]);
  const board = tatamiBoard(bouts);
  expect(board.map((tatami) => [tatami.tatami, tatami.now?.number, tatami.next?.number, tatami.left])).toEqual([[1, 2, 3, 2], [2, undefined, 1, 1]]);
});

it('knows the moment of the event from the data alone', () => {
  const config = { ...defaultConfig(), date: '2027-06-26' };
  const live = resolve([bout(a, b, ['1-0', '1-0'], at(1)), bout(c, d, [], at(2))]);
  const still = resolve([bout(a, b, [], at(1))]);
  const done = resolve([bout(a, b, ['1-0', '1-0'], at(1))]);
  expect(eventMoment(config, [], '2027-05-01')).toBe('waiting');
  expect(eventMoment({ ...config, registrationOpen: true }, [], '2027-05-01')).toBe('registration');
  expect(eventMoment({ ...config, published: true }, still, '2027-06-24')).toBe('draw');
  expect(eventMoment({ ...config, published: true }, still, '2027-06-26')).toBe('live');
  expect(eventMoment({ ...config, published: true }, live, '2027-06-26')).toBe('live');
  expect(eventMoment({ ...config, published: true }, done, '2027-06-26')).toBe('finished');
});
