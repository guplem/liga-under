// The organiser marks somebody absent, and hides the draw for a moment, while a referee is typing the result of that person.
import { randomUUID } from 'node:crypto';
import { expect, test } from '@playwright/test';
import { inventEvent } from '../shared/invented.ts';
import { planEvent } from '../shared/planner.ts';
import { startLocal, LOCAL_PASSWORD } from '../tools/local.ts';
import { drawnLeagues, planInput, SIX_TATAMIS } from '../tools/scene.ts';
import { scriptClient } from '../tools/script-client.ts';
import { enterDesk, typeRounds } from './desk.ts';

test('nothing closes the form that a referee is filling, and a bout that was fought counts', async ({ page }) => {
  const { url, close } = await startLocal();
  const admin = scriptClient(`${url}exec`);
  admin.token = (await admin.call('session.open', { role: 'admin', password: LOCAL_PASSWORD })).token;
  let state = await admin.call('admin.load', {});
  await admin.call('admin.test', { action: 'fill', ...inventEvent({ seed: 3, clubs: 12, competitors: 70, config: state.config, weights: state.weights }) }, randomUUID());
  state = await admin.call('admin.load', {});
  const { leagues, members } = drawnLeagues(state);
  const plan = planEvent(planInput({ config: state.config, competitors: state.competitors.map((person) => ({ ...person, leagueId: members[person.id] ?? '' })), leagues, tatamis: SIX_TATAMIS }));
  if (!plan.ok) throw new Error(JSON.stringify(plan.problems));
  await admin.call('admin.draw', { leagues, members, tatamis: SIX_TATAMIS, bouts: plan.bouts, summary: 'Prueba', force: false }, randomUUID());
  await admin.call('admin.publish', { published: true });
  await admin.call('admin.referee', { on: true, password: 'patada azul' });

  await enterDesk(page, url, 'patada azul', plan.bouts[0]!.tatami);
  const id = (await page.locator('.desk tr.is-current').getAttribute('data-bout'))!;
  const row = page.locator(`[data-bout="${id}"]`);
  await row.getByRole('button', { name: 'Empezar' }).click();
  await row.getByRole('button', { name: 'Poner resultado' }).click();
  await page.locator('.points').first().fill('7');

  state = await admin.call('admin.load', {});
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
