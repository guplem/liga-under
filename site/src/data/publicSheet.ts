// The only module that knows how the public Sheet is read. The first address is unofficial but immediate.
// The second one is Google's own CSV download, used when the first fails.
import type { EventConfig } from '../../../shared/model.ts';
import {
  CONFIG_ROWS, PUBLIC_EVENT_TAB, PUBLIC_TABS, defaultConfig, headersOf, readRows,
  type PublicBout, type PublicClub, type PublicCompetitor, type PublicLeague, type PublicTabKey, type Tab,
} from '../../../shared/tabs.ts';
import { completeBout } from '../../../shared/publicBout.ts';
import { parseCsv } from '../../../shared/csv.ts';

export interface PublicEvent { config: EventConfig; updatedAt: string; gids: Record<string, string> }
export interface PublicTables { clubs: PublicClub[]; competitors: PublicCompetitor[]; leagues: PublicLeague[]; bouts: PublicBout[] }

export interface SheetReader {
  event(): Promise<PublicEvent>;
  table<K extends PublicTabKey>(key: K): Promise<PublicTables[K]>;
}

export function sheetReader(base: string, fetcher: typeof fetch = (...args) => fetch(...args)): SheetReader {
  let gids: Record<string, string> = {};

  async function text(url: string): Promise<string> {
    const answer = await fetcher(url, { cache: 'no-store', signal: AbortSignal.timeout(20_000) });
    if (!answer.ok) throw new Error(`Sheet answered ${answer.status}`);
    return answer.text();
  }

  async function rows(name: string, headers: string[]): Promise<string[][]> {
    const check = (body: string): string[][] => {
      const table = parseCsv(body);
      // Google answers with the first tab when the name does not exist, and with a page when it blocks us.
      if (!headers.every((header) => table[0]?.includes(header))) throw new Error(`The tab ${name} has other headers`);
      return table;
    };
    try {
      return check(await text(`${base}/gviz/tq?tqx=out:csv&headers=1&sheet=${encodeURIComponent(name)}`));
    } catch (error) {
      const gid = gids[name];
      if (gid === undefined) throw error;
      return check(await text(`${base}/export?format=csv&gid=${gid}`));
    }
  }

  return {
    async event() {
      const cells = new Map((await rows(PUBLIC_EVENT_TAB.name, PUBLIC_EVENT_TAB.headers)).slice(1).map(([key = '', value = '']) => [key, value]));
      const config = defaultConfig();
      for (const row of CONFIG_ROWS) {
        const value = row.isPublic && cells.has(row.key) ? row.codec.read(cells.get(row.key)!) : undefined;
        if (value !== undefined) row.set(config, value);
      }
      gids = Object.fromEntries([...cells].filter(([key]) => key.startsWith('gid_')).map(([key, value]) => [key.slice(4), value]));
      return { config, updatedAt: cells.get('updatedAt') ?? '', gids };
    },
    async table(key) {
      const tab = PUBLIC_TABS[key] as Tab<any>;
      const { items } = readRows<any>(tab, await rows(tab.name, headersOf(tab)));
      return (key === 'bouts' ? items.map(completeBout) : items) as never;
    },
  };
}
