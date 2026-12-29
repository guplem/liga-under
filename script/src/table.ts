// One tab of the private Sheet: its rows as records, and the changes of its rows.
import type { Bout } from '../../shared/model.ts';
import { readRows, writeRow, type CellIssue, type Tab, type TabKey } from '../../shared/tabs.ts';
import { deleteRows, hash, runs, safe, writeBlock } from './sheets.ts';

/** The cells of a row, by their header. */
export type Cells = Record<string, string>;
/** One changed row, as the log keeps it. For a row that stays, only the cells that changed. `version` is the one after the change. */
export interface LogChange { tab: TabKey | 'config'; id: string; before: Cells | null; after: Cells | null; version: string }
/** What a row must become. `item` null deletes it. */
export interface Edit<T = any> {
  id: string; item: T | null;
  /** Headers whose cell is overwritten even when it holds a wrong text: private values that are erased. */
  wipe?: readonly string[];
}

/** A few separate rows are written one by one. More than this go in one block. */
const MAX_RUNS = 6;

const roundsText = (bout: Bout): string => JSON.stringify(bout.rounds.map((round) => [round.blue, round.red, round.winner]));
export const sameResult = (a: Pick<Bout, 'status' | 'rounds'>, b: Pick<Bout, 'status' | 'rounds'>): boolean => a.status === b.status && roundsText(a as Bout) === roundsText(b as Bout);
/** `rivals` are the ones that people see: a final that waits has none stored, and the desk must notice when they change. */
export const boutVersion = (stored: Bout, rivals: Pick<Bout, 'blueId' | 'redId'> = stored): string => hash(stored.status, roundsText(stored), rivals.blueId, rivals.redId);

export class Table<T extends { id: string | number }> {
  items: T[] = [];
  issues: CellIssue[] = [];
  private byId = new Map<string, T>();
  private rowOf = new Map<string, number>();
  private readonly positions: number[];

  readonly key: TabKey;
  private readonly tab: Tab<T>;
  private readonly sheet: GoogleAppsScript.Spreadsheet.Sheet;
  private raw: string[][];
  private readonly good: () => ReadonlyMap<string, T>;
  /** `good` gives the rows of the public Sheet. It is called only when a cell is wrong. */
  constructor(key: TabKey, tab: Tab<T>, sheet: GoogleAppsScript.Spreadsheet.Sheet, raw: string[][], good: () => ReadonlyMap<string, T>) {
    this.key = key;
    this.tab = tab;
    this.sheet = sheet;
    this.raw = raw;
    this.good = good;
    const headers = (raw[0] ?? []).map((header) => header.trim());
    this.positions = tab.columns.map((column) => headers.indexOf(column.header));
    this.load();
  }

  private load(): void {
    let read = readRows(this.tab, this.raw);
    if (read.issues.some((issue) => issue.id !== '')) read = readRows(this.tab, this.raw, this.good());
    this.byId.clear();
    this.rowOf.clear();
    this.issues = read.issues;
    const rows = this.raw.flatMap((cells, i) => (i > 0 && (cells[this.positions[0]!] ?? '').trim() !== '' ? [i] : []));
    this.items = read.items.filter((item, i) => {
      const id = String(item.id);
      if (!this.byId.has(id)) {
        this.byId.set(id, item);
        this.rowOf.set(id, rows[i]!);
        return true;
      }
      // Somebody copied a row by hand. The first one counts.
      this.issues.push({ tab: this.tab.name, cell: `A${rows[i]! + 1}`, header: 'ID', id, value: id });
      return false;
    });
  }

  /** Without the column of the IDs every row would seem deleted, so nothing may be copied or written. */
  mustBeWhole(): this {
    if (this.positions[0] === -1) throw new Error(`The tab ${this.tab.name} has no ID column`);
    return this;
  }

  get = (id: string): T | undefined => this.byId.get(id);
  version = (item: T): string => (this.key === 'bouts' ? boutVersion(item as unknown as Bout) : hash(...writeRow(this.tab, item).map(safe)));
  private cells = (item: T): Cells => Object.fromEntries(writeRow(this.tab, item).map((cell, i) => [this.tab.columns[i]!.header, safe(cell)]));
  /** A record from the cells of the log, over the ones of now when the row is still there. */
  restore(cells: Cells, now?: T): T {
    const all = { ...(now ? this.cells(now) : {}), ...cells };
    const headers = this.tab.columns.map((column) => column.header);
    return readRows(this.tab, [headers, headers.map((header) => all[header] ?? '')]).items[0]!;
  }

  /** Writes all the edits with as few ranges as possible, and tells what changed. */
  apply(edits: readonly Edit<T>[]): LogChange[] {
    this.mustBeWhole();
    const changes: LogChange[] = [];
    const updated = new Map<number, number[]>(); // Row, and its changed columns.
    const removed: number[] = [];
    const added: string[][] = [];
    const width = Math.max(this.raw[0]!.length, ...this.positions.map((position) => position + 1));

    for (const { id, item, wipe = [] } of edits) {
      const row = this.rowOf.get(id);
      const old = this.byId.get(id);
      const before = old ? this.cells(old) : null;
      if (item === null) {
        if (row === undefined) continue;
        removed.push(row);
        changes.push({ tab: this.key, id, before, after: null, version: '' });
        continue;
      }
      const after = this.cells(item);
      if (row === undefined) {
        const line = new Array<string>(width).fill('');
        this.tab.columns.forEach((column, i) => { if (this.positions[i]! >= 0) line[this.positions[i]!] = after[column.header]!; });
        added.push(line);
        changes.push({ tab: this.key, id, before: null, after, version: '' });
        continue;
      }
      const line = this.raw[row]!;
      // A wrong cell reads as another value. It keeps its text while that value stays, so nothing typed by hand is lost.
      const changed = this.tab.columns.filter(({ header }, i) => {
        const position = this.positions[i]!;
        return position >= 0 && (before![header] !== after[header] || (wipe.includes(header) && (line[position] ?? '') !== after[header]));
      });
      if (changed.length === 0) continue;
      const columns = changed.map((column) => this.positions[this.tab.columns.indexOf(column)]!);
      changed.forEach((column, i) => (line[columns[i]!] = after[column.header]!));
      updated.set(row, columns);
      const only = (cells: Cells): Cells => Object.fromEntries(changed.map(({ header }) => [header, cells[header]!]));
      changes.push({ tab: this.key, id, before: only(before!), after: only(after), version: '' });
    }

    this.writeUpdates(updated);
    deleteRows(this.sheet, removed.map((row) => row + 1));
    const gone = new Set(removed);
    this.raw = this.raw.filter((_, row) => !gone.has(row));
    for (const [from, to] of this.segments(0, width - 1)) writeBlock(this.sheet, this.raw.length + 1, from + 1, added.map((line) => line.slice(from, to + 1)));
    this.raw.push(...added);

    this.load();
    for (const change of changes) if (change.after) change.version = this.version(this.byId.get(change.id)!);
    return changes;
  }

  private writeUpdates(updated: ReadonlyMap<number, number[]>): void {
    if (updated.size === 0) return;
    let blocks = runs([...updated.keys()]);
    if (blocks.length > MAX_RUNS) blocks = [[blocks[0]![0], blocks[blocks.length - 1]![1]]];
    for (const [first, last] of blocks) {
      const columns = [...updated].filter(([row]) => row >= first && row <= last).flatMap(([, list]) => list);
      for (const [from, to] of this.segments(Math.min(...columns), Math.max(...columns))) {
        writeBlock(this.sheet, first + 1, from + 1, this.raw.slice(first, last + 1).map((line) => Array.from({ length: to - from + 1 }, (_, i) => line[from + i] ?? '')));
      }
    }
  }

  /** The columns that belong to the platform. A column that Steve added can hold his formulas, and is never written. */
  private segments = (from: number, to: number): [number, number][] => runs(this.positions.filter((position) => position >= from && position <= to));
}
