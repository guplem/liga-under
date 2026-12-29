import type { EffectiveBout, EventConfig } from './model.ts';

export type Moment = 'waiting' | 'registration' | 'draw' | 'live' | 'finished';

/** What the home page is about. `today` is "2027-06-26". */
export function eventMoment(config: Pick<EventConfig, 'date' | 'published' | 'registrationOpen'>, bouts: readonly EffectiveBout[], today: string): Moment {
  if (config.published && bouts.length > 0) {
    if (bouts.every((bout) => bout.status === 'finished')) return 'finished';
    const started = bouts.some((bout) => bout.status !== 'scheduled' && !bout.walkover);
    if (started && config.date && today > config.date) return 'finished'; // A bout without a result must not keep the day open.
    return started || config.date === today ? 'live' : 'draw';
  }
  return config.registrationOpen ? 'registration' : 'waiting';
}

const byPlace = (a: EffectiveBout, b: EffectiveBout) => a.tatami - b.tatami || a.number - b.number;
export const boutsOf = <T extends EffectiveBout>(competitorId: string, bouts: readonly T[]): T[] =>
  bouts.filter((bout) => bout.blueId === competitorId || bout.redId === competitorId).sort(byPlace);

/** The bout on the mat now, or the first one still to fight. */
export function nextBoutOf<T extends EffectiveBout>(competitorId: string, bouts: readonly T[]): T | null {
  const own = boutsOf(competitorId, bouts);
  return own.find((bout) => bout.status === 'ongoing') ?? own.find((bout) => bout.status === 'scheduled') ?? null;
}

/** How many bouts of its tatami still have to start before this one. */
export const boutsBefore = (bout: EffectiveBout, bouts: readonly EffectiveBout[]): number =>
  bouts.filter((other) => other.tatami === bout.tatami && other.number < bout.number && other.status === 'scheduled').length;

export interface TatamiNow<T> { tatami: number; bouts: T[]; now: T | null; next: T | null; /** Bouts not finished yet. */ left: number }

export function tatamiBoard<T extends EffectiveBout>(bouts: readonly T[]): TatamiNow<T>[] {
  const tatamis = [...new Set(bouts.map((bout) => bout.tatami))].sort((a, b) => a - b);
  return tatamis.map((tatami) => {
    const own = bouts.filter((bout) => bout.tatami === tatami).sort(byPlace);
    return {
      tatami, bouts: own, now: own.find((bout) => bout.status === 'ongoing') ?? null, next: own.find((bout) => bout.status === 'scheduled') ?? null,
      left: own.filter((bout) => bout.status !== 'finished').length,
    };
  });
}
