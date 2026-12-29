import type { EffectiveBout } from './model.ts';
import { outcome } from './results.ts';

export interface TableRow {
  competitorId: string; rank: number;
  played: number; won: number; drawn: number; lost: number;
  /** League points: one for each round won. */
  roundsWon: number;
  pointsFor: number; pointsAgainst: number; diff: number;
  /** Level with a neighbour in everything: only Steve can decide the order. */
  tied: boolean;
}

/**
 * The table of one league. Order: rounds won, point difference, points scored, direct bout, Steve's decision.
 * Finals never count. The extra bout of an odd league counts only for the rival.
 */
export function rankLeague(members: readonly string[], bouts: readonly EffectiveBout[], manualOrder: readonly string[]): TableRow[] {
  const finished = bouts.filter((bout) => bout.kind === 'league' && bout.status === 'finished');
  const rows = [...members].sort().map((competitorId): TableRow => {
    const row: TableRow = { competitorId, rank: 0, played: 0, won: 0, drawn: 0, lost: 0, roundsWon: 0, pointsFor: 0, pointsAgainst: 0, diff: 0, tied: false };
    for (const bout of finished) {
      if (bout.extraFor === competitorId || (bout.blueId !== competitorId && bout.redId !== competitorId)) continue;
      const isBlue = bout.blueId === competitorId;
      const { bluePoints, redPoints } = outcome(bout.rounds);
      const [own, other] = isBlue ? [bout.blueWins, bout.redWins] : [bout.redWins, bout.blueWins];
      row.played += 1;
      row.roundsWon += own;
      row.pointsFor += isBlue ? bluePoints : redPoints;
      row.pointsAgainst += isBlue ? redPoints : bluePoints;
      if (own > other) row.won += 1;
      else if (own < other || bout.winner === null && bout.walkover) row.lost += 1;
      else row.drawn += 1;
    }
    row.diff = row.pointsFor - row.pointsAgainst;
    return row;
  });

  const byScore = (a: TableRow, b: TableRow) => b.roundsWon - a.roundsWon || b.diff - a.diff || b.pointsFor - a.pointsFor;
  rows.sort(byScore);
  const table = groups(rows, (a, b) => byScore(a, b) === 0).flatMap((level) => breakTie(level, finished, manualOrder));
  table.forEach((row, index) => (row.rank = index + 1));
  return table;
}

function groups<T>(sorted: T[], same: (a: T, b: T) => boolean): T[][] {
  const result: T[][] = [];
  for (const item of sorted) {
    const last = result.at(-1);
    if (last && same(last[0]!, item)) last.push(item);
    else result.push([item]);
  }
  return result;
}

function breakTie(level: TableRow[], finished: readonly EffectiveBout[], manualOrder: readonly string[]): TableRow[] {
  if (level.length === 1) return level;
  const names = new Set(level.map((row) => row.competitorId));
  const direct = finished.filter((bout) => names.has(bout.blueId) && names.has(bout.redId));
  const pairs = new Set(direct.map((bout) => [bout.blueId, bout.redId].sort().join()));
  const wins = (id: string) => direct.reduce((sum, bout) => sum + (bout.blueId === id ? bout.blueWins : bout.redId === id ? bout.redWins : 0), 0);
  // The direct bouts are fair only when everybody in the tie met.
  const everybodyMet = pairs.size === (level.length * (level.length - 1)) / 2;
  const score = new Map(level.map((row) => [row.competitorId, everybodyMet ? wins(row.competitorId) : 0]));
  const sorted = [...level].sort((a, b) => score.get(b.competitorId)! - score.get(a.competitorId)!);
  return groups(sorted, (a, b) => score.get(a.competitorId) === score.get(b.competitorId)).flatMap((still) => {
    if (still.length === 1) return still;
    if (still.length < level.length) return breakTie(still, finished, manualOrder);
    if (still.every((row) => manualOrder.includes(row.competitorId))) {
      return [...still].sort((a, b) => manualOrder.indexOf(a.competitorId) - manualOrder.indexOf(b.competitorId));
    }
    still.forEach((row) => (row.tied = true));
    return still;
  });
}
