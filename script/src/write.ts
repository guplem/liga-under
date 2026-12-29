// The write path: lock, repeated key, change, log, and copy to the public Sheet.
import type { Action, CleanData, Responses } from '../../shared/api.ts';
import type { Session } from './access.ts';
import { settings } from './config.ts';
import { Fail, badRequest, notFound, report } from './fail.ts';
import { readProperties, setProperties, type Properties } from './properties.ts';
import { copyAll } from './publish.ts';
import { needsSetup, setUp } from './setup.ts';
import type { Store } from './store.ts';
import type { LogChange } from './table.ts';
import { step } from './trace.ts';

const WAIT_FOR_LOCK = 25_000;

export interface Request<A extends Action = Action> {
  action: A; data: CleanData<A>; key: string; device: string | undefined; store: Store; properties: Properties;
  /** Who asks. It fails when the session ended, so it is asked again after the wait for the lock. */
  session(): Session | { role: 'nobody'; clubId: '' };
}

/** What a write leaves in the log. `answer` is kept there, so a retry gets the same one. */
export interface Saved {
  who: string; summary: string; changes: LogChange[]; answer: unknown;
  /** False when the change has its own way back, or none. */
  undo?: boolean;
  /** Copies to the public Sheet only what changed. It gives false when that is not enough. Without it, everything is compared. */
  publish?: () => boolean;
}

export interface Write<A extends Action> {
  /** It changes nothing that a save reads before its lock, so the saves that wait can go on. */
  quiet?: true;
  /** Reads what changes seldom before the lock, so that the others wait less. */
  prepare?(request: Request<A>): void;
  run(request: Request<A>, line: { id: string; at: string }): Saved;
  /** Makes the answer from the one that the log kept. Without it, it is the same. */
  reply?(answer: any, request: Request<A>, line: { at: string }): Responses[A];
}

export function withLock<T>(work: () => T): T {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(WAIT_FOR_LOCK)) throw new Fail({ code: 'busy' });
  // Google remembers how many rows a tab had before the wait. Another save can have added some, and then the next new rows
  // would go in the middle of the log, twice as many each time. This makes it look again.
  SpreadsheetApp.flush();
  step('wait for the lock');
  try {
    return work();
  } finally {
    lock.releaseLock();
  }
}

/** Reads again what another request could change while this one waited. */
export function refresh(properties: Properties): void {
  for (const key of Object.keys(properties) as (keyof Properties)[]) delete properties[key];
  Object.assign(properties, readProperties());
}
/** What the others read before their lock is old now. */
export const bump = (properties: Properties): void => setProperties(properties, { REVISION: String(Number(properties.REVISION ?? 0) + 1) });

/** The first request after an update prepares the Sheets. */
export function prepareSheets(store: Store, properties: Properties, repair = false): void {
  if (!repair && !needsSetup(properties)) return;
  withLock(() => {
    refresh(properties);
    if (!repair && !needsSetup(properties)) return; // Another request did it while this one waited.
    setUp(store, properties, repair);
    tryCopy(store, properties); // The new version can have other public columns.
    setProperties(properties, { BUILD: String(settings().build) });
    bump(properties);
  });
}

/** A copy that fails never undoes a save: it stays pending, and the next write or the clock repeats it. */
export function tryCopy(store: Store, properties: Properties, some?: () => boolean): boolean {
  try {
    if (!properties.PENDING && some?.()) {
      SpreadsheetApp.flush();
      setProperties(properties, { COPIED_AT: new Date().toISOString() });
    } else {
      if (some) store.forget(); // It knows only a part, and perhaps not the last change by hand.
      copyAll(store, properties);
    }
    return true;
  } catch (error) {
    report('The public copy failed', error);
    setProperties(properties, { PENDING: properties.PENDING || new Date().toISOString() });
    return false;
  }
}

/** The log can be read over a shoulder, so its summary has no phone, date of birth, account, email or licence. */
function discreet(text: string, store: Store, changes: readonly LogChange[]): string {
  const licences = changes.filter((change) => change.tab === 'competitors')
    .flatMap(({ id, before }) => [before?.Licencia, store.table('competitors').get(id)?.licence])
    .filter((licence): licence is string => licence !== undefined && licence.length > 3);
  return licences.reduce((clean, licence) => clean.split(licence).join('…'), text)
    .replace(/\S+@\S+/g, '…')
    .replace(/\b\d{4}-\d{2}-\d{2}\b|\b\d{1,2}[/.-]\d{1,2}[/.-]\d{4}\b/g, '…')
    .replace(/(?:\+?\d[\s.-]?){9,}/g, '… ')
    .slice(0, 500);
}

export function runWrite<A extends Action>(write: Write<A>, request: Request<A>): Responses[A] {
  const { store, properties, key, action } = request;
  const reply = (answer: unknown, line: { at: string }) => (write.reply ? write.reply(answer, request, line) : answer as Responses[A]);
  const revision = properties.REVISION;
  write.prepare?.(request);
  return withLock(() => {
    refresh(properties);
    request.session();
    step('properties');
    if (!write.prepare || revision !== properties.REVISION) store.forget();
    else store.forget('public.bouts');

    const log = store.log();
    const before = key === '' ? null : log.find(key);
    step('find the key');
    if (before) {
      if (before.action !== action) throw badRequest('key');
      if (before.answer === undefined) throw notFound('key');
      return reply(before.answer, before);
    }

    const line = { id: `L${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`, at: new Date().toISOString() };
    const saved = write.run(request, line);
    step('change');
    log.append({ ...line, who: discreet(saved.who, store, []), action, summary: discreet(saved.summary, store, saved.changes), key, changes: saved.changes, answer: saved.answer, undo: saved.undo !== false });
    SpreadsheetApp.flush(); // From here on it is saved, whatever happens to the copy.
    step('log and flush');

    if (!write.quiet) bump(properties);
    const canBeSeen = properties.PENDING || saved.publish || store.config().published || saved.changes.some((change) => change.tab === 'config');
    if (canBeSeen) tryCopy(store, properties, saved.publish);
    step('public copy');
    return reply(saved.answer, line);
  });
}
