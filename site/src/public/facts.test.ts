import { describe, expect, it } from 'vitest';
import { resolveEvent } from '../../../shared/effective.ts';
import { bout, competitor, ids, league } from '../../../shared/testing.ts';
import { bySooner, statsOf } from './facts.ts';

const [a, b, c, d, e] = ids(5) as [string, string, string, string, string];
const resolve = (bouts: ReturnType<typeof bout>[]) =>
  resolveEvent({ leagues: [league()], competitors: ids(5).map((id) => competitor(id)), bouts }).bouts;

describe('who fights sooner', () => {
  it('puts the mat first, then the shortest wait on any tatami, then who has nothing left', () => {
    const bouts = resolve([
      bout(c, d, [], { number: 1 }), bout(a, d, [], { number: 2 }), bout(b, d, [], { number: 7, tatami: 2, status: 'ongoing' }),
      bout(c, d, [], { number: 8, tatami: 2 }),
    ]);
    expect(bySooner([e, a, b, c], bouts)).toEqual([b, c, a, e]);
  });
});

describe('statistics of a competitor', () => {
  const side = (head: number, penalties: number) => ({ head, body: 1, punch: 0, penalties });

  it('takes the own side whatever the colour, and counts only bouts with data', () => {
    const bouts = resolve([
      bout(a, b, ['1-0', '1-0'], { stats: { blue: side(3, 1), red: side(2, 0) } }),
      bout(c, a, ['1-0', '1-0'], { stats: { blue: side(5, 4), red: side(1, 2) } }),
      bout(a, d, ['1-0', '1-0']),
    ]);
    expect(statsOf(a, bouts)).toEqual({ bouts: 2, given: { ...side(4, 3), body: 2 }, received: { ...side(7, 4), body: 2 } });
    expect(statsOf(d, bouts)).toBeNull();
  });
});
