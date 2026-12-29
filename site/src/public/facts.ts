// Rules of the public pages that are worth a test. No screen here.
import { otherSide, type EffectiveBout, type SideStats } from '../../../shared/model.ts';
import { boutsBefore, boutsOf, nextBoutOf } from '../../../shared/running.ts';

/** Who fights sooner comes first: on the mat, then fewer bouts to wait, then who has no bout left. */
export function bySooner(ids: readonly string[], bouts: readonly EffectiveBout[]): string[] {
  const wait = (id: string): [number, number] => {
    const next = nextBoutOf(id, bouts);
    if (!next) return [Infinity, 0];
    return [next.status === 'ongoing' ? -1 : boutsBefore(next, bouts), next.number];
  };
  const waits = new Map(ids.map((id) => [id, wait(id)]));
  return [...ids].sort((a, b) => {
    const [[first, one], [second, two]] = [waits.get(a)!, waits.get(b)!];
    return first === second ? one - two : first - second;
  });
}

/** What a competitor did and received in the bouts that have data, or null when none has it. */
export function statsOf(id: string, bouts: readonly EffectiveBout[]): { bouts: number; given: SideStats; received: SideStats } | null {
  const given: SideStats = { head: 0, body: 0, punch: 0, penalties: 0 };
  const received: SideStats = { ...given };
  let count = 0;
  for (const bout of boutsOf(id, bouts)) {
    if (!bout.stats) continue;
    const side = bout.blueId === id ? 'blue' : 'red';
    count += 1;
    for (const key of ['head', 'body', 'punch', 'penalties'] as const) {
      given[key] += bout.stats[side][key];
      received[key] += bout.stats[otherSide(side)][key];
    }
  }
  return count ? { bouts: count, given, received } : null;
}
