// The Google services that the script uses, made of memory, for the tests and for the local server.
// It runs the real bundle, and each call starts from nothing, as in Google. It is stricter than Google: what would
// be slow, or could lose data there, is written in `problems`.
import { createHmac, randomUUID } from 'node:crypto';
import vm from 'node:vm';
import { bundleScript, ENTRY_POINTS } from '../../tools/build-script.ts';
import type { ScriptConfig } from '../src/config.ts';
import type { Action, Answer, Health, RequestData, Responses } from '../../shared/api.ts';

const PLAIN = '@';
/** More ranges than this in one execution means that somebody writes cell by cell. */
const MAX_WRITES = 60;

interface Cell { value: string; format: string; note: string; options: string[] | null }

class World {
  offset = 0;
  now = (): number => Date.now() + this.offset;
  locked = false;
  /** The next locks fail, as when another execution keeps it for too long. */
  busy = false;
  /** What another person does while the next request waits for the lock. */
  meanwhile: (() => void) | null = null;
  writes = 0;
  unsaved = new Set<Book>();
  /** Of the execution that runs now. */
  flushes = 0;
  problems: string[] = [];
  books = new Map<string, Book>();
  copies: Book[] = [];
  inScript = false;

  problem(text: string): void {
    if (!this.problems.includes(text)) this.problems.push(text);
  }
  wrote(book: Book): void {
    if (!this.inScript) return;
    if (!this.locked) this.problem('A write without the lock');
    this.unsaved.add(book);
  }
  flush(): void {
    this.flushes += 1;
    const books = [...this.unsaved];
    this.unsaved.clear();
    const broken = books.find((book) => book.broken);
    if (broken && books.length > 1) this.problem('A copy that fails would take the save with it: flush before the copy');
    if (broken) throw new Error(`Service Spreadsheets failed while accessing document with id ${broken.getId()}.`);
  }
}

class Range {
  private readonly tab: Sheet;
  private readonly row: number;
  private readonly column: number;
  private readonly rows: number;
  private readonly columns: number;
  constructor(tab: Sheet, row: number, column: number, rows: number, columns: number) {
    this.tab = tab;
    this.row = row;
    this.column = column;
    this.rows = rows;
    this.columns = columns;
    if (row < 1 || column < 1 || rows < 1 || columns < 1) throw new Error('The number of rows and columns must be at least 1.');
    if (row + rows - 1 > tab.getMaxRows() || column + columns - 1 > tab.getMaxColumns()) throw new Error('The coordinates of the range are outside the dimensions of the sheet.');
  }
  private each(work: (cell: Cell, row: number, column: number) => void): this {
    this.tab.book.world.wrote(this.tab.book);
    if (this.tab.book.broken && this.tab.book.world.inScript) return this;
    for (let r = 0; r < this.rows; r++) for (let c = 0; c < this.columns; c++) work(this.tab.cell(this.row + r, this.column + c), r, c);
    return this;
  }
  private read<T>(get: (cell: Cell | undefined) => T): T[][] {
    this.tab.book.reads.push(this.tab.getName());
    this.tab.book.cellsRead += this.rows * this.columns;
    return Array.from({ length: this.rows }, (_, r) => Array.from({ length: this.columns }, (_, c) => get(this.tab.grid[this.row + r - 1]?.[this.column + c - 1])));
  }
  getDisplayValues = (): string[][] => this.read((cell) => cell?.value ?? '');
  getNotes = (): string[][] => this.read((cell) => cell?.note ?? '');
  setNumberFormat = (format: string): this => this.each((cell) => (cell.format = format));
  setNotes = (notes: string[][]): this => this.each((cell, r, c) => (cell.note = notes[r]![c]!));
  setFontWeight = (_: string): this => this.each(() => undefined);
  setDataValidation = (rule: { options: string[] } | null): this => this.each((cell) => (cell.options = rule?.options ?? null));
  clearContent = (): this => this.each((cell) => (cell.value = ''));
  setValues(values: unknown[][]): this {
    if (values.length !== this.rows || values.some((row) => row.length !== this.columns)) throw new Error('The number of rows or columns in the data does not match the range.');
    const { world } = this.tab.book;
    world.writes += 1;
    if (world.writes > MAX_WRITES) world.problem('Too many writes: cell by cell?');
    return this.each((cell, r, c) => {
      const value = values[r]![c];
      if (typeof value !== 'string') throw new Error(`A ${typeof value} was written, and every cell is text`);
      if (value.startsWith('=')) throw new Error('A formula was written');
      if (value.length > 50_000) throw new Error('Your input contains more than the maximum of 50000 characters in a single cell.');
      if (cell.format !== PLAIN && value !== '') throw new Error('A value was written in a cell that is not plain text');
      cell.value = value.replace(/^'/, ''); // Sheets takes the first apostrophe away.
    });
  }
}

export class Sheet {
  grid: Cell[][] = [];
  private maxRows = 1000;
  private maxColumns = 26;
  private frozen = 0;
  readonly book: Book;
  private readonly name: string;
  private readonly id: number;
  constructor(book: Book, name: string, id: number) {
    this.book = book;
    this.name = name;
    this.id = id;
  }
  /** The text of the tab, without the empty end. */
  rows(): string[][] {
    const [last, width] = [this.getLastRow(), this.getLastColumn()];
    return Array.from({ length: last }, (_, r) => Array.from({ length: width }, (_, c) => this.grid[r]?.[c]?.value ?? ''));
  }
  /** Every cell with its format, note and list, to compare two moments. */
  snapshot = (): string => JSON.stringify([this.name, this.maxRows, this.frozen, this.grid]);
  cell(row: number, column: number): Cell {
    const line = (this.grid[row - 1] ??= []);
    while (line.length < column) line.push({ value: '', format: '', note: '', options: null });
    return line[column - 1]!;
  }
  clone(book: Book): Sheet {
    const copy = new Sheet(book, this.name, this.id);
    copy.grid = structuredClone(this.grid);
    copy.maxRows = this.maxRows;
    copy.frozen = this.frozen;
    return copy;
  }
  getName = (): string => this.name;
  getSheetId = (): number => this.id;
  getMaxRows = (): number => this.maxRows;
  getMaxColumns = (): number => this.maxColumns;
  getFrozenRows = (): number => this.frozen;
  setFrozenRows(rows: number): void {
    this.book.world.wrote(this.book);
    this.frozen = rows;
  }
  getLastRow = (): number => this.grid.findLastIndex((row) => row?.some((cell) => cell.value !== '')) + 1;
  getLastColumn = (): number => Math.max(0, ...this.grid.map((row) => (row ?? []).findLastIndex((cell) => cell.value !== '') + 1));
  getDataRange = (): Range => new Range(this, 1, 1, Math.max(1, this.getLastRow()), Math.max(1, this.getLastColumn()));
  getRange = (row: number, column: number, rows = 1, columns = 1): Range => new Range(this, row, column, rows, columns);
  insertRowsAfter(after: number, count: number): void {
    this.book.world.wrote(this.book);
    // Somebody else made the tab longer meanwhile: the new rows go in the middle, as in Google.
    if (after < this.grid.length) this.grid.splice(after, 0, ...Array.from({ length: count }, () => []));
    this.maxRows += count;
  }
  insertColumnsAfter(_: number, count: number): void {
    this.book.world.wrote(this.book);
    this.maxColumns += count;
  }
  deleteRows(from: number, count: number): void {
    this.book.world.wrote(this.book);
    if (count >= this.maxRows - this.frozen) throw new Error("Sorry, it is not possible to delete all non-frozen rows.");
    if (this.grid.length < from + count - 1) this.grid.length = from + count - 1;
    this.grid.splice(from - 1, count);
    this.maxRows -= count;
  }
  /** What Steve does with the menu of the Sheet. */
  sort(header: string, descending = false): void {
    const [head, ...body] = this.grid;
    const column = head!.findIndex((cell) => cell.value === header);
    const text = (row: Cell[] | undefined) => row?.[column]?.value ?? '';
    const full = body.filter((row) => row?.some((cell) => cell.value !== ''));
    const empty = body.filter((row) => !row?.some((cell) => cell.value !== ''));
    full.sort((a, b) => text(a).localeCompare(text(b)) * (descending ? -1 : 1));
    this.grid = [head!, ...full, ...empty];
  }
}

/**
 * A book as one execution sees it. Google remembers the size of each tab from the first time that it is used until the
 * next flush, also when another execution makes it longer meanwhile (seen in run 52633856687).
 */
function opened(book: Book): Book {
  const views = new Map<string, Sheet>();
  const view = (sheet: Sheet): Sheet => {
    let rows = 0;
    let since = -1;
    const size = () => {
      if (since !== book.world.flushes) [rows, since] = [sheet.getMaxRows(), book.world.flushes];
      return rows;
    };
    return new Proxy(sheet, {
      get(target, name) {
        if (name === 'getMaxRows') return size;
        const value = Reflect.get(target, name);
        if (typeof value !== 'function') return value;
        return (...args: unknown[]) => {
          size();
          const result = value.apply(target, args);
          if (name === 'insertRowsAfter') rows += args[1] as number;
          if (name === 'deleteRows') rows -= args[1] as number;
          return result;
        };
      },
    });
  };
  const seen = (sheet: Sheet): Sheet => {
    if (!views.has(sheet.getName())) views.set(sheet.getName(), view(sheet));
    return views.get(sheet.getName())!;
  };
  return new Proxy(book, {
    get(target, name) {
      if (name === 'getSheetByName') return (tab: string) => { const sheet = target.getSheetByName(tab); return sheet && seen(sheet); };
      if (name === 'getSheets') return () => target.getSheets().map(seen);
      if (name === 'insertSheet') return (tab: string) => seen(target.insertSheet(tab));
      if (name === 'deleteSheet') return (sheet: Sheet) => { views.delete(sheet.getName()); target.deleteSheet(target.getSheetByName(sheet.getName())!); };
      const value = Reflect.get(target, name);
      return typeof value === 'function' ? value.bind(target) : value;
    },
    set: (target, name, value) => Reflect.set(target, name, value),
  });
}

export class Book {
  sheets: Sheet[] = [];
  /** Nothing can be written, as when Google fails. */
  broken = false;
  /** The name of the tab of each range that was read. */
  reads: string[] = [];
  cellsRead = 0;
  private next = 1;
  readonly world: World;
  private readonly id: string;
  private readonly name: string;
  constructor(world: World, id: string, name: string) {
    this.world = world;
    this.id = id;
    this.name = name;
    this.sheets.push(new Sheet(this, 'Comprobación', 0));
  }
  /** The text of every tab, by its name. */
  tabs = (): Record<string, string[][]> => Object.fromEntries(this.sheets.map((sheet) => [sheet.getName(), sheet.rows()]));
  snapshot = (): string => this.sheets.map((sheet) => sheet.snapshot()).join('\n');
  getId = (): string => this.id;
  getName = (): string => this.name;
  getUrl = (): string => `https://docs.google.com/spreadsheets/d/${this.id}/edit`;
  getSheets = (): Sheet[] => [...this.sheets];
  getSheetByName = (name: string): Sheet | null => this.sheets.find((sheet) => sheet.getName() === name) ?? null;
  insertSheet(name: string): Sheet {
    this.world.wrote(this);
    if (this.getSheetByName(name)) throw new Error(`A sheet with the name "${name}" already exists.`);
    const sheet = new Sheet(this, name, (this.next++) * 1111);
    this.sheets.push(sheet);
    return sheet;
  }
  deleteSheet(sheet: Sheet): void {
    this.world.wrote(this);
    if (this.sheets.length === 1) throw new Error("You can't remove all the sheets in a document.");
    this.sheets = this.sheets.filter((other) => other !== sheet);
  }
  copy(name: string): Book {
    if (this.world.unsaved.has(this)) this.world.problem('A copy before flush does not have the last changes');
    const book = new Book(this.world, randomUUID(), name);
    book.sheets = this.sheets.map((sheet) => sheet.clone(book));
    this.world.books.set(book.id, book);
    this.world.copies.push(book);
    return book;
  }
}

interface Trigger { handler: string; kind: 'clock' | 'edit' }

const DEFAULTS: ScriptConfig = { environment: 'TEST', revision: 'local', build: 'local', privateSheetId: 'private-sheet', publicSheetId: 'public-sheet', csvSheetId: 'csv-sheet' };
let compiled: vm.Script | undefined;
let nextKey = 0;

export type Google = ReturnType<typeof createGoogle>;

/** One Google account with its three Sheets, still as the first script left them. Several can live at once. */
export function createGoogle(config: Partial<ScriptConfig> = {}) {
  const settings: ScriptConfig = { ...DEFAULTS, ...config };
  compiled ??= new vm.Script(bundleScript(), { filename: 'main.js' });
  const world = new World();
  const books = {
    private: new Book(world, settings.privateSheetId, 'Liga UNDER'), public: new Book(world, settings.publicSheetId, 'Liga UNDER, público'), csv: new Book(world, settings.csvSheetId, 'Liga UNDER, CSV'),
  };
  for (const book of Object.values(books)) world.books.set(book.getId(), book);
  const properties = new Map<string, string>();
  const cache = new Map<string, { value: string; until: number }>();
  const triggers: Trigger[] = [];
  const lines: string[] = [];
  const ui = { /** What the person types in the next question. */ answers: [] as string[], alerts: [] as string[], menu: [] as string[] };

  const lock = {
    tryLock: (): boolean => {
      if (world.busy) return false;
      const other = world.meanwhile;
      world.meanwhile = null;
      other?.();
      return (world.locked = true);
    },
    hasLock: () => world.locked,
    releaseLock: () => {
      if (world.unsaved.size) world.problem('The lock was given back before the writes were saved');
      world.locked = false;
    },
  };
  const uiObject = {
    Button: { OK: 'OK', CANCEL: 'CANCEL' }, ButtonSet: { OK: 'OK', OK_CANCEL: 'OK_CANCEL' },
    alert: (...text: string[]) => void ui.alerts.push(text.join('\n')),
    prompt: () => {
      const answer = ui.answers.shift();
      return { getSelectedButton: () => (answer === undefined ? 'CANCEL' : 'OK'), getResponseText: () => answer ?? '' };
    },
    createMenu: () => {
      const menu = { addItem: (_: string, handler: string) => (ui.menu.push(handler), menu), addToUi: () => undefined };
      return menu;
    },
  };
  const say = (...parts: unknown[]) => void lines.push(parts.map((part) => (part instanceof Error || (part as Error)?.stack ? `${(part as Error).stack}` : typeof part === 'string' ? part : JSON.stringify(part))).join(' '));
  const services = {
    console: { log: say, info: say, warn: say, error: say },
    SpreadsheetApp: {
      openById(id: string) {
        const book = world.books.get(id);
        if (!book) throw new Error('You do not have permission to access the requested document.');
        return opened(book);
      },
      flush: () => world.flush(),
      getUi: () => uiObject,
      newDataValidation: () => {
        const rule = { options: [] as string[], requireValueInList: (options: string[]) => ((rule.options = options), rule), setAllowInvalid: () => rule, build: () => rule };
        return rule;
      },
    },
    LockService: { getScriptLock: () => lock },
    PropertiesService: {
      getScriptProperties: () => ({
        getProperties: () => Object.fromEntries(properties),
        getProperty: (key: string) => properties.get(key) ?? null,
        setProperty: (key: string, value: string) => void properties.set(key, String(value)),
        setProperties: (values: Record<string, string>) => Object.entries(values).forEach(([key, value]) => properties.set(key, String(value))),
        deleteProperty: (key: string) => void properties.delete(key),
      }),
    },
    CacheService: {
      getScriptCache: () => ({
        get: (key: string) => {
          const entry = cache.get(key);
          return entry && entry.until > world.now() ? entry.value : null;
        },
        put: (key: string, value: string, seconds = 600) => {
          if (seconds > 21_600 || key.length > 250) throw new Error('Argument too large');
          cache.set(key, { value, until: world.now() + seconds * 1000 });
        },
        remove: (key: string) => void cache.delete(key),
        getAll: (keys: string[]) => Object.fromEntries(keys.flatMap((key) => {
          const entry = cache.get(key);
          return entry && entry.until > world.now() ? [[key, entry.value]] : [];
        })),
        putAll: (values: Record<string, string>, seconds = 600) => {
          for (const [key, value] of Object.entries(values)) {
            if (seconds > 21_600 || key.length > 250 || Buffer.byteLength(value) > 100_000) throw new Error('Argument too large');
            cache.set(key, { value, until: world.now() + seconds * 1000 });
          }
        },
      }),
    },
    Utilities: {
      Charset: { UTF_8: 'UTF-8' },
      getUuid: () => randomUUID(),
      // Google gives signed bytes.
      computeHmacSha256Signature: (value: string, key: string) => [...new Int8Array(createHmac('sha256', key).update(value).digest())],
      base64EncodeWebSafe: (value: string | number[]) => Buffer.from(typeof value === 'string' ? value : Uint8Array.from(value)).toString('base64').replaceAll('+', '-').replaceAll('/', '_'),
      base64DecodeWebSafe: (value: string) => [...new Int8Array(Buffer.from(value, 'base64url'))],
      newBlob: (bytes: number[]) => ({ getDataAsString: () => Buffer.from(Uint8Array.from(bytes)).toString('utf8') }),
      formatDate: (date: Date, timeZone: string, format: string) => {
        if (format !== 'yyyy-MM-dd') throw new Error(`The fake does not know the format ${format}`);
        return new Intl.DateTimeFormat('sv-SE', { timeZone }).format(date.getTime());
      },
    },
    ScriptApp: {
      getProjectTriggers: () => triggers.map((trigger) => ({ getHandlerFunction: () => trigger.handler })),
      newTrigger: (handler: string) => {
        const create = (kind: Trigger['kind']) => () => void triggers.push({ handler, kind });
        return {
          timeBased: () => ({ everyMinutes: (minutes: number) => { if (![1, 5, 10, 15, 30].includes(minutes)) throw new Error('Bad minutes'); return { create: create('clock') }; } }),
          forSpreadsheet: (id: string) => { if (id !== settings.privateSheetId) throw new Error('Wrong Sheet'); return { onEdit: () => ({ create: create('edit') }) }; },
        };
      },
    },
    ContentService: {
      MimeType: { JSON: 'application/json' },
      createTextOutput: (text: string) => {
        const output = { setMimeType: () => output, getContent: () => text };
        return output;
      },
    },
    clockNow: world.now,
  };

  /** Calls one function of the script, in a new execution. */
  function run(name: (typeof ENTRY_POINTS)[number], event?: unknown): any {
    // Only the language and the services above exist inside, so using anything of Node or of the browser fails.
    const context = vm.createContext({ ...services });
    vm.runInContext(`{ const now = clockNow, Real = Date; delete globalThis.clockNow;
      globalThis.Date = class extends Real { constructor(...parts) { parts.length ? super(...parts) : super(now()); } static now() { return now(); } }; }
      const CONFIG = ${JSON.stringify(settings)};`, context);
    compiled!.runInContext(context);
    const { writes, inScript, flushes } = world;
    Object.assign(world, { writes: 0, inScript: true });
    try {
      return (context[name] as (event?: unknown) => unknown)(event);
    } finally {
      try {
        world.flush(); // Google saves what is left when the execution ends.
      } finally {
        if (world.locked) world.problem('The lock was not given back');
        Object.assign(world, { locked: false, writes, inScript, flushes });
      }
    }
  }
  const script = Object.fromEntries(ENTRY_POINTS.map((name) => [name, (event?: unknown) => run(name, event)])) as Record<(typeof ENTRY_POINTS)[number], (event?: unknown) => any>;

  const google = {
    config: settings, books, properties, triggers, ui, script,
    /** Everything that the script wrote in the console. */
    lines,
    /** What the real Google would do badly. A test ends with this list empty. */
    problems: world.problems,
    /** Copies of the Sheets, made for the archive or before a change. */
    copies: world.copies,
    set busy(value: boolean) { world.busy = value; },
    /** Runs once, while the next request waits for the lock. */
    set meanwhile(work: () => void) { world.meanwhile = work; },
    advance(milliseconds: number): void { world.offset += milliseconds; },
    /** The body of a POST, and the text of its answer. */
    exec: (body: string): string => run('doPost', { postData: { contents: body } }).getContent(),
    /** Every write needs a key: a new one is made when there is none. */
    request<A extends Action>(action: A, data: RequestData<A>, more: { token?: string; key?: string; device?: string } = {}): Answer<Responses[A]> {
      nextKey += 1;
      return JSON.parse(google.exec(JSON.stringify({ action, data, key: `key-${nextKey}-${randomUUID()}`, ...more })));
    },
    health: (): Health => JSON.parse(run('doGet').getContent()),
    /** The public tabs, as the pages read them. */
    publicTabs: (): Record<string, string[][]> => books.public.tabs(),
    /** Steve types in a cell of the private Sheet. The trigger of the edits runs after it, unless `silent`. */
    edit(tab: string, id: string, header: string, value: string, silent = false): void {
      const sheet = books.private.getSheetByName(tab)!;
      const rows = sheet.rows();
      const key = tab === 'Configuración' ? rows[0]!.indexOf('Clave') : rows[0]!.indexOf('ID');
      const row = rows.findIndex((cells, i) => i > 0 && cells[key] === id);
      const column = rows[0]!.indexOf(header);
      if (row < 1 || column < 0) throw new Error(`No cell ${tab} ${id} ${header}`);
      sheet.cell(row + 1, column + 1).value = value;
      if (!silent) for (const trigger of triggers) if (trigger.kind === 'edit') run(trigger.handler as 'onSheetEdit', {});
    },
    /** The clock of Google: call it to let the 5 minutes pass. */
    tick(): void { for (const trigger of triggers) if (trigger.kind === 'clock') run(trigger.handler as 'everyFiveMinutes', {}); },
    /** The admin password, set with the menu of the Sheet, as Steve does. */
    setAdminPassword(password: string): void {
      ui.answers.push(password);
      run('setAdminPassword');
    },
  };
  return google;
}
