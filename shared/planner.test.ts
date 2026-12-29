import { describe, expect, it } from 'vitest';
import type { Age, Bout, League } from './model.ts';
import { checkPlan, estimateHours, planEvent, type Plan, type PlanInput } from './planner.ts';
import { randomFrom, shuffled } from './random.ts';
import { defaultWeights } from './weights.ts';

const boutsPerHour: Record<Age, number> = { P: 10, C: 10, J: 6.5, S: 6.5 };
const ALL_SIZES = [0, 1, 2, 3, 4, 5];
const DIVISIONS = defaultWeights().flatMap((weight) => (['A', 'B'] as const).map((level) => ({ weight, level })));

type Group = { size: number; people: number; age?: Age };
/** One league for each group, with invented people of eight clubs. */
function input(groups: Group[], tatamis: number[][], more: Partial<PlanInput> = {}): PlanInput {
  const leagues = groups.map(({ size, age = 'C' }, i): League => ({
    id: `L${i + 1}`, name: '', divisions: [`L${i + 1}`], age, sex: 'M', level: 'A', weightLabel: '', sizes: [size], seed: i + 1, tatami: null, manualOrder: [],
  }));
  const members = Object.fromEntries(groups.map(({ people }, i) =>
    [`L${i + 1}`, Array.from({ length: people }, (_, n) => ({ id: `L${i + 1}-${n + 1}`, clubId: `club${(i + n * n) % 8}` }))]));
  return { leagues, members, tatamis: tatamis.map((sizes, i) => ({ id: i + 1, sizes })), boutsPerHour, restTarget: 2, ...more };
}

/** Random divisions of the real table until there are enough people. */
function randomGroups(people: number, random: () => number, smallest = 2, largest = 20): Group[] {
  const groups: Group[] = [];
  let left = people;
  for (const { weight } of shuffled(DIVISIONS, random)) {
    if (left < 2) break;
    const count = Math.min(left, smallest + Math.floor(random() * (largest - smallest + 1)));
    groups.push({ size: weight.size, age: weight.age, people: count });
    left -= count;
  }
  return groups;
}

const planned = (plan: Plan) => {
  if (!plan.ok) throw new Error(`No plan: ${JSON.stringify(plan.problems)}`);
  return plan;
};
const problems = (plan: Plan) => (plan.ok ? [] : plan.problems);

/** Bouts of others between each two bouts of the same person, counted only from the published numbers. */
function rests(bouts: Bout[]): number[] {
  const last = new Map<string, number>();
  const found: number[] = [];
  for (const bout of [...bouts].sort((a, b) => a.tatami - b.tatami || a.number - b.number)) {
    for (const id of [bout.blueId, bout.redId].filter(Boolean)) {
      if (last.has(id)) found.push(bout.number - last.get(id)! - 1);
      last.set(id, bout.number);
    }
  }
  return found;
}

describe('a planned event', () => {
  it('keeps every hard rule in 200 random events of 50 to 600 people', () => {
    const random = randomFrom(2027);
    let equipped = 0;
    let equippedPlans = 0;
    for (let i = 0; i < 200; i++) {
      const everySize = i % 2 === 0;
      const tatamis = Array.from({ length: 6 + Math.floor(random() * 7) }, () => (everySize ? ALL_SIZES : ALL_SIZES.filter(() => random() < 0.5)));
      const event = input(randomGroups(50 + Math.floor(random() * 551), random), tatamis);
      const plan = planEvent(event);
      if (everySize) equipped++;
      if (!plan.ok) {
        expect(plan.problems, `event ${i}`).not.toEqual([]);
        continue;
      }
      if (everySize) equippedPlans++;
      expect(checkPlan(event, plan.bouts), `event ${i}`).toEqual([]);
    }
    expect(equippedPlans / equipped).toBeGreaterThanOrEqual(0.98);
  });

  it('gives good rest, short leagues and similar hours to 250 people on 7 tatamis', () => {
    const tatamis = [[0, 1], [1, 2], [1, 2], [2, 3], [2, 3], [3, 4], [3, 4, 5]];
    const event = input(randomGroups(250, randomFrom(7), 3, 12), tatamis);
    const plan = planned(planEvent(event));

    const all = rests(plan.bouts);
    expect(all.filter((rest) => rest >= 2).length / all.length).toBeGreaterThanOrEqual(0.95);
    expect(plan.tatamis.reduce((sum, tatami) => sum + tatami.shortRests, 0)).toBe(all.filter((rest) => rest < 2).length);

    const hours = plan.tatamis.map((tatami) => tatami.hours);
    expect(Math.max(...hours)).toBeLessThanOrEqual((1.25 * hours.reduce((a, b) => a + b)) / hours.length);

    // How many leagues are between their first bout and their final, on average, at each moment.
    const spans = event.leagues.map((league) => plan.bouts.filter((bout) => bout.leagueId === league.id).map((bout) => bout.number));
    const together = spans.reduce((sum, numbers) => sum + Math.max(...numbers) - Math.min(...numbers) + 1, 0) / plan.bouts.length;
    expect(together).toBeLessThanOrEqual(3);
  });

  it('uses two protector sizes at most on each tatami when all of them have everything', () => {
    const plan = planned(planEvent(input(randomGroups(250, randomFrom(11), 3, 12), Array.from({ length: 7 }, () => ALL_SIZES))));
    expect(plan.tatamis.filter((tatami) => tatami.sizes.length > 2)).toEqual([]);
  });

  it('plans 600 people in less than 10 seconds, and always in the same way', () => {
    const event = input(randomGroups(600, randomFrom(3)), Array.from({ length: 6 }, () => ALL_SIZES));
    const start = performance.now();
    const plan = planEvent(event);
    expect(performance.now() - start).toBeLessThan(10_000);
    expect(planned(plan).bouts.length).toBeGreaterThan(900);
    expect(planEvent(structuredClone(event))).toEqual(plan);
  });

  it('leaves the finalists open, except in a league of two, and marks the last bout of the person with four', () => {
    const { bouts } = planned(planEvent(input([{ size: 1, people: 5 }, { size: 1, people: 2 }, { size: 1, people: 6 }, { size: 1, people: 7 }], [[1]])));
    expect(bouts.find((bout) => bout.id === 'L1.F')).toMatchObject({ kind: 'final', blueId: '', redId: '' });
    expect(bouts.filter((bout) => bout.leagueId === 'L2')).toMatchObject([{ id: 'L2.F', kind: 'final', blueId: 'L2-1', redId: 'L2-2' }]);
    for (const [leagueId, marks] of [['L1', 1], ['L3', 0], ['L4', 1]] as const) {
      const marked = bouts.filter((bout) => bout.leagueId === leagueId && bout.extraFor);
      expect(marked).toHaveLength(marks);
      for (const { extraFor, id } of marked) {
        const own = bouts.filter((bout) => bout.blueId === extraFor || bout.redId === extraFor);
        expect(own).toHaveLength(4);
        expect(own.at(-1)!.id).toBe(id);
      }
    }
  });

  it('keeps the minimum rest on a tatami so tight that a perfect rest is impossible', () => {
    let short = 0;
    for (const people of [[3, 3, 2], [3, 3, 3], [4, 3, 2], [4, 4, 2], [3, 4, 3], [5, 3, 2]]) {
      const event = input(people.map((count) => ({ size: 1, people: count })), [[1]]);
      const plan = planned(planEvent(event));
      expect(checkPlan(event, plan.bouts)).toEqual([]);
      expect(Math.min(...rests(plan.bouts))).toBeGreaterThanOrEqual(1);
      short += plan.tatamis[0]!.shortRests;
    }
    expect(short).toBeGreaterThan(0); // Otherwise these events are not tight, and this proves nothing.
  });

  it('puts a league where Steve wants it', () => {
    const event = input(Array.from({ length: 12 }, () => ({ size: 2, people: 6 })), [[2], [2], [2]], { fixed: { L1: 3, L2: 3, L3: 1 } });
    const plan = planned(planEvent(event));
    expect(checkPlan(event, plan.bouts)).toEqual([]);
    expect(plan.tatamis.find((tatami) => tatami.tatami === 3)!.leagueIds).toEqual(expect.arrayContaining(['L1', 'L2']));
    expect(plan.tatamis.find((tatami) => tatami.tatami === 1)!.leagueIds).toContain('L3');
  });
});

describe('an event that cannot be planned', () => {
  it('names every league with too few people, without its size, or fixed where its size is missing', () => {
    const event = input([{ size: 1, people: 1 }, { size: 5, people: 6 }, { size: 2, people: 6 }, { size: 1, people: 6 }, { size: 1, people: 6 }, { size: 1, people: 6 }], [[1], [1, 2]], { fixed: { L3: 1 } });
    expect(problems(planEvent(event))).toEqual(expect.arrayContaining([
      { kind: 'too-few', leagueId: 'L1' },
      { kind: 'no-tatami-with-size', leagueId: 'L2', sizes: [5] },
      { kind: 'fixed-without-size', leagueId: 'L3', tatami: 1 },
    ]));
  });

  it('mixes a small league by itself, and when it may not, says which leagues would solve it', () => {
    const groups = [{ size: 5, people: 3 }, ...Array.from({ length: 7 }, () => ({ size: 4, people: 5 }))];
    const free = input(groups, [[4], [4, 5]]);
    expect(checkPlan(free, planned(planEvent(free)).bouts)).toEqual([]);

    const fixed = Object.fromEntries(groups.slice(1).map((_, i) => [`L${i + 2}`, 1]));
    const [problem, ...others] = problems(planEvent({ ...free, fixed }));
    expect(others).toEqual([]);
    expect(problem).toMatchObject({ kind: 'needs-company', leagueId: 'L1', tatami: 2 });
    const mixWith = problem?.kind === 'needs-company' ? problem.mixWith : [];
    expect(mixWith.length).toBeGreaterThan(0);
    // The advice works: with those leagues on the tatami there is a plan.
    const advised = { ...free, fixed: { ...fixed, ...Object.fromEntries(mixWith.map((id) => [id, 2])) } };
    expect(checkPlan(advised, planned(planEvent(advised)).bouts)).toEqual([]);
  });

  it('says that nobody can keep a league company', () => {
    const event = input([{ size: 5, people: 3 }, ...Array.from({ length: 4 }, () => ({ size: 1, people: 6 }))], [[1], [5]]);
    expect(problems(planEvent(event))).toEqual([{ kind: 'needs-company', leagueId: 'L1', tatami: 2, mixWith: [] }]);
  });
});

describe('the check of a plan', () => {
  const event = input([3, 4, 5, 6, 7, 2, 8, 9].map((people) => ({ size: 1, people })), [[1], [1, 2]]);
  const good = () => structuredClone(planned(planEvent(event)).bouts);
  const broken = (change: (bouts: Bout[]) => Bout[] | void) => {
    const bouts = good();
    return new Set(checkPlan(event, change(bouts) ?? bouts).map((found) => found.rule));
  };
  const swap = (a: Bout, b: Bout) => ([a.number, b.number] = [b.number, a.number]);

  it('finds two bouts that were swapped', () => {
    expect(broken(() => {})).toEqual(new Set());
    expect(broken((bouts) => {
      const final = bouts.find((bout) => bout.id === 'L5.F')!;
      swap(final, bouts.find((bout) => bout.leagueId === 'L5')!);
    })).toContain('final-order');
    expect(broken((bouts) => {
      const [first, second] = bouts.filter((bout) => bout.leagueId === 'L1');
      swap(second!, bouts.find((bout) => bout.tatami === first!.tatami && Math.abs(bout.number - first!.number) === 1)!);
    })).toContain('rest');
  });

  it('finds a missing bout, a repeated number, another tatami, a missing size and a wrong rival', () => {
    expect(broken((bouts) => bouts.filter((bout) => bout.id !== 'L4.2'))).toEqual(new Set(['bouts', 'numbers']));
    expect(broken((bouts) => bouts.filter((bout) => bout.id !== 'L4.F'))).toContain('bouts');
    expect(broken((bouts) => { bouts[4]!.number = bouts[3]!.number; })).toContain('numbers');
    expect(broken((bouts) => { bouts[0]!.tatami = 3 - bouts[0]!.tatami; })).toContain('one-tatami');
    expect(broken((bouts) => { bouts.find((bout) => bout.id === 'L4.1')!.blueId = 'L5-1'; })).toContain('bouts');
    expect(checkPlan({ ...event, tatamis: [{ id: 1, sizes: [2] }, { id: 2, sizes: [1] }] }, good()).map((found) => found.rule)).toContain('size');
  });
});

it('estimates the hours of each tatami from the entries', () => {
  const sizes = [{ age: 'C', people: 10 }, { age: 'S', people: 5 }, { age: 'J', people: 2 }, { age: 'C', people: 1 }] as const;
  expect(estimateHours([...sizes], 2, boutsPerHour)).toEqual({ leagueBouts: 23, finals: 3, hoursEach: expect.closeTo((16 / 10 + 10 / 6.5) / 2, 6) });
});
