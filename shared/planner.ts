import type { Age, Bout, League, Tatami } from './model.ts';
import { drawLeague } from './pairing.ts';
import { assignLeagues } from './planner-assign.ts';
import { missingCompany, orderTatami, type Order, type Work } from './planner-order.ts';

export interface PlanInput {
  /** With the seed of each league. `tatami` is ignored: use `fixed`. */
  leagues: League[];
  /** The people of each league, by league id. */
  members: Record<string, { id: string; clubId: string }[]>;
  tatamis: Tatami[];
  boutsPerHour: Record<Age, number>;
  /** Bouts between two bouts of the same person that we want. The hard minimum is always 1. */
  restTarget: number;
  /** Leagues that Steve put on a tatami by hand. */
  fixed?: Record<string, number>;
}

/** Why there is no plan. The admin panel turns it into a sentence. */
export type PlanProblem =
  | { kind: 'too-few'; leagueId: string }
  | { kind: 'no-tatami-with-size'; leagueId: string; sizes: number[] }
  | { kind: 'fixed-without-size'; leagueId: string; tatami: number }
  /** Alone on its tatami, this league cannot give the minimum rest. `mixWith` are leagues that would solve it. */
  | { kind: 'needs-company'; leagueId: string; tatami: number; mixWith: string[] };

export interface TatamiPlan { tatami: number; leagueIds: string[]; bouts: number; hours: number; sizes: number[]; /** Times that somebody rests less than `restTarget`. */ shortRests: number }

export type Plan = { ok: true; bouts: Bout[]; tatamis: TatamiPlan[] } | { ok: false; problems: PlanProblem[] };

export interface BrokenRule { rule: 'size' | 'one-tatami' | 'rest' | 'final-order' | 'numbers' | 'bouts'; leagueId: string; tatami: number; numbers: number[] }

/** Assignments that are tried before the answer is that there is no plan. */
const MOST_ASSIGNMENTS = 6;

/** Assigns each league to a tatami and orders all the bouts. Bout ids are "<league id>.<n>" and "<league id>.F". */
export function planEvent(input: PlanInput): Plan {
  const { tatamis, boutsPerHour, restTarget, fixed = {} } = input;
  const problems: PlanProblem[] = [];
  const ready: { league: League; work: Work; options: number[] }[] = [];
  for (const league of input.leagues) {
    const people = input.members[league.id] ?? [];
    const options = tatamis.flatMap((tatami, index) => (hasSizes(tatami, league) ? [index] : []));
    const wanted = fixed[league.id];
    const chosen = wanted === undefined ? options : options.filter((index) => tatamis[index]!.id === wanted);
    const before = problems.length;
    if (people.length < 2) problems.push({ kind: 'too-few', leagueId: league.id });
    if (options.length === 0) problems.push({ kind: 'no-tatami-with-size', leagueId: league.id, sizes: league.sizes });
    else if (chosen.length === 0) problems.push({ kind: 'fixed-without-size', leagueId: league.id, tatami: wanted! });
    if (problems.length === before) ready.push({ league, work: toWork(league, people), options: chosen });
  }

  const loads = ready.map(({ league, work, options }) => ({ people: work.people, hours: (work.pairs.length + 1) / boutsPerHour[league.age], sizes: league.sizes, options }));
  let place: number[] = [];
  let orders: (Order | null)[] = [];
  const on = (index: number) => ready.filter((_, i) => place[i] === index);
  for (let turn = 1; turn <= MOST_ASSIGNMENTS; turn++) {
    place = assignLeagues(loads, tatamis.length, turn);
    orders = tatamis.map((tatami, index) => orderLeagues(on(index).map(({ work }) => work), restTarget, tatami.id));
    if (!orders.includes(null)) break;
  }
  for (const [index, tatami] of tatamis.entries()) {
    if (orders[index]) continue;
    const here = on(index);
    const others = ready.filter((item) => !here.includes(item) && hasSizes(tatami, item.league));
    const mixWith = company(here.map(({ work }) => work), others.map(({ work }) => work), restTarget);
    for (const { league, work } of here) if (work.people > 2) problems.push({ kind: 'needs-company', leagueId: league.id, tatami: tatami.id, mixWith });
  }
  if (problems.length > 0) return { ok: false, problems };

  const bouts: Bout[] = [];
  const plans = tatamis.map((tatami, index): TatamiPlan => {
    const here = on(index);
    const { slots, shortRests } = orders[index]!;
    const own = slots.map(({ league, pair }, position) => toBout(here[league]!.league, input.members, here[league]!.work, pair, tatami.id, position + 1));
    for (const { league } of here) markExtra(own.filter((bout) => bout.leagueId === league.id && bout.kind === 'league'));
    bouts.push(...own);
    return {
      tatami: tatami.id, leagueIds: [...new Set(own.map((bout) => bout.leagueId))], bouts: own.length,
      hours: here.reduce((sum, { league, work }) => sum + (work.pairs.length + 1) / boutsPerHour[league.age], 0),
      sizes: [...new Set(here.flatMap(({ league }) => league.sizes))].sort((a, b) => a - b), shortRests,
    };
  });
  return { ok: true, bouts, tatamis: plans };
}

const hasSizes = (tatami: Tatami, league: League): boolean => league.sizes.every((size) => tatami.sizes.includes(size));

function toWork(league: League, people: readonly { id: string; clubId: string }[]): Work {
  const index = new Map(people.map((person, i) => [person.id, i]));
  return { id: league.id, people: people.length, pairs: drawLeague(people, league.seed).pairs.map(([blue, red]) => [index.get(blue)!, index.get(red)!]) };
}

const orderLeagues = (works: Work[], restTarget: number, seed: number): Order | null =>
  missingCompany(works.map((work) => work.people)) > 0 ? null : orderTatami(works, restTarget, seed);

/** The fewest leagues that, together with those of the tatami, make a plan possible. Empty when nothing helps. */
function company(here: readonly Work[], others: readonly Work[], restTarget: number): string[] {
  // A league with league bouts keeps company much better than a lone final.
  const added: Work[] = [];
  for (const other of [...others].sort((a, b) => Number(b.people > 2) - Number(a.people > 2) || a.people - b.people)) {
    added.push(other);
    if (orderLeagues([...here, ...added], restTarget, 1)) return added.map((work) => work.id);
  }
  return [];
}

function toBout(league: League, members: PlanInput['members'], work: Work, pair: number, tatami: number, number: number): Bout {
  const people = members[league.id]!;
  const sides = pair >= 0 ? work.pairs[pair]! : work.people === 2 ? [0, 1] : [];
  return {
    id: `${league.id}.${pair >= 0 ? pair + 1 : 'F'}`, leagueId: league.id, kind: pair >= 0 ? 'league' : 'final', tatami, number,
    blueId: people[sides[0]!]?.id ?? '', redId: people[sides[1]!]?.id ?? '', extraFor: '', status: 'scheduled', rounds: [], origin: '', updatedAt: '',
  };
}

/** The last bout of the person with four does not count for that person. */
function markExtra(leagueBouts: readonly Bout[]): void {
  const count = new Map<string, number>();
  for (const bout of leagueBouts) {
    for (const [id, other] of [[bout.blueId, bout.redId], [bout.redId, bout.blueId]] as const) {
      count.set(id, (count.get(id) ?? 0) + 1);
      if (count.get(id) === 4 && other) bout.extraFor = id;
    }
  }
}

/** An independent check of the hard rules. An empty list means that the plan can be published. */
export function checkPlan(input: PlanInput, bouts: readonly Bout[]): BrokenRule[] {
  const broken: BrokenRule[] = [];
  const report = (rule: BrokenRule['rule'], leagueId: string, tatami: number, numbers: number[]) => broken.push({ rule, leagueId, tatami, numbers });
  const known = new Set(input.leagues.map((league) => league.id));
  for (const bout of bouts) if (!known.has(bout.leagueId)) report('bouts', bout.leagueId, bout.tatami, [bout.number]);

  for (const tatami of new Set(bouts.map((bout) => bout.tatami))) {
    const numbers = bouts.filter((bout) => bout.tatami === tatami).map((bout) => bout.number).sort((a, b) => a - b);
    const wrong = numbers.filter((number, i) => number !== i + 1);
    if (wrong.length > 0) report('numbers', '', tatami, wrong);
  }

  for (const league of input.leagues) {
    const own = bouts.filter((bout) => bout.leagueId === league.id);
    const people = (input.members[league.id] ?? []).map((person) => person.id);
    const tatami = own[0]?.tatami ?? 0;
    const numbersOf = (list: readonly Bout[]) => list.map((bout) => bout.number);

    const places = new Set(own.map((bout) => bout.tatami));
    if (places.size > 1) report('one-tatami', league.id, tatami, numbersOf(own));
    for (const place of places) {
      const sizes = input.tatamis.find((item) => item.id === place)?.sizes;
      if (!sizes || league.sizes.some((size) => !sizes.includes(size))) report('size', league.id, place, numbersOf(own.filter((bout) => bout.tatami === place)));
    }

    const finals = own.filter((bout) => bout.kind === 'final');
    const leagueBouts = own.filter((bout) => bout.kind === 'league');
    const expected = people.length > 2 ? Math.ceil((3 * people.length) / 2) : 0;
    if (people.length < 2 || finals.length !== 1 || leagueBouts.length !== expected || new Set(own.map((bout) => bout.id)).size !== own.length) report('bouts', league.id, tatami, numbersOf(own));
    for (const final of finals) {
      const sides = [final.blueId, final.redId];
      const right = people.length === 2 ? people.every((id) => sides.includes(id)) : sides.every((id) => id === '' || people.includes(id));
      if (!right) report('bouts', league.id, final.tatami, [final.number]);
    }
    for (const bout of leagueBouts) {
      if (bout.blueId === bout.redId || !people.includes(bout.blueId) || !people.includes(bout.redId)) report('bouts', league.id, bout.tatami, [bout.number]);
      for (const final of finals) if (final.tatami === bout.tatami && final.number - bout.number < 3) report('final-order', league.id, bout.tatami, [bout.number, final.number]);
    }

    let withFour = 0;
    for (const id of people) {
      const fights = leagueBouts.filter((bout) => bout.blueId === id || bout.redId === id).sort((a, b) => a.number - b.number);
      const extra = fights.filter((bout) => bout.extraFor === id);
      const four = fights.length === 4 && people.length % 2 === 1;
      if (four) withFour++;
      if (people.length > 2 && ((!four && fights.length !== 3) || extra.length !== (four ? 1 : 0) || (four && extra[0] !== fights[3]))) report('bouts', league.id, tatami, numbersOf(fights));
      const all = own.filter((bout) => bout.blueId === id || bout.redId === id);
      for (const one of all) {
        for (const other of all) {
          if (one !== other && one.tatami === other.tatami && other.number >= one.number && other.number - one.number < 2) report('rest', league.id, one.tatami, [one.number, other.number]);
        }
      }
    }
    if (withFour > 1) report('bouts', league.id, tatami, numbersOf(leagueBouts));
  }
  return broken;
}

/** Hours of each tatami for a number of bouts of each age, before there is any plan. */
export function estimateHours(leagueSizes: { age: Age; people: number }[], tatamis: number, boutsPerHour: Record<Age, number>): { leagueBouts: number; finals: number; hoursEach: number } {
  let leagueBouts = 0;
  let finals = 0;
  let hours = 0;
  for (const { age, people } of leagueSizes) {
    const own = people > 2 ? Math.ceil((3 * people) / 2) : 0;
    const final = people > 1 ? 1 : 0;
    leagueBouts += own;
    finals += final;
    hours += (own + final) / boutsPerHour[age];
  }
  return { leagueBouts, finals, hoursEach: hours / Math.max(1, tatamis) };
}
