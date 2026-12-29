// Short builders for the tests of the rules. Only invented people.
import type { Bout, Competitor, League, Round, Side } from './model.ts';

export const ids = (n: number): string[] => Array.from({ length: n }, (_, i) => `C${String(i + 1).padStart(3, '0')}`);

export const competitor = (id: string, more: Partial<Competitor> = {}): Competitor => ({
  id, name: `Nombre ${id}`, surname: 'Inventado', sex: 'M', birthDate: '2014-05-05', clubId: 'K001', weightId: 'CM-33',
  level: 'A', belt: 'verde', licence: '', noMedals: false, levelChecked: false, leagueId: 'CM-33-A', absent: false, createdAt: '', ...more,
});

export const league = (more: Partial<League> = {}): League => ({
  id: 'CM-33-A', name: 'Cadete masculino -33 kg A', divisions: ['CM-33-A'], age: 'C', sex: 'M', level: 'A', weightLabel: '-33',
  sizes: [0], seed: 1, tatami: 1, manualOrder: [], ...more,
});

/** "7-3" is 7 blue points and 3 red ones. "5-5b" is level and blue was chosen. */
export function rounds(...texts: string[]): Round[] {
  return texts.map((text) => {
    const [, blue, red, winner] = /^(\d+)-(\d+)([br]?)$/.exec(text)!;
    return { blue: Number(blue), red: Number(red), winner: winner === '' ? null : ({ b: 'blue', r: 'red' } as Record<string, Side>)[winner!]! };
  });
}

let next = 0;
export function bout(blueId: string, redId: string, result: string[] = [], more: Partial<Bout> = {}): Bout {
  next += 1;
  return {
    id: `B${next}`, leagueId: 'CM-33-A', kind: 'league', tatami: 1, number: next, blueId, redId, extraFor: '',
    status: result.length > 0 ? 'finished' : 'scheduled', rounds: rounds(...result), origin: '', updatedAt: '', ...more,
  };
}
