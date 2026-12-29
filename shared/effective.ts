import type { Bout, Competitor, EffectiveBout, League } from './model.ts';
import { rankLeague, type TableRow } from './ranking.ts';
import { outcome } from './results.ts';

export interface LeagueResult {
  table: TableRow[];
  /** Every league bout is decided. */
  complete: boolean;
  /** A tie that only Steve can break, and that decides a finalist or the bronze. */
  tie: { decides: 'final' | 'bronze'; competitorIds: string[] } | null;
  /** A correction changed who should be in a final that already started. */
  finalistsChanged: boolean;
  champion: string | null; silver: string | null; bronze: string | null;
}

export interface ResolvedEvent { bouts: EffectiveBout[]; leagues: Map<string, LeagueResult> }

/**
 * Applies the absences and fills the finals. It reads what is stored and changes nothing,
 * so an absence or a correction can always be undone.
 */
export function resolveEvent(state: { leagues: readonly League[]; competitors: readonly Competitor[]; bouts: readonly Bout[] }): ResolvedEvent {
  const absent = new Set(state.competitors.filter((person) => person.absent).map((person) => person.id));
  const effective = new Map<string, EffectiveBout>();
  const members = groupBy(state.competitors, (person) => person.leagueId);
  const boutsOf = groupBy(state.bouts, (bout) => bout.leagueId);
  const leagues = new Map<string, LeagueResult>();

  for (const league of state.leagues) {
    const stored = boutsOf.get(league.id) ?? [];
    const own = stored.filter((bout) => bout.kind === 'league');
    const leagueBouts = own.map((bout) => applyAbsence(bout, absent, own));
    for (const bout of leagueBouts) effective.set(bout.id, bout);
    const table = rankLeague((members.get(league.id) ?? []).map((person) => person.id), leagueBouts, league.manualOrder);
    const result: LeagueResult = {
      table, complete: leagueBouts.every((bout) => bout.status === 'finished'), tie: null, finalistsChanged: false, champion: null, silver: null, bronze: null,
    };
    leagues.set(league.id, result);
    const direct = leagueBouts.length === 0; // A league of 2 is only its final, with the rivals already known.
    if (result.complete && !direct) {
      result.tie = findTie(table);
      if (!result.tie) result.bronze = table[2]?.competitorId ?? null;
    }

    const final = stored.find((bout) => bout.kind === 'final');
    if (!final) continue;
    let filled = final;
    if (!direct) {
      const known = result.complete && result.tie?.decides !== 'final' && table.length >= 2;
      const [first, second] = known ? [table[0]!.competitorId, table[1]!.competitorId] : ['', ''];
      if (final.status === 'scheduled') filled = { ...final, blueId: first, redId: second };
      else result.finalistsChanged = !known || [first, second].sort().join() !== [final.blueId, final.redId].sort().join();
    }
    const decided = applyAbsence(filled, absent);
    effective.set(final.id, decided);
    if (decided.status === 'finished' && decided.winner) {
      result.champion = decided.winner === 'blue' ? decided.blueId : decided.redId;
      result.silver = decided.winner === 'blue' ? decided.redId : decided.blueId;
    }
  }
  return { bouts: state.bouts.map((bout) => effective.get(bout.id) ?? applyAbsence(bout, absent)), leagues };
}

/**
 * Two absent rivals can have left at different moments. Who was still there when the bout had its turn wins it: they
 * fought a later bout, or everything in the league that could be fought. So marking a finalist as absent after the
 * league never takes back a win, and never changes who is in the final.
 */
function wasThere(id: string, bout: Bout, league: readonly Bout[], absent: ReadonlySet<string>): boolean {
  const others = league.filter((other) => other.id !== bout.id && (other.blueId === id || other.redId === id));
  const fought = others.filter((other) => other.status === 'finished' && !('walkover' in other && other.walkover));
  return fought.some((other) => other.number > bout.number)
    || (fought.length > 0 && others.every((other) => fought.includes(other) || absent.has(other.blueId === id ? other.redId : other.blueId)));
}

function applyAbsence(bout: Bout | EffectiveBout, absent: ReadonlySet<string>, league: readonly Bout[] = []): EffectiveBout {
  if ('walkover' in bout && bout.walkover) return bout; // Read from the public Sheet, where it is already applied.
  const blueAway = absent.has(bout.blueId);
  const redAway = absent.has(bout.redId);
  if (bout.status !== 'finished' && bout.blueId && bout.redId && (blueAway || redAway)) {
    const lost = (id: string, away: boolean) => away && !(blueAway && redAway && wasThere(id, bout, league, absent));
    const [blueLost, redLost] = [lost(bout.blueId, blueAway), lost(bout.redId, redAway)];
    const winner = blueLost === redLost ? null : blueLost ? 'red' : 'blue';
    return { ...bout, status: 'finished', rounds: [], walkover: true, winner, blueWins: winner === 'blue' ? 2 : 0, redWins: winner === 'red' ? 2 : 0 };
  }
  const { blueWins, redWins, winner } = outcome(bout.status === 'finished' ? bout.rounds : []);
  return { ...bout, walkover: false, blueWins, redWins, winner };
}

/** Only the ties across a border matter: second and third for the final, third and fourth for the bronze. */
function findTie(table: TableRow[]): LeagueResult['tie'] {
  const block = (index: number): string[] => {
    const same = (a: TableRow, b: TableRow) => a.tied && b.tied && a.roundsWon === b.roundsWon && a.diff === b.diff && a.pointsFor === b.pointsFor;
    let from = index;
    while (from > 0 && same(table[from - 1]!, table[index]!)) from -= 1;
    let to = index;
    while (to + 1 < table.length && same(table[to + 1]!, table[index]!)) to += 1;
    return table.slice(from, to + 1).map((row) => row.competitorId);
  };
  for (const [border, decides] of [[1, 'final'], [2, 'bronze']] as const) {
    const ids = table[border + 1] ? block(border) : [];
    if (ids.includes(table[border + 1]?.competitorId ?? '')) return { decides, competitorIds: ids };
  }
  return null;
}

export function groupBy<T>(items: readonly T[], key: (item: T) => string): Map<string, T[]> {
  const map = new Map<string, T[]>();
  for (const item of items) {
    const list = map.get(key(item));
    if (list) list.push(item);
    else map.set(key(item), [item]);
  }
  return map;
}
