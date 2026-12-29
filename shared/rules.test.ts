import { describe, expect, it } from 'vitest';
import { resolveEvent } from './effective.ts';
import type { Bout } from './model.ts';
import { drawLeague } from './pairing.ts';
import { checkResult, outcome } from './results.ts';
import { bout, competitor, ids, league, rounds } from './testing.ts';

const order = (table: { competitorId: string }[]) => table.map((row) => row.competitorId);
const event = (bouts: Bout[], people: string[], absent: string[] = [], manualOrder: string[] = []) => {
  const resolved = resolveEvent({ leagues: [league({ manualOrder })], competitors: people.map((id) => competitor(id, { absent: absent.includes(id) })), bouts });
  return { ...resolved, league: resolved.leagues.get('CM-33-A')! };
};

describe('the result of a bout', () => {
  it('gives each round to the side with more points, and 1-1 is a draw', () => {
    expect(outcome(rounds('7-3', '2-9'))).toMatchObject({ blueWins: 1, redWins: 1, bluePoints: 9, redPoints: 12, winner: null });
  });

  it('lets the referee choose a winner against the points, and keeps the real points', () => {
    expect(outcome(rounds('12-0r', '5-1'))).toMatchObject({ blueWins: 1, redWins: 1, bluePoints: 17, redPoints: 1 });
  });

  it('refuses a level round without a chosen winner', () => {
    expect(checkResult('league', rounds('7-3', '4-4'))).toEqual({ ok: false, problem: 'choose-winner', round: 2 });
    expect(checkResult('league', rounds('7-3', '4-4r'))).toEqual({ ok: true });
  });

  it('asks for exactly two rounds in a league bout', () => {
    expect(checkResult('league', rounds('7-3'))).toMatchObject({ ok: false, problem: 'missing-round' });
    expect(checkResult('league', rounds('7-3', '3-7', '1-0'))).toMatchObject({ ok: false, problem: 'round-not-fought' });
  });

  it('has a third round in a final only at 1-1', () => {
    expect(checkResult('final', rounds('7-3', '3-7'))).toEqual({ ok: false, problem: 'missing-round', round: 3 });
    expect(checkResult('final', rounds('7-3', '3-7', '1-0'))).toEqual({ ok: true });
    expect(checkResult('final', rounds('7-3', '7-3', '1-0'))).toEqual({ ok: false, problem: 'round-not-fought', round: 3 });
  });

  it('refuses points that are not whole numbers from 0 up', () => {
    expect(checkResult('league', [{ blue: -1, red: 2, winner: null }, { blue: 1, red: 0, winner: null }])).toMatchObject({ ok: false, problem: 'bad-points' });
  });
});

describe('the draw of a league', () => {
  it.each(Array.from({ length: 18 }, (_, i) => i + 3))('gives 3 counted bouts to each of %i people', (n) => {
    const people = ids(n).map((id, i) => ({ id, clubId: `K${i % 4}` }));
    for (let seed = 1; seed <= 20; seed++) {
      const draw = drawLeague(people, seed);
      expect(draw.pairs).toHaveLength(Math.ceil((3 * n) / 2));
      const fought = new Map(people.map((person) => [person.id, 0]));
      const seen = new Set<string>();
      for (const [a, b] of draw.pairs) {
        expect(a).not.toBe(b);
        fought.set(a, fought.get(a)! + 1);
        fought.set(b, fought.get(b)! + 1);
        seen.add([a, b].sort().join());
      }
      if (n >= 4) expect(seen.size).toBe(draw.pairs.length);
      for (const [id, count] of fought) expect(count).toBe(id === draw.extraId ? 4 : 3);
      expect(draw.extraId === null).toBe(n % 2 === 0);
    }
  });

  it('has only the final for 2 people, and nothing for 1', () => {
    expect(drawLeague([{ id: 'a', clubId: '1' }, { id: 'b', clubId: '2' }], 1).pairs).toEqual([]);
    expect(drawLeague([{ id: 'a', clubId: '1' }], 1).pairs).toEqual([]);
  });

  it('is always the same for the same seed, whatever the order of the Sheet', () => {
    const people = ids(9).map((id, i) => ({ id, clubId: `K${i % 3}` }));
    expect(drawLeague([...people].reverse(), 7)).toEqual(drawLeague(people, 7));
    expect(drawLeague(people, 8)).not.toEqual(drawLeague(people, 7));
  });

  it('avoids rivals of the same club when there is another choice', () => {
    const people = ids(12).map((id, i) => ({ id, clubId: i < 4 ? 'same' : `K${i}` }));
    for (let seed = 1; seed <= 20; seed++) {
      const club = new Map(people.map((person) => [person.id, person.clubId]));
      expect(drawLeague(people, seed).pairs.filter(([a, b]) => club.get(a) === club.get(b))).toEqual([]);
    }
  });
});

describe('the table of a league', () => {
  const [a, b, c, d] = ids(4) as [string, string, string, string];

  it('counts one point for each round won, then the difference, then the points scored', () => {
    const { league: result } = event([
      bout(a, b, ['5-0', '0-1']), bout(c, d, ['9-0', '0-1']), bout(a, c, ['1-0', '0-1']), bout(b, d, ['1-0', '0-1']),
    ], [a, b, c, d]);
    // Everybody won 2 rounds. Differences: c +8, a +4, b -4, d -8.
    expect(order(result.table)).toEqual([c, a, b, d]);
    expect(result.table[0]).toMatchObject({ roundsWon: 2, diff: 8, pointsFor: 10 });
  });

  it('breaks a full tie with the direct bout', () => {
    const { league: result } = event([
      bout(b, a, ['2-1', '2-1']), bout(a, c, ['3-1', '3-1']), bout(b, c, ['0-1', '1-1r']), bout(a, d, ['1-0', '0-0r']), bout(b, d, ['2-1', '2-1r']),
    ], [a, b, c, d]);
    const [rowA, rowB] = [a, b].map((id) => result.table.find((row) => row.competitorId === id)!) as [any, any];
    expect([rowA.roundsWon, rowA.diff, rowA.pointsFor]).toEqual([3, 3, 9]);
    expect([rowB.roundsWon, rowB.diff, rowB.pointsFor]).toEqual([3, 3, 9]);
    expect(rowB.rank).toBeLessThan(rowA.rank);
  });

  it('does not count the extra bout for its competitor, only for the rival', () => {
    const { league: result } = event([bout(a, b, ['9-0', '9-0'], { extraFor: a }), bout(a, c, ['1-0', '0-2'])], [a, b, c]);
    expect(result.table.find((row) => row.competitorId === a)).toMatchObject({ played: 1, roundsWon: 1, diff: -1 });
    expect(result.table.find((row) => row.competitorId === b)).toMatchObject({ played: 1, roundsWon: 0, diff: -18 });
  });
});

describe('the final', () => {
  const [a, b, c, d] = ids(4) as [string, string, string, string];
  const played = () => [
    bout(a, b, ['5-0', '5-0']), bout(c, d, ['5-0', '5-0']), bout(a, c, ['3-0', '3-0']), bout(b, d, ['3-0', '3-0']), bout(a, d, ['1-0', '1-0']), bout(b, c, ['0-1', '0-1']),
  ];
  const final = (result: string[] = [], more: Partial<Bout> = {}) => bout('', '', result, { kind: 'final', ...more });

  it('waits for the last league bout, then puts the first in blue against the second', () => {
    const open = played();
    open[5] = bout(b, c);
    expect(event([...open, final()], [a, b, c, d]).league).toMatchObject({ complete: false, champion: null });
    const done = event([...played(), final()], [a, b, c, d]);
    expect(done.bouts.at(-1)).toMatchObject({ blueId: a, redId: c, status: 'scheduled' });
    expect(done.league).toMatchObject({ complete: true, champion: null, bronze: b });
  });

  it('decides the champion and never changes the table', () => {
    const before = event([...played(), final()], [a, b, c, d]).league.table;
    const after = event([...played(), final(['0-9', '0-9'], { blueId: a, redId: c })], [a, b, c, d]).league;
    expect(after.table).toEqual(before);
    expect(after).toMatchObject({ champion: c, silver: a, bronze: b });
  });

  it('keeps the finalists of a final already fought, and reports that a correction changed them', () => {
    const corrected = played();
    corrected[2] = bout(a, c, ['3-0', '3-0']);
    corrected[5] = bout(b, c, ['9-0', '9-0']);
    const result = event([...corrected, final(['1-0', '1-0'], { blueId: a, redId: c })], [a, b, c, d]);
    expect(result.bouts.at(-1)).toMatchObject({ blueId: a, redId: c });
    expect(result.league).toMatchObject({ finalistsChanged: true, champion: a });
  });

  it('asks Steve when only he can say who reaches it, and obeys him', () => {
    const cycle = () => [
      bout(a, b, ['1-0', '0-1']), bout(c, d, ['1-0', '0-1']), bout(a, c, ['1-0', '0-1']), bout(b, d, ['1-0', '0-1']), bout(a, d, ['1-0', '0-1']), bout(b, c, ['1-0', '0-1']),
    ];
    const tied = event([...cycle(), final()], [a, b, c, d]);
    expect(tied.league.tie).toEqual({ decides: 'final', competitorIds: [a, b, c, d] });
    expect(tied.bouts.at(-1)).toMatchObject({ blueId: '', redId: '' });
    const decided = event([...cycle(), final()], [a, b, c, d], [], [d, b, a, c]);
    expect(decided.league.tie).toBeNull();
    expect(decided.bouts.at(-1)).toMatchObject({ blueId: d, redId: b });
  });

  it('asks Steve about a tie between second and third, but not about one between the two finalists', () => {
    const wins = (x: string, y: string) => bout(x, y, ['1-0', '1-0']);
    const level = (x: string, y: string) => bout(x, y, ['1-0', '0-1']);
    const atTheBorder = event([wins(a, b), wins(a, c), wins(a, d), level(b, c), wins(b, d), wins(c, d), final()], [a, b, c, d]);
    expect(atTheBorder.league.tie).toEqual({ decides: 'final', competitorIds: [b, c] });
    const atTheTop = event([level(a, b), wins(a, c), wins(a, d), wins(b, c), wins(b, d), wins(c, d), final()], [a, b, c, d]);
    expect(atTheTop.league.tie).toBeNull();
    expect(atTheTop.bouts.at(-1)).toMatchObject({ blueId: a, redId: b });
  });

  it('is the only bout of a league of 2', () => {
    const result = event([final(['0-3', '0-3'], { blueId: a, redId: b })], [a, b]).league;
    expect(result).toMatchObject({ champion: b, silver: a, bronze: null, tie: null });
  });
});

describe('an absence', () => {
  const [a, b, c, d] = ids(4) as [string, string, string, string];

  it('gives each bout not yet fought to the rival, 2 rounds and 0-0, and keeps the ones already fought', () => {
    const { league: result, bouts } = event([bout(a, b, ['5-0', '5-0']), bout(a, c), bout(d, a)], [a, b, c, d], [a]);
    expect(bouts.map((x) => [x.walkover, x.winner])).toEqual([[false, 'blue'], [true, 'red'], [true, 'blue']]);
    expect(result.table.find((row) => row.competitorId === c)).toMatchObject({ played: 1, roundsWon: 2, diff: 0 });
    expect(result.table.find((row) => row.competitorId === a)).toMatchObject({ roundsWon: 2, diff: 10 });
  });

  it('can be undone, because the stored bout never changed', () => {
    const stored = [bout(a, b)];
    event(stored, [a, b], [a]);
    expect(event(stored, [a, b]).bouts[0]).toMatchObject({ status: 'scheduled', walkover: false });
  });

  it('gives nobody the bout when both are absent', () => {
    expect(event([bout(a, b)], [a, b, c, d], [a, b]).bouts[0]).toMatchObject({ status: 'finished', walkover: true, winner: null, blueWins: 0, redWins: 0 });
  });

  it('of a finalist gives the final to the other', () => {
    const bouts = [
      bout(a, b, ['5-0', '5-0']), bout(c, d, ['5-0', '5-0']), bout(a, c, ['3-0', '3-0']), bout(b, d, ['3-0', '3-0']), bout(a, d, ['1-0', '1-0']), bout(b, c, ['0-1', '0-1']),
      bout('', '', [], { kind: 'final' }),
    ];
    expect(event(bouts, [a, b, c, d], [a]).league).toMatchObject({ champion: c, silver: a });
  });
});

describe('two absent rivals', () => {
  const [a, b, c, d] = ids(4) as [string, string, string, string];
  const bouts = () => [
    bout(a, b, ['5-0', '5-0'], { number: 1 }), bout(c, d, ['5-0', '5-0'], { number: 2 }), bout(a, d, [], { number: 3 }),
    bout(b, c, ['0-5', '3-0'], { number: 4 }), bout(a, c, ['2-1', '1-2'], { number: 5 }), bout(b, d, [], { number: 6 }), bout('', '', [], { id: 'F', kind: 'final', number: 9 }),
  ];
  const resolve = (absent: string[], list = bouts()) => {
    const event = resolveEvent({ leagues: [league()], competitors: ids(4).map((id) => competitor(id, { absent: absent.includes(id) })), bouts: list });
    return { final: event.bouts.find((one) => one.id === 'F')!, of: (number: number) => event.bouts.find((one) => one.number === number)!, result: event.leagues.get(league().id)! };
  };

  it('a finalist who leaves before the final keeps the place, and the other one wins it', () => {
    expect(resolve([d]).final).toMatchObject({ blueId: a, redId: c, status: 'scheduled' });
    expect(resolve([d, a])).toMatchObject({ final: { blueId: a, redId: c, walkover: true, winner: 'red' }, result: { champion: c, silver: a } });
  });

  it('nobody wins their bout when both were missing', () => {
    const none = bouts().map((one) => (one.blueId === d || one.redId === d || one.blueId === a || one.redId === a ? { ...one, status: 'scheduled' as const, rounds: [] } : one));
    expect(resolve([a, d], none).of(3)).toMatchObject({ walkover: true, winner: null, blueWins: 0, redWins: 0 });
  });

  it('who fought later on that tatami was there, and wins it', () => {
    const later = bouts().map((one) => (one.number === 5 ? { ...one, status: 'scheduled' as const, rounds: [] } : one));
    expect(resolve([d, b], later).of(6)).toMatchObject({ winner: 'blue' }); // B fought everything that could be fought.
    const early = bouts().map((one) => (one.number === 4 ? { ...one, number: 7 } : one.number === 5 ? { ...one, status: 'scheduled' as const, rounds: [] } : one));
    expect(resolve([d, c], early.map((one) => (one.number === 2 ? { ...one, status: 'scheduled' as const, rounds: [] } : one))).of(2)).toMatchObject({ winner: 'blue' });
  });
});
