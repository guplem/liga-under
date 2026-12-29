// The tab Configuración: one row for each value.
import type { EventConfig } from '../../shared/model.ts';
import { CONFIG_ROWS, CONFIG_TAB, cellName, defaultConfig, type CellIssue, type ConfigRow } from '../../shared/tabs.ts';
import { hash, safe, writeBlock } from './sheets.ts';
import type { LogChange } from './table.ts';

export const settingRow = (key: string): ConfigRow | undefined => CONFIG_ROWS.find((row) => row.key === key);

/** Reads the text of one value. `undefined` when it is wrong. The map must be a web address, because people click it. */
export function readSetting(row: ConfigRow, text: string): unknown {
  if (row.key === 'mapUrl' && text !== '' && !/^https:\/\/\S+$/.test(text)) return undefined;
  return row.codec.read(text);
}

export class SettingsTab {
  readonly config: EventConfig = defaultConfig();
  readonly issues: CellIssue[] = [];
  /** The text of each cell, by its key. */
  readonly cells: Record<string, string> = {};
  private readonly rowOf = new Map<string, number>();
  private readonly valueColumn: number;

  private readonly sheet: GoogleAppsScript.Spreadsheet.Sheet;
  constructor(sheet: GoogleAppsScript.Spreadsheet.Sheet, raw: readonly (readonly string[])[], good: () => ReadonlyMap<string, string>) {
    this.sheet = sheet;
    const headers = (raw[0] ?? []).map((header) => header.trim());
    const keyColumn = headers.indexOf('Clave');
    this.valueColumn = headers.indexOf('Valor');
    if (keyColumn === -1 || this.valueColumn === -1) throw new Error(`The tab ${CONFIG_TAB.name} lost a column`);
    raw.forEach((line, i) => {
      const key = line[keyColumn]!.trim();
      if (i === 0 || key === '' || this.rowOf.has(key)) return;
      this.rowOf.set(key, i + 1);
      this.cells[key] = line[this.valueColumn]!.trim();
    });
    for (const row of CONFIG_ROWS) {
      const text = this.cells[row.key];
      if (text === undefined) continue;
      let value = readSetting(row, text);
      if (value === undefined) {
        this.issues.push({ tab: CONFIG_TAB.name, cell: cellName(this.rowOf.get(row.key)!, this.valueColumn + 1), header: row.label, id: row.key, value: text });
        const last = good().get(row.key);
        value = last === undefined ? undefined : readSetting(row, last);
      }
      if (value !== undefined) row.set(this.config, value);
    }
  }

  /** Writes texts that were already checked. */
  apply(values: Record<string, string>): LogChange[] {
    const changes: LogChange[] = [];
    for (const [key, text] of Object.entries(values)) {
      const row = this.rowOf.get(key);
      if (!row) throw new Error(`The tab ${CONFIG_TAB.name} has no row ${key}`);
      const [before, after] = [this.cells[key]!, safe(text)];
      if (before === after) continue;
      writeBlock(this.sheet, row, this.valueColumn + 1, [[after]]);
      this.cells[key] = after;
      settingRow(key)!.set(this.config, readSetting(settingRow(key)!, after));
      changes.push({ tab: 'config', id: key, before: { Valor: before }, after: { Valor: after }, version: hash(after) });
    }
    return changes;
  }
}
