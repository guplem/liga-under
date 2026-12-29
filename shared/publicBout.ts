import { outcome } from './results.ts';
import type { PublicBout } from './tabs.ts';

/** The public Sheet does not hold the round wins, because they follow from the rounds. */
export function completeBout(bout: PublicBout): PublicBout {
  if (bout.walkover) return { ...bout, rounds: [], blueWins: bout.winner === 'blue' ? 2 : 0, redWins: bout.winner === 'red' ? 2 : 0 };
  const { blueWins, redWins, winner } = outcome(bout.status === 'finished' ? bout.rounds : []);
  return { ...bout, blueWins, redWins, winner };
}
