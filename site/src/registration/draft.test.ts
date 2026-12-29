import { describe, expect, it } from 'vitest';
import { defaultConfig } from '../../../shared/tabs.ts';
import { defaultWeights } from '../../../shared/weights.ts';
import { answered, checkPerson, emptyDraft, emptyPerson, failed, loadDraft, savePerson, saveDraft, startSend, type Person } from './draft.ts';

const rules = { config: { ...defaultConfig(), date: '2027-06-26' }, weights: defaultWeights() };
const child: Person = { ...emptyPerson(), name: 'Aina', surname: 'Inventada', sex: 'F', day: '3', month: '5', year: '2014', weightId: 'CF-33', belt: 'verde', level: 'A' };

const memory = () => {
  const map = new Map<string, string>();
  return { getItem: (k: string) => map.get(k) ?? null, setItem: (k: string, v: string) => void map.set(k, v), removeItem: (k: string) => void map.delete(k) };
};
const listed = () => ({ ...savePerson({ ...emptyDraft(), form: child }), mode: 'new' as const, club: { name: 'Dojang Ejemplo', contact: 'Persona Inventada', phone: '600 000 123', email: '' } });
let made = 0;
const makeKey = () => `key-${++made}`;

describe('the list of a coach', () => {
  it('is all there after a reload', () => {
    const store = memory();
    const draft = { ...listed(), step: 'review' as const, form: { ...emptyPerson(), name: 'Half typed' } };
    saveDraft(store, draft);
    expect(loadDraft(store)).toEqual(draft);
  });

  it('keeps the key and what was sent after a lost answer, and takes a new key after success', () => {
    const store = memory();
    const sent = startSend(listed(), makeKey);
    saveDraft(store, failed(sent, null));
    const again = startSend(loadDraft(store), makeKey);
    expect(again.pending).toEqual(sent.pending);

    const done = answered(again, { token: 't', payment: { clubName: 'Dojang Ejemplo', competitors: 1, total: 20, added: 1, addedAmount: 20, price: 20, account: '', holder: '', concept: 'Dojang Ejemplo' } });
    expect(done.people).toEqual([]);
    expect(done.step).toBe('payment');
    expect(JSON.stringify(done)).not.toContain('2014');
    const next = startSend({ ...savePerson({ ...done, form: child }) }, makeKey);
    expect(next.pending!.key).not.toBe(sent.pending!.key);
    expect(next.pending!.request.club).toBeNull();
  });
});

describe('a competitor', () => {
  it('needs a weight of the age that the birth year gives', () => {
    expect(checkPerson(child, rules)).toEqual({});
    expect(checkPerson({ ...child, year: '2010' }, rules)).toHaveProperty('weightId');
  });
  it('cannot be born in a year without an open category, or on a day that does not exist', () => {
    expect(checkPerson({ ...child, year: '2022' }, rules).date).toBe('year');
    expect(checkPerson({ ...child, day: '31', month: '2' }, rules).date).toBe('date');
  });
  it('of level B needs the declaration', () => {
    expect(checkPerson({ ...child, level: 'B' }, rules)).toEqual({ noMedals: 'required' });
    expect(checkPerson({ ...child, level: 'B', noMedals: true }, rules)).toEqual({});
  });
});
