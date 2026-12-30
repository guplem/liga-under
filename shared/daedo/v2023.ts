import type { Round, Side, SideStats } from '../model.ts';
import type { DaedoFormat, DaedoWarning } from './types.ts';

type Row = (column: string) => string;

/** Some column names are repeated: the first occurrence is read. */
function rowsOf(table: string[][]): Row[] {
  const [header = [], ...rows] = table;
  return rows.map((cells) => (column: string) => (cells[header.indexOf(column)] ?? '').trim());
}

const QUARTER = 15 * 60000;

/** "18/02/2023 09:10:04:255", local time read as if it were UTC. */
function localTime(text: string): number {
  const parts = /^(\d\d)\/(\d\d)\/(\d{4})\D(\d\d):(\d\d):(\d\d):(\d{3})$/.exec(text);
  if (!parts) return NaN;
  const [, day, month, year, hour, minute, second, milli] = parts.map(Number) as [number, number, number, number, number, number, number, number];
  return Date.UTC(year, month - 1, day, hour, minute, second, milli);
}

/**
 * The items file has no bout number, so without the original names the times tell if both files are of one bout. The log has local time
 * and the items have epoch time: they differ by a time zone, which is a whole number of quarters of an hour.
 */
function sameBout(log: Row, items: Row[]): boolean {
  const time = (item: Row | undefined) => Number(item?.('eventTime') || NaN);
  // The match starts with its first round. Other events can be written before it.
  const first = time(items.find((item) => item('matchLogItemType') === 'START_ROUND'));
  const start = localTime(log('matchStartTime'));
  const end = localTime(log('matchEndTime'));
  if (Number.isNaN(first) || Number.isNaN(start)) return true;
  const zone = Math.round((start - first) / QUARTER) * QUARTER;
  return Math.abs(zone) <= 14 * 3600000 && Math.abs(start - zone - first) <= 2000
    && !items.some((item) => time(item) > end - zone + 60000);
}

function score(item: Row | undefined): { blue: number; red: number } {
  const [, blue = 0, red = 0] = /^(\d+)-(\d+)$/.exec(item?.('score') ?? '') ?? [];
  return { blue: Number(blue), red: Number(red) };
}

function sideStats(items: Row[], side: 'BLUE' | 'RED'): SideStats {
  const count = (event: string) => items.filter((item) => item('matchLogItemType') === `${side}_${event}`).length;
  return { head: count('HEAD_POINT'), body: count('BODY_POINT'), punch: count('PUNCH_POINT'), penalties: count('ADD_GAME_JEON') };
}

export const v2023: DaedoFormat = {
  recognise(header) {
    const has = (...columns: string[]) => columns.every((column) => header.includes(column));
    if (has('matchNumber', 'roundsWinners', 'blueAthleteName', 'redAthleteName')) return 'log';
    if (has('eventTime', 'roundNumber', 'matchLogItemType', 'score')) return 'items';
    return null;
  },

  read(logTable, itemsTable, sameName) {
    const log = rowsOf(logTable)[0];
    if (!log) return { ok: false, reason: 'empty' };
    const items = itemsTable && rowsOf(itemsTable);
    if (items && !sameName && !sameBout(log, items)) return { ok: false, reason: 'different-bouts' };

    const chosen: (Side | null)[] = [];
    for (const [, number, winner] of log('roundsWinners').matchAll(/(\d+):(\w+)/g)) {
      chosen[Number(number) - 1] = winner === 'BLUE' ? 'blue' : winner === 'RED' ? 'red' : null;
    }

    const rounds: Round[] = [];
    const warnings = new Set<DaedoWarning>();
    const doubtful: number[] = [];
    if (!items) warnings.add('no-items');
    const last = Math.max(chosen.length, ...(items ?? []).map((item) => Number(item('roundNumber')) || 0));
    // Without items, a "TIE" after the last won round is a round that was not fought.
    const lastWon = chosen.reduce((found, winner, index) => (winner ? index + 1 : found), 0);
    for (let number = 1; number <= (items ? last : lastWon); number += 1) {
      const winner = chosen[number - 1] ?? null;
      let points = { blue: 0, red: 0 };
      if (items) {
        const events = items.filter((item) => Number(item('roundNumber')) === number);
        const end = events.findLast((item) => item('matchLogItemType') === 'END_ROUND');
        if (!end) {
          if (!winner || events.length === 0) continue;
          warnings.add('points-from-events');
        }
        points = score(end ?? events.at(-1));
      }
      const byPoints = points.blue === points.red ? null : points.blue > points.red ? 'blue' : 'red';
      if (!winner && !byPoints) warnings.add('round-without-winner');
      rounds.push({ ...points, winner: winner === byPoints ? null : winner });
      // The file names the round and gives it to nobody, but the points give it to one side.
      if (chosen[number - 1] === null && byPoints) {
        warnings.add('tie-with-points');
        doubtful.push(rounds.length);
      }
    }

    const number = Number.parseInt(log('matchNumber'), 10);
    return {
      ok: true,
      bout: {
        version: 'daedo-2023',
        number: Number.isNaN(number) ? null : number,
        blueName: log('blueAthleteName'),
        redName: log('redAthleteName'),
        rounds,
        stats: items && { blue: sideStats(items, 'BLUE'), red: sideStats(items, 'RED') },
      },
      warnings: [...warnings],
      doubtful,
    };
  },
};
