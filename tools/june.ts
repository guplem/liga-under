// Compares the new points with the first edition: all its groups must keep their order.
// It reads the public results of June 2026 now, stores nothing and prints no name.
import { parseCsv } from '../shared/csv.ts';
import type { EffectiveBout, Side } from '../shared/model.ts';
import { rankLeague } from '../shared/ranking.ts';
import { outcome, roundWinner } from '../shared/results.ts';
import { groupBy } from '../shared/effective.ts';

const SITE = 'https://triunitystudios.com/web-projects/liga-under-tkd/';
const sheetId = /sheetId:\s*"([^"]+)"/.exec(await (await fetch(`${SITE}config.js`)).text())?.[1];
if (!sheetId) throw new Error('The first edition does not say its Sheet');
async function tab(name: string): Promise<Record<string, string>[]> {
  const answer = await fetch(`https://docs.google.com/spreadsheets/d/${sheetId}/gviz/tq?tqx=out:csv&headers=1&sheet=${name}`);
  const [headers = [], ...rows] = parseCsv(await answer.text());
  return rows.map((row) => Object.fromEntries(headers.map((header, i) => [header, (row[i] ?? '').trim()])));
}
const [players, combats] = await Promise.all([tab('Players'), tab('Combats')]);
const groupOf = new Map(players.filter((row) => row['Player ID'] && row['Group ID']).map((row) => [row['Player ID']!, row['Group ID']!]));
const side = (text = ''): Side | null => (text.toLowerCase() === 'red' ? 'red' : text.toLowerCase() === 'blue' ? 'blue' : null);

let undecided = 0;
const bouts = combats.flatMap((row, i): EffectiveBout[] => {
  if (row.Status !== 'Finished') return [];
  const rounds = [1, 2].map((n) => ({ blue: Number(row[`R${n} Blue`]), red: Number(row[`R${n} Red`]), winner: side(row[`R${n} Winner`]) }));
  if (rounds.some((round) => roundWinner(round) === null)) { undecided += 1; return []; } // June ignored it too.
  return [{ id: String(i), leagueId: groupOf.get(row['Red ID']!) ?? '', kind: 'league', tatami: 1, number: i, blueId: row['Blue ID']!, redId: row['Red ID']!, extraFor: '', status: 'finished', rounds, origin: '', updatedAt: '', walkover: false, ...outcome(rounds) }];
});

/** The rule of June: 3 points for 2-0, 1 for 1-1, then difference, points scored, direct bouts and id. */
function june(members: string[], own: EffectiveBout[]): string[] {
  const points = (id: string, list: EffectiveBout[]) => list.reduce((sum, bout) => sum + (bout.winner === null ? 1 : (bout.winner === 'blue' ? bout.blueId : bout.redId) === id ? 3 : 0), 0);
  const score = new Map(members.map((id) => {
    const mine = own.filter((bout) => bout.blueId === id || bout.redId === id);
    const totals = mine.map((bout) => { const o = outcome(bout.rounds); return bout.blueId === id ? [o.bluePoints, o.redPoints] : [o.redPoints, o.bluePoints]; });
    const scored = totals.reduce((sum, [a]) => sum + a!, 0);
    return [id, [points(id, mine), scored - totals.reduce((sum, [, b]) => sum + b!, 0), scored] as const];
  }));
  return [...members].sort((a, b) => {
    const [x, y] = [score.get(a)!, score.get(b)!];
    const direct = own.filter((bout) => [bout.blueId, bout.redId].includes(a) && [bout.blueId, bout.redId].includes(b));
    return y[0] - x[0] || y[1] - x[1] || y[2] - x[2] || points(b, direct) - points(a, direct) || a.localeCompare(b);
  });
}

const groups = groupBy([...groupOf.keys()], (id) => groupOf.get(id)!);
const boutsOf = groupBy(bouts, (bout) => bout.leagueId);
const changed = [...groups].filter(([group, members]) => {
  const own = boutsOf.get(group) ?? [];
  return rankLeague(members, own, []).map((row) => row.competitorId).join() !== june(members, own).join();
});
console.log(`${groups.size} groups, ${bouts.length} decided bouts, ${undecided} undecided. Groups with another order: ${changed.length}.`);
if (groups.size < 60 || bouts.length < 360) throw new Error('The results of June are not complete');
if (changed.length > 0) throw new Error(`Another order in ${changed.map(([group]) => group).join(', ')}`);
