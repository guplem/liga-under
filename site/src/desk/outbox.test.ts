import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { ApiError } from '../../../shared/api.ts';
import type { BoutStatus, Round } from '../../../shared/model.ts';
import { completeBout } from '../../../shared/publicBout.ts';
import { randomFrom } from '../../../shared/random.ts';
import type { PublicBout } from '../../../shared/tabs.ts';
import { bout, rounds } from '../../../shared/testing.ts';
import { deskBouts } from './board.ts';
import { createOutbox, saveWork, type Outbox, type SaveWork } from './outbox.ts';

/** A device whose storage survives a reload. `room` is how many characters it can hold. */
function device(room = Infinity) {
  const map = new Map<string, string>();
  return {
    get length() { return map.size; },
    key: (i: number) => [...map.keys()][i] ?? null,
    getItem: (key: string) => map.get(key) ?? null,
    removeItem: (key: string) => void map.delete(key),
    setItem(key: string, value: string) {
      const used = [...map].reduce((sum, [name, text]) => sum + (name === key ? 0 : text.length), 0);
      if (used + value.length > room) throw new Error('QuotaExceededError');
      map.set(key, value);
    },
  };
}

type Trouble = 'lost' | 'answer-lost' | 'busy' | 'internal' | 'session' | null;
/** The script as `shared/api.ts` promises it: versions, repeated keys, conflicts. */
function script(ids: string[]) {
  let clock = 0;
  const make = (from: PublicBout): PublicBout => ({ ...completeBout(from), version: JSON.stringify([from.status, from.rounds, from.blueId, from.redId]) });
  const bouts = new Map(ids.map((id, i) => [id, make({ ...bout('C1', 'C2', [], { id, leagueId: `L-${id}`, number: i + 1 }), walkover: false, blueWins: 0, redWins: 0, winner: null, version: '' })]));
  const answers = new Map<string, unknown>();
  const log: string[] = [];
  const fail = (error: ApiError) => Object.assign(new Error(error.code), { error });
  const save = (id: string, status: BoutStatus, result: Round[]) => {
    bouts.set(id, make({ ...bouts.get(id)!, status, rounds: result, updatedAt: new Date(Date.UTC(2027, 5, 26, 9, 0, clock++)).toISOString() }));
    log.push(`${id} ${status} ${result.map((round) => `${round.blue}-${round.red}`).join(' ')}`.trim());
    return bouts.get(id)!;
  };
  const state = { trouble: (() => null) as (boutId: string) => Trouble, refuse: null as ApiError | null };
  return {
    state, bouts, log, save,
    async send(action: string, data: any, key: string): Promise<any> {
      const trouble = state.trouble(data.boutId);
      await Promise.resolve();
      if (trouble === 'lost') throw new Error('offline');
      if (trouble && trouble !== 'answer-lost') throw fail({ code: trouble });
      if (!answers.has(key)) {
        if (state.refuse) throw fail(state.refuse);
        if (action === 'csv.store') {
          log.push(`${data.boutId} files`);
          answers.set(key, { stored: true });
        } else {
          const now = bouts.get(data.boutId)!;
          if (now.version !== data.version || now.blueId !== data.blueId || now.redId !== data.redId) throw fail({ code: 'conflict', current: now });
          answers.set(key, { bout: save(data.boutId, data.status, data.rounds), final: null });
        }
      }
      if (trouble === 'answer-lost') throw new Error('timeout');
      return structuredClone(answers.get(key));
    },
  };
}
type Script = ReturnType<typeof script>;

const work = (seen: PublicBout, status: BoutStatus, ...result: string[]): SaveWork => saveWork(seen, status, rounds(...result));
const open = (storage: ReturnType<typeof device>, to: Script) => createOutbox({ storage, send: to.send as never, random: () => 0.5 });
const settle = () => vi.advanceTimersByTimeAsync(600_000);
const shown = (outbox: Outbox, sheet: PublicBout[]) => new Map(deskBouts({ bouts: sheet, leagues: [], competitors: [] }, outbox.items.value, outbox.answers.value).map((item) => [item.id, item]));

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

it('saves every result once and in order, on a terrible network and with the page closed again and again', async () => {
  let deaths = 0;
  for (let seed = 1; seed <= 25; seed++) {
    const ids = ['B1', 'B2', 'B3', 'B4', 'B5'];
    const to = script(ids);
    const sheet = structuredClone([...to.bouts.values()]); // The public Sheet that the desk reads never moves here.
    const storage = device();
    const random = randomFrom(seed);
    to.state.trouble = () => (['lost', 'answer-lost', 'busy', 'answer-lost', null] as const)[Math.floor(random() * 5)]!;
    let outbox = open(storage, to);
    outbox.start();
    const wanted: string[] = [];
    for (const [i, id] of ids.entries()) {
      for (const [status, ...result] of [['ongoing'], ['finished', `${i + 5}-1`, '4-2'], ['finished', `${i + 6}-1`, '4-2']] as [BoutStatus, ...string[]][]) {
        outbox.add(work(shown(outbox, sheet).get(id)!, status, ...result));
        wanted.push(`${id} ${status} ${result.join(' ')}`.trim());
        await vi.advanceTimersByTimeAsync(random() * 9000);
        if (random() < 0.4) {
          outbox.stop(); // The page dies, perhaps with a request on its way.
          deaths += 1;
          outbox = open(storage, to);
          outbox.start();
        }
        const now = shown(outbox, sheet).get(id)!;
        expect([now.status, now.rounds]).toEqual([status, rounds(...result)]);
      }
    }
    await vi.advanceTimersByTimeAsync(3_600_000);
    expect(to.log, `seed ${seed}`).toEqual(wanted);
    expect(outbox.items.value).toEqual([]);
  }
  expect(deaths).toBeGreaterThan(50);
});

it('sends at once when the internet comes back', async () => {
  const to = script(['B1']);
  const outbox = open(device(), to);
  outbox.start();
  to.state.trouble = () => 'lost';
  outbox.add(work(to.bouts.get('B1')!, 'finished', '5-1', '4-2'));
  await vi.advanceTimersByTimeAsync(100_000);
  expect(outbox.status.value.errors).toBeGreaterThan(3);
  to.state.trouble = () => null;
  outbox.now();
  await vi.advanceTimersByTimeAsync(1);
  expect(to.log).toEqual(['B1 finished 5-1 4-2']);
});

it('two tabs with the same bout open do not cover the result of each other in silence', async () => {
  const to = script(['B1']);
  const storage = device();
  const seen = structuredClone(to.bouts.get('B1')!);
  const [one, two] = [open(storage, to), open(storage, to)];
  one.start();
  two.start();
  one.add(work(seen, 'finished', '5-1', '4-2'));
  await settle();
  two.add(work(seen, 'finished', '1-9', '1-9'));
  await settle();
  expect(to.log).toEqual(['B1 finished 5-1 4-2']);
  expect(two.problems.value).toMatchObject([{ kind: 'conflict', mine: { rounds: rounds('1-9', '1-9') } }]);
});

it('two tabs of the same device do not save a result twice', async () => {
  const to = script(['B1', 'B2']);
  const storage = device();
  to.state.trouble = () => 'lost';
  const [one, two] = [open(storage, to), open(storage, to)];
  one.start();
  two.start();
  one.add(work(to.bouts.get('B1')!, 'ongoing'));
  two.add(work(to.bouts.get('B1')!, 'finished', '5-1', '4-2'));
  one.add(work(to.bouts.get('B2')!, 'finished', '3-1', '3-1'));
  await vi.advanceTimersByTimeAsync(500);
  to.state.trouble = () => null;
  one.now();
  two.now();
  await settle();
  expect(to.log).toEqual(['B1 ongoing', 'B1 finished 5-1 4-2', 'B2 finished 3-1 3-1']);
});

it.each(['mine', 'other'] as const)('stops only the bout that somebody else changed, and the person chooses: %s', async (choice) => {
  const to = script(['B1', 'B2']);
  const storage = device();
  const seen = structuredClone(to.bouts.get('B1')!);
  to.save('B1', 'finished', rounds('1-9', '1-9'));
  let outbox = open(storage, to);
  outbox.start();
  outbox.add(work(seen, 'ongoing'));
  outbox.add(work(seen, 'finished', '5-1', '4-2'));
  outbox.add(work(to.bouts.get('B2')!, 'finished', '3-1', '3-1'));
  await settle();
  expect(to.log).toEqual(['B1 finished 1-9 1-9', 'B2 finished 3-1 3-1']);

  outbox.stop();
  outbox = open(storage, to); // The question survives a reload.
  outbox.start();
  await settle();
  expect(outbox.problems.value).toMatchObject([{ kind: 'conflict', mine: { rounds: rounds('5-1', '4-2') }, current: { rounds: rounds('1-9', '1-9') } }]);
  outbox.resolve('B1', choice);
  await settle();
  expect(outbox.items.value).toEqual([]);
  expect(to.log.slice(2)).toEqual(choice === 'mine' ? ['B1 finished 5-1 4-2'] : []);
  expect(shown(outbox, [seen]).get('B1')!.rounds).toEqual(choice === 'mine' ? rounds('5-1', '4-2') : rounds('1-9', '1-9'));
});

it('does not ask when the other change is the same result, or only a start', async () => {
  const to = script(['B1', 'B2']);
  const before = structuredClone([...to.bouts.values()]);
  to.save('B1', 'finished', rounds('5-1', '4-2'));
  to.save('B2', 'ongoing', []);
  const outbox = open(device(), to);
  outbox.start();
  outbox.add(work(before[0]!, 'ongoing'));
  outbox.add(work(before[0]!, 'finished', '5-1', '4-2'));
  outbox.add(work(before[1]!, 'finished', '3-1', '3-1'));
  await settle();
  expect(outbox.items.value).toEqual([]);
  expect(to.log).toEqual(['B1 finished 5-1 4-2', 'B2 ongoing', 'B2 finished 3-1 3-1']);
});

it('asks when the bout is now of other people, also when it has no result', async () => {
  const to = script(['B1']);
  const outbox = open(device(), to);
  outbox.start();
  outbox.add(work({ ...to.bouts.get('B1')!, blueId: 'C9', version: 'other' }, 'finished', '5-1', '4-2'));
  await settle();
  expect(to.log).toEqual([]);
  expect(outbox.problems.value).toMatchObject([{ kind: 'conflict', otherRivals: true }]);
});

it('keeps everything when the session ends, and goes on after the password', async () => {
  const to = script(['B1', 'B2']);
  const storage = device();
  to.state.trouble = () => 'session';
  let outbox = open(storage, to);
  outbox.start();
  outbox.add(work(to.bouts.get('B1')!, 'finished', '5-1', '4-2'));
  await settle();
  outbox.add(work(to.bouts.get('B2')!, 'finished', '3-1', '3-1'));
  outbox.stop();
  outbox = open(storage, to);
  outbox.start();
  await settle();
  expect([outbox.status.value.needsSession, outbox.items.value.length]).toEqual([true, 2]);
  to.state.trouble = () => null;
  outbox.resume();
  await settle();
  expect(to.log).toEqual(['B1 finished 5-1 4-2', 'B2 finished 3-1 3-1']);
});

it('keeps a refused result with its reason until the person corrects it', async () => {
  const to = script(['B1', 'B2']);
  const storage = device();
  to.state.refuse = { code: 'refused', reason: 'invalid-result' };
  let outbox = open(storage, to);
  outbox.start();
  outbox.add(work(to.bouts.get('B1')!, 'finished', '5-1', '4-2'));
  await settle();
  to.state.refuse = null;
  outbox.stop();
  outbox = open(storage, to);
  outbox.start();
  outbox.add(work(to.bouts.get('B2')!, 'finished', '3-1', '3-1'));
  await settle();
  expect(to.log).toEqual(['B2 finished 3-1 3-1']);
  expect(outbox.problems.value).toMatchObject([{ kind: 'refused', error: { reason: 'invalid-result' }, mine: { rounds: rounds('5-1', '4-2') } }]);
  outbox.add(work(to.bouts.get('B1')!, 'finished', '6-1', '4-2'));
  await settle();
  expect(to.log.at(-1)).toBe('B1 finished 6-1 4-2');
  expect(outbox.items.value).toEqual([]);
});

it('a bout that breaks the script and files that never arrive do not stop the other results', async () => {
  const to = script(['B1', 'B2', 'B3']);
  to.state.trouble = (id) => (id === 'B1' ? 'internal' : id === 'B3' ? 'lost' : null);
  const outbox = open(device(), to);
  outbox.start();
  outbox.add({ kind: 'csv', boutId: 'B3', number: 3, tatami: 1, files: [{ name: 'a.csv', text: 'x' }] });
  outbox.add(work(to.bouts.get('B1')!, 'finished', '5-1', '4-2'));
  outbox.add(work(to.bouts.get('B2')!, 'finished', '3-1', '3-1'));
  await settle();
  expect(to.log).toEqual(['B2 finished 3-1 3-1']);
  to.state.trouble = () => null;
  await settle();
  expect([...to.log].sort()).toEqual(['B1 finished 5-1 4-2', 'B2 finished 3-1 3-1', 'B3 files']);
  expect(outbox.items.value).toEqual([]);
});

it('a full device keeps the results before the files, and says that something is only in the page', async () => {
  const to = script(['B1']);
  const storage = device(2500);
  to.state.trouble = () => 'lost';
  const outbox = open(storage, to);
  outbox.start();
  outbox.add({ kind: 'csv', boutId: 'B1', number: 1, tatami: 1, files: [{ name: 'a.csv', text: 'x'.repeat(2000) }] });
  expect(outbox.status.value.unsafe).toBe(false);
  outbox.add(work(to.bouts.get('B1')!, 'finished', '5-1', '4-2'));
  expect(outbox.status.value.unsafe).toBe(true);
  expect(open(storage, to).items.value.map((item) => item.work.kind)).toEqual(['save']);
  to.state.trouble = () => null;
  outbox.now();
  await settle();
  expect(to.log).toEqual(['B1 finished 5-1 4-2', 'B1 files']);
});

// TEST and production are one origin, so they share the storage of the browser.
it('never shows or sends on the real desk what a rehearsal left unsent', async () => {
  const shared = device();
  const of = async (environment: string) => {
    vi.resetModules();
    vi.stubEnv('VITE_ENVIRONMENT', environment);
    const { createOutbox: make } = await import('./outbox.ts');
    return make({ storage: shared, send: () => Promise.reject(new Error('offline')) });
  };
  const rehearsal = await of('TEST');
  rehearsal.add(work(script(['B1']).bouts.get('B1')!, 'finished', '3-1', '2-0'));
  expect((await of('PRODUCTION')).items.value).toEqual([]);
  expect((await of('TEST')).items.value).toHaveLength(1);
  vi.unstubAllEnvs();
});
