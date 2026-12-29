// The tabs of the Sheets: their headers in Spanish, how each cell is read and written, and what is public.
// Every cell is text ("@"), so Sheets never changes a value by itself.
import {
  BELTS, type Bout, type BoutStats, type Club, type Competitor, type EffectiveBout, type EventConfig, type League,
  type Round, type Side, type Tatami, type Weight,
} from './model.ts';

/** Reads one cell. `undefined` means that the text is not valid. */
export interface Codec<T> { read(text: string): T | undefined; write(value: T): string; options?: string[] }

const text: Codec<string> = { read: (cell) => cell, write: (value) => value };
const integer: Codec<number> = { read: (cell) => (/^\d+$/.test(cell) ? Number(cell) : undefined), write: String };
const decimal: Codec<number> = {
  read(cell) {
    const clean = cell.replace(/[€\s]/g, '').replace(',', '.');
    return /^\d+(\.\d{1,2})?$/.test(clean) ? Number(clean) : undefined;
  },
  write: (value) => String(value).replace('.', ','),
};
const money: Codec<number> = { read: (cell) => (cell === '' ? 0 : decimal.read(cell)), write: (value) => (value === 0 ? '' : decimal.write(value)) };
const yes: Codec<boolean> = {
  read: (cell) => (({ '': false, no: false, sí: true, si: true }) as Record<string, boolean>)[cell.toLowerCase()],
  write: (value) => (value ? 'sí' : ''),
  options: ['sí', 'no'],
};
/** "2014-05-05". It also accepts "5/5/2014", as a person types it. */
const date: Codec<string> = {
  read(cell) {
    const spanish = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/.exec(cell);
    const iso = spanish ? `${spanish[3]}-${spanish[2]!.padStart(2, '0')}-${spanish[1]!.padStart(2, '0')}` : cell;
    const parsed = /^\d{4}-\d{2}-\d{2}$/.test(iso) ? new Date(`${iso}T00:00:00Z`) : null;
    return parsed && !Number.isNaN(parsed.getTime()) && parsed.toISOString().startsWith(iso) ? iso : undefined;
  },
  write: (value) => value,
};
const list: Codec<string[]> = {
  read: (cell) => cell.split(/[,\n]/).map((item) => item.trim()).filter(Boolean),
  write: (value) => value.join(', '),
};
const sizes: Codec<number[]> = {
  read: (cell) => (cell === '' ? [] : /^[0-5](\s*[,;. ]\s*[0-5])*$/.test(cell) ? [...new Set(cell.match(/\d/g)!.map(Number))].sort() : undefined),
  write: (value) => value.join(', '),
};
const stats: Codec<BoutStats | null> = {
  read(cell) {
    if (cell === '') return null;
    const n = /^(\d+)-(\d+)-(\d+)-(\d+) \/ (\d+)-(\d+)-(\d+)-(\d+)$/.exec(cell)?.slice(1).map(Number);
    if (!n) return undefined;
    const from = (i: number) => ({ head: n[i]!, body: n[i + 1]!, punch: n[i + 2]!, penalties: n[i + 3]! });
    return { blue: from(0), red: from(4) };
  },
  write: (value) => (value ? [value.blue, value.red].map((s) => [s.head, s.body, s.punch, s.penalties].join('-')).join(' / ') : ''),
};
function optional<T>(codec: Codec<T>): Codec<T | null> {
  return { ...codec, read: (cell) => (cell === '' ? null : codec.read(cell)), write: (value) => (value === null ? '' : codec.write(value)) };
}
/** A fixed list: the code in the program, and its word in the Sheet. */
function choice<T extends string>(words: Record<T, string>): Codec<T> {
  const codes = Object.keys(words) as T[];
  return {
    read: (cell) => codes.find((code) => words[code].toLowerCase() === cell.toLowerCase() || code === cell),
    write: (code) => words[code],
    options: codes.map((code) => words[code]).filter(Boolean),
  };
}
const dateOrBlank: Codec<string> = { ...date, read: (cell) => (cell === '' ? '' : date.read(cell)) };

const sex = choice({ M: 'Masculino', F: 'Femenino' });
const level = choice({ A: 'A', B: 'B' });
const age = choice({ P: 'Precadete', C: 'Cadete', J: 'Junior', S: 'Senior' });
const side = choice<Side | ''>({ blue: 'Azul', red: 'Rojo', '': '' });
const status = choice({ scheduled: 'Programado', ongoing: 'En curso', finished: 'Terminado' });
const kind = choice({ league: 'Liga', final: 'Final' });
const origin = choice({ '': '', manual: 'A mano', csv: 'CSV' });
const belt = choice({ ...(Object.fromEntries(BELTS.map((name) => [name, name])) as Record<(typeof BELTS)[number], string>), '': '' });

export interface Column<T> {
  header: string;
  /** Explains the column to Steve, as a note on its header. */
  note?: string;
  codec: Codec<any>;
  get(item: T): any;
  set(item: any, value: any): void;
  fallback: unknown;
}
export interface Tab<T> { name: string; columns: Column<T>[] }

function field<T, K extends keyof T & string>(key: K, header: string, codec: Codec<T[K]>, fallback: T[K], note?: string): Column<T> {
  return { header, note, codec, get: (item) => item[key], set: (item, value) => (item[key] = value), fallback };
}

const ROUND_HEADERS = [1, 2, 3].flatMap((n) => [`A${n} azul`, `A${n} rojo`, `A${n} ganador`]);

/** Nine cells for three rounds. A round with no cell filled is a round that was not fought. */
function roundColumns(): Column<Bout>[] {
  return ROUND_HEADERS.map((header, i) => {
    const index = Math.floor(i / 3);
    const part = (['blue', 'red', 'winner'] as const)[i % 3]!;
    const empty = part === 'winner' ? '' : null;
    return {
      header,
      note: part === 'winner' ? 'Solo hace falta si hay empate a puntos, o si el árbitro decide otro ganador.' : undefined,
      codec: part === 'winner' ? side : optional(integer),
      fallback: empty,
      get: (bout) => bout.rounds[index]?.[part] ?? empty,
      set(bout: { rounds: Round[] }, value) {
        if (value === empty) return;
        while (bout.rounds.length <= index) bout.rounds.push({ blue: 0, red: 0, winner: null });
        (bout.rounds[index] as any)[part] = value;
      },
    };
  });
}

const DO_NOT_CHANGE = 'No cambies esta celda: identifica la fila.';

const weights: Tab<Weight> = {
  name: 'Categorías',
  columns: [
    field('id', 'ID', text, '', DO_NOT_CHANGE),
    field('age', 'Edad', age, 'C'),
    field('sex', 'Sexo', sex, 'M'),
    field('label', 'Peso', text, ''),
    field('size', 'Talla de peto', integer, 0, 'De 0 a 5.'),
    field('open', 'Abierta', yes, false, 'Sin «sí», nadie se puede apuntar a este peso.'),
  ],
};
const clubs: Tab<Club> = {
  name: 'Clubes',
  columns: [
    field('id', 'ID', text, '', DO_NOT_CHANGE),
    field('name', 'Club', text, ''),
    field('contact', 'Contacto', text, ''),
    field('phone', 'Teléfono', text, ''),
    field('email', 'Correo', text, ''),
    field('paid', 'Pagado (€)', money, 0, 'Dinero ya recibido.'),
    field('notes', 'Notas', text, ''),
    field('test', 'De prueba', yes, false, 'Los datos de prueba se borran con un botón del panel.'),
    field('createdAt', 'Creado', text, ''),
  ],
};
const competitors: Tab<Competitor> = {
  name: 'Competidores',
  columns: [
    field('id', 'ID', text, '', DO_NOT_CHANGE),
    field('name', 'Nombre', text, ''),
    field('surname', 'Apellidos', text, ''),
    field('sex', 'Sexo', sex, 'M'),
    field('birthDate', 'Fecha de nacimiento', dateOrBlank, '', 'Por ejemplo, 2014-05-31 o 31/5/2014.'),
    field('clubId', 'Club (ID)', text, ''),
    field('weightId', 'Peso (ID)', text, '', 'Un ID de la pestaña Categorías.'),
    field('level', 'Nivel', level, 'A'),
    field('belt', 'Cinturón', belt, ''),
    field('licence', 'Licencia', text, ''),
    field('noMedals', 'Declara sin medallas', yes, false),
    field('levelChecked', 'Nivel comprobado', yes, false),
    field('leagueId', 'Liga (ID)', text, ''),
    field('absent', 'Ausente', yes, false, 'Con «sí», sus combates sin pelear los gana el rival.'),
    field('createdAt', 'Creado', text, ''),
  ],
};
const leagues: Tab<League> = {
  name: 'Ligas',
  columns: [
    field('id', 'ID', text, '', DO_NOT_CHANGE),
    field('name', 'Liga', text, ''),
    field('divisions', 'Divisiones', list, []),
    field('age', 'Edad', age, 'C'),
    field('sex', 'Sexo', sex, 'M'),
    field('level', 'Nivel', level, 'A'),
    field('weightLabel', 'Peso', text, ''),
    field('sizes', 'Tallas', sizes, []),
    field('seed', 'Semilla', integer, 1, 'La misma semilla da siempre el mismo sorteo.'),
    field('tatami', 'Tatami', optional(integer), null),
    field('manualOrder', 'Desempate manual', list, [], 'Los ID de los empatados, primero el mejor.'),
  ],
};
const tatamis: Tab<Tatami> = {
  name: 'Tatamis',
  columns: [field('id', 'Tatami', integer, 0, DO_NOT_CHANGE), field('sizes', 'Tallas', sizes, [], 'Por ejemplo: 1, 2.')],
};
const bouts: Tab<Bout> = {
  name: 'Combates',
  columns: [
    field('id', 'ID', text, '', DO_NOT_CHANGE),
    field('tatami', 'Tatami', integer, 0),
    field('number', 'Número', integer, 0),
    field('leagueId', 'Liga (ID)', text, ''),
    field('kind', 'Tipo', kind, 'league'),
    field('blueId', 'Azul (ID)', text, ''),
    field('redId', 'Rojo (ID)', text, ''),
    field('extraFor', 'Extra para', text, '', 'A este competidor no le cuenta el combate.'),
    field('status', 'Estado', status, 'scheduled'),
    ...roundColumns(),
    field('origin', 'Origen', origin, ''),
    { ...field<Bout, 'stats'>('stats', 'Estadísticas', stats as Codec<any>, null, 'Cabeza-tronco-puño-faltas: azul / rojo.'), get: (bout) => bout.stats ?? null },
    field('updatedAt', 'Actualizado', text, ''),
  ],
};

export const PRIVATE_TABS = { weights, clubs, competitors, leagues, tatamis, bouts };
export type PrivateRecords = { weights: Weight; clubs: Club; competitors: Competitor; leagues: League; tatamis: Tatami; bouts: Bout };
export type TabKey = keyof PrivateRecords;

export const LOG_TAB = { name: 'Registro', headers: ['ID', 'Cuándo', 'Quién', 'Qué', 'Resumen', 'Clave', 'Cambios'] };
export const CSV_TAB = { name: 'Archivos', headers: ['ID', 'Combate', 'Archivo', 'Parte', 'De', 'Cuándo', 'Texto'] };

// ---------- Configuración: one row for each value ----------

export interface ConfigRow {
  key: string; label: string; note: string; codec: Codec<any>; fallback: unknown; isPublic: boolean;
  get(config: EventConfig): any; set(config: any, value: any): void;
}

function setting<K extends keyof EventConfig & string>(key: K, label: string, codec: Codec<EventConfig[K]>, fallback: EventConfig[K], isPublic: boolean, note = ''): ConfigRow {
  return { key, label, note, codec, fallback, isPublic, get: (config) => config[key], set: (config, value) => (config[key] = value) };
}

const AGE_DEFAULTS = {
  P: { word: 'Precadete', minAge: 9, maxAge: 11, open: false, boutsPerHour: 10 },
  C: { word: 'Cadete', minAge: 12, maxAge: 14, open: true, boutsPerHour: 10 },
  J: { word: 'Junior', minAge: 15, maxAge: 17, open: true, boutsPerHour: 6.5 },
  S: { word: 'Senior', minAge: 18, maxAge: 99, open: false, boutsPerHour: 6.5 },
};
const AGE_PARTS = [
  { part: 'minAge', label: 'edad mínima', codec: integer, note: 'Por año de nacimiento.' },
  { part: 'maxAge', label: 'edad máxima', codec: integer, note: 'Por año de nacimiento.' },
  { part: 'open', label: 'inscripción abierta', codec: yes, note: 'sí o no.' },
  { part: 'boutsPerHour', label: 'combates por hora', codec: decimal, note: 'Para calcular las horas de cada tatami.' },
] as const;
const ageRows = (['P', 'C', 'J', 'S'] as const).flatMap((id) =>
  AGE_PARTS.map(({ part, label, codec, note }): ConfigRow => ({
    key: `${part}_${id}`, label: `${AGE_DEFAULTS[id].word}: ${label}`, note, codec, fallback: AGE_DEFAULTS[id][part], isPublic: false,
    get: (config) => config.ages[id][part], set: (config, value) => (config.ages[id][part] = value),
  })),
);

export const CONFIG_TAB = { name: 'Configuración', headers: ['Dato', 'Valor', 'Explicación', 'Clave'] };
export const CONFIG_ROWS: ConfigRow[] = [
  setting('name', 'Nombre del evento', text, 'Liga UNDER', true),
  setting('edition', 'Edición', text, '2ª edición', true),
  setting('date', 'Fecha', dateOrBlank, '', true, 'Por ejemplo, 2027-06-26. Vacía: la web dice «por anunciar».'),
  setting('place', 'Lugar', text, '', true, 'Nombre del pabellón y ciudad.'),
  setting('address', 'Dirección', text, '', true),
  setting('mapUrl', 'Enlace del mapa', text, '', true, 'Tiene que empezar por https://'),
  setting('instagram', 'Instagram', text, '', true, 'Sin la arroba.'),
  setting('contactName', 'Contacto: nombre', text, '', true, 'Se ve en la web.'),
  setting('contactPhone', 'Contacto: WhatsApp', text, '', true, 'Se ve en la web.'),
  setting('contactEmail', 'Contacto: correo', text, '', true, 'Se ve en la web.'),
  setting('sponsors', 'Patrocinadores', list, [], true, 'Separados por comas.'),
  setting('notice', 'Aviso', text, '', true, 'Un texto corto en la portada. Vacío: no se ve.'),
  setting('price', 'Precio por persona (€)', optional(decimal), 40, true),
  setting('account', 'Cuenta bancaria (IBAN)', text, '', false, 'Solo la ve un club cuando termina su inscripción.'),
  setting('holder', 'Titular de la cuenta', text, '', false),
  setting('year', 'Año de la competición', integer, 2027, true, 'Decide las edades mientras no haya fecha.'),
  setting('registrationOpen', 'Inscripción abierta', yes, false, true, 'Mejor desde el panel, que comprueba que no falta nada.'),
  setting('registrationCloses', 'Último día de inscripción', dateOrBlank, '', true, 'Solo informa. La inscripción se cierra a mano.'),
  setting('published', 'Sorteo publicado', yes, false, true, 'Mejor desde el panel.'),
  setting('restTarget', 'Combates de descanso deseados', integer, 2, false),
  ...ageRows,
];

const copy = (value: unknown): unknown => (Array.isArray(value) ? [...value] : value);

export function defaultConfig(): EventConfig {
  const config = { ages: { P: {}, C: {}, J: {}, S: {} } };
  for (const row of CONFIG_ROWS) row.set(config, copy(row.fallback));
  return config as unknown as EventConfig;
}

// ---------- the public Sheet: only these fields, and nothing else ----------

export interface PublicClub { id: string; name: string }
/** The people of the public Sheet have no other field. */
export interface PublicCompetitor { id: string; name: string; surname: string; clubId: string; leagueId: string }
export type PublicLeague = Pick<League, 'id' | 'name' | 'age' | 'sex' | 'level' | 'weightLabel' | 'tatami' | 'manualOrder'>;
/** `version` identifies the stored result. The desk sends it back, so nobody overwrites what they did not see. */
export interface PublicBout extends EffectiveBout { version: string }

function pick<T>(tab: Tab<any>, headers: string[]): Column<T>[] {
  return headers.map((header) => {
    const column = tab.columns.find((candidate) => candidate.header === header);
    if (!column) throw new Error(`No column ${header} in ${tab.name}`);
    return { ...column, note: undefined };
  });
}

const publicClubs: Tab<PublicClub> = { name: 'Clubes', columns: pick(clubs, ['ID', 'Club']) };
const publicCompetitors: Tab<PublicCompetitor> = { name: 'Competidores', columns: pick(competitors, ['ID', 'Nombre', 'Apellidos', 'Club (ID)', 'Liga (ID)']) };
const publicLeagues: Tab<PublicLeague> = { name: 'Ligas', columns: pick(leagues, ['ID', 'Liga', 'Edad', 'Sexo', 'Nivel', 'Peso', 'Tatami', 'Desempate manual']) };
const publicBouts: Tab<PublicBout> = {
  name: 'Combates',
  columns: [
    ...pick<PublicBout>(bouts, ['ID', 'Tatami', 'Número', 'Liga (ID)', 'Tipo', 'Azul (ID)', 'Rojo (ID)', 'Extra para', 'Estado', ...ROUND_HEADERS, 'Estadísticas', 'Actualizado']),
    field('walkover', 'Sin combate', yes, false),
    { header: 'Ganador', codec: side, fallback: '', get: (bout) => bout.winner ?? '', set: (bout, value) => (bout.winner = value || null) },
    field('version', 'Versión', text, ''),
  ],
};
export const PUBLIC_TABS = { clubs: publicClubs, competitors: publicCompetitors, leagues: publicLeagues, bouts: publicBouts };
export type PublicTabKey = keyof typeof PUBLIC_TABS;

/** Rows "Clave, Valor": the public settings, `updatedAt`, and `gid_<tab name>` for the second way of reading. */
export const PUBLIC_EVENT_TAB = { name: 'Evento', headers: ['Clave', 'Valor'] };

// ---------- reading and writing rows ----------

export interface CellIssue { tab: string; cell: string; header: string; id: string; value: string }

export const headersOf = (tab: Tab<any>): string[] => tab.columns.map((column) => column.header);
export const writeRow = <T>(tab: Tab<T>, item: T): string[] => tab.columns.map((column) => column.codec.write(column.get(item)));
export const cellName = (row: number, column: number): string => `${String.fromCharCode(64 + column)}${row}`;

/**
 * Reads the rows of a tab by their headers, so moved columns still work. A wrong cell never throws:
 * it takes the value of `lastGood`, or the default, and it is reported with its exact place.
 */
export function readRows<T>(tab: Tab<T>, rows: readonly (readonly string[])[], lastGood?: ReadonlyMap<string, any>): { items: T[]; issues: CellIssue[] } {
  const [headers = [], ...body] = rows;
  const issues: CellIssue[] = [];
  const items: T[] = [];
  const positions = tab.columns.map((column) => headers.findIndex((header) => header.trim() === column.header));
  positions.forEach((position, i) => {
    if (position === -1) issues.push({ tab: tab.name, cell: '1', header: tab.columns[i]!.header, id: '', value: '' });
  });
  const hasRounds = tab.columns.some((column) => column.header === ROUND_HEADERS[0]);
  body.forEach((cells, index) => {
    const id = (cells[positions[0]!] ?? '').trim();
    if (id === '') return;
    const item: any = hasRounds ? { rounds: [] } : {};
    tab.columns.forEach((column, i) => {
      const position = positions[i]!;
      const cell = position === -1 ? '' : (cells[position] ?? '').trim();
      let value = position === -1 ? copy(column.fallback) : column.codec.read(cell);
      if (value === undefined) {
        issues.push({ tab: tab.name, cell: cellName(index + 2, position + 1), header: column.header, id, value: cell });
        const good = lastGood?.get(id);
        value = (good && column.get(good)) ?? copy(column.fallback); // A private column has no public value.
      }
      column.set(item, value);
    });
    items.push(item as T);
  });
  return { items, issues };
}
