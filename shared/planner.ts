import type { Age, Bout, League, Tatami } from './model.ts';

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

/** Assigns each league to a tatami and orders all the bouts. Bout ids are "<league id>.<n>" and "<league id>.F". */
export declare function planEvent(input: PlanInput): Plan;

/** An independent check of the hard rules. An empty list means that the plan can be published. */
export declare function checkPlan(input: PlanInput, bouts: readonly Bout[]): BrokenRule[];

/** Hours of each tatami for a number of bouts of each age, before there is any plan. */
export declare function estimateHours(leagueSizes: { age: Age; people: number }[], tatamis: number, boutsPerHour: Record<Age, number>): { leagueBouts: number; finals: number; hoursEach: number };
