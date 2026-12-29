// The draw while Steve works on it: leagues, tatamis and plan. Pure: the page keeps it and the script saves it.
import type { AdminState, RequestData, Versioned } from '../../../shared/api.ts';
import { groupBy, resolveEvent } from '../../../shared/effective.ts';
import { buildLeagues, joinLeagues, leagueName, smallLeagues } from '../../../shared/leagues.ts';
import { AGES, LEVELS, divisionId, type Bout, type Club, type Competitor, type EffectiveBout, type League, type Tatami, type Weight } from '../../../shared/model.ts';
import { drawLeague } from '../../../shared/pairing.ts';
import { checkPlan, planEvent, type PlanInput, type PlanProblem } from '../../../shared/planner.ts';

export interface Draw { leagues: League[]; members: Record<string, string>; tatamis: Tatami[]; bouts: Bout[] }
export interface Draft extends Draw {
  /** Leagues that Steve put on a tatami by hand. */
  fixed: Record<string, number>;
  /** Leave each league on the tatami where it was saved. Null means yes only while the draw is published. */
  keep: boolean | null;
  /** The leagues, people and tatamis that `bouts` was calculated for. */
  plannedFor: string;
  /** What was saved when the changes by hand began. */
  base: { draw: string; members: Record<string, string> };
  /** Something was changed by hand. Without it, the draft always follows what is saved. */
  touched: boolean;
}

export const FIRST_TATAMIS: Tatami[] = [[0, 1], [1, 2], [1, 2], [2, 3], [2, 3], [3, 4, 5]].map((sizes, i) => ({ id: i + 1, sizes }));

const byId = (a: { id: string | number }, b: { id: string | number }) => (a.id < b.id ? -1 : 1);
const pairsOf = (members: Record<string, string>) => Object.entries(members).sort(([a], [b]) => (a < b ? -1 : 1));
const inputKey = ({ leagues, members, tatamis }: Draw): string =>
  JSON.stringify([[...leagues].sort(byId).map(({ id, sizes, seed }) => [id, sizes, seed]), pairsOf(members), [...tatamis].sort(byId).map(({ id, sizes }) => [id, sizes])]);
const drawKey = ({ leagues, tatamis, bouts }: Omit<Draw, 'members'>): string => JSON.stringify([
  [...leagues].sort(byId).map(({ id, divisions, sizes, seed, weightLabel, level }) => [id, divisions, sizes, seed, weightLabel, level]),
  [...tatamis].sort(byId).map(({ id, sizes }) => [id, sizes]),
  [...bouts].sort(byId).map((bout) => [bout.id, bout.tatami, bout.number, bout.extraFor, ...(bout.kind === 'final' ? [] : [bout.blueId, bout.redId])]),
]);

const fromCompetitors = (competitors: readonly Competitor[]) => Object.fromEntries(competitors.filter((person) => person.leagueId).map((person) => [person.id, person.leagueId]));
/** The bout before anybody fought it. The results are only in the state, so an old draft never brings an old result back. */
function unfought(bout: Bout, direct: boolean): Bout {
  const { id, leagueId, kind, tatami, number, blueId, redId, extraFor } = bout;
  const open = kind === 'final' && !direct;
  return { id, leagueId, kind, tatami, number, blueId: open ? '' : blueId, redId: open ? '' : redId, extraFor, status: 'scheduled', rounds: [], origin: '', updatedAt: '', stats: null };
}

/** The draw as it is saved. */
export function savedDraw(state: AdminState): Draw {
  const withLeagueBouts = new Set(state.bouts.filter((bout) => bout.kind === 'league').map((bout) => bout.leagueId));
  return {
    leagues: state.leagues.map(({ version: _, ...league }) => league), members: fromCompetitors(state.competitors), tatamis: state.tatamis,
    bouts: state.bouts.map((bout) => unfought(bout, !withLeagueBouts.has(bout.leagueId))),
  };
}

/** The draft of now: the changes by hand if there are any, or what is saved, with everybody who registered later. */
export function settle(kept: Draft | null, state: AdminState): Draft {
  let draft = kept;
  if (!draft?.touched) {
    const saved = savedDraw(state);
    draft = { ...saved, fixed: kept?.fixed ?? {}, keep: kept?.keep ?? null, plannedFor: saved.bouts.length ? inputKey(saved) : '', base: { draw: drawKey(saved), members: saved.members }, touched: false };
  }
  const now = draft;
  const { leagues, members } = buildLeagues({ weights: state.weights, leagues: now.leagues, competitors: state.competitors.map((person) => ({ ...person, leagueId: now.members[person.id] ?? '' })) });
  // A tie is broken on the event day, in another page.
  const orders = new Map(state.leagues.map((league) => [league.id, league.manualOrder]));
  const tatamis = now.tatamis.length ? now.tatamis : FIRST_TATAMIS;
  const alive = new Set(leagues.map((league) => league.id));
  return {
    ...now, members, tatamis, leagues: leagues.map((league) => ({ ...league, manualOrder: orders.get(league.id) ?? [] })),
    fixed: Object.fromEntries(Object.entries(now.fixed).filter(([league, tatami]) => alive.has(league) && tatamis.some((one) => one.id === tatami))),
  };
}

/** The bouts are those of these leagues, people and tatamis. */
export const isPlanned = (draft: Draft): boolean =>
  draft.bouts.length > 0 && draft.plannedFor === inputKey(draft) && draft.bouts.every((bout) => (draft.fixed[bout.leagueId] ?? bout.tatami) === bout.tatami);
const boutsOf = (draft: Draft): Bout[] => (isPlanned(draft) ? draft.bouts : []);

export function isDirty(draft: Draft, state: AdminState): boolean {
  const saved = savedDraw(state);
  return drawKey({ ...draft, bouts: boutsOf(draft) }) !== drawKey(saved) || JSON.stringify(pairsOf(draft.members)) !== JSON.stringify(pairsOf(saved.members));
}
/** Another device saved a draw after these changes began. */
export const changedElsewhere = (draft: Draft, state: AdminState): boolean =>
  draft.touched && (drawKey(savedDraw(state)) !== draft.base.draw || state.competitors.some((person) => person.leagueId !== (draft.base.members[person.id] ?? '')));

// ---- leagues ----

export const peopleOf = (draft: Draft, leagueId: string, state: Pick<AdminState, 'competitors'>): Versioned<Competitor>[] => state.competitors.filter((person) => draft.members[person.id] === leagueId);
export const withoutLeague = (draft: Draft, state: AdminState): Versioned<Competitor>[] => state.competitors.filter((person) => !draft.members[person.id]);
/** Who registered after the last saved draw. */
export const newcomers = (draft: Draft, state: AdminState): Versioned<Competitor>[] =>
  (state.leagues.length ? state.competitors.filter((person) => person.leagueId === '' && draft.members[person.id]) : []);
const ownDivision = (person: Competitor): string => divisionId(person.weightId, person.level);
export const isMoved = (person: Competitor, league: League): boolean => !league.divisions.includes(ownDivision(person));

export const small = (draft: Draft, state: AdminState) => smallLeagues({ leagues: draft.leagues, members: draft.members, weights: state.weights }).sort((a, b) => a.people - b.people);
/** Leagues that can be joined, or can take somebody. Nobody fights in another age or sex. */
export const relatives = (draft: Draft, league: { age: League['age']; sex: League['sex']; id: string }): League[] =>
  draft.leagues.filter((other) => other.id !== league.id && other.age === league.age && other.sex === league.sex);

export function join(draft: Draft, target: string, other: string, state: AdminState): Draft {
  const find = (id: string) => draft.leagues.find((league) => league.id === id)!;
  const [into, from] = [find(target), find(other)];
  const { leagues, members } = joinLeagues({ leagues: draft.leagues, members: draft.members, weights: state.weights }, target, other);
  const { [other]: _, ...fixed } = draft.fixed;
  if (into.level === from.level) return { ...draft, leagues, members, fixed, touched: true };
  // Levels A and B together: the league is of level A, and it keeps the divisions of both.
  const divisions = state.weights.flatMap((weight) => LEVELS.map((level) => divisionId(weight.id, level))).filter((id) => into.divisions.includes(id) || from.divisions.includes(id));
  const weightLabel = state.weights.filter((weight) => LEVELS.some((level) => divisions.includes(divisionId(weight.id, level)))).map((weight) => weight.label).join(' / ');
  const mixed = (league: League): League => ({ ...league, level: 'A', divisions, weightLabel, name: leagueName(league.age, league.sex, weightLabel, 'A') });
  return { ...draft, leagues: leagues.map((league) => (league.id === target ? mixed(league) : league)), members, fixed, touched: true };
}

function weightOf(division: string, weights: readonly Weight[]): { weight: Weight; level: League['level'] } | null {
  for (const weight of weights) for (const level of LEVELS) if (divisionId(weight.id, level) === division) return { weight, level };
  return null;
}

/** Each division goes back to its own league. Who was moved in by hand stays in the first one. */
export function split(draft: Draft, leagueId: string, state: AdminState): Draft {
  const league = draft.leagues.find((one) => one.id === leagueId)!;
  const own = weightOf(leagueId, state.weights);
  if (!own) return draft;
  const { weight, level } = own;
  const alone: League = { ...league, divisions: [leagueId], level, weightLabel: weight.label, name: leagueName(weight.age, weight.sex, weight.label, level), sizes: [weight.size] };
  const members = { ...draft.members };
  for (const person of peopleOf(draft, leagueId, state)) if (!isMoved(person, league) && ownDivision(person) !== leagueId) delete members[person.id];
  return settle({ ...draft, leagues: draft.leagues.map((one) => (one === league ? alone : one)), members, touched: true }, state);
}

/** Moves one person. '' sends them to the league of their own weight, new if it does not exist. */
export function move(draft: Draft, personId: string, leagueId: string, state: AdminState): Draft {
  const { [personId]: _, ...members } = draft.members;
  if (leagueId) members[personId] = leagueId;
  return settle({ ...draft, members, touched: true }, state);
}

/** Every league again from the weights, with no join, move or plan. The tatamis stay. */
export const restart = (draft: Draft, state: AdminState): Draft => settle({ ...draft, leagues: [], members: {}, bouts: [], fixed: {}, plannedFor: '', touched: true }, state);

export interface Notice { club: Club; people: { person: Competitor; weight: string }[] }
/** The clubs with people in a joined league, or with people moved into it by hand. */
export function notices(draft: Draft, leagueId: string, state: AdminState): Notice[] {
  const league = draft.leagues.find((one) => one.id === leagueId);
  if (!league) return [];
  const order = (person: Competitor) => state.weights.findIndex((weight) => weight.id === person.weightId);
  const people = peopleOf(draft, leagueId, state).filter((person) => league.divisions.length > 1 || isMoved(person, league)).sort((a, b) => order(a) - order(b));
  const groups = groupBy(people, (person) => person.clubId);
  return state.clubs.flatMap((club) => {
    const own = groups.get(club.id);
    return own ? [{ club, people: own.map((person) => ({ person, weight: state.weights.find((weight) => weight.id === person.weightId)?.label ?? person.weightId })) }] : [];
  });
}

// ---- tatamis and plan ----

export function resize(draft: Draft, count: number): Draft {
  const tatamis = Array.from({ length: Math.min(40, Math.max(1, count)) }, (_, i) => draft.tatamis[i] ?? FIRST_TATAMIS[i] ?? { id: i + 1, sizes: [2, 3] });
  return { ...draft, tatamis, touched: true };
}
export const toggleSize = (draft: Draft, tatami: number, size: number): Draft => ({
  ...draft, touched: true,
  tatamis: draft.tatamis.map((one) => (one.id !== tatami ? one : { ...one, sizes: one.sizes.includes(size) ? one.sizes.filter((other) => other !== size) : [...one.sizes, size].sort((a, b) => a - b) })),
});
export const fits = (league: League, tatami: Tatami): boolean => league.sizes.every((size) => tatami.sizes.includes(size));
export const homeless = (draft: Draft): League[] => draft.leagues.filter((league) => !draft.tatamis.some((tatami) => fits(league, tatami)));
/** `tatami` null lets the plan decide. */
export function setFixed(draft: Draft, leagueId: string, tatami: number | null): Draft {
  const { [leagueId]: _, ...fixed } = draft.fixed;
  return { ...draft, fixed: tatami === null ? fixed : { ...fixed, [leagueId]: tatami }, touched: true };
}
export const keepsPlaces = (draft: Draft, state: AdminState): boolean => draft.keep ?? state.config.published;

const rates = (state: AdminState) => Object.fromEntries(AGES.map((age) => [age, state.config.ages[age].boutsPerHour])) as PlanInput['boutsPerHour'];
const peopleByLeague = (draft: Draft, state: AdminState): PlanInput['members'] =>
  Object.fromEntries(draft.leagues.map((league) => [league.id, peopleOf(draft, league.id, state).map(({ id, clubId }) => ({ id, clubId }))]));

function planInput(draft: Draft, state: AdminState): PlanInput {
  const kept: Record<string, number> = {};
  if (keepsPlaces(draft, state)) {
    for (const league of draft.leagues) {
      const place = state.bouts.find((bout) => bout.leagueId === league.id)?.tatami;
      const tatami = draft.tatamis.find((one) => one.id === place);
      if (tatami && fits(league, tatami)) kept[league.id] = tatami.id;
    }
  }
  return { leagues: draft.leagues, members: peopleByLeague(draft, state), tatamis: draft.tatamis, boutsPerHour: rates(state), restTarget: state.config.restTarget, fixed: { ...kept, ...draft.fixed } };
}

/** Slow with many people: let the page paint first. */
export function calculate(draft: Draft, state: AdminState): { draft: Draft; problems: PlanProblem[] } {
  const plan = planEvent(planInput(draft, state));
  if (!plan.ok) return { draft, problems: plan.problems };
  return { draft: { ...draft, bouts: plan.bouts.map((bout) => ({ ...bout, stats: null })), plannedFor: inputKey(draft), touched: true }, problems: [] };
}

export interface TatamiSummary { tatami: number; leagues: { league: League; bouts: number }[]; bouts: number; hours: number; sizes: number[]; shortRests: number }
export function summaries(draft: Draft, state: AdminState): TatamiSummary[] {
  const perHour = rates(state);
  return draft.tatamis.map(({ id }) => {
    const own = draft.bouts.filter((bout) => bout.tatami === id).sort((a, b) => a.number - b.number);
    const groups = groupBy(own, (bout) => bout.leagueId);
    const leagues = [...groups].flatMap(([leagueId, bouts]) => draft.leagues.filter((league) => league.id === leagueId).map((league) => ({ league, bouts: bouts.length })));
    const last = new Map<string, number>();
    let shortRests = 0;
    for (const bout of own) {
      for (const person of [bout.blueId, bout.redId].filter(Boolean)) {
        const before = last.get(person);
        if (before !== undefined && bout.number - before - 1 < state.config.restTarget) shortRests += 1;
        last.set(person, bout.number);
      }
    }
    return { tatami: id, leagues, bouts: own.length, hours: leagues.reduce((sum, { league, bouts }) => sum + bouts / perHour[league.age], 0), sizes: [...new Set(leagues.flatMap(({ league }) => league.sizes))].sort((a, b) => a - b), shortRests };
  });
}

/** Another draw for one league: the next seed with other pairs, or null when there is no other. */
export function otherDraw(draft: Draft, leagueId: string, state: AdminState, after?: number): { seed: number; before: [string, string][]; after: [string, string][] } | null {
  const league = draft.leagues.find((one) => one.id === leagueId)!;
  const people = peopleOf(draft, leagueId, state);
  const key = (pairs: [string, string][]) => pairs.map((pair) => [...pair].sort().join()).sort().join(';');
  const before = drawLeague(people, league.seed).pairs;
  const shown = after === undefined ? '' : key(drawLeague(people, after).pairs);
  for (let i = 1; i <= 50; i++) {
    const seed = ((after ?? league.seed) + i) % 2 ** 32;
    const { pairs } = drawLeague(people, seed);
    if (key(pairs) !== key(before) && key(pairs) !== shown) return { seed, before, after: pairs };
  }
  return null;
}
export const setSeed = (draft: Draft, leagueId: string, seed: number): Draft => ({ ...draft, leagues: draft.leagues.map((league) => (league.id === leagueId ? { ...league, seed } : league)), touched: true });

// ---- saving and publishing ----

export type Blocker = { kind: 'empty' } | { kind: 'alone'; leagueIds: string[] } | { kind: 'no-plan'; /** There was one, for other leagues or tatamis. */ old: boolean } | { kind: 'broken'; tatamis: number[] };
/** Why this draw cannot be published. */
export function blockers(draft: Draft, state: AdminState): Blocker[] {
  if (draft.leagues.length === 0) return [{ kind: 'empty' }];
  const members = peopleByLeague(draft, state);
  const alone = draft.leagues.filter((league) => members[league.id]!.length < 2).map((league) => league.id);
  const list: Blocker[] = alone.length ? [{ kind: 'alone', leagueIds: alone }] : [];
  if (!isPlanned(draft)) return [...list, { kind: 'no-plan', old: draft.bouts.length > 0 }];
  const broken = checkPlan(planInput(draft, state), draft.bouts);
  return broken.length ? [...list, { kind: 'broken', tatamis: [...new Set(broken.map((rule) => rule.tatami))].sort((a, b) => a - b) }] : list;
}

const sameRivals = (a: Bout, b: Bout): boolean => a.leagueId === b.leagueId && a.kind === b.kind && (a.kind === 'final' || (a.blueId === b.blueId && a.redId === b.redId));
/** Bouts that already started, and how many of them the new draw does not have. */
export function results(draft: Draft, state: AdminState): { fought: number; lost: number } {
  const next = new Map(boutsOf(draft).map((bout) => [bout.id, bout]));
  const fought = state.bouts.filter((bout) => bout.status !== 'scheduled');
  return { fought: fought.length, lost: fought.filter((bout) => !next.has(bout.id) || !sameRivals(bout, next.get(bout.id)!)).length };
}

/** Without a plan, it saves the leagues and the tatamis with no bouts. */
export function toSave(draft: Draft, state: AdminState, summary: string, force: boolean): RequestData<'admin.draw'> & Draw {
  const now = new Map(state.bouts.map((bout) => [bout.id, bout]));
  const bouts = boutsOf(draft).map((bout): Bout => {
    const { version: _, ...before } = now.get(bout.id) ?? { ...bout, version: '' };
    return before.status !== 'scheduled' && sameRivals(before, bout) ? { ...before, tatami: bout.tatami, number: bout.number, extraFor: bout.extraFor } : bout;
  });
  const place = new Map(bouts.map((bout) => [bout.leagueId, bout.tatami]));
  return { leagues: draft.leagues.map((league) => ({ ...league, tatami: place.get(league.id) ?? null })), members: draft.members, tatamis: draft.tatamis, bouts, summary, force };
}

export type Effect = 'new' | 'out' | 'tatami' | 'number' | 'rivals';
/** Who sees something else in the published draw, and what. */
export function affected(before: Pick<Draw, 'members' | 'bouts'>, after: Pick<Draw, 'members' | 'bouts'>): { id: string; effects: Effect[] }[] {
  const views = ({ members, bouts }: Pick<Draw, 'members' | 'bouts'>) => {
    const finals = new Map(bouts.filter((bout) => bout.kind === 'final').map((bout) => [bout.leagueId, bout]));
    const own = new Map<string, Bout[]>();
    for (const bout of bouts) if (bout.kind === 'league') for (const id of [bout.blueId, bout.redId]) own.set(id, [...(own.get(id) ?? []), bout]);
    return new Map(Object.entries(members).filter(([, league]) => finals.has(league)).map(([id, league]) => {
      const all = [...(own.get(id) ?? []), finals.get(league)!];
      const rivals = all.map((bout) => (bout.kind === 'final' ? '' : bout.blueId === id ? bout.redId : bout.blueId));
      return [id, { tatami: String(all[0]!.tatami), number: all.map((bout) => bout.number).sort((a, b) => a - b).join(), rivals: rivals.sort().join() }];
    }));
  };
  const [old, next] = [views(before), views(after)];
  return [...new Set([...old.keys(), ...next.keys()])].flatMap((id) => {
    const [a, b] = [old.get(id), next.get(id)];
    const effects: Effect[] = !a ? ['new'] : !b ? ['out'] : (['tatami', 'number', 'rivals'] as const).filter((part) => a[part] !== b[part]);
    return effects.length ? [{ id, effects }] : [];
  });
}

// ---- the event day ----

/** The bouts that are decided without a fight if this person is absent. */
export function absenceEffect(state: Pick<AdminState, 'leagues' | 'competitors' | 'bouts'>, personId: string): EffectiveBout[] {
  const before = new Set(resolveEvent(state).bouts.filter((bout) => bout.walkover).map((bout) => bout.id));
  const after = resolveEvent({ ...state, competitors: state.competitors.map((person) => (person.id === personId ? { ...person, absent: true } : person)) });
  return after.bouts.filter((bout) => bout.walkover && !before.has(bout.id) && (bout.blueId === personId || bout.redId === personId)).sort((a, b) => a.number - b.number);
}

// Words that are the same said in a noisy hall and typed on any keyboard: no accents, no ñ, no ç.
const WORDS = 'gato luna tigre pera limon mesa libro barco playa monte nube rosa coral delta sala tren piano robot koala panda cebra mango kiwi melon tomate patata gorra botas mapa radio disco vela faro isla lago puma lince foca pato rana'.split(' ');
/** Three words and a number, such as "luna-tren-mango-47". */
export function proposePassword(random: (below: number) => number = (below) => crypto.getRandomValues(new Uint32Array(1))[0]! % below): string {
  const left = [...WORDS];
  return [...Array.from({ length: 3 }, () => left.splice(random(left.length), 1)[0]!), 10 + random(90)].join('-');
}
