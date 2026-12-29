// Rules that several requests share: which rows can change together, and the numbers of the new ones.
import type { Bout, Club, Competitor, League } from '../../shared/model.ts';
import type { TabKey } from '../../shared/tabs.ts';
import { notFound, refuse } from './fail.ts';
import { setProperties, type Properties } from './properties.ts';
import type { Store } from './store.ts';
import type { Edit, LogChange } from './table.ts';

export type Edits = Partial<Record<TabKey, Edit[]>>;

/** The rows of a tab as they will be. */
function after<T extends { id: string | number }>(items: readonly T[], edits: readonly Edit<T>[] = []): Map<string, T> {
  const rows = new Map(items.map((item) => [String(item.id), item]));
  for (const { id, item } of edits) {
    if (item === null) rows.delete(id);
    else rows.set(id, item);
  }
  return rows;
}

/** Refuses a change that would leave somebody without club, or a bout without its people. */
export function checkEdits(store: Store, edits: Edits): void {
  const { clubs = [], competitors = [], leagues = [] } = edits;
  if (clubs.some((edit) => edit.item === null) || competitors.length > 0) {
    const clubsAfter = after<Club>(store.table('clubs').items, clubs);
    const people = after<Competitor>(store.table('competitors').items, competitors);
    const deleted = new Set(clubs.filter((edit) => edit.item === null).map((edit) => edit.id));
    const full = [...new Set([...people.values()].map((person) => person.clubId).filter((id) => deleted.has(id)))];
    if (full.length > 0) throw refuse('club-has-competitors', full);
    // Only a new club of somebody: a row typed by hand with a wrong one must not stop a draw.
    const lost = competitors.flatMap(({ id, item }) => (item && store.table('competitors').get(id)?.clubId !== item.clubId && !clubsAfter.has(item.clubId) ? [item.clubId] : []));
    if (lost.length > 0) throw notFound(...new Set(lost));
  }
  const moved = competitors.filter(({ id, item }) => item === null || store.table('competitors').get(id)?.leagueId !== item.leagueId);
  const deletedLeagues = new Set(leagues.filter((edit) => edit.item === null).map((edit) => edit.id));
  if (moved.length === 0 && deletedLeagues.size === 0) return;
  const leagueOf = new Map(moved.map(({ id, item }) => [id, (item as Competitor | null)?.leagueId ?? null]));
  const stuck = [...after<Bout>(store.table('bouts').items, edits.bouts).values()].flatMap((bout) => [
    ...(deletedLeagues.has(bout.leagueId) ? [bout.leagueId] : []),
    ...[bout.blueId, bout.redId].filter((id) => leagueOf.has(id) && leagueOf.get(id) !== bout.leagueId),
  ]);
  if (stuck.length > 0) throw refuse('has-bouts', [...new Set(stuck)]);
}

export function applyEdits(store: Store, edits: Edits): LogChange[] {
  return (Object.keys(edits) as TabKey[]).flatMap((key) => (edits[key]!.length > 0 ? store.table(key).apply(edits[key]!) : []));
}

const NUMBERS = { clubs: { letter: 'K', property: 'LAST_CLUB' }, competitors: { letter: 'C', property: 'LAST_COMPETITOR' } } as const;

/** New ids, such as "C014". The number of somebody deleted is never given again. */
export function newIds(store: Store, properties: Properties, key: keyof typeof NUMBERS, count: number): string[] {
  if (count === 0) return [];
  const { letter, property } = NUMBERS[key];
  const used = (store.table(key).items as (Club | Competitor)[]).map(({ id }) => (id.startsWith(letter) ? Number(id.slice(1)) || 0 : 0));
  const last = Math.max(Number(properties[property] ?? 0), ...used);
  setProperties(properties, { [property]: String(last + count) });
  return Array.from({ length: count }, (_, i) => letter + String(last + 1 + i).padStart(3, '0'));
}

export const nameOfLeague = (leagues: readonly League[], id: string): string => leagues.find((league) => league.id === id)?.name ?? id;
