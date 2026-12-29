// Saving results: nothing is lost, nothing is saved twice, and nobody overwrites what they did not see.
import { afterEach, describe, expect, it } from 'vitest';
import { rounds } from '../shared/testing.ts';
import { drawData, fightLeague, good, published, type Event } from './testing/event.ts';

let event: Event;
const start = (): Event => (event = published());
afterEach(() => expect(event.google.problems).toEqual([]));

const BOUT = 'CF-29-A.1';
const FINAL = 'CF-29-A.F';
const logged = () => event.google.books.private.tabs().Registro!.filter((row) => row.includes('bout.save'));
const asAdmin = () => ({ token: event.admin });

describe('a result', () => {
  it('sent again with the same key is saved once, and gets the same answer', () => {
    start();
    const first = event.save(BOUT, ['5-2', '1-4'], { key: 'device-one-1' });
    good(event.save(BOUT, ['9-0', '9-0'], { key: 'device-two-1' }));
    expect(event.save(BOUT, ['5-2', '1-4'], { key: 'device-one-1', version: 'old' })).toEqual(first);
    expect(event.bout(BOUT).rounds).toEqual(rounds('9-0', '9-0'));
    expect(logged()).toHaveLength(2);
  });

  it('of two devices is a conflict: the second one sees the other, and can still insist', () => {
    start();
    const { version } = event.bout(BOUT);
    good(event.save(BOUT, ['5-2', '1-4'], { version }));
    const second = event.save(BOUT, ['9-0', '9-0'], { version });
    expect(second).toMatchObject({ ok: false, error: { code: 'conflict', current: { id: BOUT, rounds: rounds('5-2', '1-4'), version: event.bout(BOUT).version } } });
    expect(event.bout(BOUT).rounds).toEqual(rounds('5-2', '1-4'));
    good(event.save(BOUT, ['5-2', '1-4'], { version })); // The same result is not a disagreement.
    // Insisting is for the result that the person saw, and never for one that came later.
    expect(event.save(BOUT, ['9-0', '9-0'], { version, overwrite: true })).toMatchObject({ error: { code: 'conflict' } });
    good(event.save(BOUT, ['9-0', '9-0'], { version: event.bout(BOUT).version, overwrite: true }));
    expect(event.bout(BOUT).rounds).toEqual(rounds('9-0', '9-0'));
  });

  it('for other people than the ones of the bout is never saved', () => {
    start();
    const { blueId, redId } = event.bout(BOUT);
    expect(event.save(BOUT, ['5-2', '5-2'], { blueId: redId, redId: blueId, overwrite: true })).toMatchObject({ error: { code: 'conflict', current: { blueId, redId } } });
    good(event.save(BOUT, ['5-2', '5-2'], { blueId, redId }));
  });

  it('with an undecided round is refused, and the bout stays as it was', () => {
    start();
    expect(event.save(BOUT, ['5-2', '4-4'])).toMatchObject({ error: { code: 'refused', reason: 'invalid-result' } });
    expect(event.bout(BOUT)).toMatchObject({ status: 'scheduled', rounds: [] });
    good(event.save(BOUT, ['5-2', '4-4r']));
    expect(event.bout(BOUT)).toMatchObject({ status: 'finished', winner: null });
  });

  it('is refused while the lock is taken, and when the draw is hidden, also at the last moment', () => {
    start();
    const { version } = event.bout(BOUT);
    event.google.busy = true;
    expect(event.save(BOUT, ['5-2', '5-2'])).toMatchObject({ error: { code: 'busy' } });
    event.google.busy = false;
    event.as('admin.publish', { published: false });
    expect(event.save(BOUT, ['5-2', '5-2'], { version })).toMatchObject({ error: { reason: 'not-published' } });
    expect(event.google.publicTabs().Competidores).toHaveLength(1); // Hidden for everybody.
    event.as('admin.publish', { published: true });
    event.google.meanwhile = () => event.as('admin.publish', { published: false });
    expect(event.save(BOUT, ['5-2', '5-2'])).toMatchObject({ error: { reason: 'not-published' } });
  });

  it('stays saved when the public copy fails, and the clock or the next save repeats the copy', () => {
    start();
    event.google.books.public.broken = true;
    good(event.save(BOUT, ['5-2', '5-2']));
    good(event.save('CF-29-A.2', ['7-2', '7-2']));
    expect(event.as('admin.load', {}).sync.pending).toBe(true);
    expect(event.bout(BOUT).status).toBe('scheduled');
    event.google.books.public.broken = false;
    event.google.tick();
    expect([event.bout(BOUT).status, event.bout('CF-29-A.2').status]).toEqual(['finished', 'finished']);
    expect(event.google.health()).toMatchObject({ ok: true, pending: false });

    event.google.books.public.broken = true;
    good(event.save(BOUT, ['1-2', '1-2']));
    event.google.books.public.broken = false;
    good(event.save('CF-29-A.3', ['7-2', '7-2']));
    expect(event.bout(BOUT).winner).toBe('red');
  });

  it('finds its row by the ID after Steve sorts the Sheet and adds a column of his own', () => {
    start();
    const { private: book } = event.google.books;
    const sheet = book.getSheetByName('Combates')!;
    sheet.sort('ID', true);
    book.getSheetByName('Competidores')!.sort('Nombre', true);
    // The new column is the first one, with formulas that the script must not touch.
    sheet.grid.forEach((row, i) => row.unshift({ value: i === 0 ? 'Mis notas' : i < 5 ? '=B2' : '', format: '', note: '', options: null }));
    good(event.save(BOUT, ['5-2', '5-2']));
    const rows = book.tabs().Combates!;
    expect(rows.filter((row) => row.includes('Terminado')).map((row) => row[1])).toEqual([BOUT]);
    expect(rows.slice(1, 5).map((row) => row[0])).toEqual(['=B2', '=B2', '=B2', '=B2']);
    expect(event.bout(BOUT)).toMatchObject({ status: 'finished', winner: 'blue' });
  });

  it('reads each tab once, and only the ones it needs', () => {
    start();
    const { private: secret, public: open } = event.google.books;
    secret.reads = [];
    open.reads = [];
    good(event.save(BOUT, ['5-2', '5-2']));
    expect(secret.reads.filter((name) => name !== 'Registro').sort()).toEqual(['Combates', 'Competidores', 'Configuración', 'Ligas']);
    expect(open.reads).toEqual(['Combates']);
    // What changes seldom is remembered for the next saves.
    secret.reads = [];
    good(event.save('CF-29-A.2', ['7-2', '7-2']));
    expect(secret.reads.sort()).toEqual(['Combates', 'Registro', 'Registro']);
  });

  it('knows at once what Steve changed by hand, also when the lock was taken for his change', () => {
    start();
    good(event.save(BOUT, ['5-2', '5-2']));
    const absent = (id: string, value: string) => event.google.edit('Competidores', id, 'Ausente', value);
    const walkovers = (id: string) => event.bouts().filter((bout) => bout.walkover && [bout.blueId, bout.redId].includes(id)).length;
    absent('X005', 'sí');
    good(event.save('CF-29-A.2', ['7-2', '7-2']));
    expect(walkovers('X005')).toBe(3);
    event.google.busy = true;
    absent('X009', 'sí');
    event.google.busy = false;
    expect(walkovers('X009')).toBe(0);
    good(event.save('CF-29-A.3', ['7-2', '7-2']));
    expect(walkovers('X009')).toBe(3);
  });
});

describe('a long log', () => {
  it('that another save makes longer meanwhile keeps its lines together, in order', () => {
    start();
    const log = event.google.books.private.getSheetByName('Registro')!;
    const old = structuredClone(log.grid[1]!);
    const last = log.getMaxRows(); // The next line needs more rows.
    for (let row = log.getLastRow(); row < last; row++) log.grid[row] = structuredClone(old);
    event.google.meanwhile = () => good(event.save('CF-29-A.2', ['7-2', '7-2'], { key: 'the-other-desk' }));
    good(event.save(BOUT, ['5-2', '5-2'], { key: 'the-slow-desk' }));
    expect(log.rows().slice(last).map((row) => row[5])).toEqual(['the-other-desk', 'the-slow-desk']);
  });

  it('does not make a save slower, and a repeated key is still saved once', () => {
    start();
    const { private: book } = event.google.books;
    const cost = (work: () => void): number => {
      book.cellsRead = 0;
      work();
      return book.cellsRead;
    };
    const short = cost(() => good(event.save(BOUT, ['5-2', '5-2'])));
    const log = book.getSheetByName('Registro')!;
    const old = structuredClone(log.grid[1]!);
    log.insertRowsAfter(log.getMaxRows(), 20_000);
    for (let row = log.getLastRow(); row < 20_000; row++) log.grid[row] = structuredClone(old);

    const first = event.save(BOUT, ['9-0', '9-0'], { key: 'device-one-1' });
    const lines = logged().length;
    expect(cost(() => expect(event.save(BOUT, ['9-0', '9-0'], { key: 'device-one-1', version: 'old' })).toEqual(first))).toBeLessThan(short + 3000);
    expect(logged()).toHaveLength(lines);
    expect(cost(() => good(event.save('CF-29-A.2', ['7-2', '7-2'])))).toBeLessThan(short + 3000);
  });
});

describe('the final', () => {
  it('gets its rivals from the last result, a correction changes them, and a desk with the old names is warned', () => {
    start();
    expect(event.save(FINAL, ['5-0', '5-0'])).toMatchObject({ error: { reason: 'finalists-unknown' } });
    fightLeague(event, 'CF-29-A', ['X001', 'X002', 'X003', 'X004']);
    expect(event.bout(FINAL)).toMatchObject({ blueId: 'X001', redId: 'X002', status: 'scheduled' });

    const old = event.bout(FINAL).version;
    const direct = event.bouts().find((bout) => bout.kind === 'league' && [bout.blueId, bout.redId].sort().join() === 'X002,X003')!;
    const wins = (id: string) => (direct.blueId === id ? ['9-0', '9-0'] : ['0-9', '0-9']);
    expect(good(event.save(direct.id, wins('X003'))).final).toMatchObject({ id: FINAL, blueId: 'X001', redId: 'X003' });
    expect(event.bout(FINAL).redId).toBe('X003');

    expect(event.save(FINAL, ['5-0', '5-0'], { version: old })).toMatchObject({ error: { code: 'conflict', current: { redId: 'X003' } } });
    good(event.save(FINAL, ['5-0', '0-5', '3-1']));
    expect(event.bout(FINAL)).toMatchObject({ blueId: 'X001', redId: 'X003', winner: 'blue' });
    // Who already fought it stays, whatever is corrected later.
    good(event.save(direct.id, wins('X002')));
    expect(event.bout(FINAL).redId).toBe('X003');
  });
});

describe('an absence', () => {
  it('gives the bouts to the rivals in public, and undo brings them back', () => {
    start();
    const mine = () => event.bouts().filter((bout) => [bout.blueId, bout.redId].includes('X001'));
    const { version, ...person } = event.as('admin.load', {}).competitors.find((one) => one.id === 'X001')!;
    event.as('admin.save', { changes: [{ tab: 'competitors', id: 'X001', version, record: { ...person, absent: true } }], summary: 'Ausente: X001, 2014-03-01, PRIVlicencia0, 611 222 333' });
    expect(mine().map((bout) => bout.walkover)).toEqual([true, true, true]);

    const [line] = event.as('admin.log', { limit: 1 }).lines;
    expect(line).toMatchObject({ canUndo: true, who: 'Administrador' });
    expect(line!.summary).not.toMatch(/2014|PRIV|611/);
    event.as('admin.undo', { logId: line!.id });
    expect(mine().map((bout) => [bout.walkover, bout.status])).toEqual([[false, 'scheduled'], [false, 'scheduled'], [false, 'scheduled']]);
    // Undone once, so the row is not as that line left it.
    expect(event.google.request('admin.undo', { logId: line!.id }, asAdmin())).toMatchObject({ error: { reason: 'changed-after', details: ['X001'] } });
  });
});

describe('the undo of a result', () => {
  it('brings back the one before, but not when somebody corrected it after', () => {
    start();
    good(event.save(BOUT, ['5-2', '5-2']));
    const [line] = event.as('admin.log', { limit: 1 }).lines;
    good(event.save(BOUT, ['1-2', '1-2']));
    expect(event.google.request('admin.undo', { logId: line!.id }, asAdmin())).toMatchObject({ error: { reason: 'changed-after' } });
    event.google.advance(1000);
    event.as('admin.undo', { logId: event.as('admin.log', { limit: 1 }).lines[0]!.id });
    expect(event.bout(BOUT).rounds).toEqual(rounds('5-2', '5-2'));
  });
});

describe('a new draw', () => {
  it('needs force once there are results, and never loses one that arrived meanwhile', () => {
    start();
    good(event.save(BOUT, ['5-2', '5-2']));
    expect(event.google.request('admin.draw', drawData(), asAdmin())).toMatchObject({ error: { reason: 'has-results' } });
    event.as('admin.draw', { ...drawData(), force: true });
    expect(event.bout(BOUT)).toMatchObject({ status: 'finished', rounds: rounds('5-2', '5-2') });
    expect(event.google.copies).toHaveLength(1); // The Sheet of before is kept.
  });

  it('that breaks a hard rule cannot be published', () => {
    start();
    event.as('admin.publish', { published: false });
    const draw = drawData();
    const last = Math.max(...draw.bouts.map((bout) => bout.number));
    const other: Record<number, number> = { 1: last, [last]: 1 };
    event.as('admin.draw', { ...draw, bouts: draw.bouts.map((bout) => ({ ...bout, number: other[bout.number] ?? bout.number })) });
    expect(event.google.request('admin.publish', { published: true }, asAdmin())).toMatchObject({ error: { reason: 'broken-plan' } });
  });
});

describe('the files of the Daedo', () => {
  it('are kept exactly, once, in pieces that fit in a cell', () => {
    start();
    const text = '=HYPERLINK("x")\r\n\'a;"b"\n'.repeat(4000);
    for (let i = 0; i < 2; i++) good(event.google.request('csv.store', { boutId: BOUT, files: [{ name: '=1.csv', text }] }, { token: event.referee, key: 'csv-file-1' }));
    const [, ...rows] = event.google.books.csv.tabs().Archivos!;
    expect(rows.map((row) => JSON.parse(row[6]!)).join('')).toBe(text);
    expect(rows[0]![2]).toBe('1.csv');
  });
});
