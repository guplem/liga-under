// How many phones can read the public test Sheet at once. Only from GitHub Actions, never from a computer of ours.
// Each reader behaves like the page: the bouts every 12 to 15 seconds. It stops at the first sign of a block.
import { appendFileSync } from 'node:fs';
import { nextDelay } from '../site/src/data/live.ts';

const url = `${process.env.SHEET_URL!}/gviz/tq?tqx=out:csv&headers=1&sheet=Combates`;
if (!process.env.GITHUB_ACTIONS) throw new Error('Only from GitHub Actions');
const steps = process.env.STEPS!.split(',').map(Number);
const HOLD = Number(process.env.HOLD ?? 60) * 1000;
const lines = [`### ${process.env.CASE}`, '', '| Readers | Requests | Errors | Median | Slowest 5 % | KB each |', '| --- | --- | --- | --- | --- | --- |'];
let readers = 0;
let blocked = false;
let results: { ms: number; status: number; size: number }[] = [];

async function reader(): Promise<void> {
  await new Promise((done) => setTimeout(done, Math.random() * 13_000));
  while (!blocked) {
    const start = performance.now();
    try {
      const answer = await fetch(url, { cache: 'no-store', signal: AbortSignal.timeout(20_000) });
      const body = await answer.text();
      results.push({ ms: performance.now() - start, status: answer.ok && body.startsWith('"') ? 200 : answer.status === 200 ? 599 : answer.status, size: body.length });
    } catch { results.push({ ms: performance.now() - start, status: 0, size: 0 }); }
    await new Promise((done) => setTimeout(done, nextDelay(0, Math.random())));
  }
}

for (const step of steps) {
  for (; readers < step; readers++) void reader();
  await new Promise((done) => setTimeout(done, 14_000)); // Everybody has arrived.
  results = [];
  await new Promise((done) => setTimeout(done, HOLD));
  const list = [...results];
  const bad = list.filter((item) => item.status !== 200);
  const times = list.map((item) => item.ms).sort((a, b) => a - b);
  const at = (part: number) => `${Math.round(times[Math.floor(times.length * part)] ?? 0)} ms`;
  lines.push(`| ${step} | ${list.length} | ${bad.length} ${[...new Set(bad.map((item) => item.status))].join(' ')} | ${at(0.5)} | ${at(0.95)} | ${Math.round((list[0]?.size ?? 0) / 1024)} |`);
  console.log(lines.at(-1));
  if (bad.length > list.length * 0.02) { lines.push('', `Stopped at ${step}: Google started to refuse.`); break; }
}
blocked = true;
appendFileSync(process.env.GITHUB_STEP_SUMMARY!, `${lines.join('\n')}\n`);
process.exit(0);
