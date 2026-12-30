// Daedo files of invented bouts, for the tests.
import type { DaedoFile } from './index.ts';

// The headers of the 2023 files, repeated column names included. All people are invented.
export const LOG = 'matchStartTime,matchEndTime,matchNumber,phaseName,subCategoryName,categoryGender,categoryName,numberOfJudges,minBodyLevel,bodySensorsEnabled,minHeadLevel,headSensorsEnabled,bodyPoints,headPoints,punchPoints,bodyTechPoints,headTechPoints,overtimePoints,overtimePenalties,cellingScore,differencialScore,nearMissLevel,roundsConfig.rounds,roundsConfig.roundTimeMinutes,roundsConfig.roundTimeSeconds,roundsConfig.kyeShiTimeMinutes,roundsConfig.kyeShiTimeSeconds,roundsConfig.restTimeMinutes,roundsConfig.restTimeSeconds,roundsConfig.goldenPointEnabled,roundsConfig.goldenPointTimeMinutes,roundsConfig.goldenPointTimeSeconds,matchWinner,matchWinnerBy,roundsWinners,goldenPointTieBreakerInfo.haveTieBreaker,goldenPointTieBreakerInfo.bluePunches,goldenPointTieBreakerInfo.blueRoundWins,goldenPointTieBreakerInfo.blueHits,goldenPointTieBreakerInfo.bluePenalties,goldenPointTieBreakerInfo.redPunches,goldenPointTieBreakerInfo.redRoundWins,goldenPointTieBreakerInfo.redHits,goldenPointTieBreakerInfo.redPenalties,goldenPointTieBreakerInfo.bluePARATechPoints,goldenPointTieBreakerInfo.redPARATechPoints,maxAllowedGamJeoms,matchResult,matchVictoryCriteria,paraTkdMatch,minBodyLevel,minHeadLevel,subCategoryName,gender,categoryName,categoryGender,categoryBodyLevel,categoryHeadLevel,blueAthleteName,blueAthleteWtfId,blueAthleteFlagName,blueAthleteFlagShowName,blueAthleteFlagAbbreviation,blueAthleteVideoQuota,redAthleteName,redAthleteWtfId,redAthleteFlagName,redAthleteFlagShowName,redAthleteFlagAbbreviation,redAthleteVideoQuota'.split(',');
export const ITEMS = 'eventTime,roundNumber,roundTime,systemTime,matchLogItemType,entryValue,blueAddPoints,redAddPoints,score,blueGeneralPoints,redGeneralPoints,bluePoints,redPoints,bluePenalties,redPenalties,blueTotalPenalties,redTotalPenalties,blueGoldenPointHits,redGoldenPointHits,blueGoldenPointPenalties,redGoldenPointPenalties,goldenPointRound,entryValue,blueVideoQuota,redVideoQuota'.split(',');

export const START = Date.UTC(2023, 2, 4, 10, 0, 0);
/** A bout as Daedo writes it: the log has local time (here UTC+1), the items have epoch milliseconds. */
export function daedoBout(rounds: [score: string, extra?: string[]][], winners: string, options: { separator?: string; start?: number; blue?: string; red?: string; /** What both real names share. */ name?: string; /** How far the clock of the log is from the first round, in ms. */ early?: number; lasts?: number } = {}): DaedoFile[] {
  const { separator = ',', start = START, blue = 'INVENTADA ROCA A.', red = '"FICTICIA, PONS B."', name, early = 0, lasts = 600000 } = options;
  const local = (time: number) => {
    const [y, m, d, h, min, s, ms] = new Date(time + 3600000).toISOString().split(/[-T:.Z]/);
    return `${d}/${m}/${y} ${h}:${min}:${s}:${ms}`;
  };
  const line = (cells: string[]) => cells.join(separator);
  const values: Record<string, string> = { matchStartTime: local(start - early), matchEndTime: local(start - early + lasts), matchNumber: '104', roundsWinners: winners, blueAthleteName: blue, redAthleteName: red };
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
    { name: name ? `${name}-matchLogItems.csv` : 'b.csv', text: [line(ITEMS), ...items].join('\r\n') },
    { name: name ? `${name}-matchLog.csv` : 'a.csv', text: '\uFEFF' + [line(LOG), line(LOG.map((column) => values[column] ?? '0'))].join('\r\n') + '\r\n' },
  ];
}
