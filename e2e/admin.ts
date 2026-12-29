// A club with a phone, and the organiser at the panel, as people use the pages.
import { expect, type Page } from '@playwright/test';
import type { Club, Competitor } from '../shared/model.ts';

const main = (page: Page) => page.locator('main');

/** A new club registers its people with the page, one by one. */
export async function registerByHand(page: Page, url: string, club: Club, people: Competitor[]): Promise<void> {
  await page.goto(`${url}inscripcion/`);
  await page.getByRole('button', { name: 'Mi club no está' }).click({ timeout: 60_000 });
  await page.locator('#club-name').fill(club.name);
  await page.locator('#club-contact').fill(club.contact);
  await page.locator('#club-phone').fill(club.phone);
  await page.locator('#club-email').fill(club.email);
  await page.getByRole('button', { name: 'Continuar' }).click();
  for (const person of people) {
    const [year, month, day] = person.birthDate.split('-');
    await page.locator('#person-name').fill(person.name);
    await page.locator('#person-surname').fill(person.surname);
    await page.locator(`label:has(input[name=sex][value=${person.sex}])`).click();
    await page.locator('#person-day').fill(day!);
    await page.locator('#person-month').fill(month!);
    await page.locator('#person-year').fill(year!);
    await page.locator(`label:has(input[name=weight][value="${person.weightId}"])`).click();
    await page.locator('#person-belt').selectOption(person.belt);
    await page.locator(`label:has(input[name=level][value=${person.level}])`).click();
    if (person.level === 'B') await page.locator('form .check input').check();
    await page.locator('#person-licence').fill(person.licence);
    await page.getByRole('button', { name: 'Guardar y añadir otro' }).click();
    // Somebody with the same name and date needs a second press.
    if (await page.locator('#person-same').count()) await page.getByRole('button', { name: 'Guardar y añadir otro' }).click();
    await expect(page.locator('#person-name')).toHaveValue('');
    await expect(page.locator('#person-name')).toBeFocused(); // Ready for the next one.
  }
  await page.getByRole('button', { name: 'Revisar la lista' }).click();
  await page.locator('.panel .check input').check();
  await page.getByRole('button', { name: 'Terminar inscripción' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Inscripción hecha' })).toBeVisible({ timeout: 90_000 });
}

/** Leagues, tatamis, plan, save and publish, with the panel. */
export async function drawByHand(page: Page, url: string, password: string, tatamis: number): Promise<void> {
  await page.goto(`${url}admin/`);
  await page.locator('input[type=password]').fill(password);
  await main(page).locator('button[type=submit]').click();
  await expect(page.locator('.admin-page h1')).toBeVisible({ timeout: 60_000 });

  // Leagues with few people: the first neighbour that the panel offers, or one chosen by hand.
  await page.goto(`${url}admin/#/ligas`);
  await expect(page.locator('.draw-league').first()).toBeVisible();
  const offers = page.locator('.draw-small .button');
  while (await offers.count() > 0) {
    const left = await page.locator('.draw-small li').count();
    await offers.first().click();
    await expect.poll(() => page.locator('.draw-small li').count()).not.toBe(left);
  }
  while (await page.locator('.draw-small--stop .link-button').count() > 0) {
    const left = await page.locator('.draw-small--stop').count();
    await page.locator('.draw-small--stop .link-button').first().click();
    const join = page.locator('details[open]:has(.tag--error) .draw-join').first();
    await join.locator('select').selectOption({ index: 1 });
    await join.locator('button').click();
    await expect.poll(() => page.locator('.draw-small--stop').count()).toBeLessThan(left);
  }

  await page.goto(`${url}admin/#/tatamis`);
  const count = page.locator('.draw-count strong');
  await expect(count).toBeVisible();
  while (Number(await count.textContent()) < tatamis) await page.locator('.draw-step').last().click();
  while (Number(await count.textContent()) > tatamis) await page.locator('.draw-step').first().click();
  // Leagues of several weights need all their sizes in one tatami: the organiser gives every size to the last two.
  for (const tatami of [tatamis - 2, tatamis - 1]) {
    const sizes = page.locator('.draw-sizes').nth(tatami).locator('button[aria-pressed=false]');
    while (await sizes.count() > 0) await sizes.first().click();
  }
  await page.locator('main button', { hasText: /^Calcular/ }).click();
  await expect(page.locator('.draw-plan').first()).toBeVisible({ timeout: 10_000 });
  await expect(main(page).locator('.note--error')).toHaveCount(0);

  await page.locator('.draw-bar button', { hasText: 'Guardar el sorteo' }).click();
  await page.locator('.draw-bar button', { hasText: 'Publicar' }).click({ timeout: 90_000 });
  await page.locator('dialog button[type=submit]').click();
  await expect(page.locator('.draw-bar button', { hasText: 'Dejar de publicar' })).toBeVisible({ timeout: 90_000 });
}
