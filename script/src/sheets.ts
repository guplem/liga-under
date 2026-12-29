// Reading and writing whole ranges of a Sheet. Every cell is text.

/** Google reads a text that starts with "=" as a formula, and takes a first apostrophe away. */
export const safe = (text: string): string => text.trim().replace(/^[=\s]+/, '').replace(/^'/, '’');

type Tab = GoogleAppsScript.Spreadsheet.Sheet;
const SPARE_ROWS = 200;

export function writeBlock(sheet: Tab, row: number, column: number, values: readonly (readonly string[])[]): void {
  if (values.length === 0 || values[0]!.length === 0) return;
  const missing = row + values.length - 1 - sheet.getMaxRows();
  if (missing > 0) sheet.insertRowsAfter(sheet.getMaxRows(), Math.max(missing, SPARE_ROWS));
  sheet.getRange(row, column, values.length, values[0]!.length).setNumberFormat('@').setValues(values.map((line) => line.map(safe)));
}

/** Deletes whole rows. Google refuses to delete all of them, so one empty row stays. */
export function deleteRows(sheet: Tab, rows: readonly number[]): void {
  if (rows.length === 0) return;
  const max = sheet.getMaxRows();
  if (rows.length >= max - 1) sheet.insertRowsAfter(max, 1);
  for (const [from, to] of runs(rows).reverse()) sheet.deleteRows(from, to - from + 1);
}

/** 2, 3, 4, 9 are the runs [2, 4] and [9, 9]. */
export function runs(numbers: readonly number[]): [from: number, to: number][] {
  const result: [number, number][] = [];
  for (const number of [...numbers].sort((a, b) => a - b)) {
    const last = result[result.length - 1];
    if (last && number <= last[1] + 1) last[1] = number;
    else result.push([number, number]);
  }
  return result;
}

/** A short mark of a content (cyrb53). It only says if something changed, so it needs no secret. */
export function hash(...parts: readonly string[]): string {
  let [a, b] = [0xdeadbeef, 0x41c6ce57];
  for (const letter of parts.join('\u0001')) {
    const code = letter.codePointAt(0)!;
    a = Math.imul(a ^ code, 2654435761);
    b = Math.imul(b ^ code, 1597334677);
  }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909);
  b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
  return (4294967296 * (2097151 & b) + (a >>> 0)).toString(36);
}
