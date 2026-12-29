// A referee at a table, as a person uses the page: looks for the yellow row, presses its button, types and saves.
import { expect, type Page } from '@playwright/test';
import { daedoBout } from '../shared/daedo/testing.ts';
import type { Bout, Round } from '../shared/model.ts';
import { roundWinner } from '../shared/results.ts';
import { randomRounds } from '../tools/scene.ts';

export type Typed = Map<string, { blueId: string; redId: string; rounds: Round[] }>;

export async function enterDesk(page: Page, url: string, password: string, tatami: number): Promise<void> {
  await page.goto(`${url}mesa/`);
  await page.locator('input[type=password]').fill(password);
  await page.getByRole('button', { name: 'Entrar' }).click();
  await page.locator('.tatamis__one', { hasText: new RegExp(`Tatami ${tatami}(?!\\d)`) }).click();
  await expect(page.locator('.desk')).toBeVisible();
}

export async function typeRounds(page: Page, rounds: Round[]): Promise<void> {
  const boxes = page.locator('.points');
  for (const [i, round] of rounds.entries()) {
    await boxes.nth(i * 2).fill(String(round.blue));
    await boxes.nth(i * 2 + 1).fill(String(round.red));
    if (round.winner) await page.locator('.result__round').nth(i).locator(`.pick__${round.winner}`).click();
  }
}
async function save(page: Page): Promise<void> {
  await page.getByRole('button', { name: 'Guardar y pasar al siguiente' }).click();
  await expect(page.locator('.result')).toHaveCount(0).catch(async () => {
    const boxes = await page.locator('.points').evaluateAll((all) => all.map((box) => (box as HTMLInputElement).value));
    throw new Error(`The form is still open with ${JSON.stringify(boxes)}: ${await page.locator('.result').innerText()}\nCursor: ${await page.evaluate(() => document.activeElement?.outerHTML)}`);
  });
}

/** Fights every bout of the tatami, in order. `each` can do something else before each one, such as cutting the internet. */
export async function runTatami(page: Page, options: { bouts: Map<string, Bout>; total: number; typed: Typed; random: () => number; csv?: boolean; wait?: number; each?(done: number): Promise<void>; /** Nothing to do for some seconds. */ idle?(): Promise<void> }): Promise<void> {
  const { bouts, total, typed, random, csv = false, wait = 60_000, each, idle } = options;
  for (let done = 0; ; done++) {
    // A final can wait for its rivals, or for Steve.
    const since = Date.now();
    while (await page.locator('.desk tr.is-current').count() === 0 && await page.locator('.desk tr.is-done').count() !== total) {
      const waited = Date.now() - since;
      if (waited > wait) {
        const left = await page.locator('.desk tbody tr:not(.is-done)').allInnerTexts();
        throw new Error(`Nothing to do for ${wait / 1000} s, with ${left.length} bouts left:\n${left.join('\n').replace(/[^\S\n]+/g, ' ')}`);
      }
      if (waited > 5000) await idle?.();
      await page.waitForTimeout(100);
    }
    if (Date.now() - since > 8000) console.log(`${await page.title()}: waited ${Math.round((Date.now() - since) / 1000)} s for a final`);
    const row = page.locator('.desk tr.is-current');
    if (await row.count() === 0) return;
    await each?.(done);
    // A bout lasts minutes, so a table with internet never has more than one or two on their way.
    await expect.poll(() => page.locator('.desk .tag', { hasText: 'Enviando' }).count(), { timeout: 300_000, intervals: [50, 250, 1000] }).toBeLessThan(3);
    const id = (await row.getAttribute('data-bout'))!;
    const bar = page.locator(`[data-bout="${id}"]`);
    const start = bar.getByRole('button', { name: 'Empezar' });
    if (await start.count()) await start.click({ timeout: 5000 }).catch(() => undefined);
    // Somebody can be marked absent in this very moment: then this bout is not fought, and the table goes on.
    const enter = bar.getByRole('button', { name: 'Poner resultado' });
    await expect(enter.or(bar.getByText('No se disputa'))).toBeVisible({ timeout: 15_000 });
    const opened = await enter.click({ timeout: 3000 }).then(() => true, () => false);
    if (!opened) { done--; continue; }
    const bout = bouts.get(id)!;
    const rounds = randomRounds(bout.kind, random);
    if (csv && done % 3 === 0) {
      const sides = page.locator('.result__sides .side__name');
      await expect(sides).toHaveCount(2);
      const names = await sides.allTextContents();
      const files = daedoBout(rounds.map((round) => [`${round.blue}-${round.red}`, ['BLUE_HEAD_POINT', 'RED_BODY_POINT']]), rounds.map((round, i) => `${i + 1}:${roundWinner(round)!.toUpperCase()};`).join(''), { blue: names[0]!.toUpperCase(), red: names[1]!.toUpperCase() });
      await page.locator('#csv-files').setInputFiles(files.map((file) => ({ name: file.name, mimeType: 'text/csv', buffer: Buffer.from(file.text) })));
      await expect(page.locator('.points').first()).toHaveValue(String(rounds[0]!.blue));
    } else await typeRounds(page, rounds);
    await save(page);
    typed.set(id, { blueId: bout.blueId, redId: bout.redId, rounds });
  }
}

/** Opens a finished bout again and changes its result. */
export async function correct(page: Page, id: string, rounds: Round[], typed: Typed): Promise<void> {
  await page.locator(`[data-bout="${id}"]`).getByRole('button', { name: 'Corregir' }).click();
  await typeRounds(page, rounds);
  await save(page);
  typed.set(id, { ...typed.get(id)!, rounds });
}

/**
 * When the page says that a final is now of other people, the referee forgets the old one. True if something was asked.
 * Any other question fails here: only one table writes each bout, so nobody can have saved another result.
 */
export async function decide(page: Page, typed: Typed): Promise<boolean> {
  const asked = page.locator('.desk tr', { has: page.getByRole('button', { name: 'Decidir' }) });
  const some = await asked.count() > 0;
  while (await asked.count() > 0) {
    const id = (await asked.first().getAttribute('data-bout'))!;
    await asked.first().getByRole('button', { name: 'Decidir' }).click();
    await page.getByRole('button', { name: 'No guardar mi resultado' }).click({ timeout: 10_000 }).catch(async () => {
      throw new Error(`The table asks about ${id}, and it should not: ${await page.locator('main, .desk-page').first().innerText()}`);
    });
    console.log(`${id} was of other people, and is fought again`);
    await expect(page.locator('.desk')).toBeVisible();
    typed.delete(id);
  }
  return some;
}
