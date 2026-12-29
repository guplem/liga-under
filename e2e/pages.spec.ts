import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { startLocal } from '../tools/local.ts';

let local: Awaited<ReturnType<typeof startLocal>>;
test.beforeAll(async () => { local = await startLocal(); });
test.afterAll(() => local.close());

for (const path of ['', 'inscripcion/', 'privacidad.html']) {
  test(`the page "${path}" opens with an empty Sheet, loads nothing from outside and is accessible`, async ({ page }) => {
    const outside: string[] = [];
    const errors: string[] = [];
    page.on('request', (request) => { if (!request.url().startsWith(local.url) && !request.url().startsWith('data:')) outside.push(request.url()); });
    page.on('pageerror', (error) => errors.push(error.message));
    await page.goto(local.url + path);
    await expect(page.locator('h1, form').first()).toBeVisible();
    const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa']).analyze();
    expect(violations.map((violation) => `${violation.id}: ${violation.nodes[0]?.target}`)).toEqual([]);
    expect(outside).toEqual([]);
    expect(errors).toEqual([]);
  });
}
