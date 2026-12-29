// The only writer of the platform. Google calls the functions that tools/build-script.ts puts at the top level.
import { API_VERSION, REQUESTS, type Action, type Answer, type ApiError, type Health } from '../../shared/api.ts';
import * as admin from './actions/admin.ts';
import * as club from './actions/club.ts';
import * as desk from './actions/desk.ts';
import { attempt, isRolePassword, openSession, passwordRecord, readSession, type Role } from './access.ts';
import { TIME_ZONE, isTest, settings } from './config.ts';
import { Fail, badRequest, refuse, report } from './fail.ts';
import { readProperties, setProperties } from './properties.ts';
import { SCHEMA, hasTriggers, needsSetup } from './setup.ts';
import { Store, type BookKey } from './store.ts';
import { step, trace } from './trace.ts';
import { bump, prepareSheets, refresh, runWrite, tryCopy, withLock, type Request, type Write } from './write.ts';

interface Rule<A extends Action> {
  /** Who can ask. Nobody listed means that no session is needed. */
  roles?: Role[];
  /** The page must send a key, so a retry saves once. */
  needsKey?: true;
  read?(request: Request<A>): unknown;
  write?: Write<A>;
}

const ADMIN: Role[] = ['admin'];
const DESK: Role[] = ['admin', 'referee'];
const RULES: { [A in Action]: Rule<A> } = {
  'club.info': { read: club.clubInfo },
  'club.open': { read: club.openClub },
  'club.register': { write: club.register, needsKey: true },
  'session.open': { read: openRole },
  'bout.save': { roles: DESK, write: desk.saveBout, needsKey: true },
  'csv.store': { roles: DESK, write: desk.storeCsv, needsKey: true },
  'admin.load': { roles: ADMIN, read: admin.load },
  'admin.save': { roles: ADMIN, write: admin.save, needsKey: true },
  'admin.config': { roles: ADMIN, write: admin.saveConfig, needsKey: true },
  'admin.draw': { roles: ADMIN, write: admin.saveDraw, needsKey: true },
  'admin.registration': { roles: ADMIN, write: admin.setRegistration },
  'admin.publish': { roles: ADMIN, write: admin.publish },
  'admin.referee': { roles: ADMIN, write: admin.setReferee },
  'admin.log': { roles: ADMIN, read: admin.readLog },
  'admin.undo': { roles: ADMIN, write: admin.undo, needsKey: true },
  'admin.test': { roles: ADMIN, write: admin.testData },
  'admin.archive': { roles: ADMIN, write: admin.archive },
  'admin.erase': { roles: ADMIN, write: admin.erase },
  'admin.sync': { roles: ADMIN, read: admin.sync },
  'test.edit': { roles: ADMIN, read: admin.editCell },
};

function openRole({ data, device, properties }: Request<'session.open'>): { token: string; expires: number } {
  if (data.role === 'referee' && properties.REFEREE_ON !== '1') throw new Fail({ code: 'closed' });
  attempt('role', data.role, device, () => isRolePassword(data.role, data.password, properties));
  return openSession(data.role, '', properties);
}

const short = (value: unknown): string | undefined => (typeof value === 'string' && value !== '' ? value.slice(0, 100) : undefined);

function answer(body: string): unknown {
  let envelope: Record<string, unknown>;
  try {
    envelope = JSON.parse(body);
  } catch {
    throw badRequest('body');
  }
  const action = envelope?.action as Action;
  if (typeof action !== 'string' || !Object.keys(REQUESTS).includes(action)) throw badRequest('action');
  if (action === 'test.edit' && !isTest()) throw refuse('only-test');
  const rule = RULES[action] as Rule<Action>;
  const parsed = REQUESTS[action].safeParse(envelope.data);
  // Where the mistake is, and never what was sent.
  if (!parsed.success) throw badRequest(...new Set(parsed.error.issues.map((issue) => issue.path.join('.') || 'data')));
  const key = short(envelope.key) ?? '';
  if (key === '' ? rule.needsKey : !/^[\w.-]{8,80}$/.test(key)) throw badRequest('key');

  const store = new Store();
  const properties = readProperties();
  step('start');
  prepareSheets(store, properties);
  const token = typeof envelope.token === 'string' && envelope.token !== '' ? envelope.token : undefined;
  const session: Request['session'] = () => {
    if (!token && !rule.roles) return { role: 'nobody', clubId: '' };
    const found = readSession(token, properties);
    if (!found || (rule.roles && !rule.roles.includes(found.role))) throw new Fail({ code: 'session' });
    return found;
  };
  if (rule.roles) session();
  const request: Request = { action, data: parsed.data as Request['data'], key, device: short(envelope.device), store, properties, session };
  return rule.write ? runWrite(rule.write, request) : rule.read!(request);
}

const json = (body: unknown) => ContentService.createTextOutput(JSON.stringify(body)).setMimeType(ContentService.MimeType.JSON);
const failed = (error: ApiError): Answer<never> => ({ ok: false, error });

export function doPost(event: { postData?: { contents?: string } } | undefined) {
  try {
    const body = event?.postData?.contents ?? '';
    const data = answer(body);
    return json({ ok: true, data, ...(isTest() && JSON.parse(body).trace === true ? { trace: trace() } : {}) });
  } catch (error) {
    if (error instanceof Fail) return json(failed(error.error));
    report('A request failed', error);
    return json(failed({ code: 'internal' }));
  }
}

/** A visit with a browser: it finishes an update, and says if everything is in its place. It shows nothing private. */
export function doGet() {
  const { environment, revision, build } = settings();
  const store = new Store();
  const properties = readProperties();
  let ok = true;
  let trigger = false;
  try {
    prepareSheets(store, properties);
    for (const book of ['private', 'public', 'csv'] satisfies BookKey[]) store.book(book).getSheets();
    trigger = hasTriggers();
  } catch (error) {
    report('The check failed', error);
    ok = false;
  }
  const health: Health = {
    ok: ok && trigger && !needsSetup(properties), api: API_VERSION, environment, revision, build: String(build), schema: Number(properties.SCHEMA ?? 0),
    adminPassword: Boolean(properties.ADMIN_PASSWORD), publicCopy: properties.COPIED_AT ?? '', pending: Boolean(properties.PENDING), trigger,
  };
  return json(health);
}

// ---------- the clock, and the edits by hand ----------

/** Copies everything now. When the lock is taken for too long, the next run does it. */
function copyNow(mark: 'edited' | 'clock'): void {
  const since = Date.now();
  const properties = readProperties();
  try {
    withLock(() => {
      refresh(properties);
      if (mark === 'edited') bump(properties); // Also when the copy is not needed: a save can remember what it read before.
      // Steve can paste 20 cells, and Google calls once for each. A copy that began after this edit already has it.
      if (mark === 'edited' && !properties.PENDING && Number(properties.COPY_STARTED ?? 0) > since) return;
      tryCopy(new Store(), properties);
    });
  } catch (error) {
    if (!(error instanceof Fail)) report('The copy failed', error);
    if (mark !== 'edited') return;
    refresh(properties);
    setProperties(properties, { PENDING: properties.PENDING || new Date().toISOString() });
    bump(properties);
  }
}

export function onSheetEdit(): void {
  if (Number(readProperties().SCHEMA ?? 0) === SCHEMA) copyNow('edited');
}

export function everyFiveMinutes(): void {
  const { SCHEMA: done, PENDING, PUBLISHED, EVENT_DATE } = readProperties();
  if (Number(done ?? 0) < SCHEMA) return;
  const today = Utilities.formatDate(new Date(), TIME_ZONE, 'yyyy-MM-dd');
  if (PENDING || PUBLISHED || EVENT_DATE === today) copyNow('clock');
}

// ---------- the menu of the Sheet ----------

const MIN_PASSWORD_LENGTH = 10;

export function onOpen(): void {
  SpreadsheetApp.getUi().createMenu('Liga UNDER')
    .addItem('1. Autorizar y comprobar', 'authorise')
    .addItem('2. Contraseña de administrador', 'setAdminPassword')
    .addToUi();
}

/** It also repairs: a tab, a column, a list or a trigger that somebody deleted comes back. */
export function authorise(): void {
  const ui = SpreadsheetApp.getUi();
  const properties = readProperties();
  let result = 'Todo está bien.';
  try {
    prepareSheets(new Store(), properties, true);
    if (properties.PENDING) result = 'Las hojas están bien, pero la copia a la hoja pública FALLA. Se repetirá sola.';
  } catch (error) {
    report('The repair failed', error);
    result = error instanceof Fail ? 'Hay otro cambio en marcha. Prueba otra vez en un minuto.' : 'FALLA. Avisa a quien lleva la web.';
  }
  ui.alert(`Liga UNDER (${settings().environment})`, result, ui.ButtonSet.OK);
}

export function setAdminPassword(): void {
  const ui = SpreadsheetApp.getUi();
  const reply = ui.prompt('Contraseña de administrador', `Escribe una de ${MIN_PASSWORD_LENGTH} caracteres o más. Se verá en pantalla mientras la escribes.`, ui.ButtonSet.OK_CANCEL);
  if (reply.getSelectedButton() !== ui.Button.OK) return;
  const password = reply.getResponseText();
  if (password.length < MIN_PASSWORD_LENGTH) {
    ui.alert('Es demasiado corta. No se ha guardado.');
    return;
  }
  const properties = readProperties();
  // Whoever entered with the old one must enter again.
  setProperties(properties, { ADMIN_PASSWORD: passwordRecord(password), EPOCH_admin: String(Number(properties.EPOCH_admin ?? 0) + 1) });
  ui.alert('Guardada. Solo se guarda su huella, así que apúntala en tu gestor de contraseñas.');
}
