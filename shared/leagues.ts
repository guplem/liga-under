// Which league everybody is in, before the draw.
import { divisionId, fullName } from './model.ts';
import type { Age, Competitor, League, Level, Sex, Weight } from './model.ts';
import { plain } from './text.ts';

export const SMALL = 4;

const AGE_NAMES: Record<Age, string> = { P: 'Precadete', C: 'Cadete', J: 'Júnior', S: 'Sénior' };
const SEX_NAMES: Record<Sex, string> = { M: 'masculino', F: 'femenino' };

export function leagueName(age: Age, sex: Sex, weightLabel: string, level: Level): string {
  return `${AGE_NAMES[age]} ${SEX_NAMES[sex]} ${weightLabel} kg ${level}`;
}

/** A stable number from a text (FNV-1a). */
function seedOf(id: string): number {
  let hash = 0x811c9dc5;
  for (const letter of id) hash = Math.imul(hash ^ letter.charCodeAt(0), 0x01000193);
  return hash >>> 0;
}

const sizesOf = (sizes: number[]): number[] => [...new Set(sizes)].sort((a, b) => a - b);

function newLeague(weight: Weight, level: Level): League {
  const id = divisionId(weight.id, level);
  return {
    id, name: leagueName(weight.age, weight.sex, weight.label, level), divisions: [id],
    age: weight.age, sex: weight.sex, level, weightLabel: weight.label,
    sizes: [weight.size], seed: seedOf(id), tatami: null, manualOrder: [],
  };
}

/**
 * Puts everybody without a league in the league that has their division, or in a new one. It never moves
 * anybody already in a league that exists, and drops leagues that nobody is in. `fresh` starts again.
 */
export function buildLeagues(input: { competitors: readonly Competitor[]; weights: readonly Weight[]; leagues: readonly League[] }, fresh = false): { leagues: League[]; members: Record<string, string>; unplaced: string[] } {
  const leagues = fresh ? [] : [...input.leagues];
  const existing = new Set(leagues.map((league) => league.id));
  const members: Record<string, string> = {};
  const unplaced: string[] = [];
  const waiting: Competitor[] = [];
  for (const person of input.competitors) {
    if (existing.has(person.leagueId)) members[person.id] = person.leagueId;
    else waiting.push(person);
  }
  // New leagues are made in the order of the weights, level A first.
  const order = (person: Competitor) => input.weights.findIndex((weight) => weight.id === person.weightId);
  waiting.sort((a, b) => order(a) - order(b) || a.level.localeCompare(b.level));
  for (const person of waiting) {
    const division = divisionId(person.weightId, person.level);
    let league = leagues.find((candidate) => candidate.divisions.includes(division));
    if (!league) {
      const weight = input.weights.find((candidate) => candidate.id === person.weightId);
      if (!weight) {
        unplaced.push(person.id);
        continue;
      }
      league = newLeague(weight, person.level);
      leagues.push(league);
    }
    members[person.id] = league.id;
  }
  const used = new Set(Object.values(members));
  return { leagues: leagues.filter((league) => used.has(league.id)), members, unplaced };
}

/** The positions, in the order of `weights`, of the weights of a league. */
const positions = (league: League, weights: readonly Weight[]): number[] =>
  weights.flatMap((weight, i) => (league.divisions.includes(divisionId(weight.id, league.level)) ? [i] : []));

/** The leagues with fewer than SMALL people, with the leagues of the next weight down or up that they could join. */
export function smallLeagues(input: { leagues: readonly League[]; members: Readonly<Record<string, string>>; weights: readonly Weight[] }): { leagueId: string; people: number; joinWith: { leagueId: string; people: number }[] }[] {
  const { leagues, weights } = input;
  const count = new Map<string, number>();
  for (const id of Object.values(input.members)) count.set(id, (count.get(id) ?? 0) + 1);
  const peopleIn = (league: League) => count.get(league.id) ?? 0;
  return leagues.filter((league) => peopleIn(league) < SMALL).map((league) => {
    const own = positions(league, weights);
    const next = own.length ? [weights[Math.min(...own) - 1], weights[Math.max(...own) + 1]] : [];
    const joinWith = next.flatMap((weight) => {
      if (!weight || weight.age !== league.age || weight.sex !== league.sex) return [];
      const other = leagues.find((candidate) => candidate.divisions.includes(divisionId(weight.id, league.level)));
      return other && other.id !== league.id ? [{ leagueId: other.id, people: peopleIn(other) }] : [];
    });
    return { leagueId: league.id, people: peopleIn(league), joinWith: joinWith.sort((a, b) => a.people - b.people) };
  });
}

/** Joins `other` into `target`: divisions, sizes and people. Keeps the id of `target`. */
export function joinLeagues(input: { leagues: readonly League[]; members: Readonly<Record<string, string>>; weights: readonly Weight[] }, target: string, other: string): { leagues: League[]; members: Record<string, string> } {
  const into = input.leagues.find((league) => league.id === target);
  const from = input.leagues.find((league) => league.id === other);
  if (!into || !from || into === from) return { leagues: [...input.leagues], members: { ...input.members } };
  const all = [...into.divisions, ...from.divisions];
  const ordered = input.weights.filter((weight) => all.includes(divisionId(weight.id, into.level)));
  const weightLabel = ordered.map((weight) => weight.label).join(' / ');
  const joined: League = {
    ...into,
    divisions: ordered.map((weight) => divisionId(weight.id, into.level)),
    weightLabel,
    name: leagueName(into.age, into.sex, weightLabel, into.level),
    sizes: sizesOf([...into.sizes, ...from.sizes]),
  };
  return {
    leagues: input.leagues.filter((league) => league !== from).map((league) => (league === into ? joined : league)),
    members: Object.fromEntries(Object.entries(input.members).map(([person, league]) => [person, league === other ? target : league])),
  };
}

/** Same person twice: same name without accents and same birth date, or same name in the same club. */
export function duplicates(competitors: readonly Competitor[]): string[][] {
  const groups: Set<string>[] = [];
  const byKey = new Map<string, Set<string>>();
  for (const person of competitors) {
    const name = plain(fullName(person));
    const keys = [`${name}|born ${person.birthDate}`, `${name}|club ${person.clubId}`];
    const found = [...new Set(keys.flatMap((key) => byKey.get(key) ?? []))];
    const group = found[0] ?? new Set<string>();
    if (!found.length) groups.push(group);
    for (const extra of found.slice(1)) {
      for (const id of extra) group.add(id);
      groups.splice(groups.indexOf(extra), 1);
      for (const [key, value] of byKey) if (value === extra) byKey.set(key, group);
    }
    group.add(person.id);
    for (const key of keys) byKey.set(key, group);
  }
  return groups.filter((group) => group.size > 1).map((group) => [...group]);
}
