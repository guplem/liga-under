// What only the real Google can prove, on the test environment, after a rehearsal: ten saves at once, texts that stay texts,
// undo, a cell changed by hand, and the end of the event. It deletes the private data of the invented people.
import { randomUUID } from 'node:crypto';
import { appendFileSync } from 'node:fs';
import { sheetReader } from '../site/src/data/publicSheet.ts';
import { scriptClient, until } from './script-client.ts';

const script = scriptClient(process.env.SCRIPT_URL!);
const sheet = sheetReader(process.env.SHEET_URL!);
const say = (line: string) => { console.log(line); if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `- ${line}\n`); };
const seconds = (ms: number) => `${(ms / 1000).toFixed(1)} s`;
const must = (ok: boolean, what: string) => { if (!ok) throw new Error(what); };
const inPublic = async (id: string) => (await sheet.table('bouts')).find((bout) => bout.id === id);

script.token = (await script.call('session.open', { role: 'admin', password: process.env.E2E_PASSWORD_TEST! })).token;
const state = await script.call('admin.load', {});
must(state.environment === 'TEST', 'This is not the test environment');

// Google likes to read "-33" as a number and "03/05/2014" as a date.
must(state.issues.length === 0, `${state.issues.length} cells cannot be read`);
must(state.weights.every((weight) => /^[-+]\d+$/.test(weight.label)), 'A weight lost its sign');
must(state.competitors.every((person) => /^\d{4}-\d\d-\d\d$/.test(person.birthDate)), 'A birth date changed its form');
say(`Texts stay texts: ${state.weights.length} weights and ${state.competitors.length} birth dates.`);

const ten = state.bouts.filter((bout) => bout.kind === 'league' && bout.status === 'finished' && bout.rounds.length === 2).slice(0, 10);
must(ten.length === 10, 'Run a rehearsal first: ten finished bouts are needed');
// One save alone, as in a real event, with the log of the whole event.
const alone: number[] = [];
let inside = '';
for (const [i, bout] of ten.slice(0, 5).entries()) {
  const start = Date.now();
  const { version } = (await script.call('bout.save', { boutId: bout.id, version: bout.version, status: 'finished', rounds: bout.rounds, origin: 'manual', overwrite: false }, randomUUID())).bout;
  alone.push(Date.now() - start);
  Object.assign(ten[i]!, { version });
  inside = script.trace.map(([name, ms]) => `${name} ${ms}`).join(', ');
}
say(`One save alone, five times: ${alone.map(seconds).join(', ')}. The last one inside the script, in ms: ${inside}.`);

// Ten saves at once: every one is saved, once.
const times = await Promise.all(ten.map(async (bout, i) => {
  const start = Date.now();
  await script.call('bout.save', { boutId: bout.id, version: bout.version, status: 'finished', rounds: [{ blue: 20 + i, red: 1, winner: null }, { blue: 1, red: 20 + i, winner: null }], origin: 'manual', overwrite: false }, randomUUID());
  return Date.now() - start;
}));
times.sort((a, b) => a - b);
const after = new Map((await script.call('admin.load', {})).bouts.map((bout) => [bout.id, bout]));
must(ten.every((bout, i) => after.get(bout.id)!.rounds[0]!.blue === 20 + i && after.get(bout.id)!.rounds[1]!.red === 20 + i), 'A result was lost');
const { lines } = await script.call('admin.log', { limit: 10 });
must(lines.length === 10 && lines.every((line) => line.canUndo), 'The log does not have the ten saves');
say(`Ten saves at once: the first in ${seconds(times[0]!)}, half in ${seconds(times[5]!)}, the last in ${seconds(times[9]!)}. None lost.`);

await script.call('admin.undo', { logId: lines[9]!.id }, randomUUID());
const undone = (await script.call('admin.load', {})).bouts.filter((bout) => ten.some((one, i) => one.id === bout.id && bout.rounds[0]!.blue !== 20 + i));
must(undone.length === 1, `Undo changed ${undone.length} bouts instead of 1`);
say('Undo: only that bout went back.');

// A cell changed by hand reaches the public Sheet with the clock.
const hand = ten[5]!;
await script.call('test.edit', { tab: 'Combates', id: hand.id, header: 'A1 azul', value: '33' });
const waited = await until(async () => (await inPublic(hand.id))?.rounds[0]?.blue === 33, 8 * 60_000, 5000);
say(`A cell changed by hand was public after ${seconds(waited)}, with nobody pressing anything.`);

// After the event.
await script.call('admin.archive', {}, randomUUID());
await script.call('admin.erase', { confirmed: true }, randomUUID());
const end = await script.call('admin.load', {});
must(end.archivedAt !== '', 'There is no archive');
must(end.competitors.every((person) => person.birthDate === '' && person.licence === '') && end.clubs.every((club) => club.phone === '' && club.email === ''), 'Private data is still there');
must(end.bouts.filter((bout) => bout.status === 'finished').length === [...after.values()].filter((bout) => bout.status === 'finished').length, 'Results were lost');
say('Archive and deletion: phones, emails, birth dates and licences are gone, and the results stay.');
await script.call('admin.test', { action: 'clear' }, randomUUID()); // The next trial makes its own event again.
