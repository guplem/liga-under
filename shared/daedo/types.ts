import type { BoutStats, Round } from '../model.ts';

export interface DaedoFile { name: string; text: string }
export interface DaedoBout {
  version: 'daedo-2023';
  number: number | null;
  blueName: string; redName: string;
  /** Only the fought ones. `winner` is set only when it differs from the points or the points are level. */
  rounds: Round[];
  /** Null when the items file is missing. */
  stats: BoutStats | null;
}
export type DaedoWarning = 'no-items' | 'round-without-winner' | 'points-from-events' | 'tie-with-points';
export type DaedoReading =
  /** `doubtful` has the places in `bout.rounds`, from 1, that the file calls a tie although the points differ. A person decides them. */
  | { ok: true; bout: DaedoBout; warnings: DaedoWarning[]; doubtful: number[] }
  | { ok: false; reason: 'empty' | 'unknown-format' | 'missing-log' | 'different-bouts' };

/** The reader of one version of the files. */
export interface DaedoFormat {
  /** Says which file of this version a table is, by its header row. */
  recognise(header: string[]): 'log' | 'items' | null;
  /** Each table has its header row first. `sameName` is true when the names of the files say that they are of one bout. */
  read(log: string[][], items: string[][] | null, sameName: boolean): DaedoReading;
}
