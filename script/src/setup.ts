// Creates and repairs the tabs and the triggers. The steps are numbered, run once after an update, and never delete data.
import {
  CONFIG_ROWS, CONFIG_TAB, CSV_TAB, LOG_TAB, PRIVATE_TABS, PUBLIC_EVENT_TAB, PUBLIC_TABS, headersOf, writeRow, type Tab,
} from '../../shared/tabs.ts';
import { defaultWeights } from '../../shared/weights.ts';
import { settings } from './config.ts';
import { setProperties, type Properties } from './properties.ts';
import { writeBlock } from './sheets.ts';
import { TAB_KEYS, type BookKey, type Store } from './store.ts';

/** A step can run again at any time, and then changes nothing. */
interface Step { /** It changes rows that already have data, so the Sheet is copied before. */ changesData?: true; run(store: Store, properties: Properties): void }

/** Add new steps at the end. Never change the order of the old ones. */
const STEPS: Step[] = [
  { run: (_, properties) => { if (!properties.SECRET) setProperties(properties, { SECRET: Utilities.getUuid() + Utilities.getUuid() }); } },
  { run: privateTabs },
  { run: publicTabs },
  { run: removeCheckTabs },
  { run: triggers },
];
export const SCHEMA = STEPS.length;

export const needsSetup = (properties: Properties): boolean => Number(properties.SCHEMA ?? 0) < SCHEMA || properties.BUILD !== String(settings().build);

/** Runs the steps that are left, or all of them to repair. The caller has the lock, and copies to the public Sheet after it. */
export function setUp(store: Store, properties: Properties, repair = false): void {
  const done = Number(properties.SCHEMA ?? 0);
  STEPS.forEach((step, i) => {
    if (i < done && !repair) return;
    if (step.changesData && !repair) store.book('private').copy(`Liga UNDER, copia antes del cambio ${i + 1}`);
    step.run(store, properties);
    SpreadsheetApp.flush();
    if (i >= done) setProperties(properties, { SCHEMA: String(i + 1) });
  });
  store.forget();
}

interface Heading { header: string; note?: string | undefined; options?: string[] | undefined }

function ensureTab(store: Store, bookKey: BookKey, name: string, columns: readonly Heading[]): GoogleAppsScript.Spreadsheet.Sheet {
  const book = store.book(bookKey);
  const sheet = book.getSheetByName(name) ?? book.insertSheet(name);
  const width = sheet.getLastColumn();
  const present = width === 0 ? [] : sheet.getRange(1, 1, 1, width).getDisplayValues()[0]!.map((header) => header.trim());
  const missing = columns.filter(({ header }) => !present.includes(header));
  const rows = sheet.getMaxRows();
  if (missing.length > 0) {
    const narrow = width + missing.length - sheet.getMaxColumns();
    if (narrow > 0) sheet.insertColumnsAfter(sheet.getMaxColumns(), narrow);
    // Before any value: Google turns "5/5" into a date in a cell that is not plain text.
    sheet.getRange(1, width + 1, rows, missing.length).setNumberFormat('@');
    writeBlock(sheet, 1, width + 1, [missing.map(({ header }) => header)]);
    sheet.getRange(1, width + 1, 1, missing.length).setFontWeight('bold');
  }
  const all = [...present, ...missing.map(({ header }) => header)];
  const notes = sheet.getRange(1, 1, 1, all.length).getNotes()[0]!;
  const wanted = all.map((header, i) => columns.find((column) => column.header === header)?.note ?? notes[i]!);
  if (wanted.some((note, i) => note !== notes[i])) sheet.getRange(1, 1, 1, all.length).setNotes([wanted]);
  for (const { header, options } of columns) if (options) dropdown(sheet, 2, all.indexOf(header) + 1, rows - 1, options);
  if (sheet.getFrozenRows() !== 1) sheet.setFrozenRows(1);
  return sheet;
}

/** The list helps, but another value only gets a warning: the panel says which cells are wrong. */
function dropdown(sheet: GoogleAppsScript.Spreadsheet.Sheet, row: number, column: number, rows: number, options: string[]): void {
  sheet.getRange(row, column, rows, 1).setDataValidation(SpreadsheetApp.newDataValidation().requireValueInList(options, true).setAllowInvalid(true).build());
}

const headings = (tab: Tab<any>): Heading[] => tab.columns.map(({ header, note, codec }) => ({ header, note, options: codec.options }));
const plainHeadings = (headers: readonly string[]): Heading[] => headers.map((header) => ({ header }));

function privateTabs(store: Store): void {
  fillSettings(ensureTab(store, 'private', CONFIG_TAB.name, plainHeadings(CONFIG_TAB.headers)));
  for (const key of TAB_KEYS) {
    const sheet = ensureTab(store, 'private', PRIVATE_TABS[key].name, headings(PRIVATE_TABS[key]));
    if (key === 'weights' && sheet.getLastRow() < 2) writeBlock(sheet, 2, 1, defaultWeights().map((weight) => writeRow(PRIVATE_TABS.weights, weight)));
  }
  ensureTab(store, 'private', LOG_TAB.name, plainHeadings(LOG_TAB.headers));
  ensureTab(store, 'csv', CSV_TAB.name, plainHeadings(CSV_TAB.headers));
}

/** Adds the values that are missing. What Steve wrote stays. */
function fillSettings(sheet: GoogleAppsScript.Spreadsheet.Sheet): void {
  const raw = sheet.getDataRange().getDisplayValues();
  const headers = raw[0]!.map((header) => header.trim());
  const keys = new Set(raw.map((cells) => cells[headers.indexOf('Clave')]!.trim()));
  const missing = CONFIG_ROWS.filter((row) => !keys.has(row.key));
  writeBlock(sheet, raw.length + 1, 1, missing.map((row) => {
    const cells: Record<string, string> = { Dato: row.label, Valor: row.codec.write(row.fallback), Explicación: row.note, Clave: row.key };
    return headers.map((header) => cells[header] ?? '');
  }));
  missing.forEach((row, i) => { if (row.codec.options) dropdown(sheet, raw.length + 1 + i, headers.indexOf('Valor') + 1, 1, row.codec.options); });
}

function publicTabs(store: Store): void {
  ensureTab(store, 'public', PUBLIC_EVENT_TAB.name, plainHeadings(PUBLIC_EVENT_TAB.headers));
  for (const tab of Object.values(PUBLIC_TABS) as Tab<any>[]) ensureTab(store, 'public', tab.name, plainHeadings(headersOf(tab)));
}

/** The first script wrote the time there, to prove that it could. */
function removeCheckTabs(store: Store): void {
  for (const key of ['private', 'public', 'csv'] as const) {
    const sheet = store.book(key).getSheetByName('Comprobación');
    if (sheet) store.book(key).deleteSheet(sheet);
  }
}

const HANDLERS = ['everyFiveMinutes', 'onSheetEdit'] as const;
const activeHandlers = (): string[] => ScriptApp.getProjectTriggers().map((trigger) => trigger.getHandlerFunction());
export const hasTriggers = (): boolean => {
  const active = activeHandlers();
  return HANDLERS.every((name) => active.includes(name));
};

function triggers(): void {
  const active = activeHandlers();
  if (!active.includes('everyFiveMinutes')) ScriptApp.newTrigger('everyFiveMinutes').timeBased().everyMinutes(5).create();
  if (!active.includes('onSheetEdit')) ScriptApp.newTrigger('onSheetEdit').forSpreadsheet(settings().privateSheetId).onEdit().create();
}
