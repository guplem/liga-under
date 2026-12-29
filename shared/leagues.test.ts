import { describe, expect, it } from 'vitest';
import { buildLeagues, duplicates, joinLeagues, smallLeagues } from './leagues.ts';
import type { Competitor, League } from './model.ts';
import { defaultWeights } from './weights.ts';

const weights = defaultWeights();
let next = 0;
const person = (weightId: string, extra: Partial<Competitor> = {}): Competitor => {
  const id = `X${++next}`;
  return { id, name: `Nom${next}`, surname: 'Prova', sex: 'M', birthDate: '2013-01-01', clubId: 'K901', weightId, level: 'A', belt: '', licence: '', noMedals: false, levelChecked: false, leagueId: '', absent: false, createdAt: '', ...extra };
};
/** Builds and writes the leagues back into the people, as the app does. */
const build = (competitors: Competitor[], leagues: League[] = []) => {
  const result = buildLeagues({ competitors, weights, leagues });
  for (const c of competitors) c.leagueId = result.members[c.id] ?? '';
  return result;
};

describe('leagues', () => {
  it('keeps a hand-moved competitor when built again with new registrations', () => {
    const people = [person('CM-33'), person('CM-37')];
    const first = build(people);
    expect(first.leagues.map((l) => l.name)).toEqual(['Cadete masculino -33 kg A', 'Cadete masculino -37 kg A']);
    people[0]!.leagueId = 'CM-37-A';
    people.push(person('CM-41'), person('CM-99'));
    const again = build(people, first.leagues);
    expect(again.members[people[0]!.id]).toBe('CM-37-A');
    expect(again.leagues.map((l) => l.id)).toEqual(['CM-37-A', 'CM-41-A']);
    expect(again.unplaced).toEqual([people[3]!.id]);
  });

  it('a joined league has both sizes and keeps receiving late people of both divisions', () => {
    const people = [person('CM-33'), person('CM-37')];
    const { leagues, members } = build(people);
    const joined = joinLeagues({ leagues, members, weights }, 'CM-37-A', 'CM-33-A');
    expect(joined.leagues).toMatchObject([{ id: 'CM-37-A', name: 'Cadete masculino -33 / -37 kg A', weightLabel: '-33 / -37', divisions: ['CM-33-A', 'CM-37-A'], sizes: [0, 1] }]);
    for (const c of people) c.leagueId = joined.members[c.id]!;
    people.push(person('CM-33'), person('CM-37'));
    const again = build(people, joined.leagues);
    expect(Object.values(again.members)).toEqual(['CM-37-A', 'CM-37-A', 'CM-37-A', 'CM-37-A']);
  });

  it('proposes only neighbours, the smallest first, and only one below the heaviest', () => {
    const people = [person('CM-61'), person('CM-61'), person('CM-65'), person('CM+65'), person('CM-57'), person('CM-57')];
    const { leagues, members } = build(people);
    const small = smallLeagues({ leagues, members, weights });
    expect(small.find((s) => s.leagueId === 'CM+65-A')!.joinWith).toEqual([{ leagueId: 'CM-65-A', people: 1 }]);
    expect(small.find((s) => s.leagueId === 'CM-61-A')!.joinWith.map((j) => j.leagueId)).toEqual(['CM-65-A', 'CM-57-A']);
  });

  it('finds the same person registered twice', () => {
    const a = person('CM-33', { name: 'Damián', surname: 'Roca' });
    const b = person('CM-33', { name: 'damian', surname: 'roca', clubId: 'K902' });
    const c = person('CM-33', { name: 'Damian', surname: 'Roca', birthDate: '2012-05-05' });
    const d = person('CM-33', { name: 'Damian', surname: 'Roca', birthDate: '2011-05-05', clubId: 'K903' });
    expect(duplicates([a, b, c, d])).toEqual([[a.id, b.id, c.id]]);
  });
});
