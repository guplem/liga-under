// The files of the scoreboard with the two odd shapes that real ones have, from the drop to the public page.
import { expect, test, type Page } from '@playwright/test';
import { daedoBout } from '../shared/daedo/testing.ts';
import type { DaedoFile } from '../shared/daedo/index.ts';
import { startLocal, LOCAL_PASSWORD } from '../tools/local.ts';
import { scriptClient } from '../tools/script-client.ts';
import { publishInvented } from './admin.ts';
import { enterDesk } from './desk.ts';

/** As from a folder of the computer: the files fall on the page, not on a button. */
const drop = (page: Page, files: DaedoFile[]) => page.evaluate((list) => {
  const dataTransfer = new DataTransfer();
  for (const { name, text } of list) dataTransfer.items.add(new File([text], name, { type: 'text/csv' }));
  document.body.dispatchEvent(new DragEvent('drop', { dataTransfer, bubbles: true, cancelable: true }));
}, files);

test('files whose clocks disagree are read, and a tie with different points waits for the referee', async ({ page, context }) => {
  const { url, close } = await startLocal();
  const admin = scriptClient(`${url}exec`);
  admin.token = (await admin.call('session.open', { role: 'admin', password: LOCAL_PASSWORD })).token;
  const { plan } = await publishInvented(admin, 'patada azul');
  const { tatami } = plan.bouts[0]!;
  await enterDesk(page, url, 'patada azul', tatami);

  const save = page.getByRole('button', { name: 'Guardar y pasar al siguiente' });
  const second = page.locator('.result__round').nth(1);
  const open = async (shape: { early?: number; lasts?: number }) => {
    const id = (await page.locator('.desk tr.is-current').getAttribute('data-bout'))!;
    await page.locator(`[data-bout="${id}"]`).getByRole('button', { name: 'Empezar' }).click();
    await page.locator(`[data-bout="${id}"]`).getByRole('button', { name: 'Poner resultado' }).click();
    const [blue, red] = await page.locator('.result__sides .side__name').allTextContents();
    await drop(page, daedoBout([['2-6'], ['10-14']], '1:RED;2:TIE;3:TIE;', { name: '20270626100000-104', blue: blue!.toUpperCase(), red: red!.toUpperCase(), ...shape }));
    // What was understood: all the points, and one round that nobody has won yet.
    await expect(page.locator('.points').nth(3)).toHaveValue('14');
    expect(await page.locator('.points').evaluateAll((all) => all.map((box) => (box as HTMLInputElement).value))).toEqual(['2', '6', '10', '14']);
    await expect(second).toContainText('El marcador lo dejó en empate, pero los puntos son distintos. ¿Quién ganó el asalto?');
    await expect(page.locator('.csv')).not.toContainText('Comprueba los puntos y guarda');
    await save.click();
    await expect(page.locator('.result__total')).toHaveText('Falta decir quién ganó el asalto 2.');
    return id;
  };

  // The referee says that the other side won the round.
  const changed = await open({ early: 95_000 });
  await second.getByRole('button', { name: 'Gana AZUL' }).click();
  await expect(page.locator('.result__total')).toHaveText('Empate, 1-1');
  await save.click();
  await expect(page.locator('.result')).toHaveCount(0);
  // The referee confirms what the points say.
  const confirmed = await open({ lasts: -4 });
  await second.getByRole('button', { name: 'Gana ROJO' }).click();
  await expect(page.locator('.result__total')).toContainText('Gana ROJO');
  await save.click();
  await expect(page.locator('.result')).toHaveCount(0);

  const visitor = await context.newPage();
  await expect.poll(async () => (await admin.call('admin.load', {})).bouts.filter((bout) => [changed, confirmed].includes(bout.id)).map((bout) => [bout.status, bout.origin, bout.rounds.map((round) => round.winner)])).toEqual([
    ['finished', 'csv', [null, 'blue']], ['finished', 'csv', [null, null]],
  ]);
  await visitor.goto(`${url}#/combates/${tatami}`);
  const shown = (id: string) => visitor.locator(`[data-bout="${id}"]`).first();
  await visitor.locator('.fold summary').first().click();
  await expect(shown(changed)).toContainText('1–1');
  await expect(shown(confirmed)).toContainText('0–2');
  close();
});
