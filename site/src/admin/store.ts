// The state of the admin panel: one copy of the private data, and every change through the script.
import { computed, signal } from '@preact/signals';
import type { Action, AdminState, Change, RequestData, Responses } from '../../../shared/api.ts';
import { resolveEvent } from '../../../shared/effective.ts';
import type { TabKey } from '../../../shared/tabs.ts';
import { NoAnswer, ScriptError, callPatiently, newKey } from '../data/script.ts';
import { storageKey } from '../env.ts';

const TOKEN = storageKey('admin');
const saved = (() => { try { return sessionStorage.getItem(TOKEN) ?? ''; } catch { return ''; } })();
export const token = signal(saved);
export const state = signal<AdminState | null>(null);
/** The line over the panel: what is happening, or what went wrong. */
export const message = signal<{ kind: 'busy' | 'ok' | 'error'; text: string } | null>(null);
/** Effective bouts, tables, medals and ties of the state of now. */
export const resolved = computed(() => (state.value ? resolveEvent(state.value) : null));

export function setToken(next: string): void {
  token.value = next;
  if (!next) state.value = null;
  try { sessionStorage.setItem(TOKEN, next); } catch { /* It lasts while the page is open. */ }
}

/** Any action of the panel. An ended session goes back to the password, and nothing else is lost. */
export async function ask<A extends Action>(action: A, data: RequestData<A>): Promise<Responses[A]> {
  try {
    return await callPatiently(action, data, { token: token.value, key: newKey() });
  } catch (error) {
    if (error instanceof ScriptError && error.error.code === 'session') setToken('');
    throw error;
  }
}
export async function load(): Promise<void> { state.value = await ask('admin.load', {}); }

/** Does an action with its messages, and reads everything again. False means that nothing changed. */
export async function run(texts: { busy: string; done: string; explain(error: ScriptError | NoAnswer): string }, work: () => Promise<unknown>): Promise<boolean> {
  message.value = { kind: 'busy', text: texts.busy };
  try {
    await work();
    await load();
    message.value = { kind: 'ok', text: texts.done };
    return true;
  } catch (error) {
    if (!(error instanceof ScriptError || error instanceof NoAnswer)) throw error;
    // Somebody else changed it, or nobody knows if it arrived: show how things are now.
    if (token.value) await load().catch(() => undefined);
    message.value = { kind: 'error', text: texts.explain(error) };
    return false;
  }
}

/** One changed row for `admin.save`, with the version that this page saw. `record` null deletes it. */
export function changeOf<K extends Extract<TabKey, Change['tab']>>(tab: K, id: string, record: Extract<Change, { tab: K }>['record']): Change {
  const row = (state.value![tab] as { id: string; version: string }[]).find((item) => item.id === id);
  const { version: _, ...clean } = (record ?? {}) as { version?: string };
  return { tab, id, version: row?.version ?? '', record: record === null ? null : clean } as Change;
}
