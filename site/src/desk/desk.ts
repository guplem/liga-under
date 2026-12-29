// The parts of the desk that live as long as the page: the session, the chosen tatami and the outbox.
import { signal } from '@preact/signals';
import type { BoutStats, BoutStatus, Round } from '../../../shared/model.ts';
import type { PublicBout } from '../../../shared/tabs.ts';
import { NoAnswer, ScriptError, callScript } from '../data/script.ts';
import { live } from '../data/session.ts';
import { storageKey } from '../env.ts';
import { stillNewer } from './board.ts';
import { createOutbox, type Send } from './outbox.ts';

const storage = (() => { try { return window.localStorage; } catch { return undefined; } })();
const stored = <T,>(name: string) => {
  const read = (): T | null => { try { return JSON.parse(storage?.getItem(name) ?? 'null') as T | null; } catch { return null; } };
  const value = signal<T | null>(read());
  return {
    value, name,
    set(next: T | null) {
      value.value = next;
      try {
        if (next === null) storage?.removeItem(name);
        else storage?.setItem(name, JSON.stringify(next));
      } catch { /* It lasts for this visit. */ }
    },
    refresh() { value.value = read(); },
  };
};

/** `until` is null when the clock of the device is wrong. Then only the script says when it ends. */
const session = stored<{ token: string; until: number | null }>(storageKey('desk:session'));
const chosen = stored<number>(storageKey('desk:tatami'));
export const tatami = chosen.value;
export const chooseTatami = chosen.set;

const isOpen = () => session.value.value !== null && (session.value.value.until ?? Infinity) > Date.now();
export const signedIn = signal(isOpen());

const send: Send = async (action, data, key) => {
  const token = isOpen() ? session.value.value!.token : null;
  try {
    if (!token) throw new ScriptError({ code: 'session' });
    return await callScript(action, data, { token, key });
  } catch (error) {
    if (error instanceof ScriptError && (error.error.code === 'session' || error.error.code === 'closed')) {
      session.refresh();
      // Another tab has a new session already.
      if (token && isOpen() && session.value.value!.token !== token) throw new NoAnswer('new session');
      session.set(null);
      signedIn.value = false;
    }
    throw error;
  }
};

export const outbox = createOutbox({
  storage, send,
  lock: navigator.locks ? (work) => navigator.locks.request(storageKey('desk'), work) : undefined,
  sheetVersion: (id) => live.data.value?.bouts.find((bout) => bout.id === id)?.version,
});

export async function signIn(password: string): Promise<void> {
  const { token, expires } = await callScript('session.open', { role: 'referee', password });
  session.set({ token, until: expires > Date.now() ? expires : null });
  signedIn.value = true;
  outbox.resume();
}
/** What is not sent stays on the device, for the next password. */
export function signOut(): void {
  session.set(null);
  chosen.set(null);
  signedIn.value = false;
}

export function startDesk(): () => void {
  const wake = () => { if (!document.hidden) outbox.now(); };
  const other = (event: StorageEvent) => {
    if (event.key === session.name) {
      session.refresh();
      signedIn.value = isOpen();
      if (signedIn.value) outbox.resume();
    } else if (event.key?.startsWith(storageKey('desk:'))) outbox.refresh();
  };
  const leaving = (event: BeforeUnloadEvent) => { if (outbox.items.value.length > 0) event.preventDefault(); };
  addEventListener('online', wake);
  document.addEventListener('visibilitychange', wake);
  addEventListener('storage', other);
  addEventListener('beforeunload', leaving);
  const forget = live.data.subscribe((data) => {
    if (!data) return;
    const sheet = new Map(data.bouts.map((bout) => [bout.id, bout]));
    outbox.settle((kept) => stillNewer(kept, sheet.get(kept.bout.id), data.bouts));
  });
  outbox.start();
  return () => {
    outbox.stop();
    forget();
    removeEventListener('online', wake);
    document.removeEventListener('visibilitychange', wake);
    removeEventListener('storage', other);
    removeEventListener('beforeunload', leaving);
  };
}

export function saveBout(bout: PublicBout, status: BoutStatus, rounds: Round[], more: { origin?: 'manual' | 'csv'; stats?: BoutStats | null; overwrite?: boolean } = {}): void {
  outbox.add({
    kind: 'save', boutId: bout.id, leagueId: bout.leagueId, number: bout.number, tatami: bout.tatami, isFinal: bout.kind === 'final', blueId: bout.blueId, redId: bout.redId,
    version: bout.version, status, rounds, origin: more.origin ?? 'manual', stats: more.stats ?? null, overwrite: more.overwrite ?? false,
  });
}
export const storeFiles = (bout: PublicBout, files: { name: string; text: string }[]): void =>
  outbox.add({ kind: 'csv', boutId: bout.id, number: bout.number, tatami: bout.tatami, files });
