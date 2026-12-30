// Pictures of the desk for `tools/captures.ts`, with a script that answers what each one needs.
import type { Page } from '@playwright/test';
import { daedoBout } from '../../../shared/daedo/testing.ts';

type Answer = Record<string, unknown> | 'none';
/** Opens the desk again as a device that already chose the tatami 3. */
async function open(page: Page, answer: Answer = 'none', stored: Record<string, unknown> = { session: { token: 't', until: null }, tatami: 3 }): Promise<void> {
  page.removeAllListeners('dialog');
  page.on('dialog', (dialog) => void dialog.accept());
  await page.unroute('**/exec');
  await page.route('**/exec', (route) => (answer === 'none' ? route.abort() : route.fulfill({ json: answer })));
  await page.evaluate((values) => {
    for (const key of Object.keys(localStorage)) if (key.startsWith('liga-under:LOCAL:desk:')) localStorage.removeItem(key);
    for (const [key, value] of Object.entries(values)) localStorage.setItem(`liga-under:LOCAL:desk:${key}`, JSON.stringify(value));
  }, stored);
  await page.evaluate(() => { location.hash = ''; });
  await page.reload();
  await page.waitForFunction(() => !document.querySelector('[aria-busy]'));
  await page.waitForTimeout(100); // The list goes to its current bout.
}
async function write(page: Page, ...points: string[]): Promise<void> {
  await page.locator('.is-current button').click();
  for (const [i, text] of points.entries()) await page.locator('.points').nth(i).fill(text);
}
const save = (page: Page) => page.locator('.result [type=submit]').click();

export const deskShots: { name: string; moment: 'live' | 'registration'; path: string; act(page: Page): Promise<unknown> }[] = [
  { name: 'desk-login', moment: 'live', path: 'mesa/', act: (page) => open(page, 'none', {}) },
  { name: 'desk-unpublished', moment: 'registration', path: 'mesa/', act: (page) => open(page, 'none', { session: { token: 't', until: null } }) },
  { name: 'desk-tatamis', moment: 'live', path: 'mesa/', act: (page) => open(page, 'none', { session: { token: 't', until: null } }) },
  { name: 'desk-list', moment: 'live', path: 'mesa/', act: (page) => open(page) },
  { name: 'desk-form', moment: 'live', path: 'mesa/', act: async (page) => { await open(page); await write(page, '7', '3', '4', '4'); } },
  { name: 'desk-files-doubt', moment: 'live', path: 'mesa/', act: async (page) => {
    await open(page);
    await page.locator('.is-current button').click();
    await page.locator('.points').first().waitFor();
    const [blue, red] = await page.locator('.result__sides .side__name').allTextContents();
    const files = daedoBout([['2-6'], ['10-14']], '1:RED;2:TIE;3:TIE;', { blue: blue!.toUpperCase(), red: red!.toUpperCase() });
    await page.locator('#csv-files').setInputFiles(files.map((file) => ({ name: file.name, mimeType: 'text/csv', buffer: Buffer.from(file.text) })));
    await page.locator('.result__round .note--warn').waitFor();
  } },
  { name: 'desk-list-pending', moment: 'live', path: 'mesa/', act: async (page) => { await open(page); await write(page, '7', '3', '4', '2'); await save(page); await page.waitForTimeout(300); } },
  { name: 'desk-conflict', moment: 'live', path: 'mesa/', act: async (page) => {
    await open(page);
    await write(page, '7', '3', '4', '2');
    const current = await page.evaluate(() => {
      const raw = JSON.parse(localStorage.getItem('liga-under:LOCAL:public:1')!) as { bouts: { tatami: number; status: string }[] };
      return raw.bouts.find((bout) => bout.tatami === 3 && bout.status === 'ongoing')!;
    });
    await page.unroute('**/exec');
    const rounds = [{ blue: 1, red: 4, winner: null }, { blue: 2, red: 9, winner: null }];
    await page.route('**/exec', (route) => route.fulfill({ json: { ok: false, error: { code: 'conflict', current: { ...current, status: 'finished', rounds, updatedAt: '2027-06-26T09:42:00.000Z', version: 'other' } } } }));
    await save(page);
    await page.locator('.waiting button').click();
    await page.locator('.compare').waitFor();
  } },
];
