// The captures of the first half of the panel, for tools/captures.ts.
import type { Page } from '@playwright/test';
import type { Moment } from '../../../tools/scene.ts';

async function enter(page: Page): Promise<void> {
  await page.evaluate(() => sessionStorage.setItem('liga-under:LOCAL:admin', 'fake'));
  await page.reload();
  await page.waitForSelector('.admin-page');
  await page.waitForFunction(() => !document.querySelector('[aria-busy]'));
  await page.evaluate(() => document.fonts.ready);
}
const shot = (name: string, moment: Moment, hash: string, act?: (page: Page) => Promise<unknown>) => ({
  name: `admin-${name}`, moment, path: `admin/#/${hash}`,
  act: async (page: Page) => { await enter(page); await act?.(page); },
});

export const adminShots = [
  { name: 'admin-login', moment: 'live' as Moment, path: 'admin/', act: (page: Page) => page.evaluate(() => sessionStorage.clear()) },
  shot('overview', 'live', '', (page) => page.locator('.admin-todo summary').first().click()),
  shot('overview-empty', 'waiting', ''),
  shot('registrations', 'registration', 'inscripciones', async (page) => {
    await page.locator('.admin-club__head').first().click();
  }),
  shot('person', 'registration', 'inscripciones', async (page) => {
    await page.locator('.admin-club__head').first().click();
    await page.locator('.admin-people .link-button').first().click();
  }),
  shot('confirm', 'registration', 'inscripciones', async (page) => {
    await page.locator('.admin-club__head').first().click();
    await page.locator('.admin-club__body .admin-danger').first().click();
  }),
  shot('level', 'registration', 'nivel'),
  shot('settings', 'live', 'ajustes'),
  shot('log', 'live', 'registro'),
];
