// Who can enter, for how long, and what each one can do.
import { createHmac } from 'node:crypto';
import { afterEach, describe, expect, it } from 'vitest';
import type { PasswordRecord } from './src/config.ts';
import { ADMIN_PASSWORD, REFEREE_PASSWORD, clubs, good, open, people, published, type Event } from './testing/event.ts';

let event: Event;
afterEach(() => expect(event.google.problems).toEqual([]));

/** The format of the first script, written here again on purpose: the passwords already set must keep working. */
function record(password: string): PasswordRecord {
  let hash = password;
  for (let i = 0; i < 500; i++) hash = createHmac('sha256', 'a-salt').update(hash).digest('hex');
  return { v: 1, salt: 'a-salt', iterations: 500, hash };
}
const login = (role: 'admin' | 'referee', password: string, device?: string) => event.google.request('session.open', { role, password }, device ? { device } : {});
const BAD = { ok: false, error: { code: 'bad-password' } };

describe('the admin password', () => {
  it('of the first script still works, and the one of the automatic tests only on TEST', () => {
    for (const environment of ['TEST', 'PRODUCTION'] as const) {
      event = open({ environment, testLogin: record('only-for-tests') });
      event.google.properties.set('ADMIN_PASSWORD', JSON.stringify(record('set-long-ago')));
      expect(login('admin', 'set-long-ago')).toMatchObject({ ok: true });
      expect(login('admin', 'only-for-tests')).toMatchObject(environment === 'TEST' ? { ok: true } : BAD);
      expect(event.google.problems).toEqual([]);
    }
  });

  it('changed with the menu closes the sessions of before', () => {
    event = open();
    event.google.setAdminPassword('otra-clave-larga');
    expect(event.google.request('admin.load', {}, { token: event.admin })).toMatchObject({ error: { code: 'session' } });
    expect(login('admin', ADMIN_PASSWORD)).toMatchObject(BAD);
    expect(login('admin', 'otra-clave-larga')).toMatchObject({ ok: true });
  });
});

describe('a session', () => {
  it('of a referee saves results and nothing else, and ends when the access is turned off or its password changes', () => {
    event = published();
    const works = (token: string) => event.save('CF-29-A.1', ['1-0', '1-0'], { token }).ok;
    expect(event.google.request('admin.load', {}, { token: event.referee })).toMatchObject({ error: { code: 'session' } });
    expect([works(event.referee), works(event.admin)]).toEqual([true, true]);

    event.as('admin.referee', { on: false, password: null });
    expect(works(event.referee)).toBe(false);
    expect(login('referee', REFEREE_PASSWORD)).toMatchObject({ error: { code: 'closed' } });
    event.as('admin.referee', { on: true, password: null });
    expect(works(event.referee)).toBe(false); // The old session does not come back.

    const { token } = good(login('referee', REFEREE_PASSWORD));
    event.as('admin.referee', { on: true, password: 'otra-para-hoy' });
    expect([works(token), works(event.admin)]).toEqual([false, true]);
  });

  it('expires, and cannot be written by hand', () => {
    event = published();
    const [body, signature] = event.referee.split('.') as [string, string];
    const forged = Buffer.from(Buffer.from(body, 'base64url').toString().replace('referee', 'admin')).toString('base64url');
    expect(event.google.request('admin.load', {}, { token: `${forged}.${signature}` })).toMatchObject({ error: { code: 'session' } });
    event.google.advance(17 * 3_600_000);
    expect(event.google.request('admin.load', {}, { token: event.admin })).toMatchObject({ error: { code: 'session' } });
  });
});

describe('wrong passwords', () => {
  it('are free 5 times, then wait up to 20 seconds, and guessing during the wait does not make it longer', () => {
    event = published();
    for (let i = 0; i < 5; i++) expect(login('referee', 'no')).toMatchObject(BAD);
    expect(login('referee', REFEREE_PASSWORD)).toMatchObject({ error: { code: 'wait', seconds: 2 } });
    for (let i = 0; i < 30; i++) login('referee', 'no');
    event.google.advance(2100);
    expect(login('referee', REFEREE_PASSWORD)).toMatchObject({ ok: true });

    for (let i = 0; i < 12; i++) {
      login('referee', 'no');
      event.google.advance(21_000);
    }
    login('referee', 'no');
    expect(login('referee', REFEREE_PASSWORD)).toMatchObject({ error: { code: 'wait', seconds: 20 } });
  });

  it('of a stranger do not stop a device that was already in', () => {
    event = published();
    good(login('referee', REFEREE_PASSWORD, 'table-3'));
    for (let i = 0; i < 6; i++) login('referee', 'no', 'stranger');
    expect(login('referee', REFEREE_PASSWORD, 'stranger')).toMatchObject({ error: { code: 'wait' } });
    expect(login('referee', REFEREE_PASSWORD, 'table-3')).toMatchObject({ ok: true });
  });
});

describe('the phone of a club', () => {
  it('opens only its own names and amount, in any format, and slows down who guesses', () => {
    event = open();
    event.as('admin.test', { action: 'fill', clubs, competitors: people });
    const phone = (typed: string) => event.google.request('club.open', { clubId: 'K901', phone: typed });
    expect(phone('611 222 334')).toMatchObject(BAD);
    expect(phone('333')).toMatchObject(BAD);
    const answer = good(phone('+34 611-22 23 33'));
    expect(answer).toMatchObject({ name: 'Club Drac', payment: { competitors: 6, total: 240, added: 0 } });
    expect(answer.competitors[0]).toEqual({ name: 'Aina', surname: 'Inventada', weightLabel: '-29', level: 'A' });
    expect(event.google.request('admin.load', {}, { token: answer.token })).toMatchObject({ error: { code: 'session' } });

    for (let i = 0; i < 12; i++) {
      phone('600000000');
      event.google.advance(301_000);
    }
    phone('600000000');
    expect(phone('611222333')).toMatchObject({ error: { code: 'wait', seconds: 300 } });
    expect(event.google.request('club.open', { clubId: 'K902', phone: '644555666' })).toMatchObject({ ok: true });
  });
});
