// Money of a club, the join of two clubs, and the export: rules with no screen.
import type { AdminState, Change, Versioned } from '../../../shared/api.ts';
import type { Club } from '../../../shared/model.ts';

export function clubMoney(state: Pick<AdminState, 'competitors' | 'config'>, club: Club): { people: number; due: number; left: number } {
  const people = state.competitors.filter((person) => person.clubId === club.id).length;
  const due = people * (state.config.price ?? 0);
  return { people, due, left: Math.max(0, due - club.paid) };
}

const bare = <T,>({ version: _, ...record }: Versioned<T>): Omit<Versioned<T>, 'version'> => record;

/** The people of `other` move to `kept`, its money adds up and it is deleted. Empty contact details are taken from it. */
export function joinClubs(state: Pick<AdminState, 'clubs' | 'competitors'>, keptId: string, otherId: string): Change[] {
  const kept = state.clubs.find((club) => club.id === keptId);
  const other = state.clubs.find((club) => club.id === otherId);
  if (!kept || !other || kept === other) return [];
  const record = {
    ...bare(kept), paid: kept.paid + other.paid,
    contact: kept.contact || other.contact, phone: kept.phone || other.phone, email: kept.email || other.email,
    notes: [kept.notes, other.notes].filter(Boolean).join(' · ').slice(0, 500),
  } as Club;
  return [
    ...state.competitors.filter((person) => person.clubId === otherId).map((person): Change => ({ tab: 'competitors', id: person.id, version: person.version, record: { ...bare(person), clubId: keptId } as never })),
    { tab: 'clubs', id: kept.id, version: kept.version, record },
    { tab: 'clubs', id: other.id, version: other.version, record: null },
  ];
}

/** For a spreadsheet in Spain: `;`, every cell quoted, and no cell that could run as a formula. */
export function toCsv(rows: readonly (readonly (string | number)[])[]): string {
  const cell = (value: string | number) => {
    const text = String(value);
    return `"${(/^[=+\-@\t\r]/.test(text) ? `'${text}` : text).replaceAll('"', '""')}"`;
  };
  return `\uFEFF${rows.map((row) => row.map(cell).join(';')).join('\r\n')}`;
}
