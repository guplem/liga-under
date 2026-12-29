// What the table did and the script has not confirmed yet. Each thing is written on the device first, and then sent
// in order, one at a time, with its own key, until the script answers. It knows nothing about the screen.
import { computed, signal } from '@preact/signals';
import type { ApiError, RequestData, Responses } from '../../../shared/api.ts';
import type { BoutStats, BoutStatus, Round } from '../../../shared/model.ts';
import { roundWinner } from '../../../shared/results.ts';
import type { PublicBout } from '../../../shared/tabs.ts';
import { storageKey } from '../env.ts';

export interface SaveWork {
  kind: 'save'; boutId: string; leagueId: string; number: number; tatami: number; isFinal: boolean;
  /** The people that the table saw, to notice when they change. */
  blueId: string; redId: string;
  /** The version that the table saw. */
  version: string;
  status: BoutStatus; rounds: Round[]; origin: 'manual' | 'csv'; stats: BoutStats | null; overwrite: boolean;
  /** What the screen showed of this bout when the person opened it. */
  saw: Seen;
}
export type Seen = Pick<PublicBout, 'status' | 'rounds' | 'walkover'>;
/** The work of saving a bout as the person sees it. `seen` is the bout of the screen, and never a newer one. */
export const saveWork = (seen: PublicBout, status: BoutStatus, rounds: Round[], more: { origin?: 'manual' | 'csv'; stats?: BoutStats | null; overwrite?: boolean } = {}): SaveWork => ({
  kind: 'save', boutId: seen.id, leagueId: seen.leagueId, number: seen.number, tatami: seen.tatami, isFinal: seen.kind === 'final', blueId: seen.blueId, redId: seen.redId, version: seen.version,
  status, rounds, origin: more.origin ?? 'manual', stats: more.stats ?? null, overwrite: more.overwrite ?? false, saw: { status: seen.status, rounds: seen.rounds, walkover: seen.walkover },
});
export interface FilesWork { kind: 'csv'; boutId: string; number: number; tatami: number; files: { name: string; text: string }[] }
export interface Item {
  seq: number; key: string; at: number;
  /** A person must decide about the last two. */
  state: 'waiting' | 'conflict' | 'refused';
  error?: ApiError;
  /** How many times it took the version of now by itself. */
  rebased: number;
  work: SaveWork | FilesWork;
}
/** The last answer of the script about a bout. `older` are the versions that it replaced. */
export interface Kept { bout: PublicBout; older: string[] }
export type Problem =
  | { kind: 'conflict'; item: Item; mine: SaveWork; current: PublicBout; otherRivals: boolean }
  | { kind: 'refused'; item: Item; mine: SaveWork | FilesWork; error: ApiError };
export interface Status {
  sendingKey: string | null;
  /** Failed tries in a row. */
  errors: number;
  needsSession: boolean;
  /** Something is only in the memory of this page. */
  unsafe: boolean;
}

export type Send = <A extends 'bout.save' | 'csv.store'>(action: A, data: RequestData<A>, key: string) => Promise<Responses[A]>;
export interface OutboxOptions {
  storage?: Pick<Storage, 'length' | 'key' | 'getItem' | 'setItem' | 'removeItem'>;
  /** Throws an error with `error: ApiError` when the script said no. Any other error means that nobody knows. */
  send: Send;
  /** Runs one send while no other tab sends. */
  lock?: (work: () => Promise<void>) => Promise<void>;
  /** The version of a bout in the public Sheet now. */
  sheetVersion?: (boutId: string) => string | undefined;
  now?: () => number; random?: () => number;
}

const ITEM = storageKey('desk:item:');
const ANSWER = storageKey('desk:answer:');
const FIRST_WAIT = 2000;
const LONGEST_WAIT = 30_000;
/** After these answers of "internal" for one item, the other bouts go first. */
const STUBBORN = 3;

type SaveItem = Item & { work: SaveWork };
const isSave = (item: Item): item is SaveItem => item.work.kind === 'save';
const sameRivals = (a: { blueId: string; redId: string }, b: { blueId: string; redId: string }): boolean => a.blueId === b.blueId && a.redId === b.redId;
type Result = { status: BoutStatus; rounds: Round[] };
const sameResult = (a: Result, b: Result): boolean =>
  a.status === b.status && a.rounds.length === b.rounds.length
  && a.rounds.every((round, i) => round.blue === b.rounds[i]!.blue && round.red === b.rounds[i]!.red && roundWinner(round) === roundWinner(b.rounds[i]!));
/**
 * Whether this work can take the place of what is stored now without asking anybody: it is of the same people, and there
 * is no result that the person did not see. A walkover is only an absence: a bout that was fought counts.
 * Nothing may give a newer version to a work without this check.
 */
const hidesNothing = (work: SaveWork, now: PublicBout): boolean =>
  sameRivals(work, now) && (now.status !== 'finished' || now.walkover || (work.saw !== undefined && sameResult(work.saw, now)));
const errorOf = (error: unknown): ApiError | null => {
  const inside = (error as { error?: ApiError } | null)?.error;
  return typeof inside?.code === 'string' ? inside : null;
};
/** An earlier item that must be solved first: the same bout, or the league of a final. */
const holds = (earlier: Item, item: Item): boolean =>
  isSave(earlier) && isSave(item) && (earlier.work.boutId === item.work.boutId || (item.work.isFinal && earlier.work.leagueId === item.work.leagueId));

export function createOutbox(options: OutboxOptions) {
  const { storage, send, lock = (work) => work(), sheetVersion, now = Date.now, random = Math.random } = options;
  const items = signal<Item[]>([]);
  const answers = signal<Record<string, Kept>>({});
  const status = signal<Status>({ sendingKey: null, errors: 0, needsSession: false, unsafe: false });
  /** What the storage did not accept, on a full or a private device. */
  const memory = new Map<string, string>();
  const stubborn = new Map<string, { times: number; until: number }>();
  let timer: ReturnType<typeof setTimeout> | undefined;
  let running = false;
  let again = false;
  let stopped = true;
  const report = (more: Partial<Status>) => void (status.value = { ...status.value, ...more });

  // ---------- the device: one entry for each item, so two tabs never write over the items of each other ----------

  function names(): string[] {
    const found = new Set(memory.keys());
    try {
      for (let i = 0; i < (storage?.length ?? 0); i++) found.add(storage!.key(i)!);
    } catch { /* The browser forbids it: only the memory is left. */ }
    return [...found].sort();
  }
  function get<T>(name: string): T | null {
    try {
      return JSON.parse(memory.get(name) ?? storage?.getItem(name) ?? 'null') as T | null;
    } catch { return null; }
  }
  function set(name: string, value: unknown): boolean {
    const text = JSON.stringify(value);
    try {
      if (!storage) throw new Error('No storage');
      storage.setItem(name, text);
      memory.delete(name);
    } catch {
      memory.set(name, text);
    }
    return !memory.has(name);
  }
  function remove(name: string): void {
    memory.delete(name);
    try { storage?.removeItem(name); } catch { /* It was only in the memory. */ }
  }
  const nameOf = (item: Pick<Item, 'seq' | 'key'>): string => `${ITEM}${String(item.seq).padStart(9, '0')}:${item.key}`;

  /** Reads the device again: another tab can have changed it. */
  function refresh(): void {
    const all = names();
    const read = <T>(prefix: string) => all.filter((name) => name.startsWith(prefix)).map((name) => get<T>(name)).filter((value) => value !== null) as T[];
    items.value = read<Item>(ITEM);
    answers.value = Object.fromEntries(read<Kept>(ANSWER).map((kept) => [kept.bout.id, kept]));
    const unsafe = [...memory.keys()].some((name) => name.startsWith(ITEM));
    if (unsafe !== status.value.unsafe) report({ unsafe });
  }

  function write(item: Item): void {
    if (set(nameOf(item), item) || !isSave(item)) return;
    // No room. A result is worth more than the copy of a file, which is also in the scoring system.
    for (const other of items.value) {
      const name = nameOf(other);
      if (isSave(other) || memory.has(name)) continue;
      remove(name);
      memory.set(name, JSON.stringify(other));
      if (set(nameOf(item), item)) return;
    }
  }

  function keep(bout: PublicBout, older: readonly string[]): void {
    const before = answers.value[bout.id];
    const known = [...(before?.older ?? []), before?.bout.version, sheetVersion?.(bout.id), ...older];
    set(ANSWER + bout.id, { bout, older: [...new Set(known)].filter((version) => version !== undefined && version !== bout.version).slice(-12) });
  }

  const savesOf = (boutId: string): SaveItem[] => items.value.filter(isSave).filter((item) => item.work.boutId === boutId);

  // ---------- one send ----------

  const nextWait = (): number => Math.min(LONGEST_WAIT, FIRST_WAIT * 2 ** Math.max(0, status.value.errors - 1)) * (0.75 + random() * 0.5);

  /** Results first and in order, then the files: a big file on a slow line must not stop a result. */
  function nextItem(): Item | null {
    const free = items.value.filter((item, i, all) =>
      item.state === 'waiting' && (stubborn.get(item.key)?.until ?? 0) <= now() && !all.slice(0, i).some((earlier) => holds(earlier, item)));
    return free.find(isSave) ?? free[0] ?? null;
  }

  function confirmed(item: SaveItem, bout: PublicBout, final: PublicBout | null): void {
    // The later versions go first: if the page dies here, the same key brings the same answer again.
    for (const later of savesOf(item.work.boutId)) if (later.key !== item.key && hidesNothing(later.work, bout)) write({ ...later, work: { ...later.work, version: bout.version } });
    keep(bout, [item.work.version]);
    if (final) keep(final, []);
    remove(nameOf(item));
  }

  function takeOther(current: PublicBout): void {
    const own = savesOf(current.id);
    keep(current, own.map((item) => item.work.version));
    for (const item of own) remove(nameOf(item));
  }

  /** Somebody changed the bout before. It asks only when a result would be lost. */
  function conflict(item: SaveItem, current: PublicBout, error: ApiError): void {
    const own = savesOf(item.work.boutId);
    const mine = own.at(-1)!.work;
    const same = sameRivals(mine, current);
    if (same && sameResult(mine, current)) return takeOther(current);
    // We only started it, or took the start back: the table sees the bout as it is now.
    if (own.every((other) => other.work.status !== 'finished') && (current.status === 'finished' || !same)) return takeOther(current);
    if (hidesNothing(item.work, current) && item.rebased < 5) return write({ ...item, rebased: item.rebased + 1, work: { ...item.work, version: current.version } });
    write({ ...item, state: 'conflict', error });
  }

  async function request(item: Item): Promise<Responses['bout.save'] | null> {
    if (item.work.kind === 'csv') return await send('csv.store', { boutId: item.work.boutId, files: item.work.files }, item.key), null;
    const { boutId, version, blueId, redId, status: to, rounds, origin, stats, overwrite, tatami } = item.work;
    return send('bout.save', { boutId, version, blueId, redId, status: to, rounds, origin, stats, overwrite, tatami }, item.key);
  }

  /** Sends the next item. It says how long to wait for the next turn, or null when there is nothing to send. */
  async function turn(): Promise<number | null> {
    refresh();
    const item = nextItem();
    if (!item) {
      const later = items.value.filter((one) => one.state === 'waiting').map((one) => stubborn.get(one.key)?.until ?? 0).filter((until) => until > now());
      return later.length > 0 ? Math.min(...later) - now() : null;
    }
    report({ sendingKey: item.key });
    let answer: Responses['bout.save'] | null = null;
    let problem: unknown = null;
    try {
      answer = await request(item);
    } catch (error) {
      problem = error ?? new Error('Unknown');
    }
    if (stopped) return null; // This page is closed. The next one repeats the key.
    refresh();
    const wait = settleTurn(item, answer, problem);
    refresh();
    report({ sendingKey: null });
    return wait;
  }

  function settleTurn(sent: Item, answer: Responses['bout.save'] | null, problem: unknown): number | null {
    // Another tab can have finished it with the same key.
    const item = items.value.find((one) => one.key === sent.key);
    if (problem === null) {
      report({ errors: 0 });
      stubborn.delete(sent.key);
      if (item && isSave(item)) confirmed(item, answer!.bout, answer!.final);
      else if (item) remove(nameOf(item));
      return 0;
    }
    const error = errorOf(problem);
    if (error?.code === 'session' || error?.code === 'closed') return report({ needsSession: true }), null;
    if (!error || error.code === 'busy' || error.code === 'wait' || error.code === 'internal') {
      report({ errors: status.value.errors + 1 });
      const wait = Math.max(nextWait(), (error?.seconds ?? 0) * 1000);
      if (error?.code !== 'internal' && isSave(sent)) return wait;
      // Files that do not get through, or a bout that breaks the script, let the others pass.
      const times = (stubborn.get(sent.key)?.times ?? 0) + 1;
      const aside = !isSave(sent) || times >= STUBBORN;
      stubborn.set(sent.key, { times, until: aside ? now() + Math.min(LONGEST_WAIT * 2, FIRST_WAIT * 2 ** times) : 0 });
      return aside && error ? 0 : wait;
    }
    report({ errors: 0 });
    if (!item) return 0;
    if (error.code === 'conflict' && error.current && isSave(item)) conflict(item, error.current, error);
    // A later save of the same bout says everything again, so this one is not needed.
    else if (isSave(item) && savesOf(item.work.boutId).at(-1)!.key !== item.key) remove(nameOf(item));
    else write({ ...item, state: 'refused', error });
    return 0;
  }

  function run(): void {
    if (stopped || status.value.needsSession) return;
    if (running) return void (again = true);
    clearTimeout(timer);
    running = true;
    again = false;
    let wait: number | null = null;
    void lock(async () => { wait = await turn(); }).catch(() => { wait = LONGEST_WAIT; }).then(() => {
      running = false;
      if (stopped) return;
      if (wait === 0 || (wait === null && again)) run();
      else if (wait !== null) timer = setTimeout(run, wait);
    });
  }

  // ---------- what the desk does ----------

  const problems = computed<Problem[]>(() => items.value.flatMap((item): Problem[] => {
    if (item.state === 'waiting') return [];
    const current = item.error?.current;
    if (item.state === 'refused' || !isSave(item) || !current) return [{ kind: 'refused', item, mine: item.work, error: item.error ?? { code: 'internal' } }];
    const mine = savesOf(item.work.boutId).at(-1)!.work;
    return [{ kind: 'conflict', item, mine, current, otherRivals: !sameRivals(mine, current) }];
  }));

  /** Keeps it on the device and sends it. With `overwrite`, it takes the place of everything that waits for that bout. */
  function add(work: SaveWork | FilesWork): void {
    refresh();
    let ready = work;
    let replaced: Item[] = [];
    if (work.kind === 'save') {
      const kept = answers.value[work.boutId];
      // The bout moved on while the person was typing. If that hides something, the script finds the old version and the person is asked.
      if (kept?.older.includes(work.version) && hidesNothing(work, kept.bout)) ready = { ...work, version: kept.bout.version };
      replaced = savesOf(work.boutId).filter((item) => work.overwrite || item.state === 'refused');
    }
    write({ seq: replaced[0]?.seq ?? (items.value.at(-1)?.seq ?? 0) + 1, key: crypto.randomUUID(), at: now(), state: 'waiting', rebased: 0, work: ready });
    for (const old of replaced) remove(nameOf(old));
    refresh();
    run();
  }

  /** The answer of the person to a conflict. */
  function resolve(boutId: string, choice: 'mine' | 'other'): void {
    refresh();
    const problem = problems.value.find((one) => one.kind === 'conflict' && one.current.id === boutId);
    if (problem?.kind !== 'conflict') return;
    if (choice === 'mine') return add({ ...problem.mine, version: problem.current.version, saw: problem.current, overwrite: true });
    takeOther(problem.current);
    refresh();
    run();
  }

  /** Tries without waiting, such as when the internet comes back. */
  function tryNow(): void {
    stubborn.clear();
    if (!running) report({ errors: 0 });
    run();
  }
  function change(key: string, to: (item: Item) => void): void {
    refresh();
    const item = items.value.find((one) => one.key === key);
    if (item) to(item);
    refresh();
    tryNow();
  }

  refresh();
  return {
    items, answers, status, problems, add, resolve, refresh, now: tryNow,
    retry: (key: string) => change(key, (item) => write({ ...item, state: 'waiting', error: undefined })),
    drop: (key: string) => change(key, (item) => remove(nameOf(item))),
    /** There is a new session. */
    resume() {
      report({ needsSession: false });
      tryNow();
    },
    /** Forgets the answers that the public Sheet already has. */
    settle(isNewer: (kept: Kept) => boolean) {
      const done = Object.values(answers.value).filter((kept) => !isNewer(kept));
      for (const kept of done) remove(ANSWER + kept.bout.id);
      if (done.length > 0) refresh();
    },
    start() { stopped = false; run(); },
    stop() { stopped = true; clearTimeout(timer); },
  };
}
export type Outbox = ReturnType<typeof createOutbox>;
