// A whole event: registration, draw, seven tables at once, absences, corrections, finals and champions.
// It runs on this computer by default. With E2E_SITE and SCRIPT_URL it runs on the real test environment (the workflow "Rehearsal").
import { randomUUID } from 'node:crypto';
import { appendFileSync } from 'node:fs';
import { expect, test, type Browser } from '@playwright/test';
import type { AdminState } from '../shared/api.ts';
import { fullName } from '../shared/model.ts';
import { inventEvent } from '../shared/invented.ts';
import { randomFrom } from '../shared/random.ts';
import { startLocal, LOCAL_PASSWORD } from '../tools/local.ts';
import { drawByHand, registerByHand } from './admin.ts';
import { championsAgain } from './champions.ts';
import { correct, decide, enterDesk, runTatami, type Typed } from './desk.ts';
import { randomRounds } from '../tools/scene.ts';
import { scriptClient } from '../tools/script-client.ts';

const REAL = process.env.E2E_SITE;
const CLUBS = Number(process.env.E2E_CLUBS ?? 40);
const PEOPLE = Number(process.env.E2E_PEOPLE ?? 260);
const TABLES = 7;
const DESK_PASSWORD = 'patada azul circulo 27';
test.setTimeout(Number(process.env.E2E_LIMIT ?? (REAL ? 3_600 : 420)) * 1000);

test('a whole event, from the first club to the champions', async ({ browser }) => {
  const local = REAL ? null : await startLocal(undefined, 0, Number(process.env.E2E_SLOW ?? 0));
  const url = REAL ?? local!.url;
  const admin = scriptClient(process.env.SCRIPT_URL ?? `${url}exec`);
  const coach = scriptClient(process.env.SCRIPT_URL ?? `${url}exec`);
  const password = REAL ? process.env.E2E_PASSWORD_TEST! : LOCAL_PASSWORD;
  admin.token = (await admin.call('session.open', { role: 'admin', password })).token;
  let state = await admin.call('admin.load', {});
  expect(state.environment, 'never on the real event').toBe(REAL ? 'TEST' : state.environment);
  await admin.call('admin.test', { action: 'clear' }, randomUUID());
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Madrid' }).format(new Date());
  await admin.call('admin.config', { values: { date: today, price: '40', account: 'ES00 0000 0000 0000', holder: 'Persona Inventada' } }, randomUUID());
  await admin.call('admin.registration', { open: true });

  // ---- the clubs register: one with the page on a phone, the others at once ----
  state = await admin.call('admin.load', {});
  const event = inventEvent({ seed: 11, clubs: CLUBS, competitors: PEOPLE, config: state.config, weights: state.weights });
  const of = (clubId: string) => event.competitors.filter((person) => person.clubId === clubId);
  const [first, ...others] = event.clubs.filter((club) => of(club.id).length > 0);
  const late = of(others[0]!.id).slice(-2);
  const phone = await browser.newPage({ viewport: { width: 390, height: 844 } });
  await registerByHand(phone, url, first!, of(first!.id));
  const clean = ({ name, surname, sex, birthDate, weightId, belt, level, licence, noMedals }: AdminState['competitors'][number] | (typeof event.competitors)[number]) => ({ name, surname, sex, birthDate, weightId, belt, level, licence, noMedals });
  for (let i = 0; i < others.length; i += 5) {
    await Promise.all(others.slice(i, i + 5).map((club) => coach.call('club.register', {
      club: { name: club.name, contact: club.contact, phone: club.phone, email: club.email }, competitors: of(club.id).filter((person) => !late.includes(person)).map(clean), accepted: true,
    }, randomUUID())));
  }

  // ---- the draw, and two people who come late ----
  const info = await coach.call('club.info', {});
  const again = await coach.call('club.open', { clubId: info.clubs.find((club) => club.name === others[0]!.name)!.id, phone: others[0]!.phone });
  coach.token = again.token;
  const { payment } = await coach.call('club.register', { club: null, competitors: late.map(clean), accepted: true }, randomUUID());
  expect(payment).toMatchObject({ added: 2, addedAmount: 80, competitors: of(others[0]!.id).length });
  await admin.call('admin.registration', { open: false });
  const panel = await browser.newPage({ viewport: { width: 1366, height: 768 } });
  await drawByHand(panel, url, password, TABLES);
  state = await admin.call('admin.load', {});
  expect(state.competitors).toHaveLength(PEOPLE);
  expect(state.config.published).toBe(true);
  await admin.call('admin.referee', { on: true, password: DESK_PASSWORD });

  // ---- the day: seven tables at once ----
  const bouts = new Map(state.bouts.map((bout) => [bout.id, bout]));
  const typed: Typed = new Map();
  const playing = state.competitors.filter((person) => person.leagueId !== '');
  const random = randomFrom(5);
  const absent = new Set<string>();
  const markAbsent = async (who?: AdminState['competitors'][number]): Promise<void> => {
    const person = who ?? playing[Math.floor(random() * playing.length)]!;
    if (absent.has(person.id)) return markAbsent();
    absent.add(person.id);
    const now = await admin.call('admin.load', {});
    const { version, ...record } = now.competitors.find((item) => item.id === person.id)!;
    await admin.call('admin.save', { changes: [{ tab: 'competitors', id: person.id, version, record: { ...record, absent: true } }], summary: 'Ausente' }, randomUUID());
  };
  for (let i = 0; i < 3; i++) await markAbsent();

  const waits: number[] = []; // How long the script took for each save.
  let fighting = true;
  const steve = (async () => { // Decides the ties that the rules cannot.
    for (let turn = 1; fighting; turn++) {
      const now = await admin.call('admin.load', {});
      const { resolveEvent } = await import('../shared/effective.ts');
      const changes = [...resolveEvent(now).leagues].flatMap(([id, league]) => {
        if (!league.tie) return [];
        const { version, ...record } = now.leagues.find((item) => item.id === id)!;
        return [{ tab: 'leagues' as const, id, version, record: { ...record, manualOrder: league.tie.competitorIds } }];
      });
      if (changes.length > 0) await admin.call('admin.save', { changes, summary: 'Desempate' }, randomUUID()).catch(() => undefined);
      if (turn === 4) await markAbsent();
      await new Promise((done) => setTimeout(done, REAL ? 10_000 : 1500));
    }
  })();

  await Promise.all([...new Set(state.bouts.map((bout) => bout.tatami))].map((tatami) => table(browser, tatami)));
  async function table(from: Browser, tatami: number) {
    const context = await from.newContext({ viewport: { width: 1366, height: 768 }, locale: 'es-ES' });
    const page = await context.newPage();
    page.on('requestfinished', (request) => {
      if (request.method() !== 'POST' || !request.postData()?.includes('"action":"bout.save"')) return;
      // The script answers through a redirect: the first request holds the wait.
      const { requestStart, responseEnd } = request.timing();
      const more = request.redirectedTo()?.timing().responseEnd ?? 0;
      waits.push(responseEnd - requestStart + Math.max(0, more));
    });
    await enterDesk(page, url, DESK_PASSWORD, tatami);
    const own = state.bouts.filter((bout) => bout.tatami === tatami);
    // The wifi of one table dies until it has fought a final, and one of the two is marked absent before it comes back.
    // The script gets everything late, and what was fought still counts.
    let cut = false;
    const reconnect = async () => {
      if (!cut) return;
      cut = false;
      await expect(page.getByText(/sin enviar/i).first()).toBeVisible();
      const final = own.find((bout) => bout.kind === 'final' && typed.has(bout.id));
      const name = final && await page.locator(`[data-bout="${final.id}"] .desk__red b`).innerText();
      const finalist = playing.find((person) => person.leagueId === final?.leagueId && fullName(person) === name);
      console.log(finalist ? `Without internet it fought ${final!.id}, and one finalist is marked absent` : 'It came back before any final');
      await markAbsent(finalist);
      await context.setOffline(false);
    };
    const fight = () => runTatami(page, {
      bouts, total: own.length, typed, random: randomFrom(tatami), csv: tatami === 2, wait: REAL ? 900_000 : 60_000,
      each: async (done) => {
        if (tatami === 3 && done === 5) await context.setOffline(cut = true);
        if (tatami === 3 && done >= 13 && own.some((bout) => bout.kind === 'final' && typed.has(bout.id))) await reconnect();
        if (tatami >= 4 && tatami <= 6 && done === 10) {
          const id = own.find((bout) => bout.kind === 'league' && typed.has(bout.id))?.id;
          expect(id, `a finished bout on tatami ${tatami}: ${own.map((bout) => `${bout.kind}${typed.has(bout.id) ? '*' : ''}`).join(' ')}`).toBeDefined();
          await correct(page, id!, randomRounds('league', randomFrom(100 + tatami)), typed);
        }
      },
      idle: reconnect, // A final can wait for Steve, and without internet his answer never comes.
    });
    // A final that was fought by other people is fought again.
    do {
      await fight();
      await reconnect();
      await expect(page.getByText(/sin enviar|enviando/i)).toHaveCount(0, { timeout: REAL ? 900_000 : 60_000 }); // Everything left the table. Real Google saves slower than this robot types.
    } while (await decide(page, typed));
    await context.close();
  }
  waits.sort((a, b) => a - b);
  const at = (part: number) => `${((waits[Math.floor(waits.length * part)] ?? 0) / 1000).toFixed(1)} s`;
  const speed = `${typed.size} bouts on ${TABLES} tables. ${waits.length} saves: half in ${at(0.5)}, 95 % in ${at(0.95)}, the slowest ${at(0.999)}.`;
  console.log(speed);
  if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${speed}\n`);
  fighting = false;
  await steve;
  expect(absent.size).toBe(5);

  // ---- nothing was lost, and the champions are right ----
  state = await admin.call('admin.load', {});
  const stored = new Map(state.bouts.map((bout) => [bout.id, bout]));
  for (const [id, result] of typed) expect({ id, rounds: stored.get(id)!.rounds, status: stored.get(id)!.status }).toEqual({ id, rounds: result.rounds, status: 'finished' });
  for (const [id, result] of typed) Object.assign(result, { blueId: stored.get(id)!.blueId, redId: stored.get(id)!.redId });
  expect(state.sync).toMatchObject({ pending: false, error: '' });
  const expected = championsAgain({ leagues: state.leagues, people: state.competitors, bouts: state.bouts, typed });
  expect(Object.keys(expected).length).toBeGreaterThan(state.leagues.length - 3); // Two absent finalists leave no champion.
  const name = new Map(state.competitors.map((person) => [person.id, fullName(person)]));

  await phone.goto(`${url}#/`);
  await phone.reload();
  await expect(phone.locator('.champions li').first()).toBeVisible({ timeout: 60_000 });
  const shown = Object.fromEntries(await phone.locator('.champions li').evaluateAll((items) => items.map((item) => [decodeURIComponent(item.querySelector('a')!.hash.split('/')[2]!), item.querySelector('b')!.textContent!])));
  expect(shown).toEqual(Object.fromEntries(Object.entries(expected).map(([league, id]) => [league, name.get(id)])));
  if (local) expect(local.google.problems).toEqual([]);
  local?.close();
});
