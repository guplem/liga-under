// What the table sees: the public Sheet, then the answers of the script that the Sheet does not have yet,
// and on top what is still not sent. So a saved result never disappears from the screen.
import { resolveEvent } from '../../../shared/effective.ts';
import { completeBout } from '../../../shared/publicBout.ts';
import type { PublicBout, PublicCompetitor, PublicLeague } from '../../../shared/tabs.ts';
import type { Item, Kept } from './outbox.ts';

/** The script repeats a failed copy every 5 minutes. After more than that, the Sheet knows better. */
const COPIED_FOR_SURE = 6 * 60_000;

/** Whether the public Sheet is still behind this answer. The times are all from the script. */
export function stillNewer(kept: Kept, sheet: PublicBout | undefined, all: readonly PublicBout[]): boolean {
  if (!sheet) return false;
  const [own, other] = [Date.parse(kept.bout.updatedAt), Date.parse(sheet.updatedAt)];
  if (other > own || all.some((bout) => Date.parse(bout.updatedAt) > own + COPIED_FOR_SURE)) return false;
  if (other < own) return true;
  return sheet.version !== kept.bout.version && ((!Number.isNaN(own) && sheet.updatedAt === '') || kept.older.includes(sheet.version));
}

export function deskBouts(
  sheet: { bouts: readonly PublicBout[]; leagues: readonly PublicLeague[]; competitors: readonly PublicCompetitor[] },
  items: readonly Item[], answers: Readonly<Record<string, Kept>>,
): PublicBout[] {
  const moved = new Set<string>(); // Leagues with something that the Sheet does not have.
  const bouts = sheet.bouts.map((bout) => {
    const kept = answers[bout.id];
    let shown = kept && stillNewer(kept, bout, sheet.bouts) ? completeBout(kept.bout) : bout;
    const last = items.findLast((item) => item.work.kind === 'save' && item.work.boutId === bout.id)?.work;
    // With the version that this table saw, and not the one of the Sheet: the script must notice what the screen hides.
    if (last?.kind === 'save') shown = completeBout({ ...shown, blueId: last.blueId, redId: last.redId, status: last.status, rounds: last.rounds, stats: last.stats, walkover: false, version: last.version });
    if (shown !== bout) moved.add(bout.leagueId);
    return shown;
  });
  if (moved.size === 0) return bouts;
  // The script will fill the final with this same rule. Without internet, the table cannot wait for it.
  const local = resolveEvent({
    leagues: sheet.leagues.filter((league) => moved.has(league.id)) as never, bouts: bouts.filter((bout) => moved.has(bout.leagueId)),
    competitors: sheet.competitors.map((person) => ({ ...person, absent: false })) as never,
  });
  const finals = new Map(local.bouts.filter((bout) => bout.kind === 'final' && bout.status === 'scheduled').map((bout) => [bout.id, bout]));
  return bouts.map((bout) => {
    const final = finals.get(bout.id);
    return final ? { ...bout, blueId: final.blueId, redId: final.redId } : bout;
  });
}
