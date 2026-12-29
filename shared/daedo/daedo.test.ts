import { describe, expect, it } from 'vitest';
import { compareNames, readDaedo, type DaedoBout, type DaedoFile } from './index.ts';

// The headers of the 2023 files, repeated column names included. All people are invented.
const LOG = 'matchStartTime,matchEndTime,matchNumber,phaseName,subCategoryName,categoryGender,categoryName,numberOfJudges,minBodyLevel,bodySensorsEnabled,minHeadLevel,headSensorsEnabled,bodyPoints,headPoints,punchPoints,bodyTechPoints,headTechPoints,overtimePoints,overtimePenalties,cellingScore,differencialScore,nearMissLevel,roundsConfig.rounds,roundsConfig.roundTimeMinutes,roundsConfig.roundTimeSeconds,roundsConfig.kyeShiTimeMinutes,roundsConfig.kyeShiTimeSeconds,roundsConfig.restTimeMinutes,roundsConfig.restTimeSeconds,roundsConfig.goldenPointEnabled,roundsConfig.goldenPointTimeMinutes,roundsConfig.goldenPointTimeSeconds,matchWinner,matchWinnerBy,roundsWinners,goldenPointTieBreakerInfo.haveTieBreaker,goldenPointTieBreakerInfo.bluePunches,goldenPointTieBreakerInfo.blueRoundWins,goldenPointTieBreakerInfo.blueHits,goldenPointTieBreakerInfo.bluePenalties,goldenPointTieBreakerInfo.redPunches,goldenPointTieBreakerInfo.redRoundWins,goldenPointTieBreakerInfo.redHits,goldenPointTieBreakerInfo.redPenalties,goldenPointTieBreakerInfo.bluePARATechPoints,goldenPointTieBreakerInfo.redPARATechPoints,maxAllowedGamJeoms,matchResult,matchVictoryCriteria,paraTkdMatch,minBodyLevel,minHeadLevel,subCategoryName,gender,categoryName,categoryGender,categoryBodyLevel,categoryHeadLevel,blueAthleteName,blueAthleteWtfId,blueAthleteFlagName,blueAthleteFlagShowName,blueAthleteFlagAbbreviation,blueAthleteVideoQuota,redAthleteName,redAthleteWtfId,redAthleteFlagName,redAthleteFlagShowName,redAthleteFlagAbbreviation,redAthleteVideoQuota'.split(',');
const ITEMS = 'eventTime,roundNumber,roundTime,systemTime,matchLogItemType,entryValue,blueAddPoints,redAddPoints,score,blueGeneralPoints,redGeneralPoints,bluePoints,redPoints,bluePenalties,redPenalties,blueTotalPenalties,redTotalPenalties,blueGoldenPointHits,redGoldenPointHits,blueGoldenPointPenalties,redGoldenPointPenalties,goldenPointRound,entryValue,blueVideoQuota,redVideoQuota'.split(',');

const START = Date.UTC(2023, 2, 4, 10, 0, 0);
/** A bout as Daedo writes it: the log has local time (here UTC+1), the items have epoch milliseconds. */
function bout(rounds: [score: string, extra?: string[]][], winners: string, options: { separator?: string; start?: number } = {}): DaedoFile[] {
  const { separator = ',', start = START } = options;
  const local = (time: number) => {
    const [y, m, d, h, min, s, ms] = new Date(time + 3600000).toISOString().split(/[-T:.Z]/);
    return `${d}/${m}/${y} ${h}:${min}:${s}:${ms}`;
  };
  const line = (cells: string[]) => cells.join(separator);
  const values: Record<string, string> = { matchStartTime: local(start), matchEndTime: local(start + 600000), matchNumber: '104', roundsWinners: winners, blueAthleteName: 'INVENTADA ROCA A.', redAthleteName: '"FICTICIA, PONS B."' };
  const items: string[] = [];
  const item = (round: number, type: string, score: string) => {
    const row: Record<string, string> = { eventTime: String(start + items.length * 1000), roundNumber: String(round), matchLogItemType: type, score };
    items.push(line(ITEMS.map((column) => row[column] ?? '0')));
  };
  rounds.forEach(([score, extra = []], index) => {
    item(index + 1, 'START_ROUND', '0-0');
    for (const type of extra) item(index + 1, type, '0-0');
    item(index + 1, 'END_ROUND', score);
  });
  return [
    { name: 'b.csv', text: [line(ITEMS), ...items].join('\r\n') },
    { name: 'a.csv', text: '\uFEFF' + [line(LOG), line(LOG.map((column) => values[column] ?? '0'))].join('\r\n') + '\r\n' },
  ];
}

function read(files: DaedoFile[]): { bout: DaedoBout; warnings: string[] } {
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
