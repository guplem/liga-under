// The copy to the public Sheet. Only the columns of PUBLIC_TABS and the public settings can leave.
import { resolveEvent } from '../../shared/effective.ts';
import type { Bout, Competitor, EffectiveBout, League } from '../../shared/model.ts';
import { CONFIG_ROWS, PUBLIC_EVENT_TAB, PUBLIC_TABS, headersOf, writeRow, type PublicBout, type PublicTabKey, type Tab } from '../../shared/tabs.ts';
import { setProperties, type Properties } from './properties.ts';
import { safe, writeBlock } from './sheets.ts';
import type { PublicSheet, Store } from './store.ts';
import { boutVersion } from './table.ts';

/** The bouts as everybody sees them: absences and finalists applied, and the version of what is stored. */
export function publicBouts(state: { leagues: readonly League[]; competitors: readonly Competitor[]; bouts: readonly Bout[] }): PublicBout[] {
  return resolveEvent(state).bouts.map((bout: EffectiveBout, i) => ({ ...bout, version: boutVersion(state.bouts[i]!, bout) }));
}

/** The same, reading only one league. */
export function leagueBouts(store: Store, leagueId: string): Map<string, PublicBout> {
  const bouts = store.table('bouts').items.filter((bout) => bout.leagueId === leagueId);
  const people = new Set(bouts.flatMap((bout) => [bout.blueId, bout.redId]));
  return new Map(publicBouts({
    bouts,
    leagues: store.table('leagues').items.filter((league) => league.id === leagueId),
    competitors: store.table('competitors').items.filter((person) => person.leagueId === leagueId || people.has(person.id)),
  }).map((bout) => [bout.id, bout]));
}

const boutRow = (bout: PublicBout): string[] => writeRow(PUBLIC_TABS.bouts, bout).map(safe);

/** Copies a few bouts of one league. False when the public Sheet does not have them yet, and needs a whole copy. */
export function copyBouts(store: Store, bouts: readonly PublicBout[]): boolean {
  const { sheet, raw } = store.published('bouts');
  const headers = headersOf(PUBLIC_TABS.bouts);
  if (headers.some((header, i) => raw[0]?.[i] !== header)) return false;
  const rows = bouts.map((bout) => raw.findIndex((cells, i) => i > 0 && cells[0] === bout.id));
  if (rows.includes(-1)) return false;
  bouts.forEach((bout, i) => {
    const row = boutRow(bout);
    if (row.some((cell, column) => cell !== raw[rows[i]!]![column])) writeBlock(sheet, rows[i]! + 1, 1, [row]);
  });
  return true;
}

/** Makes the public Sheet equal to what must be public. It writes only the rows that changed. */
export function copyAll(store: Store, properties: Properties): void {
  setProperties(properties, { COPY_STARTED: String(store.since) });
  const config = store.config();
  const rows: Record<PublicTabKey, unknown[]> = { clubs: [], competitors: [], leagues: [], bouts: [] };
  if (config.published) {
    const state = store.state();
    const byId = <T extends { id: string }>(items: readonly T[]): T[] => [...items].sort((a, b) => (a.id < b.id ? -1 : 1));
    // Always in the same order, so sorting the private Sheet rewrites nothing.
    Object.assign(rows, { clubs: byId(state.clubs), competitors: byId(state.competitors), leagues: byId(state.leagues) });
    rows.bouts = publicBouts(state).sort((a, b) => a.tatami - b.tatami || a.number - b.number);
  }
  const at = new Date().toISOString();
  const event = [...CONFIG_ROWS.filter((row) => row.isPublic).map((row) => [row.key, row.codec.write(row.get(config))]), ['updatedAt', at]];
  for (const key of Object.keys(PUBLIC_TABS) as PublicTabKey[]) {
    const tab = PUBLIC_TABS[key] as Tab<any>;
    const target = store.published(key);
    replaceRows(target, [headersOf(tab), ...rows[key].map((row) => writeRow(tab, row))]);
    event.push([`gid_${tab.name}`, String(target.sheet.getSheetId())]);
  }
  replaceRows(store.published('event'), [PUBLIC_EVENT_TAB.headers, ...event]);
  SpreadsheetApp.flush();
  store.forget('public.event', ...Object.keys(PUBLIC_TABS).map((key) => `public.${key}`));
  setProperties(properties, { PENDING: undefined, COPIED_AT: at, PUBLISHED: config.published ? '1' : '', EVENT_DATE: config.date });
}

function replaceRows({ sheet, raw }: PublicSheet, wanted: readonly (readonly string[])[]): void {
  const rows = wanted.map((row) => row.map(safe));
  const width = rows[0]!.length;
  const differs = rows.flatMap((row, i) => (row.some((cell, column) => cell !== (raw[i]?.[column] ?? '')) ? [i] : []));
  if (differs.length > 0) {
    const [first, last] = [differs[0]!, differs[differs.length - 1]!];
    writeBlock(sheet, first + 1, 1, rows.slice(first, last + 1));
  }
  if (raw.length > rows.length) sheet.getRange(rows.length + 1, 1, raw.length - rows.length, Math.max(width, raw[0]!.length)).clearContent();
}
