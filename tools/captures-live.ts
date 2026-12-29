// Pictures of the real pages of production, and how long they take on a middle phone with slow 4G. It only reads.
import { mkdirSync } from 'node:fs';
import { chromium } from '@playwright/test';

const SITE = 'https://triunitystudios.com/liga-under/';
const PAGES = ['', '#/combates', '#/ligas', '#/competidores', 'inscripcion/', 'admin/', 'mesa/', 'privacidad.html', 'privacy.html', 'terms.html', 'hoja-arbitros.html', 'test/', 'test/#/combates'];
mkdirSync('captures', { recursive: true });
const browser = await chromium.launch({ args: ['--no-sandbox'] });
const wrong: string[] = [];
await Promise.all([390, 1366].map(async (width) => {
  const page = await browser.newPage({ viewport: { width, height: 800 }, locale: 'es-ES' });
  page.on('pageerror', (error) => wrong.push(`${page.url()}: ${error.message}`));
  // A page that is left behind stops its own requests.
  page.on('requestfailed', (request) => request.failure()?.errorText !== 'net::ERR_ABORTED' && wrong.push(`${request.url()}: ${request.failure()?.errorText}`));
  for (const path of PAGES) {
    await page.goto('about:blank');
    const answer = await page.goto(SITE + path);
    if (answer?.status() !== 200) wrong.push(`${path} answers ${answer?.status()}`);
    await page.waitForFunction(() => !document.querySelector('[aria-busy]'), undefined, { timeout: 20_000 }).catch(() => wrong.push(`${path} is still loading after 20 s`));
    await page.screenshot({ path: `captures/live-${path.replace(/\W+/g, '_') || 'home'}-${width}.png`, fullPage: true });
  }
}));

// The archive of the first edition still shows its data.
const old = await browser.newPage();
await old.goto('https://triunitystudios.com/web-projects/liga-under-tkd/');
await old.waitForTimeout(8000);
await old.screenshot({ path: 'captures/live-first-edition.png' });

// Slow 4G and a processor 4 times slower, three visits each, with nothing kept from before.
for (const path of ['', 'test/', 'inscripcion/', 'test/#/combates']) {
  const times: number[] = [];
  for (let visit = 0; visit < 3; visit++) {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const page = await context.newPage();
    const chrome = await context.newCDPSession(page);
    await chrome.send('Network.emulateNetworkConditions', { offline: false, latency: 150, downloadThroughput: 1_600_000 / 8, uploadThroughput: 750_000 / 8 });
    await chrome.send('Emulation.setCPUThrottlingRate', { rate: 4 });
    await page.goto(SITE + path);
    await page.waitForTimeout(6000);
    times.push(await page.evaluate(() => new Promise<number>((done) => new PerformanceObserver((list) => done(list.getEntries().at(-1)!.startTime)).observe({ type: 'largest-contentful-paint', buffered: true }))));
    await context.close();
  }
  console.log(`Main content of ${path || 'the home page'}: ${times.sort((a, b) => a - b).map((time) => `${(time / 1000).toFixed(1)} s`).join(', ')}`);
}
await browser.close();
for (const line of wrong) console.log(`WRONG ${line}`);
if (wrong.length > 0) process.exitCode = 1;
