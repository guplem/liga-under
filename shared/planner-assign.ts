import { missingCompany } from './planner-order.ts';
import { randomFrom } from './random.ts';

export interface Load { people: number; hours: number; sizes: number[]; /** Indexes of the tatamis where it may go. Never empty. */ options: number[] }

/** Cost of one missing bout of company, and of each protector size after the second. Hours count squared. */
const COMPANY = 1000;
const EXTRA_SIZE = 150;
const EXTRA_HOUR = 40;
const STEPS = 8000;

/**
 * Chooses the tatami of each league: first the minimum rest must be possible, then two protector
 * sizes for each tatami, then similar hours. It moves and exchanges leagues, and accepts a worse
 * state less and less often. Returns the tatami index of each league.
 */
export function assignLeagues(leagues: readonly Load[], tatamis: number, seed: number): number[] {
  const random = randomFrom(seed);
  const pick = (count: number) => Math.floor(random() * count);
  const sizeBits = [...new Set(leagues.flatMap((league) => league.sizes))];
  const sizesOf = leagues.map((league) => league.sizes.map((size) => sizeBits.indexOf(size)));
  const hoursOfSize = new Array<number>(sizeBits.length);
  const masks = leagues.map((_, i) => sizesOf[i]!.reduce((mask, size) => mask | (1 << size), 0));
  const place = leagues.map((league) => league.options[pick(league.options.length)]!);
  const on = Array.from({ length: tatamis }, (_, tatami) => leagues.flatMap((_, i) => (place[i] === tatami ? [i] : [])));
  const free = leagues.flatMap((league, i) => (league.options.length > 1 ? [i] : []));

  const costOf = (list: readonly number[]): number => {
    let hours = 0;
    hoursOfSize.fill(0);
    for (const i of list) {
      hours += leagues[i]!.hours;
      for (const size of sizesOf[i]!) hoursOfSize[size]! += leagues[i]!.hours;
    }
    let sizes = 0;
    let first = 0;
    let second = 0;
    let all = 0;
    for (const own of hoursOfSize) {
      if (own > 0) sizes++;
      all += own;
      if (own > first) [first, second] = [own, first];
      else if (own > second) second = own;
    }
    // The hours outside the two main sizes show the way to get rid of the others.
    const extra = EXTRA_SIZE * Math.max(0, sizes - 2) + EXTRA_HOUR * (all - first - second);
    return hours * hours + extra + COMPANY * missingCompany(list.map((i) => leagues[i]!.people));
  };
  const costs = on.map(costOf);
  let cost = costs.reduce((a, b) => a + b, 0);
  let best = [...place];
  let bestCost = cost;
  if (free.length === 0) return best;

  for (let step = 0; step < STEPS; step++) {
    const heat = 400 * (1 - step / STEPS) ** 4;
    const league = free[pick(free.length)]!;
    const from = place[league]!;
    const to = leagues[league]!.options[pick(leagues[league]!.options.length)]!;
    if (from === to) continue;
    const moves: [league: number, to: number][] = [[league, to]];
    const kind = random();
    const back = on[to]!.filter((other) => leagues[other]!.options.includes(from));
    // An exchange, or a group: a tatami needs three leagues, so filling or emptying one is a single step.
    if (kind < 0.5 && back.length > 0) moves.push([back[pick(back.length)]!, from]);
    else if (kind > 0.75) {
      const friends = on[from]!.filter((other) => other !== league && leagues[other]!.options.includes(to));
      const group = kind > 0.95 ? friends.length : 2;
      // The ones of the same size first.
      friends.sort((a, b) => Number(masks[b] === masks[league]) - Number(masks[a] === masks[league]) || a - b);
      for (const other of friends.slice(0, group)) moves.push([other, to]);
    }

    const moved = new Set(moves.map(([i]) => i));
    const nextFrom = [...on[from]!.filter((i) => !moved.has(i)), ...moves.flatMap(([i, target]) => (target === from ? [i] : []))];
    const nextTo = [...on[to]!.filter((i) => !moved.has(i)), ...moves.flatMap(([i, target]) => (target === to ? [i] : []))];
    const costFrom = costOf(nextFrom);
    const costTo = costOf(nextTo);
    const change = costFrom + costTo - costs[from]! - costs[to]!;
    if (change > heat * random()) continue;
    for (const [i, target] of moves) place[i] = target;
    on[from] = nextFrom;
    on[to] = nextTo;
    costs[from] = costFrom;
    costs[to] = costTo;
    cost += change;
    if (cost < bestCost - 1e-6) {
      bestCost = cost;
      best = [...place];
    }
  }
  return best;
}
