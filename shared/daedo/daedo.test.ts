import { describe, expect, it } from 'vitest';
import { compareNames, readDaedo, type DaedoBout, type DaedoFile } from './index.ts';
import { daedoBout as bout, ITEMS, LOG, START } from './testing.ts';

function read(files: DaedoFile[]): { bout: DaedoBout; warnings: string[]; doubtful: number[] } {
  const reading = readDaedo(files);
  if (!reading.ok) throw new Error(reading.reason);
  return reading;
}

describe('readDaedo', () => {
  it('reads two rounds and the statistics of each side, ignoring hits and the golden point', () => {
    const { bout: result, warnings } = read(bout([
      ['5-2', ['BLUE_HEAD_POINT', 'BLUE_HEAD_HIT', 'RED_BODY_POINT', 'OT_RED_HEAD_HIT', 'RED_ADD_GAME_JEON']],
      ['4-1', ['BLUE_PUNCH_POINT', 'BLUE_BODY_HIT']],
    ], '1:BLUE;2:BLUE;3:TIE;'));
    expect(warnings).toEqual([]);
    expect(result).toEqual({
      version: 'daedo-2023', number: 104, blueName: 'INVENTADA ROCA A.', redName: 'FICTICIA, PONS B.',
      rounds: [{ blue: 5, red: 2, winner: null }, { blue: 4, red: 1, winner: null }],
      stats: { blue: { head: 1, body: 0, punch: 1, penalties: 0 }, red: { head: 0, body: 1, punch: 0, penalties: 1 } },
    });
  });

  it('accepts events written before the first round starts', () => {
    const [items, log] = bout([['5-2']], '1:BLUE;');
    const [header, ...rows] = items!.text.split('\r\n');
    const early = rows[0]!.replace(String(START), String(START - 90000)).replace('START_ROUND', 'NETWORK_ERROR');
    expect(readDaedo([{ name: items!.name, text: [header, early, ...rows].join('\r\n') }, log!]).ok).toBe(true);
  });

  it('reads three rounds, with the headers separated by ";"', () => {
    const files = bout([['5-6'], ['2-0'], ['5-6']], '1:RED;2:BLUE;3:RED;', { separator: ';' });
    expect(read(files).bout.rounds.map((round) => `${round.blue}-${round.red}`)).toEqual(['5-6', '2-0', '5-6']);
  });

  it('keeps the chosen winner only when the points do not say it', () => {
    const { bout: result, warnings } = read(bout([['7-3'], ['4-4'], ['1-1']], '1:RED;2:BLUE;3:TIE;'));
    expect(result.rounds.map((round) => round.winner)).toEqual(['red', 'blue', null]);
    expect(warnings).toEqual(['round-without-winner']);
  });

  it('gives only the winners when the items file is missing', () => {
    const { bout: result, warnings } = read(bout([['1-0'], ['0-1']], '1:RED;2:BLUE;3:TIE;').slice(1));
    expect(result.rounds).toEqual([{ blue: 0, red: 0, winner: 'red' }, { blue: 0, red: 0, winner: 'blue' }]);
    expect(result.stats).toBeNull();
    expect(warnings).toEqual(['no-items']);
  });

  it('takes the points from the events when the end of a round is missing', () => {
    const [items, log] = bout([['5-2'], ['4-1']], '1:BLUE;2:BLUE;3:TIE;');
    const cut = { name: items!.name, text: items!.text.split('\r\n').slice(0, -1).join('\r\n') };
    const { bout: result, warnings } = read([cut, log!]);
    expect(result.rounds).toHaveLength(2);
    expect(warnings).toEqual(['points-from-events']);
  });

  it('believes the shared name of both files when their clocks do not agree', () => {
    const name = '20230304100000-104';
    const late = bout([['5-2'], ['4-1']], '1:BLUE;2:BLUE;', { name, early: 95000 });
    const backwards = bout([['5-2'], ['4-1']], '1:BLUE;2:BLUE;', { name, lasts: -4 });
    expect(read(late).bout.rounds).toHaveLength(2);
    expect(read(backwards).bout.rounds).toHaveLength(2);
    // A changed name proves nothing, unless a good copy of the same file is also there.
    const copy = { ...late[1]!, name: `${name}-matchLog (1).csv` };
    expect(readDaedo([late[0]!, copy])).toEqual({ ok: false, reason: 'different-bouts' });
    expect(readDaedo([late[0]!, { ...late[1]!, name: '20230304100000-105-matchLog.csv' }])).toEqual({ ok: false, reason: 'different-bouts' });
    expect(readDaedo([late[0]!, copy, late[1]!]).ok).toBe(true);
  });

  it('tells which fought rounds the file calls a tie although the points differ', () => {
    const { bout: result, warnings, doubtful } = read(bout([['2-6'], ['10-14'], ['4-5']], '1:RED;2:TIE;3:TIE;'));
    expect(result.rounds.map((round) => `${round.blue}-${round.red}`)).toEqual(['2-6', '10-14', '4-5']);
    expect(doubtful).toEqual([2, 3]);
    expect(warnings).toEqual(['tie-with-points']);
    // Level points already ask for a winner, and a round that was not fought asks for nothing.
    expect(read(bout([['5-2'], ['3-3']], '1:BLUE;2:TIE;3:TIE;'))).toMatchObject({ doubtful: [], warnings: ['round-without-winner'] });
  });

  it('says why it cannot read, and never throws', () => {
    const one = bout([['1-0']], '1:BLUE;');
    const other = bout([['1-0']], '1:BLUE;', { start: START + 1234567 });
    const reason = (files: DaedoFile[]) => { const reading = readDaedo(files); return reading.ok ? 'ok' : reading.reason; };
    expect(reason([one[0]!, other[1]!])).toBe('different-bouts');
    expect(reason([one[1]!, other[1]!])).toBe('different-bouts');
    expect(reason([one[0]!])).toBe('missing-log');
    expect(reason([])).toBe('empty');
    expect(reason([{ name: 'photo.jpg', text: '\uFFFD\uFFFD\u0000JFIF";;\n,"' }])).toBe('unknown-format');
    expect(reason([{ name: 'notes.csv', text: 'just some words' }])).toBe('unknown-format');
  });
});

describe('compareNames', () => {
  const roca = { name: 'Àina', surname: 'Inventada Roca' };
  const pons = { name: 'Berta', surname: 'Ficticia' };
  const check = (blueName: string, redName: string) => compareNames({ blueName, redName }, { blue: roca, red: pons });

  it('accepts the short forms of Daedo, without accents or case', () => {
    expect(check('INVENTADA ROCA A.', 'FICTICIA PONS B.')).toBe('match');
    expect(check('inventada a.', 'Berta Ficticia')).toBe('match');
  });

  it('sees swapped, other and missing people', () => {
    expect(check('FICTICIA B.', 'INVENTADA ROCA A.')).toBe('swapped');
    expect(check('INVENTADA ROCA M.', 'FICTICIA B.')).toBe('different');
    expect(check('Laura Inventada Roca', 'FICTICIA B.')).toBe('different');
    expect(check('', 'FICTICIA B.')).toBe('unknown');
  });
});
