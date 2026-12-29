// The trial of each deployment, on the test environment with the real Google: log in, save one result, see it in public.
import { randomUUID } from 'node:crypto';
import { inventEvent } from '../shared/invented.ts';
import { planEvent } from '../shared/planner.ts';
import { randomFrom } from '../shared/random.ts';
import { sheetReader } from '../site/src/data/publicSheet.ts';
import { drawnLeagues, planInput, randomRounds, SIX_TATAMIS } from './scene.ts';
import { scriptClient, until } from './script-client.ts';

const script = scriptClient(process.env.SCRIPT_URL!);
const sheet = sheetReader(process.env.SHEET_URL!);
const seconds = (ms: number) => `${(ms / 1000).toFixed(1)} s`;

script.token = (await script.call('session.open', { role: 'admin', password: process.env.E2E_PASSWORD_TEST! })).token;
let state = await script.call('admin.load', {});
if (state.environment !== 'TEST') throw new Error('This is not the test environment');

const free = () => state.bouts.find((bout) => bout.kind === 'league' && bout.status === 'scheduled');
if (!state.config.published || !free()) {
  console.log('Making a new invented event');
  await script.call('admin.test', { action: 'clear' }, randomUUID());
  const people = inventEvent({ seed: Date.now() % 100_000, clubs: 20, competitors: 120, config: state.config, weights: state.weights });
  await script.call('admin.test', { action: 'fill', ...people }, randomUUID());
  state = await script.call('admin.load', {});
  const { leagues, members } = drawnLeagues(state);
  const competitors = state.competitors.map((person) => ({ ...person, leagueId: members[person.id] ?? '' }));
  const plan = planEvent(planInput({ config: state.config, competitors, leagues, tatamis: SIX_TATAMIS }));
  if (!plan.ok) throw new Error(JSON.stringify(plan.problems));
  const placed = leagues.map((league) => ({ ...league, tatami: plan.bouts.find((bout) => bout.leagueId === league.id)!.tatami }));
  await script.call('admin.draw', { leagues: placed, members, tatamis: SIX_TATAMIS, bouts: plan.bouts, summary: 'Prueba automática', force: true }, randomUUID());
  await script.call('admin.publish', { published: true }, randomUUID());
  state = await script.call('admin.load', {});
}

const bout = free()!;
const rounds = randomRounds('league', randomFrom(Date.now()));
const start = Date.now();
const saved = await script.call('bout.save', { boutId: bout.id, version: bout.version, status: 'finished', rounds, origin: 'manual', overwrite: false }, randomUUID());
const saving = Date.now() - start;
const seen = await until(async () => (await sheet.table('bouts')).find((item) => item.id === bout.id)?.version === saved.bout.version, 60_000);
console.log(`Saved in ${seconds(saving)}, public ${seconds(seen)} later: ${bout.id}`);
if (process.env.GITHUB_STEP_SUMMARY) (await import('node:fs')).appendFileSync(process.env.GITHUB_STEP_SUMMARY, `Saved in ${seconds(saving)}, public ${seconds(seen)} later.\n`);

const text = JSON.stringify(await Promise.all((['clubs', 'competitors', 'leagues', 'bouts'] as const).map((key) => sheet.table(key))));
const secret = state.competitors.find((person) => text.includes(person.birthDate) && person.birthDate !== '') ?? state.clubs.find((club) => club.phone !== '' && text.includes(club.phone));
if (secret) throw new Error(`A private value of ${secret.id} is in the public Sheet`);
