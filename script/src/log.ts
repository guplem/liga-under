// The tab Registro: one line for each change. It also knows which writes were already saved.
import { LOG_TAB } from '../../shared/tabs.ts';
import { writeBlock } from './sheets.ts';
import type { LogChange } from './table.ts';

/** A cell holds 50,000 characters. A longer change is saved, but it cannot be undone. */
const MAX_JSON = 45_000;

/**
 * A repeated key is looked for only in the newest lines, so a save costs the same with any log. A whole event has about
 * 1500. A key older than this is a new request, and the checks of each action still stop it: another version, or a duplicate.
 */
const RECENT = 2000;

export interface LogEntry { id: string; at: string; who: string; action: string; summary: string; key: string; changes: LogChange[]; answer: unknown; canUndo: boolean }

/** Names the columns as LOG_TAB does. */
const COLUMNS = ['id', 'at', 'who', 'action', 'summary', 'key', 'json'] as const;
type Line = Record<(typeof COLUMNS)[number], string>;

export class Log {
  private readonly positions: number[];
  private readonly width: number;

  private readonly sheet: GoogleAppsScript.Spreadsheet.Sheet;
  constructor(sheet: GoogleAppsScript.Spreadsheet.Sheet) {
    this.sheet = sheet;
    const headers = sheet.getRange(1, 1, 1, sheet.getMaxColumns()).getDisplayValues()[0]!.map((header) => header.trim());
    this.width = headers.reduce((last, header, i) => (header === '' ? last : i + 1), 0);
    this.positions = LOG_TAB.headers.map((header) => headers.indexOf(header));
    if (this.positions.includes(-1)) throw new Error(`The tab ${LOG_TAB.name} lost a column`);
  }

  private column = (name: (typeof COLUMNS)[number]): number => this.positions[COLUMNS.indexOf(name)]!;
  private entry(cells: readonly string[]): LogEntry {
    const { json, ...line } = Object.fromEntries(COLUMNS.map((name) => [name, (cells[this.column(name)] ?? '').trim()])) as Line;
    let kept: { answer?: unknown; changes?: LogChange[]; undo?: boolean } = {};
    try {
      kept = JSON.parse(json || '{}');
    } catch { /* Somebody edited the cell by hand. The line stays, without its undo. */ }
    const changes = kept.changes ?? [];
    return { ...line, changes, answer: kept.answer, canUndo: changes.length > 0 && kept.undo !== false };
  }

  private last = 0;
  /** The line that saved this key, if it is recent. */
  find(key: string): LogEntry | null {
    const row = this.search('key', key, RECENT);
    return row === null ? null : this.entry(this.sheet.getRange(row, 1, 1, this.width).getDisplayValues()[0]!);
  }
  get(id: string): LogEntry | null {
    const row = this.search('id', id);
    return row === null ? null : this.entry(this.sheet.getRange(row, 1, 1, this.width).getDisplayValues()[0]!);
  }
  private search(name: 'key' | 'id', value: string, newest = Infinity): number | null {
    this.last = this.sheet.getLastRow();
    if (this.last < 2) return null;
    const from = Math.max(2, this.last - newest + 1);
    const index = this.sheet.getRange(from, this.column(name) + 1, this.last - from + 1, 1).getDisplayValues().findIndex((cells) => cells[0] === value);
    return index === -1 ? null : index + from;
  }

  append(entry: Omit<LogEntry, 'canUndo'> & { undo: boolean }): void {
    const { undo, changes, answer } = entry;
    let json = JSON.stringify({ answer, changes, ...(undo ? {} : { undo }) });
    if (json.length > MAX_JSON) json = JSON.stringify({ answer });
    if (json.length > MAX_JSON) json = '';
    const line: Line = { id: entry.id, at: entry.at, who: entry.who, action: entry.action, summary: entry.summary, key: entry.key, json };
    const row = (this.last || this.sheet.getLastRow()) + 1;
    const cells = new Array<string>(this.width).fill('');
    COLUMNS.forEach((name) => (cells[this.column(name)] = line[name]));
    writeBlock(this.sheet, row, 1, [cells]);
  }

  /** The newest lines first, also when somebody sorted the tab. */
  newest(limit: number): LogEntry[] {
    const rows = this.sheet.getDataRange().getDisplayValues().slice(1).filter((cells) => cells[this.column('id')] !== '');
    const at = this.column('at');
    return rows.reverse().sort((a, b) => (a[at]! < b[at]! ? 1 : a[at]! > b[at]! ? -1 : 0)).slice(0, limit).map((cells) => this.entry(cells));
  }

  /** Forgets the data of every change, which can hold phones and birth dates. */
  forgetChanges(): void {
    const last = this.sheet.getLastRow();
    if (last >= 2) this.sheet.getRange(2, this.column('json') + 1, last - 1, 1).clearContent();
  }
}
