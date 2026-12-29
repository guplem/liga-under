import { describe, expect, it } from 'vitest';
import { adminState } from '../../../tools/adminScene.ts';
import { makeScene } from '../../../tools/scene.ts';
import { resolveEvent } from '../../../shared/effective.ts';
import type { AdminState } from '../../../shared/api.ts';
import { attention } from './attention.ts';

const now = new Date();
const today = now.toISOString().slice(0, 10);
const kinds = (state: AdminState) => attention(state, resolveEvent(state), now).map((item) => item.kind);
const quietScene = (moment: Parameters<typeof makeScene>[0]): AdminState => {
  const state = adminState(makeScene(moment));
  return { ...state, issues: [], sync: { pending: false, lastAt: '', error: '' } };
};

describe('what needs attention', () => {
  it('puts the event day first: a tatami without news, before money and level', () => {
    const state = adminState(makeScene('live'));
    const list = attention(state, resolveEvent(state), now);
    expect(list[0]).toMatchObject({ kind: 'quiet', tatami: 4 });
    expect(list.filter((item) => item.kind === 'quiet')).toHaveLength(1);
    expect(kinds(state).indexOf('cell')).toBeLessThan(kinds(state).indexOf('unpaid'));
    expect(state.config.date).toBe(today);
  });

  it('does not ask for news before or after the day', () => {
    const state = quietScene('live');
    expect(kinds({ ...state, config: { ...state.config, date: '2030-01-01' } })).not.toContain('quiet');
  });

  it('lists unpaid clubs, people twice and level B not checked', () => {
    const state = quietScene('registration');
    expect(kinds(state)).toEqual(expect.arrayContaining(['unpaid', 'twice', 'level', 'small']));
  });

  it('names who has no league once the leagues are saved', () => {
    const state = quietScene('live');
    const [late, ...others] = state.competitors.map((person) => ({ ...person, leagueId: person.leagueId || state.leagues[0]!.id }));
    const item = attention({ ...state, competitors: [{ ...late!, leagueId: '' }, ...others] }, resolveEvent(state), now).find((one) => one.kind === 'loose');
    expect(item).toEqual({ kind: 'loose', names: [`${late!.name} ${late!.surname}`], href: '#/ligas' });
    expect(kinds(quietScene('registration'))).not.toContain('loose');
  });

  it('says nothing when there is nothing to do', () => {
    const state = quietScene('registration');
    expect(kinds({ ...state, competitors: [], clubs: [] })).toEqual([]);
  });
});
