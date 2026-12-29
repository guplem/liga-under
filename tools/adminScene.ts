// A script made of memory for the admin panel: `serve(folder, { tabs, exec: adminBackend('live') })`.
// Any password opens it. Reads answer with an invented event; writes say "done" and change nothing.
import type { AdminState, Envelope, LogLine, Responses, Versioned } from '../shared/api.ts';
import type { EventState } from '../shared/model.ts';
import { CONFIG_ROWS } from '../shared/tabs.ts';
import { makeScene, type Moment } from './scene.ts';

const versioned = <T,>(items: T[]): Versioned<T>[] => items.map((item) => ({ ...item, version: 'v1' }));
const ago = (minutes: number): string => new Date(Date.now() - minutes * 60_000).toISOString();

export function adminState(scene: EventState): AdminState {
  const clubs = scene.clubs.map((club, i) => ({ ...club, paid: i % 3 === 0 ? 0 : 40 * scene.competitors.filter((person) => person.clubId === club.id).length }));
  const competitors = scene.competitors.map((person, i) => ({ ...person, levelChecked: i % 2 === 0 }));
  // Somebody registered twice.
  if (competitors.length > 8) competitors[8] = { ...competitors[8]!, name: competitors[5]!.name, surname: competitors[5]!.surname, birthDate: competitors[5]!.birthDate };
  // On the event day, tatami 4 has said nothing for a while.
  const bouts = scene.bouts.map((bout) => (bout.status === 'scheduled' ? bout : { ...bout, updatedAt: ago(bout.tatami === 4 ? 40 : 3) }));
  return {
    environment: 'TEST', config: scene.config,
    configCells: Object.fromEntries(CONFIG_ROWS.map((row) => [row.key, row.codec.write(row.get(scene.config))])),
    weights: versioned(scene.weights), clubs: versioned(clubs), competitors: versioned(competitors), leagues: versioned(scene.leagues),
    tatamis: scene.tatamis, bouts: versioned(bouts),
    issues: scene.competitors.length ? [{ tab: 'Competidores', cell: 'E14', header: 'Fecha de nacimiento', id: scene.competitors[12]!.id, value: '31/02/2014' }] : [],
    sync: { pending: scene.competitors.length > 0, lastAt: ago(12), error: scene.competitors.length ? 'La última copia a la hoja pública falló.' : '' },
    referee: { on: scene.bouts.length > 0, hasPassword: scene.bouts.length > 0 },
    archivedAt: '',
  };
}

const LINES: LogLine[] = [
  { id: 'L3', at: ago(4), who: 'Árbitro, tatami 2', action: 'bout.save', summary: 'Tatami 2, combate 14: resultado guardado', canUndo: true },
  { id: 'L2', at: ago(35), who: 'Administrador', action: 'admin.save', summary: 'Club Taekwondo Drac: marcado como pagado, 320 €', canUndo: true },
  { id: 'L1', at: ago(1500), who: 'Administrador', action: 'admin.publish', summary: 'Sorteo publicado', canUndo: false },
];

export function adminBackend(moment: Moment): (body: string) => string {
  const state = adminState(makeScene(moment));
  return (body) => {
    const { action } = JSON.parse(body) as Envelope;
    const answers: Partial<Responses> = {
      'session.open': { token: 'fake', expires: Date.now() + 3_600_000 },
      'admin.load': state,
      'admin.log': { lines: LINES },
      'admin.save': { ids: [] },
      'admin.archive': { archivedAt: ago(0), url: 'https://example.com/archivo' },
      'admin.erase': { erased: 242 },
      'admin.sync': { lastAt: ago(0) },
      'admin.test': { clubs: 40, competitors: 260 },
    };
    return JSON.stringify({ ok: true, data: answers[action] ?? {} });
  };
}
