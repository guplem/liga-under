// Keeps the public data fresh while somebody looks at the page, and gentle with Google when it fails.
import { signal } from '@preact/signals';
import { resolveEvent, type LeagueResult } from '../../../shared/effective.ts';
import type { EventConfig } from '../../../shared/model.ts';
import type { PublicBout, PublicClub, PublicCompetitor, PublicLeague } from '../../../shared/tabs.ts';
import { storageKey } from '../env.ts';
import type { PublicTables, SheetReader } from './publicSheet.ts';

export interface LiveData {
  config: EventConfig;
  clubs: Map<string, PublicClub>; competitors: Map<string, PublicCompetitor>; leagues: Map<string, PublicLeague>;
  bouts: PublicBout[]; results: Map<string, LeagueResult>;
  /** When this phone last read the bouts. */
  readAt: number;
}

export const BOUTS_EVERY = 12_000;
export const REST_EVERY = 240_000;
const SLOWEST = 180_000;
/** Bouts: 12 to 15 seconds, then double after each error. The random part spreads the phones of a hall. */
export const nextDelay = (errors: number, random: number): number => Math.min(SLOWEST, BOUTS_EVERY * 2 ** errors) * (1 + random * 0.25);

const CACHE = storageKey('public:1');
type Raw = PublicTables & { config: EventConfig; readAt: number };

export function buildLive(raw: Raw): LiveData {
  // The absences are already inside the public bouts, so here nobody is absent.
  const { leagues: results } = resolveEvent({
    leagues: raw.leagues as never, bouts: raw.bouts, competitors: raw.competitors.map((person) => ({ ...person, absent: false })) as never,
  });
  const byId = <T extends { id: string }>(items: T[]) => new Map(items.map((item) => [item.id, item]));
  return { config: raw.config, clubs: byId(raw.clubs), competitors: byId(raw.competitors), leagues: byId(raw.leagues), bouts: raw.bouts, results, readAt: raw.readAt };
}

export function createLive(reader: SheetReader, options: { storage?: Pick<Storage, 'getItem' | 'setItem'>; now?: () => number; random?: () => number } = {}) {
  const { storage, now = Date.now, random = Math.random } = options;
  const data = signal<LiveData | null>(null);
  const failing = signal(false);
  let raw: Raw | null = null;
  let errors = 0;
  let restAt = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let busy: Promise<void> | null = null;

  try {
    raw = JSON.parse(storage?.getItem(CACHE) ?? 'null') as Raw | null;
    if (raw) data.value = buildLive(raw);
  } catch {
    raw = null; // An old or broken copy. The next read replaces it.
  }

  async function read(): Promise<void> {
    try {
      const rest = !raw || now() - restAt >= REST_EVERY;
      const { config } = rest ? await reader.event() : raw!;
      const [bouts, clubs, competitors, leagues] = await Promise.all([
        reader.table('bouts'), rest ? reader.table('clubs') : raw!.clubs, rest ? reader.table('competitors') : raw!.competitors, rest ? reader.table('leagues') : raw!.leagues,
      ]);
      if (rest) restAt = now();
      raw = { config, bouts, clubs, competitors, leagues, readAt: now() };
      data.value = buildLive(raw);
      errors = 0;
      failing.value = false;
      try { storage?.setItem(CACHE, JSON.stringify(raw)); } catch { /* A full phone only loses the copy. */ }
    } catch {
      errors += 1;
      failing.value = true;
    }
  }

  /** Reads now, and then again and again until `stop`. */
  function start(): void {
    clearTimeout(timer);
    busy ??= read().finally(() => (busy = null));
    void busy.then(() => {
      clearTimeout(timer);
      if (!stopped) timer = setTimeout(start, nextDelay(errors, random()));
    });
    stopped = false;
  }
  let stopped = true;
  function stop(): void {
    stopped = true;
    clearTimeout(timer);
  }
  /** The next read brings everything, such as after the draw was published. */
  const refresh = () => { restAt = 0; start(); };
  return { data, failing, start, stop, refresh };
}
export type Live = ReturnType<typeof createLive>;
