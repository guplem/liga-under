// The registration of a club, as its coach sends it.
import { afterEach, describe, expect, it } from 'vitest';
import type { RequestData } from '../shared/api.ts';
import { good, open, type Event } from './testing/event.ts';

let event: Event;
afterEach(() => expect(event.google.problems).toEqual([]));

type Data = RequestData<'club.register'>;
const club: NonNullable<Data['club']> = { name: 'Club Fènix', contact: 'Olga Inventada', phone: '=600 111 222', email: '' };
const person = (more: Partial<Data['competitors'][number]> = {}): Data['competitors'][number] =>
  ({ name: 'Núria', surname: 'Pi Inventada', sex: 'F', birthDate: '2014-05-05', weightId: 'CF-41', belt: 'verde', level: 'A', licence: '', noMedals: false, ...more });
const register = (data: Partial<Data>, more: { token?: string; key?: string } = {}) => event.google.request('club.register', { club, competitors: [person()], accepted: true, ...data }, more);
const refused = (reason: string) => ({ ok: false, error: { code: 'refused', reason } });

function opened(): Event {
  event = open();
  event.as('admin.config', { values: { date: '2027-06-26', account: 'ES00INVENTADA' } });
  event.as('admin.registration', { open: true });
  return event;
}

describe('the registration', () => {
  it('opens only with a date, a price and an account', () => {
    event = open();
    expect(register({})).toMatchObject({ error: { code: 'closed' } });
    event.as('admin.config', { values: { price: '' } });
    expect(event.google.request('admin.registration', { open: true }, { token: event.admin })).toEqual({
      ok: false, error: { code: 'refused', reason: 'missing-config', details: ['Fecha', 'Precio por persona (€)', 'Cuenta bancaria (IBAN)'] },
    });
    // Nor by the other door.
    expect(event.google.request('admin.config', { values: { registrationOpen: 'sí' } }, { token: event.admin })).toMatchObject(refused('bad-config'));
  });

  it('saves a new club once, and lets it add more later, paying only for those', () => {
    opened();
    const first = register({ competitors: [person(), person({ name: 'Pau', sex: 'M', weightId: 'CM-41' })] }, { key: 'visit-one' });
    expect(good(first).payment).toMatchObject({ clubName: 'Club Fènix', competitors: 2, total: 80, added: 2, addedAmount: 80, account: 'ES00INVENTADA', concept: 'Club Fènix' });
    expect(register({ competitors: [person()] }, { key: 'visit-one' })).toEqual(first);

    const { token } = good(first);
    expect(good(register({ club: null, competitors: [person({ name: 'Rita' })] }, { token })).payment).toMatchObject({ competitors: 3, total: 120, added: 1, addedAmount: 40 });
    const state = event.as('admin.load', {});
    expect(state.clubs.map((one) => [one.id, one.phone])).toEqual([['K001', '600 111 222']]); // It never became a formula.
    expect(state.competitors.map((one) => [one.id, one.clubId])).toEqual([['C001', 'K001'], ['C002', 'K001'], ['C003', 'K001']]);
    expect(event.google.request('club.info', {})).toMatchObject({ data: { open: true, clubs: [{ id: 'K001', name: 'Club Fènix', hint: '222' }] } });
  });

  it('refuses who cannot take part, and saves nobody of that list', () => {
    opened();
    const wrong: [string, Partial<Data>][] = [
      ['wrong-age', { competitors: [person(), person({ name: 'Mayor', birthDate: '2010-01-01' })] }],
      ['closed-weight', { competitors: [person({ sex: 'M' })] }],
      ['closed-weight', { competitors: [person({ weightId: 'SF-46', birthDate: '2000-01-01' })] }],
      ['needs-declaration', { competitors: [person({ level: 'B' })] }],
      ['duplicate', { competitors: [person(), person({ name: ' NURIA ' })] }],
    ];
    for (const [reason, data] of wrong) expect(register(data)).toMatchObject(refused(reason));
    expect(event.as('admin.load', {})).toMatchObject({ clubs: [], competitors: [] });

    const { token } = good(register({}));
    expect(register({ club: { ...club, name: 'CLUB FENIX' }, competitors: [person({ name: 'Otra' })] })).toMatchObject(refused('duplicate'));
    expect(register({ club: null }, { token })).toMatchObject(refused('duplicate'));
    expect(register({ club: null })).toMatchObject({ error: { code: 'bad-request' } });
  });
});
