// What the admin panel can do. The clock and the edits by hand are in main.ts.
import type { AdminState, Change, Responses, Versioned } from '../../../shared/api.ts';
import type { Bout, Competitor, League } from '../../../shared/model.ts';
import { checkPlan } from '../../../shared/planner.ts';
import { checkResult } from '../../../shared/results.ts';
import { CONFIG_TAB, CSV_TAB, LOG_TAB, PRIVATE_TABS, cellName, type TabKey } from '../../../shared/tabs.ts';
import { passwordRecord } from '../access.ts';
import { isTest, settings } from '../config.ts';
import { Fail, badRequest, notFound, refuse } from '../fail.ts';
import { applyEdits, checkEdits, nameOfLeague, newIds, type Edits } from '../people.ts';
import { setProperties } from '../properties.ts';
import { copyAll, publicBouts } from '../publish.ts';
import { readSetting, settingRow } from '../settings-tab.ts';
import { deleteRows, hash, writeBlock } from '../sheets.ts';
import { TAB_KEYS, type Store } from '../store.ts';
import type { Table } from '../table.ts';
import { bump, refresh, withLock, type Request, type Write } from '../write.ts';

const ADMIN = 'Administrador';

export function load({ store, properties }: Request<'admin.load'>): AdminState {
  const versioned = <T extends { id: string | number }>(table: Table<T>): Versioned<T>[] => table.items.map((item) => ({ ...item, version: table.version(item) }));
  const [competitors, leagues, bouts] = [store.table('competitors'), store.table('leagues'), store.table('bouts')];
  // The same versions that the referee desk sees, because the panel corrects results too.
  const versions = publicBouts({ competitors: competitors.items, leagues: leagues.items, bouts: bouts.items });
  const { config, cells } = store.settings();
  return {
    environment: settings().environment, config, configCells: cells,
    weights: versioned(store.table('weights')), clubs: versioned(store.table('clubs')), competitors: versioned(competitors), leagues: versioned(leagues),
    tatamis: store.table('tatamis').items, bouts: bouts.items.map((bout, i) => ({ ...bout, version: versions[i]!.version })),
    issues: store.issues(),
    sync: { pending: Boolean(properties.PENDING), lastAt: properties.COPIED_AT ?? '', error: properties.PENDING ? 'La última copia a la hoja pública falló.' : '' },
    referee: { on: properties.REFEREE_ON === '1', hasPassword: Boolean(properties.REFEREE_PASSWORD) },
    archivedAt: properties.ARCHIVED_AT ?? '',
  };
}

/** A row typed by hand can have empty cells, and it can still be saved. The panel cannot empty one, or add a row like that. */
function checkEmptied({ tab, record }: Change, now: Record<string, unknown> | undefined): void {
  const needed = tab === 'competitors' ? ['name', 'surname', 'weightId', 'clubId'] : tab === 'clubs' ? ['name'] : [];
  for (const key of needed) {
    const value = (record as unknown as Record<string, string>)[key]!;
    if (value.length < (tab === 'clubs' ? 2 : 1) && now?.[key] !== value) throw badRequest(`changes.record.${key}`);
  }
}

export const save: Write<'admin.save'> = {
  run({ data, store, properties }, { at }) {
    const edits: Edits = {};
    const ids: string[] = [];
    const fresh = {
      clubs: newIds(store, properties, 'clubs', data.changes.filter((change) => change.tab === 'clubs' && change.id === '').length),
      competitors: newIds(store, properties, 'competitors', data.changes.filter((change) => change.tab === 'competitors' && change.id === '').length),
    };
    const old: string[] = [];
    for (const change of data.changes as Change[]) {
      const { tab, record, version } = change;
      if (record && record.id !== change.id) throw badRequest('changes.record.id');
      if (change.id === '' && (!record || version !== '')) throw badRequest('changes.id');
      const id = change.id || fresh[tab as 'clubs' | 'competitors'].shift()!;
      const table = store.table(tab) as Table<any>;
      const now = table.get(id);
      if (!now && version !== '') throw notFound(id);
      if (now && table.version(now) !== version) old.push(id);
      if (record) checkEmptied(change, now);
      const list = (edits[tab] ??= []);
      if (list.some((edit) => edit.id === id)) throw badRequest('changes.id');
      const createdAt = 'createdAt' in (record ?? {}) ? { createdAt: now?.createdAt ?? at } : {};
      const paid = 'paid' in (record ?? {}) ? { paid: Math.round((record as { paid: number }).paid * 100) / 100 } : {};
      list.push({ id, item: record && { ...record, id, ...createdAt, ...paid } });
      ids.push(id);
    }
    if (old.length > 0) throw new Fail({ code: 'conflict', details: old });
    checkEdits(store, edits);
    return { who: ADMIN, summary: data.summary, changes: applyEdits(store, edits), answer: { ids } };
  },
};

/** Opening the registration and publishing the draw have their own checks. */
const WITH_CHECKS = ['registrationOpen', 'published'];

export const saveConfig: Write<'admin.config'> = {
  run({ data, store }) {
    const tab = store.settings();
    const wrong: string[] = [];
    const values: Record<string, string> = {};
    for (const [key, typed] of Object.entries(data.values)) {
      const row = settingRow(key);
      const text = typed.trim();
      const value = row && readSetting(row, text);
      if (!row || value === undefined || (WITH_CHECKS.includes(key) && value !== row.get(tab.config))) wrong.push(row?.label ?? key);
      else values[key] = row.codec.write(value);
    }
    if (wrong.length > 0) throw refuse('bad-config', wrong);
    const changes = tab.apply(values);
    return { who: ADMIN, summary: `Configuración: ${changes.map((change) => settingRow(change.id)!.label).join(', ') || 'sin cambios'}`, changes, answer: { saved: true } };
  },
};

export const setRegistration: Write<'admin.registration'> = {
  run({ data, store }) {
    const tab = store.settings();
    const { date, price, account } = tab.config;
    const missing = Object.entries({ date, price, account }).filter(([, value]) => value === '' || value === null).map(([key]) => settingRow(key)!.label);
    if (data.open && missing.length > 0) throw refuse('missing-config', missing);
    // Once a real club registers, the test data cannot be cleared any more.
    if (data.open && !isTest() && store.table('clubs').items.some((club) => club.test)) throw refuse('test-data');
    const changes = tab.apply({ registrationOpen: data.open ? 'sí' : 'no' });
    return { who: ADMIN, summary: data.open ? 'Inscripción abierta' : 'Inscripción cerrada', changes, answer: { open: data.open }, undo: false };
  },
};

const RULES = { size: 'talla', 'one-tatami': 'dos tatamis', rest: 'descanso', 'final-order': 'orden de la final', numbers: 'números', bouts: 'combates' };

function checkDraw(store: Store): void {
  const { config, leagues, competitors, bouts, tatamis } = store.state();
  const members: Record<string, { id: string; clubId: string }[]> = {};
  for (const { id, clubId, leagueId } of competitors) if (leagueId) (members[leagueId] ??= []).push({ id, clubId });
  const alone = leagues.filter((league) => (members[league.id]?.length ?? 0) < 2);
  if (alone.length > 0) throw refuse('too-few', alone.map((league) => league.name));
  if (leagues.length === 0) throw refuse('broken-plan');
  // Once there are results, hiding and showing the draw again must always work.
  if (bouts.some((bout) => bout.status !== 'scheduled')) return;
  const { P, C, J, S } = config.ages;
  const broken = checkPlan({ leagues, members, tatamis, restTarget: config.restTarget, boutsPerHour: { P: P.boutsPerHour, C: C.boutsPerHour, J: J.boutsPerHour, S: S.boutsPerHour } }, bouts);
  if (broken.length > 0) {
    throw refuse('broken-plan', broken.slice(0, 20).map((one) => `Tatami ${one.tatami}, ${nameOfLeague(leagues, one.leagueId) || 'todas'}: ${RULES[one.rule]} (${one.numbers.join(', ')})`));
  }
}

export const publish: Write<'admin.publish'> = {
  run({ data, store }) {
    if (data.published) checkDraw(store);
    // Who registers after the draw has no league, so publishing closes the registration.
    const changes = store.settings().apply(data.published ? { published: 'sí', registrationOpen: 'no' } : { published: 'no' });
    const closed = data.published && changes.some((change) => change.id === 'registrationOpen');
    return { who: ADMIN, summary: closed ? 'Sorteo publicado e inscripción cerrada' : data.published ? 'Sorteo publicado' : 'Sorteo oculto', changes, answer: { published: data.published }, undo: false };
  },
};

const sameRivals = (a: Bout, b: Bout): boolean => a.kind === b.kind && a.leagueId === b.leagueId && (a.kind === 'final' || (a.blueId === b.blueId && a.redId === b.redId));

/** Finds what the page got wrong in a draw. It is not the check of the plan: a draw can be saved before it is finished. */
function checkShape(store: Store, leagues: readonly League[], members: Record<string, string>, tatamis: readonly { id: number }[], bouts: readonly Bout[]): void {
  const wrong: string[] = [];
  const known = new Set(leagues.map((league) => league.id));
  const places = new Set(tatamis.map((tatami) => tatami.id));
  const numbers = new Set(bouts.map((bout) => `${bout.tatami}/${bout.number}`));
  if (known.size !== leagues.length || places.size !== tatamis.length || new Set(bouts.map((bout) => bout.id)).size !== bouts.length || numbers.size !== bouts.length) wrong.push('repeated');
  for (const [person, league] of Object.entries(members)) if (!store.table('competitors').get(person) || (league && !known.has(league))) wrong.push(person);
  for (const bout of bouts) {
    const rivals = [bout.blueId, bout.redId].every((id) => (id === '' ? bout.kind === 'final' : members[id] === bout.leagueId));
    if (!known.has(bout.leagueId) || !places.has(bout.tatami) || !rivals) wrong.push(bout.id);
    if (bout.status === 'finished' && !checkResult(bout.kind, bout.rounds).ok) throw refuse('invalid-result', [bout.id]);
  }
  if (wrong.length > 0) throw refuse('broken-plan', wrong.slice(0, 20));
}

export const saveDraw: Write<'admin.draw'> = {
  run({ data, store }) {
    const stored = store.table('bouts').items;
    const fought = stored.filter((bout) => bout.status !== 'scheduled');
    if (fought.length > 0 && !data.force) throw refuse('has-results', [String(fought.length)]);
    // A desk can save a result while Steve looks at the new draw. A bout that stays keeps what is stored.
    const results = new Map(fought.map((bout) => [bout.id, bout]));
    const bouts = data.bouts.map((bout): Bout => {
      const before = results.get(bout.id);
      if (!before || !sameRivals(before, bout)) return bout;
      const { blueId, redId, status, rounds, origin, stats, updatedAt } = before;
      return { ...bout, blueId, redId, status, rounds, origin, stats: stats ?? null, updatedAt };
    });
    checkShape(store, data.leagues, data.members, data.tatamis, bouts);

    const replace = (key: TabKey, items: readonly { id: string | number }[]) => {
      const kept = new Set(items.map((item) => String(item.id)));
      return [
        ...(store.table(key).items as { id: string | number }[]).filter((item) => !kept.has(String(item.id))).map((item) => ({ id: String(item.id), item: null })),
        ...items.map((item) => ({ id: String(item.id), item })),
      ];
    };
    const edits: Edits = {
      leagues: replace('leagues', data.leagues), tatamis: replace('tatamis', data.tatamis), bouts: replace('bouts', bouts),
      competitors: store.table('competitors').items.map((person): { id: string; item: Competitor } => ({ id: person.id, item: { ...person, leagueId: data.members[person.id] ?? '' } })),
    };
    checkEdits(store, edits);
    if (fought.length > 0) store.book('private').copy(`Liga UNDER, copia antes de cambiar un sorteo con resultados`);
    return { who: ADMIN, summary: data.summary, changes: applyEdits(store, edits), answer: { saved: true } };
  },
};

export const setReferee: Write<'admin.referee'> = {
  run({ data, properties }) {
    if (data.on && data.password === null && !properties.REFEREE_PASSWORD) throw refuse('missing-config', ['Contraseña de los árbitros']);
    const ends = !data.on || data.password !== null;
    setProperties(properties, {
      REFEREE_ON: data.on ? '1' : '',
      ...(data.password === null ? {} : { REFEREE_PASSWORD: passwordRecord(data.password) }),
      ...(ends ? { EPOCH_referee: String(Number(properties.EPOCH_referee ?? 0) + 1) } : {}),
    });
    return { who: ADMIN, summary: `Acceso de árbitros ${data.on ? 'abierto' : 'cerrado'}${data.password === null ? '' : ', con contraseña nueva'}`, changes: [], answer: { on: data.on }, publish: () => true };
  },
};

export function readLog({ data, store }: Request<'admin.log'>): Responses['admin.log'] {
  return { lines: store.log().newest(data.limit).map(({ id, at, who, action, summary, canUndo }) => ({ id, at, who, action, summary, canUndo })) };
}

export const undo: Write<'admin.undo'> = {
  run({ data, store }) {
    const line = store.log().get(data.logId);
    if (!line) throw notFound('logId');
    if (!line.canUndo) throw refuse('cannot-undo');
    const edits: Edits = {};
    const values: Record<string, string> = {};
    const newer: string[] = [];
    for (const { tab, id, before, after, version } of line.changes) {
      if (tab === 'config') {
        if (hash(store.settings().cells[id] ?? '') !== version) newer.push(settingRow(id)?.label ?? id);
        else values[id] = before!.Valor!;
        continue;
      }
      const table = store.table(tab) as Table<any>;
      const now = table.get(id);
      if (after === null ? now !== undefined : now === undefined || table.version(now) !== version) newer.push(id);
      else (edits[tab] ??= []).push({ id, item: before && table.restore(before, now) });
    }
    if (newer.length > 0) throw refuse('changed-after', newer);
    checkEdits(store, edits);
    const changes = [...applyEdits(store, edits), ...store.settings().apply(values)];
    return { who: ADMIN, summary: `Deshecho: ${line.summary}`, changes, answer: { undone: true } };
  },
};

export const testData: Write<'admin.test'> = {
  run({ data, store, properties }, { at }) {
    const clubs = store.table('clubs');
    const invented = new Set(clubs.items.filter((club) => club.test).map((club) => club.id));
    const isReal = clubs.items.length > invented.size || store.table('competitors').items.some((person) => !invented.has(person.clubId));
    if (!isTest() && isReal) throw refuse('real-data');
    if (data.action === 'clear') {
      const count = { clubs: clubs.items.length, competitors: store.table('competitors').items.length };
      const keys: TabKey[] = ['bouts', 'tatamis', 'leagues', 'competitors', 'clubs'];
      applyEdits(store, Object.fromEntries(keys.map((key) => [key, (store.table(key).items as { id: string | number }[]).map((item) => ({ id: String(item.id), item: null }))])));
      store.settings().apply({ published: 'no' });
      const files = store.sheet('csv', CSV_TAB.name);
      deleteRows(files, Array.from({ length: Math.max(0, files.getLastRow() - 1) }, (_, i) => i + 2));
      setProperties(properties, { ARCHIVED_AT: undefined });
      return { who: ADMIN, summary: 'Datos de prueba borrados', changes: [], answer: count, publish: () => false };
    }
    if (!isTest() && store.config().registrationOpen) throw refuse('registration-open');
    const { clubs: newClubs = [], competitors: people = [] } = data;
    if (newClubs.length === 0 || newClubs.some((club) => !club.test || club.id === '')) throw badRequest('clubs');
    const ids = new Set(newClubs.map((club) => club.id));
    if (people.some((person) => person.id === '' || !(ids.has(person.clubId) || invented.has(person.clubId)))) throw badRequest('competitors');
    const taken = [...newClubs.filter((club) => clubs.get(club.id)), ...people.filter((person) => store.table('competitors').get(person.id))];
    if (taken.length > 0 || ids.size !== newClubs.length || new Set(people.map((person) => person.id)).size !== people.length) throw refuse('duplicate', taken.map((row) => row.id));
    applyEdits(store, {
      clubs: newClubs.map((club) => ({ id: club.id, item: { ...club, createdAt: club.createdAt || at } })),
      competitors: people.map((person) => ({ id: person.id, item: { ...person, createdAt: person.createdAt || at } })),
    });
    return { who: ADMIN, summary: `Datos de prueba: ${newClubs.length} clubes y ${people.length} competidores`, changes: [], answer: { clubs: newClubs.length, competitors: people.length } };
  },
};

/** The columns of the private Sheet that are deleted after the event. */
const PERSONAL: [tab: string, headers: string[]][] = [
  [PRIVATE_TABS.clubs.name, ['Contacto', 'Teléfono', 'Correo', 'Notas']], [PRIVATE_TABS.competitors.name, ['Fecha de nacimiento', 'Licencia']], [LOG_TAB.name, [LOG_TAB.headers.at(-1)!]],
];

export const archive: Write<'admin.archive'> = {
  run({ store, properties }, { at }) {
    const copy = store.book('private').copy(`${store.config().name || 'Liga UNDER'}, archivo del ${at.slice(0, 10)}`);
    // The archive lasts for years, and most of the people are minors: only the results stay in it.
    for (const [tab, headers] of PERSONAL) {
      const sheet = copy.getSheetByName(tab);
      const last = sheet?.getLastRow() ?? 0;
      if (!sheet || last < 2) continue;
      const names = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getDisplayValues()[0]!.map((header) => header.trim());
      names.forEach((name, i) => { if (headers.includes(name)) sheet.getRange(2, i + 1, last - 1, 1).clearContent(); });
    }
    SpreadsheetApp.flush();
    setProperties(properties, { ARCHIVED_AT: at });
    return { who: ADMIN, summary: 'Copia para el archivo', changes: [], answer: { archivedAt: at, url: copy.getUrl() }, publish: () => true };
  },
};

export const erase: Write<'admin.erase'> = {
  run({ store, properties }) {
    if (!properties.ARCHIVED_AT) throw refuse('needs-archive');
    // The changes hold what is deleted here, so they stay out of the log.
    const erased = applyEdits(store, {
      clubs: store.table('clubs').items.map((club) => ({ id: club.id, item: { ...club, contact: '', phone: '', email: '' } })),
      competitors: store.table('competitors').items.map((person) => ({ id: person.id, item: { ...person, birthDate: '', licence: '' }, wipe: ['Fecha de nacimiento', 'Licencia'] })),
    }).length;
    store.log().forgetChanges();
    return { who: ADMIN, summary: `Datos personales borrados: ${erased} filas`, changes: [], answer: { erased } };
  },
};

export function sync({ store, properties }: Request<'admin.sync'>): Responses['admin.sync'] {
  return withLock(() => {
    refresh(properties);
    store.forget();
    copyAll(store, properties);
    return { lastAt: properties.COPIED_AT! };
  });
}

/** Writes a cell as Steve would: no log and no copy. Only the clock notices it. */
export function editCell({ data, store, properties }: Request<'test.edit'>): Responses['test.edit'] {
  if (!isTest()) throw refuse('only-test');
  return withLock(() => {
    refresh(properties);
    const key = TAB_KEYS.find((tab) => tab === data.tab || PRIVATE_TABS[tab].name === data.tab);
    const name = key ? PRIVATE_TABS[key].name : data.tab === 'config' ? CONFIG_TAB.name : data.tab;
    if (!key && name !== CONFIG_TAB.name) throw notFound('tab');
    const sheet = store.sheet('private', name);
    const raw = sheet.getDataRange().getDisplayValues();
    const ids = raw[0]!.indexOf(key ? 'ID' : 'Clave');
    const column = raw[0]!.indexOf(!key && data.header === '' ? 'Valor' : data.header);
    const row = raw.findIndex((cells, i) => i > 0 && cells[ids === -1 ? 0 : ids] === data.id);
    if (row === -1 || column === -1) throw notFound(row === -1 ? 'id' : 'header');
    writeBlock(sheet, row + 1, column + 1, [[data.value]]);
    SpreadsheetApp.flush();
    bump(properties);
    return { cell: cellName(row + 1, column + 1) };
  });
}
