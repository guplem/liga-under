// The reader of the files of the Daedo scoring system. A new version of the files is a new reader in FORMATS.
import { parseCsv } from './csv.ts';
import type { DaedoFile, DaedoFormat, DaedoReading } from './types.ts';
import { v2023 } from './v2023.ts';

export type { DaedoBout, DaedoFile, DaedoReading, DaedoWarning } from './types.ts';
export { compareNames } from './names.ts';

const FORMATS: DaedoFormat[] = [v2023];

/** The files are recognised by their headers, not by their names, in any order. */
export function readDaedo(files: DaedoFile[]): DaedoReading {
  // The same file dropped twice is one file.
  const texts = [...new Set(files.map((file) => file.text))].filter((text) => text.replace(/^\uFEFF/, '').trim() !== '');
  if (texts.length === 0) return { ok: false, reason: 'empty' };
  const tables = texts.map(parseCsv);
  for (const format of FORMATS) {
    const of = (kind: 'log' | 'items') => tables.filter((table) => format.recognise(table[0]?.map((cell) => cell.trim()) ?? []) === kind);
    const logs = of('log');
    const items = of('items');
    if (logs.length > 1 || items.length > 1) return { ok: false, reason: 'different-bouts' };
    if (logs[0]) return format.read(logs[0], items[0] ?? null);
    if (items[0]) return { ok: false, reason: 'missing-log' };
  }
  return { ok: false, reason: 'unknown-format' };
}
