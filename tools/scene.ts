// An invented event at one moment of its life, for the captures and the local server.
import { resolveEvent } from '../shared/effective.ts';
import { inventEvent } from '../shared/invented.ts';
import { buildLeagues, joinLeagues, smallLeagues } from '../shared/leagues.ts';
import { AGES, type Bout, type EventState, type League, type Round } from '../shared/model.ts';
import { planEvent, type PlanInput } from '../shared/planner.ts';
import { randomFrom } from '../shared/random.ts';
import { checkResult } from '../shared/results.ts';
import { CONFIG_ROWS, PUBLIC_EVENT_TAB, PUBLIC_TABS, defaultConfig, headersOf, writeRow, type PublicBout } from '../shared/tabs.ts';
import { defaultWeights } from '../shared/weights.ts';

export type Moment = 'waiting' | 'registration' | 'draw' | 'live' | 'finished';
const today = () => new Date().toISOString().slice(0, 10);

export function randomRounds(kind: Bout['kind'], random: () => number): Round[] {
  const one = (): Round => {
    const [blue, red] = [Math.floor(random() * 13), Math.floor(random() * 13)];
    return { blue, red, winner: blue === red ? (random() < 0.5 ? 'blue' : 'red') : null };
  };
  const rounds = [one(), one()];
  if (!checkResult(kind, rounds).ok) rounds.push(one());
  return rounds;
}

/** Leagues of at least 4 people where a neighbour allows it, as Steve would do. */
export function drawnLeagues(input: Pick<EventState, 'competitors' | 'weights'>): { leagues: League[]; members: Record<string, string> } {
  let { leagues, members } = buildLeagues({ ...input, leagues: [] }, true);
  for (let turn = 0; turn < 40; turn++) {
    const small = smallLeagues({ leagues, members, weights: input.weights }).find((item) => item.joinWith.length > 0);
    if (!small) break;
    ({ leagues, members } = joinLeagues({ leagues, members, weights: input.weights }, small.joinWith[0]!.leagueId, small.leagueId));
  }
  const alone = leagues.filter((league) => Object.values(members).filter((id) => id === league.id).length < 2).map((league) => league.id);
  return { leagues: leagues.filter((league) => !alone.includes(league.id)), members: Object.fromEntries(Object.entries(members).filter(([, id]) => !alone.includes(id))) };
}

export function planInput(state: Pick<EventState, 'config' | 'competitors' | 'leagues' | 'tatamis'>): PlanInput {
  const members: PlanInput['members'] = {};
  for (const person of state.competitors) if (person.leagueId) (members[person.leagueId] ??= []).push({ id: person.id, clubId: person.clubId });
  return {
    leagues: state.leagues, members, tatamis: state.tatamis, restTarget: state.config.restTarget,
    boutsPerHour: Object.fromEntries(AGES.map((age) => [age, state.config.ages[age].boutsPerHour])) as PlanInput['boutsPerHour'],
  };
}

export const SIX_TATAMIS = [[0, 1], [1, 2], [1, 2], [2, 3], [2, 3], [3, 4], [2, 3, 4]].map((sizes, i) => ({ id: i + 1, sizes }));

export function makeScene(moment: Moment, options: { competitors?: number; clubs?: number; seed?: number } = {}): EventState {
  const { seed = 7, clubs = 32, competitors = 210 } = options;
  const weights = defaultWeights();
  const config = { ...defaultConfig(), date: moment === 'live' || moment === 'finished' ? today() : '2027-06-26', place: 'Pabellón Inventado', address: 'Calle Imaginaria, 1', instagram: 'liga_inventada', sponsors: ['Dojang Ejemplo', 'Fruites Prova'] };
  if (moment === 'waiting') return { config: { ...config, date: '', place: '', address: '', instagram: '', sponsors: [] }, weights, clubs: [], competitors: [], leagues: [], tatamis: [], bouts: [] };
  const people = inventEvent({ seed, clubs, competitors, config, weights });
  if (moment === 'registration') return { config: { ...config, registrationOpen: true, registrationCloses: '2027-06-12' }, weights, ...people, leagues: [], tatamis: [], bouts: [] };

  const { leagues, members } = drawnLeagues({ competitors: people.competitors, weights });
  const state: EventState = { config: { ...config, published: true }, weights, clubs: people.clubs, competitors: people.competitors.map((person) => ({ ...person, leagueId: members[person.id] ?? '' })), leagues, tatamis: SIX_TATAMIS, bouts: [] };
  const plan = planEvent(planInput(state));
  if (!plan.ok) throw new Error(JSON.stringify(plan.problems));
  state.bouts = plan.bouts;
  state.leagues = leagues.map((league) => ({ ...league, tatami: plan.bouts.find((bout) => bout.leagueId === league.id)?.tatami ?? null }));
  if (moment === 'draw') return state;

  const random = randomFrom(seed);
  const until = (tatami: number) => (moment === 'finished' ? Infinity : 22 + tatami);
  for (const number of [...new Set(state.bouts.map((bout) => bout.number))].sort((a, b) => a - b)) {
    const shown = new Map(resolveEvent(state).bouts.map((bout) => [bout.id, bout]));
    state.bouts = state.bouts.map((bout) => {
      if (bout.number !== number || number > until(bout.tatami)) return bout;
      const { blueId, redId } = shown.get(bout.id)!;
      if (number === until(bout.tatami)) return { ...bout, blueId, redId, status: 'ongoing' };
      if (!blueId || !redId) {
        // A tie that only a person can break: Steve decides it.
        const table = resolveEvent(state).leagues.get(bout.leagueId)!.table;
        state.leagues.find((league) => league.id === bout.leagueId)!.manualOrder = table.map((row) => row.competitorId);
        return { ...bout, blueId: table[0]!.competitorId, redId: table[1]!.competitorId, status: 'finished', rounds: randomRounds(bout.kind, random) };
      }
      return { ...bout, blueId, redId, status: 'finished', rounds: randomRounds(bout.kind, random) };
    });
  }
  if (moment === 'live') state.competitors[3] = { ...state.competitors[3]!, absent: true };
  return state;
}

/** The public tabs of an event, as text. The real copy is made by the script. */
export function publicTabs(state: EventState): Record<string, string[][]> {
  const event = CONFIG_ROWS.filter((row) => row.isPublic).map((row) => [row.key, row.codec.write(row.get(state.config))]);
  const open = state.config.published;
  const table = (key: keyof typeof PUBLIC_TABS, items: unknown[]) => [PUBLIC_TABS[key].name, [headersOf(PUBLIC_TABS[key]), ...(open ? items.map((item) => writeRow(PUBLIC_TABS[key] as never, item as never)) : [])]] as [string, string[][]];
  const bouts: PublicBout[] = resolveEvent(state).bouts.map((bout) => ({ ...bout, version: `${bout.status}${JSON.stringify(bout.rounds)}`.length.toString(36) }));
  return Object.fromEntries([
    [PUBLIC_EVENT_TAB.name, [PUBLIC_EVENT_TAB.headers, ...event]],
    table('clubs', state.clubs), table('competitors', state.competitors), table('leagues', state.leagues), table('bouts', bouts),
  ]);
}
