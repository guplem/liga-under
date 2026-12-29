// Pictures of the real production pages. It only looks.
import { chromium } from '@playwright/test';
const SITE = 'https://triunitystudios.com/liga-under/';
const browser = await chromium.launch({ args: ['--no-sandbox'] });
for (const width of [390, 1366]) {
  const page = await browser.newPage({ viewport: { width, height: 800 }, locale: 'es-ES' });
  page.on('pageerror', (error) => console.log('PAGE ERROR', page.url(), error.message));
  page.on('console', (message) => { if (message.type() === 'error') console.log('CONSOLE', page.url(), message.text()); });
  page.on('requestfailed', (request) => console.log('FAILED', request.url(), request.failure()?.errorText));
  for (const path of ['', '#/combates', '#/ligas', '#/competidores', 'inscripcion/', 'admin/', 'mesa/', 'privacidad.html', 'privacy.html', 'terms.html', 'hoja-arbitros.html', 'test/']) {
    await page.goto('about:blank');
    const answer = await page.goto(SITE + path);
    await page.waitForTimeout(6000);
    console.log(answer?.status(), path || '(home)', JSON.stringify((await page.locator('body').innerText()).replace(/\s+/g, ' ').slice(0, 350)));
    await page.screenshot({ path: `captures/live-${path.replace(/\W+/g, '_') || 'home'}-${width}.png`, fullPage: true });
  }
}
await browser.close();
