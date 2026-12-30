// The organiser marks somebody absent, and hides the draw for a moment, while a referee is typing the result of that person.
import { randomUUID } from 'node:crypto';
import { expect, test } from '@playwright/test';
import { startLocal, LOCAL_PASSWORD } from '../tools/local.ts';
import { scriptClient } from '../tools/script-client.ts';
import { publishInvented } from './admin.ts';
import { enterDesk, typeRounds } from './desk.ts';

test('nothing closes the form that a referee is filling, and a bout that was fought counts', async ({ page }) => {
  const { url, close } = await startLocal();
  const admin = scriptClient(`${url}exec`);
  admin.token = (await admin.call('session.open', { role: 'admin', password: LOCAL_PASSWORD })).token;
  const { plan } = await publishInvented(admin, 'patada azul');

  await enterDesk(page, url, 'patada azul', plan.bouts[0]!.tatami);
  const id = (await page.locator('.desk tr.is-current').getAttribute('data-bout'))!;
  const row = page.locator(`[data-bout="${id}"]`);
  await row.getByRole('button', { name: 'Empezar' }).click();
  await row.getByRole('button', { name: 'Poner resultado' }).click();
  await page.locator('.points').first().fill('7');

  const state = await admin.call('admin.load', {});
  const { version, ...person } = state.competitors.find((one) => one.id === state.bouts.find((bout) => bout.id === id)!.redId)!;
  const read = page.waitForResponse(async (answer) => answer.url().includes('sheet=Combates') && (await answer.text()).split('\n').some((line) => line.startsWith(`"${id}"`) && line.includes('"sí"')), { timeout: 40_000 });
  await admin.call('admin.save', { changes: [{ tab: 'competitors', id: person.id, version, record: { ...person, absent: true } }], summary: 'Ausente' }, randomUUID());
  await read;
  await page.waitForTimeout(500);

  await expect(page.locator('.points').first()).toHaveValue('7');

  const hidden = page.waitForResponse(async (answer) => answer.url().includes('sheet=Combates') && !(await answer.text()).includes(`"${id}"`), { timeout: 40_000 });
  await admin.call('admin.publish', { published: false });
  await hidden;
  await page.waitForTimeout(500);
  await expect(page.locator('.points').first()).toHaveValue('7');
  await admin.call('admin.publish', { published: true });
  await typeRounds(page, [{ blue: 7, red: 2, winner: null }, { blue: 5, red: 3, winner: null }]);
  await page.getByRole('button', { name: 'Guardar y pasar al siguiente' }).click();
  await expect(row.getByText('2–0')).toBeVisible({ timeout: 40_000 }); // The list comes back when the page reads the draw again.
  await expect.poll(async () => (await admin.call('admin.load', {})).bouts.find((bout) => bout.id === id)!.status).toBe('finished');
  close();
});
