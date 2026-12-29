import { LEAGUE_ROUNDS, type BoutKind, type Round, type Side } from './model.ts';

/** The chosen winner always decides a round. Without one, more points win. Null means undecided. */
export function roundWinner(round: Round): Side | null {
  if (round.winner) return round.winner;
  if (round.blue === round.red) return null;
  return round.blue > round.red ? 'blue' : 'red';
}

export interface Outcome { blueWins: number; redWins: number; bluePoints: number; redPoints: number; winner: Side | null }

export function outcome(rounds: readonly Round[]): Outcome {
  const total: Outcome = { blueWins: 0, redWins: 0, bluePoints: 0, redPoints: 0, winner: null };
  for (const round of rounds) {
    const winner = roundWinner(round);
    if (winner === 'blue') total.blueWins += 1;
    if (winner === 'red') total.redWins += 1;
    total.bluePoints += round.blue;
    total.redPoints += round.red;
  }
  if (total.blueWins !== total.redWins) total.winner = total.blueWins > total.redWins ? 'blue' : 'red';
  return total;
}

export type ResultProblem = 'choose-winner' | 'missing-round' | 'round-not-fought' | 'bad-points';
export type ResultCheck = { ok: true } | { ok: false; problem: ResultProblem; round: number };

/** Says if a result can be saved. The page and the script both use it, so an undecided round never gets in. */
export function checkResult(kind: BoutKind, rounds: readonly Round[]): ResultCheck {
  for (const [index, round] of rounds.entries()) {
    if (![round.blue, round.red].every((points) => Number.isInteger(points) && points >= 0 && points <= 99)) {
      return { ok: false, problem: 'bad-points', round: index + 1 };
    }
    if (roundWinner(round) === null) return { ok: false, problem: 'choose-winner', round: index + 1 };
  }
  const { blueWins, redWins } = outcome(rounds.slice(0, LEAGUE_ROUNDS));
  const needed = kind === 'final' && blueWins === 1 && redWins === 1 ? 3 : LEAGUE_ROUNDS;
  if (rounds.length < needed) return { ok: false, problem: 'missing-round', round: rounds.length + 1 };
  if (rounds.length > needed) return { ok: false, problem: 'round-not-fought', round: needed + 1 };
  return { ok: true };
}
