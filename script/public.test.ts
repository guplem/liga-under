// What leaves the private Sheet, and how a change by hand reaches the public one.
import { afterEach, describe, expect, it } from 'vitest';
import { REFEREE_PASSWORD, SECRETS, clubs, fightLeague, good, open, people, published, type Event } from './testing/event.ts';

let event: Event;
afterEach(() => expect(event.google.problems).toEqual([]));
const withoutTime = () => ({ ...event.google.publicTabs(), Evento: [] });

describe('a private value', () => {
  it('is never in the public Sheet, in an answer without the admin session, or in the console', () => {
    event = published();
    const { google } = event;
    const seen: string[] = [];
    const exec = google.exec;
    google.exec = (body) => {
      const text = exec(body);
      if (!body.includes(event.admin)) seen.push(text);
      return text;
    };
    fightLeague(event, 'CF-29-A', ['X001', 'X002', 'X003', 'X004']);
    event.save('CF-29-A.1', ['1-0', '1-0'], { version: 'old' });
    google.request('club.info', {});
    google.request('club.open', { clubId: 'K901', phone: '600000000' });
    google.request('session.open', { role: 'admin', password: 'PRIVlicencia' });
    google.request('club.register', { club: null, competitors: [{ ...people[0]!, birthDate: 'PRIVlicencia' }], accepted: true });
    google.request('admin.load', {});
    google.exec('PRIVnotas');
    google.edit('Configuración', 'account', 'Valor', 'ES00INVENTADA2');
    // The errors of Google name the Sheet.
    google.books.private.broken = true;
    expect(event.save('CF-29-A.1', ['1-0', '1-0'], { overwrite: true })).toEqual({ ok: false, error: { code: 'internal' } });
    google.books.private.broken = false;
    // Without the header of the IDs nothing can be read, and the public must not become empty.
    google.books.private.getSheetByName('Competidores')!.cell(1, 1).value = 'PRIVnotas';
    google.tick();
    google.books.private.getSheetByName('Clubes')!.cell(1, 1).value = 'PRIVnotas';
    google.request('club.open', { clubId: 'K901', phone: '611222333' });

    const out = JSON.stringify([google.publicTabs(), seen, google.lines, google.health()]);
    expect(google.lines.length).toBeGreaterThan(0);
    for (const secret of [...SECRETS, REFEREE_PASSWORD, 'private-sheet']) expect(out).not.toContain(secret);
    expect(google.publicTabs().Competidores![1]).toEqual(['X001', 'Aina', 'Inventada', 'K901', 'CF-29-A']);
  });
});

describe('the public Sheet', () => {
  it('has no person before the draw is published', () => {
    event = open();
    event.as('admin.test', { action: 'fill', clubs, competitors: people });
    const tabs = event.google.publicTabs();
    expect([tabs.Clubes, tabs.Competidores, tabs.Combates].map((rows) => rows!.length)).toEqual([1, 1, 1]);
    const values = Object.fromEntries(tabs.Evento!.map(([key, value]) => [key, value]));
    expect(values).toMatchObject({ name: 'Liga UNDER', published: '', gid_Combates: String(event.google.books.public.getSheetByName('Combates')!.getSheetId()) });
    expect(Object.keys(values)).not.toContain('account');
  });

  it('shows what Steve types in a cell, by the trigger of the edits, and by the clock when that one did not run', () => {
    event = published();
    event.google.edit('Configuración', 'place', 'Valor', 'Pabellón Nuevo');
    event.google.edit('Competidores', 'X001', 'Nombre', 'Ainhoa');
    expect(event.google.publicTabs().Evento).toContainEqual(['place', 'Pabellón Nuevo']);
    expect(event.google.publicTabs().Competidores![1]![1]).toBe('Ainhoa');
    const { version } = event.bout('CF-29-A.1');
    expect(event.as('test.edit', { tab: 'Combates', id: 'CF-29-A.1', header: 'A1 azul', value: '7' }).cell).toMatch(/^J\d+$/);
    event.google.tick();
    expect(event.bout('CF-29-A.1').version).not.toBe(version);
  });

  it('keeps the last good value of a wrong cell, and the panel says which cell it is', () => {
    event = published();
    good(event.save('CF-29-A.1', ['5-2', '6-2']));
    const before = withoutTime();
    event.google.edit('Combates', 'CF-29-A.1', 'A2 azul', 'seis');
    event.google.edit('Ligas', 'CF-29-A', 'Edad', 'Cadetes');
    event.google.edit('Configuración', 'price', 'Valor', 'gratis');
    event.google.edit('Configuración', 'mapUrl', 'Valor', 'javascript:alert(1)');
    expect(withoutTime()).toEqual(before);
    expect(event.google.publicTabs().Evento).toEqual(expect.arrayContaining([['price', '40'], ['mapUrl', '']]));
    expect(event.as('admin.load', {}).issues.map(({ tab, cell, value }) => [tab, cell, value])).toEqual([
      ['Configuración', 'B7', 'javascript:alert(1)'], ['Configuración', 'B14', 'gratis'], ['Ligas', 'D2', 'Cadetes'], ['Combates', expect.stringMatching(/^M\d+$/), 'seis'],
    ]);
  });

  it('does not change when Steve only sorts his Sheet', () => {
    event = published();
    const before = withoutTime();
    event.google.books.private.getSheetByName('Competidores')!.sort('Nombre', true);
    event.google.books.private.getSheetByName('Combates')!.sort('ID', true);
    event.google.tick();
    expect(withoutTime()).toEqual(before);
  });
});
