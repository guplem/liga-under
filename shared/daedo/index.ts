// The reader of the files of the Daedo scoring system. A new version of the files is a new reader in FORMATS.
import { parseCsv } from './csv.ts';
import type { DaedoFile, DaedoFormat, DaedoReading } from './types.ts';
import { v2023 } from './v2023.ts';

export type { DaedoBout, DaedoFile, DaedoReading, DaedoWarning } from './types.ts';
export { compareNames } from './names.ts';

const FORMATS: DaedoFormat[] = [v2023];

/** What a name has before "-matchLog.csv" or "-matchLogItems.csv". Null when somebody or a browser changed the end. */
const boutName = (name: string): string | null => /^(.+)-matchLog(?:Items)?\.csv$/i.exec(name)?.[1] ?? null;

/** The files are recognised by their headers, not by their names, in any order. The names only tell that two files belong together. */
export function readDaedo(files: DaedoFile[]): DaedoReading {
  // The same file dropped twice is one file.
  const texts = [...new Set(files.map((file) => file.text))].filter((text) => text.replace(/^\uFEFF/, '').trim() !== '');
  if (texts.length === 0) return { ok: false, reason: 'empty' };
  const tables = texts.map((text) => ({ rows: parseCsv(text), names: files.filter((file) => file.text === text).map((file) => boutName(file.name)) }));
  for (const format of FORMATS) {
    const of = (kind: 'log' | 'items') => tables.filter(({ rows }) => format.recognise(rows[0]?.map((cell) => cell.trim()) ?? []) === kind);
    const logs = of('log');
    const items = of('items');
    if (logs.length > 1 || items.length > 1) return { ok: false, reason: 'different-bouts' };
    if (logs[0]) return format.read(logs[0].rows, items[0]?.rows ?? null, logs[0].names.some((name) => name !== null && items[0]?.names.includes(name)));
    if (items[0]) return { ok: false, reason: 'missing-log' };
  }
  return { ok: false, reason: 'unknown-format' };
}
