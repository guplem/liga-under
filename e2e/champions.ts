// The champions calculated again, with other code: only from what was typed at the tables and who was absent.
import type { Bout, League, Round } from '../shared/model.ts';

interface Input { leagues: League[]; people: { id: string; leagueId: string; absent: boolean }[]; bouts: Bout[]; typed: Map<string, { blueId: string; redId: string; rounds: Round[] }> }

export function championsAgain({ leagues, people, bouts, typed }: Input): Record<string, string> {
  const away = new Set(people.filter((person) => person.absent).map((person) => person.id));
  const champions: Record<string, string> = {};
  for (const league of leagues) {
    const score: Record<string, [won: number, difference: number, scored: number]> = {};
    for (const person of people) if (person.leagueId === league.id) score[person.id] = [0, 0, 0];
    // Of two absent people, who fought later, or everything that could be fought, was there for this bout.
    const mine = (id: string, but: Bout) => bouts.filter((one) => one.leagueId === league.id && one.kind === 'league' && one !== but && [one.blueId, one.redId].includes(id));
    const stayed = (id: string, but: Bout) => {
      const [done, left] = [mine(id, but).filter((one) => typed.has(one.id)), mine(id, but).filter((one) => !typed.has(one.id))];
      return done.some((one) => one.number > but.number) || (done.length > 0 && left.every((one) => away.has(one.blueId) && away.has(one.redId)));
    };
    const met: Record<string, number> = {}; // "a>b": rounds that a won against b
    let final: Bout | undefined;
    for (const bout of bouts) {
      if (bout.leagueId !== league.id) continue;
      if (bout.kind === 'final') { final = bout; continue; }
      const result = typed.get(bout.id);
      const sides = [[bout.blueId, bout.redId, 'blue', 'red'], [bout.redId, bout.blueId, 'red', 'blue']] as const;
      for (const [me, rival, mine, other] of sides) {
        let won = 0;
        let difference = 0;
        let scored = 0;
        if (result) {
          for (const round of result.rounds) {
            const winner = round.winner ?? (round[mine] > round[other] ? mine : other);
            if (winner === mine) won += 1;
            difference += round[mine] - round[other];
            scored += round[mine];
          }
        } else if (away.has(rival) && (!away.has(me) || (stayed(me, bout) && !stayed(rival, bout)))) won = 2;
        met[`${me}>${rival}`] = (met[`${me}>${rival}`] ?? 0) + won;
        if (bout.extraFor === me) continue;
        const total = score[me]!;
        total[0] += won;
        total[1] += difference;
        total[2] += scored;
      }
    }
    const ids = Object.keys(score);
    const level = (a: string, b: string) => score[a]!.join() === score[b]!.join();
    ids.sort((a, b) => {
      for (const i of [0, 1, 2]) if (score[a]![i] !== score[b]![i]) return score[b]![i]! - score[a]![i]!;
      const block = ids.filter((id) => level(id, a));
      if (block.length === 2 && met[`${a}>${b}`] !== undefined && met[`${a}>${b}`] !== met[`${b}>${a}`]) return met[`${b}>${a}`]! - met[`${a}>${b}`]!;
      return league.manualOrder.indexOf(a) - league.manualOrder.indexOf(b);
    });
    const [first, second] = ids.length === 2 ? [final!.blueId, final!.redId] : [ids[0]!, ids[1]!];
    const fought = typed.get(final!.id);
    if (fought) {
      const blue = fought.rounds.filter((round) => (round.winner ?? (round.blue > round.red ? 'blue' : 'red')) === 'blue').length;
      champions[league.id] = blue >= 2 ? fought.blueId : fought.redId;
      if (new Set([first, second, fought.blueId, fought.redId]).size !== 2) champions[league.id] = `wrong finalists in ${league.id}`;
    } else if (away.has(first!) !== away.has(second!)) champions[league.id] = away.has(first!) ? second! : first!;
  }
  return champions;
}
