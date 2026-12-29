import { describe, expect, it } from 'vitest';
import type { AdminState, Versioned } from '../../../shared/api.ts';
import type { Competitor } from '../../../shared/model.ts';
import { defaultConfig } from '../../../shared/tabs.ts';
import { defaultWeights } from '../../../shared/weights.ts';
import { absenceEffect, affected, blockers, calculate, changedElsewhere, isDirty, join, move, notices, savedDraw, settle, split, toSave, type Draft } from './draft.ts';

const person = (id: string, weightId: string, clubId = 'K1', leagueId = ''): Versioned<Competitor> => ({
  version: 'v1',
  id, name: id, surname: 'Inventada', sex: 'F', birthDate: '2014-01-01', clubId, weightId, level: 'A', belt: '', licence: '', noMedals: false, levelChecked: false, leagueId, absent: false, createdAt: '',
});
const group = (weightId: string, count: number, from = 1) => Array.from({ length: count }, (_, i) => person(`${weightId.slice(3)}n${i + from}`, weightId, `K${1 + (i % 2)}`));
/** A tatami needs three leagues to give everybody a rest. */
const COMPANY = [...group('CF-47', 6), ...group('CF-51', 6)];
const start = (competitors: Versioned<Competitor>[], published = false): AdminState => ({
  config: { ...defaultConfig(), published }, weights: defaultWeights(), competitors, leagues: [], bouts: [], tatamis: [{ id: 1, sizes: [0, 1, 2] }, { id: 2, sizes: [3] }],
  clubs: ['K1', 'K2'].map((id) => ({ id, name: `Club ${id}`, contact: 'Ana', phone: '600000001', email: '', paid: 0, notes: '', test: true, createdAt: '' })),
} as unknown as AdminState);
const planned = (draft: Draft, state: AdminState): Draft => {
  const result = calculate(draft, state);
  expect(result.problems).toEqual([]);
  return result.draft;
};
/** What the script does with a saved draw. */
const saved = (draft: Draft, state: AdminState, more: Versioned<Competitor>[] = []): AdminState => {
  const data = toSave(draft, state, 'x', false);
  return { ...state, leagues: data.leagues, bouts: data.bouts, tatamis: data.tatamis, competitors: [...state.competitors.map((one) => ({ ...one, leagueId: data.members[one.id] ?? '' })), ...more] } as unknown as AdminState;
};

describe('the draft of the draw', () => {
  it('lets a late registration in without undoing a move, and asks for a new plan', () => {
    let state = start([...group('CF-37', 5), ...group('CF-41', 5), ...COMPANY]);
    let draft = planned(move(settle(null, state), '37n1', 'CF-41-A', state), state);
    state = saved(draft, state, [person('late', 'CF-37')]);
    draft = settle(null, state);
    expect(draft.members).toMatchObject({ '37n1': 'CF-41-A', late: 'CF-37-A' });
    expect(isDirty(draft, state)).toBe(true);
    expect(blockers(draft, state)).toEqual([{ kind: 'no-plan', old: true }]);
  });

  it('joins two leagues, tells both clubs their old weight, and splits them again', () => {
    const state = start([...group('CF-33', 2), ...group('CF-37', 5)]);
    const before = settle(null, state);
    const joined = join(before, 'CF-37-A', 'CF-33-A', state);
    expect(joined.leagues).toMatchObject([{ id: 'CF-37-A', weightLabel: '-33 / -37', sizes: [0, 1] }]);
    const told = notices(joined, 'CF-37-A', state);
    expect(told.map((one) => [one.club.id, one.people.length])).toEqual([['K1', 4], ['K2', 3]]);
    expect(told[0]!.people[0]).toMatchObject({ weight: '-33' });
    expect(split(joined, 'CF-37-A', state).members).toEqual(before.members);
  });

  it('keeps the people of level B when their league joins one of level A, also for a late registration', () => {
    const b = group('CF-33', 2).map((one) => ({ ...one, level: 'B' as const }));
    const state = start([...group('CF-37', 5), ...b]);
    const joined = join(settle(null, state), 'CF-37-A', 'CF-33-B', state);
    const late = { ...person('late', 'CF-33'), level: 'B' as const };
    expect(settle(joined, { ...state, competitors: [...state.competitors, late] }).members.late).toBe('CF-37-A');
    expect(Object.keys(split(joined, 'CF-37-A', state).members)).toHaveLength(7);
  });

  it('says what blocks the publication: a league of one, and no plan', () => {
    const state = start([...group('CF-33', 1), ...group('CF-37', 5), ...COMPANY]);
    expect(blockers(settle(null, state), state)).toEqual([{ kind: 'alone', leagueIds: ['CF-33-A'] }, { kind: 'no-plan', old: false }]);
    const fixed = planned(join(settle(null, state), 'CF-37-A', 'CF-33-A', state), state);
    expect(blockers(fixed, state)).toEqual([]);
  });

  it('names only the people whose bouts change in a published draw, and keeps the results of the others', () => {
    const first = start([...group('CF-37', 5), ...COMPANY, ...['JF-59', 'JF-63', 'JF-68'].flatMap((id) => group(id, 5))], true);
    let state = saved(planned(settle(null, first), first), first);
    expect(isDirty(settle(null, state), state)).toBe(false);
    const fought = state.bouts.find((bout) => bout.leagueId === 'JF-63-A' && bout.kind === 'league')!;
    state = { ...state, bouts: state.bouts.map((bout) => (bout === fought ? { ...bout, status: 'finished', rounds: [{ blue: 3, red: 1, winner: null }, { blue: 3, red: 1, winner: null }] } : bout)), competitors: [...state.competitors, person('late', 'CF-37')] };
    const draft = planned(settle(null, state), state);
    const hit = affected(savedDraw(state), draft);
    expect(hit).toContainEqual({ id: 'late', effects: ['new'] });
    expect(hit.filter((one) => draft.members[one.id]!.startsWith('JF'))).toEqual([]);
    expect(toSave(draft, state, 'x', true).bouts.find((bout) => bout.id === fought.id)).toMatchObject({ status: 'finished' });
  });

  it('notices that another device saved a different draw, but not that somebody was deleted', () => {
    const first = start([...group('CF-37', 6), ...group('CF-41', 5), ...COMPANY]);
    const state = saved(planned(settle(null, first), first), first);
    const mine = move(settle(null, state), '37n1', 'CF-41-A', state);
    expect(changedElsewhere(mine, { ...state, competitors: state.competitors.slice(0, -1) })).toBe(false);
    expect(changedElsewhere(mine, saved(planned(move(settle(null, state), '37n2', 'CF-41-A', state), state), state))).toBe(true);
  });
});

it('shows the bouts that the rivals of an absent person will win', () => {
  const first = start([...group('CF-37', 5), ...COMPANY], true);
  const state = saved(planned(settle(null, first), first), first);
  const won = absenceEffect(state, '37n1');
  expect(won.length).toBeGreaterThanOrEqual(3);
  expect(won.every((bout) => (bout.winner === 'blue' ? bout.redId : bout.blueId) === '37n1')).toBe(true);
});
