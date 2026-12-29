// Pictures of the screens, to look at them. `node tools/captures.ts [filter]` writes them in captures/.
import { chromium, type Page } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { makeScene, publicTabs, type Moment } from './scene.ts';
import { serve } from './server.ts';

const WIDTHS = [390, 768, 1366];
const SHOTS: { name: string; moment: Moment; path: string; act?(page: Page): Promise<unknown> }[] = [
  { name: 'home-waiting', moment: 'waiting', path: '' },
  { name: 'home-registration', moment: 'registration', path: '' },
  { name: 'home-draw', moment: 'draw', path: '' },
  { name: 'home-live', moment: 'live', path: '' },
  { name: 'home-finished', moment: 'finished', path: '' },
  { name: 'desk-list', moment: 'live', path: 'mesa/', act: (page) => page.evaluate(() => document.querySelector('.is-current')?.scrollIntoView({ block: 'center' })) },
  { name: 'desk-form', moment: 'live', path: 'mesa/', act: async (page) => {
    await page.locator('.is-current button').click();
    for (const [i, points] of ['7', '3', '4', '4'].entries()) await page.locator('.points').nth(i).fill(points);
  } },
];
const filter = process.argv[2] ?? '';
const languages = (process.argv[3] ?? 'es').split(',');
mkdirSync('captures', { recursive: true });
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined, args: ['--no-sandbox'] });
await Promise.all([...new Set(SHOTS.map((shot) => shot.moment))].map(async (moment) => {
  const shots = SHOTS.filter((shot) => shot.moment === moment && shot.name.includes(filter));
  if (shots.length === 0) return;
  const tabs = publicTabs(makeScene(moment));
  const { url, server } = await serve('dist/site', { tabs: () => tabs });
  for (const language of languages) for (const width of WIDTHS) {
    const page = await browser.newPage({ viewport: { width, height: width < 700 ? 844 : 768 }, reducedMotion: 'reduce' });
    page.on('pageerror', (error) => console.log(shots[0]!.name, error.message));
    await page.addInitScript(`try { localStorage.setItem('liga-under:language', '${language}') } catch {}`);
    for (const shot of shots) {
      await page.goto('about:blank');
      await page.goto(url + shot.path);
      await page.waitForFunction(() => !document.querySelector('[aria-busy]'), undefined, { timeout: 10_000 });
      await page.evaluate(() => document.fonts.ready);
      await shot.act?.(page);
      await page.screenshot({ path: `captures/${shot.name}-${width}-${language}.png`, fullPage: !shot.name.startsWith('desk-list') });
    }
    await page.close();
  }
  server.close();
}));
await browser.close();
