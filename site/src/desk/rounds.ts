// The rounds as the referee types them, before they are a result.
import type { BoutKind, Round, Side } from '../../../shared/model.ts';
import { outcome, roundWinner } from '../../../shared/results.ts';

/** With `doubt`, the points do not decide the round: a person has to say who won it. */
export interface Draft { blue: string; red: string; winner: Side | null; doubt: boolean }

export const toDraft = (round: Round | undefined, doubt = false): Draft =>
  (round ? { blue: String(round.blue), red: String(round.red), winner: round.winner, doubt } : { blue: '', red: '', winner: null, doubt: false });
export const isFull = (draft: Draft): boolean => draft.blue !== '' && draft.red !== '';
/** Nobody has said yet who won this doubtful round. */
export const isOpen = (draft: Draft): boolean => draft.doubt && isFull(draft) && draft.winner === null;

/** A chosen winner is kept only when the points do not say the same. */
export function toRound(draft: Draft): Round {
  const points = { blue: Number(draft.blue), red: Number(draft.red), winner: null };
  return { ...points, winner: draft.winner === roundWinner(points) ? null : draft.winner };
}

/** A final has a third round when the first two are split, or can still be: then what the files bring stays in sight. */
export function roundsShown(kind: BoutKind, drafts: readonly Draft[]): 2 | 3 {
  const opening = drafts.slice(0, 2);
  if (kind !== 'final' || !opening.every(isFull)) return 2;
  if (opening.some(isOpen)) return drafts[2] && isFull(drafts[2]) ? 3 : 2;
  const { blueWins, redWins } = outcome(opening.map(toRound));
  return blueWins === 1 && redWins === 1 ? 3 : 2;
}
