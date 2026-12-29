// The captures of the registration: each step, from a list already on the device.
import type { Page } from '@playwright/test';
import { emptyDraft, emptyPerson, type Draft, type Person } from './draft.ts';

const person = (id: string, more: Partial<Person>): Person => ({ ...emptyPerson(), id, name: 'Aina', surname: 'Inventada Ejemplo', sex: 'F', day: '3', month: '5', year: '2014', weightId: 'CF-33', belt: 'verde', level: 'A', ...more });
const people = [person('1', {}), person('2', { name: 'Biel', surname: 'Imaginario', sex: 'M', weightId: 'CM-37', level: 'B', noMedals: true })];
const listed: Draft = { ...emptyDraft(), step: 'people', mode: 'new', club: { name: 'Dojang Ejemplo', contact: 'Persona Inventada', phone: '600000123', email: '' }, people };
const payment = { clubName: 'Dojang Ejemplo', competitors: 13, total: 260, added: 10, addedAmount: 200, price: 20, account: 'ES00 0000 0000 0000 0000 0000', holder: 'Persona Inventada', concept: 'Dojang Ejemplo' };

const show = (draft: Draft, then?: (page: Page) => Promise<unknown>) => async (page: Page) => {
  await page.evaluate((text) => localStorage.setItem('liga-under:LOCAL:registration', text), JSON.stringify(draft));
  await page.reload();
  await page.waitForFunction(() => !document.querySelector('[aria-busy]'));
  await then?.(page);
  await page.evaluate(() => localStorage.removeItem('liga-under:LOCAL:registration'));
};
const shot = (name: string, draft: Draft, then?: (page: Page) => Promise<unknown>) => ({ name: `registration-${name}`, moment: 'registration' as const, path: 'inscripcion/', act: show(draft, then) });

export const registrationShots = [
  shot('club', emptyDraft()),
  shot('new', { ...emptyDraft(), mode: 'new', club: { name: '', contact: '', phone: '123', email: '' } }, (page) => page.locator('form button[type=submit]').click()),
  shot('people', { ...listed, form: person('', { name: 'Carla', weightId: '', level: 'B' }) }, (page) => page.locator('form button[type=submit]').click()),
  shot('review', { ...listed, step: 'review' }, (page) => page.locator('form button[type=submit]').click()),
  shot('payment', { ...emptyDraft(), step: 'payment', mode: 'existing', existing: { name: 'Dojang Ejemplo', token: 'fake', payment, competitors: [{ name: 'Aina', surname: 'Inventada', weightLabel: '-33', level: 'A' }] } }),
];
