import { randomFrom } from './random.ts';

/** A league, ready to be ordered: its people are 0..people-1. */
export interface Work { id: string; people: number; pairs: [number, number][] }
/** One bout of the order. `pair` is an index of `pairs`, or -1 for the final. */
export interface Slot { league: number; pair: number }
export interface Order { slots: Slot[]; shortRests: number; cost: number }

/** Smallest distance between two bouts of the same person, and between the last league bout and its final. */
const PERSON_GAP = 2;
const FINAL_GAP = 3;
const ENOUGH_TRIES = 12;
const MOST_TRIES = 60;
/** When no try has worked yet, there is no plan at all: it is worth much more time. */
const DESPERATE_TRIES = 1500;

/**
 * Bouts of other leagues that are missing for the minimum rest. The last league bout of the day
 * needs two finals of other leagues behind it, and three or four people alone cannot alternate.
 */
export function missingCompany(peopleOfLeagues: readonly number[]): number {
  const withLeagueBouts = peopleOfLeagues.filter((people) => people > 2);
  const onlyFinal = peopleOfLeagues.length - withLeagueBouts.length;
  if (withLeagueBouts.length === 0) return 0;
  if (withLeagueBouts.length > 1) return Math.max(0, 3 - peopleOfLeagues.length);
  const needed = withLeagueBouts[0] === 3 ? 6 : withLeagueBouts[0] === 4 ? 4 : 2;
  return Math.max(0, needed - onlyFinal);
}

/**
 * Orders the bouts of one tatami. It builds the day from its end to its start, because the end is
 * the hard part: three finals must be waiting behind the last league bouts. Each try makes
 * different choices, and the best one stays. `null` when no try keeps the minimum rest.
 */
export function orderTatami(leagues: readonly Work[], restTarget: number, seed: number): Order | null {
  const random = randomFrom(seed);
  let best: Order | null = null;
  let rested = 0;
  for (let turn = 0; turn < (best ? MOST_TRIES : DESPERATE_TRIES); turn++) {
    if (best?.shortRests === 0 && ++rested > ENOUGH_TRIES) break;
    const found = tryOrder(leagues, Math.max(PERSON_GAP, restTarget + 1), random, turn >= ENOUGH_TRIES, best?.cost ?? Infinity);
    if (found) best = found;
  }
  return best;
}

interface Candidate { from: Open; at: number; score: number; short: number }
interface Open { league: number; final: number; left: number[]; last: number[]; bouts: number[] }

/** One try. It gives up as soon as it is not better than `limit`. A `bold` try mixes more leagues and saves the lone finals. */
function tryOrder(leagues: readonly Work[], gap: number, random: () => number, bold: boolean, limit: number): Order | null {
  const pending: number[] = [];
  const onlyFinal: number[] = [];
  leagues.forEach((league, index) => (league.people > 2 ? pending : onlyFinal).push(index));
  const together = bold ? 2 + Math.floor(random() ** 2 * 5) : random() < 0.7 ? 2 : 3;
  const saveFinals = bold && random() < 0.5;
  const oldestFirst = random() * 3;
  const longestFirst = random() * 2;
  const noise = random();
  const finalGap = Math.max(FINAL_GAP, gap);

  const slots: Slot[] = [];
  const open: Open[] = [];
  const total = leagues.reduce((sum, league) => sum + league.pairs.length + 1, 0);
  let shortRests = 0;
  let cost = 0;
  while (slots.length < total) {
    const now = slots.length;
    let good: Candidate | null = null;
    let poor: Candidate | null = null;
    for (const [age, from] of open.entries()) {
      const { pairs } = leagues[from.league]!;
      if (now - from.final < FINAL_GAP) continue;
      const people = from.left.length;
      const pace = Math.max(1, gap / Math.max(1, Math.min(gap, Math.floor((people - 1) / 2))));
      const mostLeft = people === 3 ? from.bouts.length : Math.max(...from.left);
      const length = Math.max(from.bouts.length * pace, mostLeft * gap);
      // Without a bout now, this league would not fit in the rest of the day.
      const urgent = mostLeft * PERSON_GAP > total - now;
      const priority = longestFirst * (length / 10) - oldestFirst * age + (urgent ? 1000 : 0);
      for (const [at, pair] of from.bouts.entries()) {
        const [a, b] = pairs[pair]!;
        const restA = now - from.last[a]!;
        const restB = now - from.last[b]!;
        if (restA < PERSON_GAP || restB < PERSON_GAP) continue;
        const short = (restA < gap ? 1 : 0) + (restB < gap ? 1 : 0);
        const early = now - from.final < finalGap ? 1 : 0;
        const score = priority + from.left[a]! + from.left[b]! + Math.min(restA + restB, 40) / 40 + noise * random();
        if (short + early === 0 || urgent) {
          if (!good || score > good.score) good = { from, at, score, short };
        } else if (!poor || short < poor.short || (short === poor.short && score > poor.score)) poor = { from, at, score, short };
      }
    }

    const choice = open.length < together && pending.length > 0 ? null : good;
    if (choice) take(choice);
    else if (pending.length > 0 && (open.length < together || onlyFinal.length === 0)) start();
    else if (onlyFinal.length > 0 && !good && !(saveFinals && poor)) slots.push({ league: onlyFinal.pop()!, pair: -1 });
    else if (pending.length > 0) start();
    else if (good ?? poor) take((good ?? poor)!);
    else return null;
    // Each moment costs one for each open league, and much more from the fourth.
    cost += open.length + 5 * Math.max(0, open.length - 3);
    if (cost >= limit) return null;
    for (let i = open.length - 1; i >= 0; i--) if (open[i]!.bouts.length === 0) open.splice(i, 1);
  }
  return { slots: slots.reverse(), shortRests, cost };

  function start() {
    const [league] = pending.splice(Math.floor(random() * pending.length), 1) as [number];
    const { people, pairs } = leagues[league]!;
    const left = new Array<number>(people).fill(0);
    for (const [a, b] of pairs) {
      left[a]! += 1;
      left[b]! += 1;
    }
    open.push({ league, final: slots.length, left, last: new Array<number>(people).fill(-100), bouts: pairs.map((_, i) => i) });
    slots.push({ league, pair: -1 });
  }

  function take({ from, at, short }: Candidate) {
    shortRests += short;
    cost += short * 1000;
    const pair = from.bouts[at]!;
    from.bouts[at] = from.bouts.at(-1)!;
    from.bouts.pop();
    for (const person of leagues[from.league]!.pairs[pair]!) {
      from.left[person]! -= 1;
      from.last[person] = slots.length;
    }
    slots.push({ league: from.league, pair });
  }
}
