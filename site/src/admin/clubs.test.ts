import { describe, expect, it } from 'vitest';
import { adminState } from '../../../tools/adminScene.ts';
import { makeScene } from '../../../tools/scene.ts';
import { REQUESTS } from '../../../shared/api.ts';
import { joinClubs, toCsv } from './clubs.ts';

describe('joining two clubs', () => {
  it('moves the people, adds the money and deletes the other club, in one save', () => {
    const state = adminState(makeScene('registration'));
    const [other, kept] = [state.clubs[1]!, state.clubs[2]!];
    const people = state.competitors.filter((person) => person.clubId === other.id);
    const changes = joinClubs(state, kept.id, other.id);
    expect(REQUESTS['admin.save'].parse({ changes, summary: 'x' }).changes).toHaveLength(people.length + 2);
    expect(changes.filter((change) => change.tab === 'competitors').every((change) => change.record && 'clubId' in change.record && change.record.clubId === kept.id && change.version === 'v1')).toBe(true);
    expect(changes).toContainEqual(expect.objectContaining({ tab: 'clubs', id: other.id, record: null }));
    expect(changes).toContainEqual(expect.objectContaining({ tab: 'clubs', id: kept.id, record: expect.objectContaining({ paid: kept.paid + other.paid }) }));
  });
});

describe('the export', () => {
  it('never lets a cell become a formula', () => {
    const csv = toCsv([['=1+1', '+34 600', '-2', '@x', 'Ana "la" Roca; B', 12]]);
    expect(csv).toBe(`\uFEFF"'=1+1";"'+34 600";"'-2";"'@x";"Ana ""la"" Roca; B";"12"`);
  });
});
