// The setup of the Sheets, and what the admin panel can do.
import { afterEach, describe, expect, it } from 'vitest';
import type { RequestData } from '../shared/api.ts';
import { SECRETS, clubs, drawData, open, people, published, type Event } from './testing/event.ts';
import { createGoogle } from './testing/google.ts';

let event: Event;
afterEach(() => expect(event.google.problems).toEqual([]));
const asAdmin = () => ({ token: event.admin });

describe('an update of the script', () => {
  it('prepares empty Sheets with one visit, and a second time changes nothing', () => {
    const google = createGoogle();
    expect(google.health()).toMatchObject({ ok: true, adminPassword: false, pending: false, trigger: true });
    expect(Object.keys(google.books.private.tabs())).toEqual(['Configuración', 'Categorías', 'Clubes', 'Competidores', 'Ligas', 'Tatamis', 'Combates', 'Registro']);

    event = open();
    event.as('admin.config', { values: { place: 'Pabellón Inventado' } });
    event.google.edit('Categorías', 'CF-29', 'Talla de peto', '5');
    const moment = () => Object.values(event.google.books).map((book) => book.snapshot().replace(/\d{4}-\d\d-\d\dT[\d:.]+Z/g, 'now'));
    const before = moment();
    event.google.properties.set('SCHEMA', '0');
    event.google.properties.set('BUILD', 'older');
    expect(event.google.health().ok).toBe(true);
    event.google.script.authorise();
    expect(moment()).toEqual(before);
    expect(event.google.triggers.map((trigger) => trigger.handler).sort()).toEqual(['everyFiveMinutes', 'onSheetEdit']);
  });

  it('brings back a column and a trigger that somebody deleted, with the menu', () => {
    event = open();
    event.google.triggers.length = 0;
    event.google.books.private.getSheetByName('Clubes')!.grid.forEach((row) => row.splice(3, 1));
    expect(event.as('admin.load', {}).issues).toMatchObject([{ tab: 'Clubes', header: 'Teléfono' }]);
    event.google.script.authorise();
    expect(event.as('admin.load', {}).issues).toEqual([]);
    expect(event.google.health().trigger).toBe(true);
  });
});

describe('the configuration', () => {
  it('refuses wrong values with their names, and saves none of that list', () => {
    event = open();
    const values = { place: 'Pabellón', date: '31/02/2027', price: 'gratis', mapUrl: 'javascript:alert(1)' };
    expect(event.google.request('admin.config', { values }, asAdmin())).toEqual({
      ok: false, error: { code: 'refused', reason: 'bad-config', details: ['Fecha', 'Precio por persona (€)', 'Enlace del mapa'] },
    });
    expect(event.as('admin.load', {}).config.place).toBe('');
    event.as('admin.config', { values: { place: '=IMPORTXML("x")', date: '26/6/2027', price: '37,50' } });
    expect(event.as('admin.load', {}).config).toMatchObject({ place: 'IMPORTXML("x")', date: '2027-06-26', price: 37.5 });
  });
});

describe('the changes of the panel', () => {
  it('are saved all or none, only over what the panel saw, and undo brings back what was deleted', () => {
    event = open();
    event.as('admin.test', { action: 'fill', clubs, competitors: people });
    const state = event.as('admin.load', {});
    const [drac, tigre] = [state.clubs[0]!, state.clubs[1]!];
    const send = (changes: RequestData<'admin.save'>['changes']) => event.google.request('admin.save', { changes, summary: 'Clubes unidos' }, asAdmin());
    const gone = { tab: 'clubs', id: tigre.id, version: tigre.version, record: null } as const;
    expect(send([gone])).toMatchObject({ error: { reason: 'club-has-competitors' } });

    event.google.edit('Clubes', 'K901', 'Notas', 'Llamar el lunes');
    expect(send([{ tab: 'clubs', id: 'K901', version: drac.version, record: { ...drac, paid: 40 } }])).toMatchObject({ error: { code: 'conflict', details: ['K901'] } });

    const moved = state.competitors.filter((person) => person.clubId === 'K902').map((person) => ({ tab: 'competitors' as const, id: person.id, version: person.version, record: { ...person, clubId: 'K901' } }));
    event.google.advance(1000);
    expect(send([gone, ...moved])).toMatchObject({ ok: true });
    const joined = event.as('admin.load', {});
    expect(joined.clubs.map((club) => [club.id, club.notes])).toEqual([['K901', 'Llamar el lunes']]);
    expect(new Set(joined.competitors.map((person) => person.clubId))).toEqual(new Set(['K901']));
    event.as('admin.undo', { logId: event.as('admin.log', { limit: 1 }).lines[0]!.id });
    const back = event.as('admin.load', {});
    expect(back.clubs.map((club) => club.phone).sort()).toEqual(['611 222 333', '644 555 666']);
    expect(back.competitors.filter((person) => person.clubId === 'K902')).toHaveLength(6);
  });

  it('do not delete somebody who has bouts', () => {
    event = published();
    const { version } = event.as('admin.load', {}).competitors[0]!;
    expect(event.google.request('admin.save', { changes: [{ tab: 'competitors', id: 'X001', version, record: null }], summary: '' }, asAdmin())).toMatchObject({ error: { reason: 'has-bouts' } });
  });
});

describe('a cell that somebody typed wrong', () => {
  const cell = (tab: string, id: string, header: string) => {
    const [headers, ...rows] = event.google.books.private.tabs()[tab]!;
    return rows.find((row) => row[0] === id)![headers!.indexOf(header)];
  };

  it('stays as typed when the rest of its row is saved, until that value itself changes', () => {
    event = published();
    event.google.edit('Competidores', 'X001', 'Fecha de nacimiento', '31/2/2014');
    event.google.edit('Clubes', 'K901', 'Pagado (€)', '80 + 40 Bizum');
    event.as('admin.draw', { ...drawData(), members: { ...drawData().members } });
    const { version, ...club } = event.as('admin.load', {}).clubs[0]!;
    const save = (record: typeof club, seen: string) => event.as('admin.save', { changes: [{ tab: 'clubs', id: 'K901', version: seen, record }], summary: 'Club' });
    save({ ...club, notes: 'Llamar' }, version);
    expect(cell('Clubes', 'K901', 'Pagado (€)')).toBe('80 + 40 Bizum');
    expect(cell('Competidores', 'X001', 'Fecha de nacimiento')).toBe('31/2/2014');
    expect(event.as('admin.load', {}).issues.map((issue) => issue.value)).toEqual(['80 + 40 Bizum', '31/2/2014']);

    // Undo only brings back what that save changed.
    event.as('admin.undo', { logId: event.as('admin.log', { limit: 1 }).lines[0]!.id });
    expect(cell('Clubes', 'K901', 'Pagado (€)')).toBe('80 + 40 Bizum');
    const back = event.as('admin.load', {}).clubs[0]!;
    expect(back.notes).toBe('PRIVnotas');
    save({ ...club, paid: 120 }, back.version);
    expect(cell('Clubes', 'K901', 'Pagado (€)')).toBe('120');
  });

  it('is still deleted with the personal values', () => {
    event = published();
    event.google.edit('Competidores', 'X001', 'Fecha de nacimiento', '31/2/2014');
    event.as('admin.archive', {});
    event.as('admin.erase', { confirmed: true });
    expect(cell('Competidores', 'X001', 'Fecha de nacimiento')).toBe('');
  });
});

describe('a person typed by hand with empty cells', () => {
  it('can be marked absent and does not stop a draw, but the panel cannot empty or create one like that', () => {
    event = published();
    for (const header of ['Apellidos', 'Peso (ID)', 'Club (ID)']) event.google.edit('Competidores', 'X001', header, '');
    event.as('admin.draw', drawData());
    const [first, second] = event.as('admin.load', {}).competitors;
    const send = (id: string, version: string, record: typeof first) => event.google.request('admin.save', { changes: [{ tab: 'competitors', id, version, record: record! }], summary: '' }, asAdmin());
    expect(send('X001', first!.version, { ...first!, absent: true })).toMatchObject({ ok: true });
    for (const emptied of [{ surname: '' }, { name: '' }, { weightId: '' }, { clubId: '' }]) {
      expect(send('X002', second!.version, { ...second!, ...emptied })).toMatchObject({ ok: false });
      expect(send('', '', { ...second!, id: '', ...emptied })).toMatchObject({ ok: false });
    }
  });
});

describe('opening and closing the registration', () => {
  it('closes by itself when the draw is published, and can be opened again by hand', () => {
    event = published();
    event.as('admin.registration', { open: true });
    event.as('admin.publish', { published: true });
    expect(event.as('admin.load', {}).config).toMatchObject({ published: true, registrationOpen: false });
    expect(event.as('admin.log', { limit: 1 }).lines[0]!.summary).toBe('Sorteo publicado e inscripción cerrada');
    event.as('admin.registration', { open: true });
    expect(event.as('admin.load', {}).config.registrationOpen).toBe(true);
  });

  it('is refused on production while there is test data, which a real club would lock in', () => {
    event = published({ environment: 'PRODUCTION' });
    expect(event.google.request('admin.registration', { open: true }, asAdmin())).toMatchObject({ error: { reason: 'test-data' } });
    event.as('admin.test', { action: 'clear' });
    event.as('admin.registration', { open: true });
    // Nor can it come in by the other door.
    expect(event.google.request('admin.test', { action: 'fill', clubs: [], competitors: [] }, asAdmin())).toMatchObject({ error: { reason: 'registration-open' } });
  });
});

describe('the test data', () => {
  it('is cleared completely, but never on production once there is a real club', () => {
    event = published({ environment: 'PRODUCTION' });
    event.as('admin.test', { action: 'clear' });
    expect(event.as('admin.load', {})).toMatchObject({ clubs: [], competitors: [], leagues: [], tatamis: [], bouts: [], config: { published: false } });
    expect(event.google.publicTabs().Combates).toHaveLength(1);
    expect(event.google.request('test.edit', { tab: 'Clubes', id: 'K901', header: 'Club', value: 'x' }, asAdmin())).toMatchObject({ error: { reason: 'only-test' } });

    event.as('admin.save', { changes: [{ tab: 'clubs', id: '', version: '', record: { ...clubs[0]!, id: '', test: false } }], summary: 'Club real' });
    for (const action of ['fill', 'clear'] as const) {
      expect(event.google.request('admin.test', { action, clubs, competitors: people }, asAdmin())).toMatchObject({ error: { reason: 'real-data' } });
    }
    expect(event.as('admin.load', {}).clubs).toHaveLength(1);
  });
});

describe('after the event', () => {
  it('erases the personal values, also from the log, and only after the archive', () => {
    event = published();
    const changes = event.as('admin.load', {}).clubs.map(({ version, ...record }) => ({ tab: 'clubs' as const, id: record.id, version, record: { ...record, phone: '611222333', notes: '' } }));
    event.as('admin.save', { changes, summary: 'Notas' });
    expect(event.google.request('admin.erase', { confirmed: true }, asAdmin())).toMatchObject({ error: { reason: 'needs-archive' } });
    event.as('admin.archive', {});
    // The archive has the results, and nothing private of a minor or of a club.
    expect(event.google.copies[0]!.tabs().Competidores).toHaveLength(13);
    const kept = JSON.stringify(event.google.copies[0]!.tabs());
    for (const secret of ['PRIVcontacto', '611 222 333', '644 555 666', 'PRIVcorreo', '2014-03-0', 'PRIVlicencia']) expect(kept).not.toContain(secret);
    event.as('admin.erase', { confirmed: true });
    const left = JSON.stringify(event.google.books.private.tabs());
    for (const secret of SECRETS.filter((text) => /PRIV(contacto|correo|licencia|notas)|^\d{3} ?\d{3}|^2014/.test(text))) expect(left).not.toContain(secret);
    expect(event.google.publicTabs().Competidores).toHaveLength(13);
  });
});
