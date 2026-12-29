// What one request reads. Each tab is read once, and only when somebody needs it.
import type { EventConfig, EventState } from '../../shared/model.ts';
import {
  CONFIG_TAB, LOG_TAB, PRIVATE_TABS, PUBLIC_EVENT_TAB, PUBLIC_TABS, readRows,
  type CellIssue, type PrivateRecords, type PublicTabKey, type Tab, type TabKey,
} from '../../shared/tabs.ts';
import { settings } from './config.ts';
import { Log } from './log.ts';
import { SettingsTab } from './settings-tab.ts';
import { Table } from './table.ts';
import { step } from './trace.ts';

export type BookKey = 'private' | 'public' | 'csv';
type Sheet = GoogleAppsScript.Spreadsheet.Sheet;
export interface PublicSheet { sheet: Sheet; raw: string[][] }
export const TAB_KEYS = Object.keys(PRIVATE_TABS) as TabKey[];

/** A record with the default of each column. */
function blank(tab: Tab<any>): Record<string, unknown> {
  const item: Record<string, unknown> = { rounds: [] };
  for (const column of tab.columns) column.set(item, Array.isArray(column.fallback) ? [...column.fallback] : column.fallback);
  return item;
}

export class Store {
  private readonly books = new Map<BookKey, GoogleAppsScript.Spreadsheet.Spreadsheet>();
  private readonly kept = new Map<string, unknown>();

  private keep<T>(name: string, make: () => T): T {
    if (!this.kept.has(name)) {
      this.kept.set(name, make());
      step(`read ${name}`);
    }
    return this.kept.get(name) as T;
  }

  /** Nothing in memory was read before this moment, in ms. */
  since = Date.now();

  /** The tabs named, or all, are read again the next time. */
  forget(...names: string[]): void {
    if (names.length === 0) {
      this.kept.clear();
      this.since = Date.now();
    }
    for (const name of names) this.kept.delete(name);
  }

  book(key: BookKey): GoogleAppsScript.Spreadsheet.Spreadsheet {
    if (!this.books.has(key)) {
      const { privateSheetId, publicSheetId, csvSheetId } = settings();
      this.books.set(key, SpreadsheetApp.openById({ private: privateSheetId, public: publicSheetId, csv: csvSheetId }[key]));
    }
    return this.books.get(key)!;
  }
  sheet(book: BookKey, name: string): Sheet {
    const sheet = this.book(book).getSheetByName(name);
    if (!sheet) throw new Error(`The tab ${name} is missing in the ${book} Sheet`);
    return sheet;
  }

  table<K extends TabKey>(key: K): Table<PrivateRecords[K]> {
    return this.keep(key, () => {
      const tab = PRIVATE_TABS[key] as unknown as Tab<PrivateRecords[K]>;
      const sheet = this.sheet('private', tab.name);
      return new Table<PrivateRecords[K]>(key, tab, sheet, sheet.getDataRange().getDisplayValues(), () => this.lastGood(key));
    });
  }
  settings = (): SettingsTab => this.keep('config', () => {
    const sheet = this.sheet('private', CONFIG_TAB.name);
    return new SettingsTab(sheet, sheet.getDataRange().getDisplayValues(), () => new Map(this.published('event').raw.map((cells) => [cells[0]!, cells[1] ?? ''])));
  });
  config = (): EventConfig => this.settings().config;
  log = (): Log => this.keep('log', () => new Log(this.sheet('private', LOG_TAB.name)));

  /** A tab of the public Sheet, as it is now. */
  published = (key: PublicTabKey | 'event'): PublicSheet => this.keep(`public.${key}`, () => {
    const sheet = this.sheet('public', key === 'event' ? PUBLIC_EVENT_TAB.name : PUBLIC_TABS[key].name);
    return { sheet, raw: sheet.getDataRange().getDisplayValues() };
  });

  /** The public rows, for the cells of the private Sheet that are wrong. What is not public takes its default. */
  private lastGood(key: TabKey): ReadonlyMap<string, any> {
    if (!(key in PUBLIC_TABS)) return new Map();
    const rows = readRows(PUBLIC_TABS[key as PublicTabKey] as Tab<any>, this.published(key as PublicTabKey).raw).items;
    return new Map(rows.map((row) => {
      const item = { ...blank(PRIVATE_TABS[key]), ...row };
      // A bout without a fight looks finished in public, but nobody stored that.
      return [String(row.id), item.walkover ? { ...item, status: 'scheduled' } : item];
    }));
  }

  state(): EventState {
    const items = <K extends TabKey>(key: K) => this.table(key).mustBeWhole().items;
    return { config: this.config(), weights: items('weights'), clubs: items('clubs'), competitors: items('competitors'), leagues: items('leagues'), tatamis: items('tatamis'), bouts: items('bouts') };
  }
  issues = (): CellIssue[] => [...this.settings().issues, ...TAB_KEYS.flatMap((key) => this.table(key).issues)];
}
