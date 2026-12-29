// What is left of the counted kicks of a bout when somebody corrects it.
import type { BoutStats, Round } from '../../../shared/model.ts';

const points = (rounds: readonly Round[]): string => JSON.stringify(rounds.map(({ blue, red }) => [blue, red]));

/** The statistics belong to the points of the file. Other points make them wrong. */
export const keptStats = (rounds: readonly Round[], before: { rounds: readonly Round[]; stats?: BoutStats | null }): BoutStats | null =>
  points(rounds) === points(before.rounds) ? before.stats ?? null : null;
