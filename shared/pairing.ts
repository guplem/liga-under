import { randomFrom, shuffled } from './random.ts';

export interface Draw {
  /** Two competitor ids for each league bout. Blue first. */
  pairs: [blue: string, red: string][];
  /** In an odd league, the competitor with a fourth bout. */
  extraId: string | null;
}

/**
 * Three league bouts for each competitor, with no repeated rival from 4 people up, and as few
 * rivals of the same club as possible. The same people and seed always give the same draw.
 * Two people fight only the final, so they have no league bouts.
 */
export function drawLeague(people: readonly { id: string; clubId: string }[], seed: number): Draw {
  const n = people.length;
  if (n < 3) return { pairs: [], extraId: null };
  const random = randomFrom(seed);
  const order = shuffled([...people].sort((a, b) => (a.id < b.id ? -1 : 1)), random);
  const club = order.map((person) => person.clubId);
  let edges = n === 3 ? ([[0, 1], [2, 0], [1, 2], [1, 0], [0, 2]] as [number, number][]) : separateClubs(circle(n), club, n, random);
  edges = balanceSides(edges, n);
  const count = Array.from({ length: n }, (_, i) => edges.filter((edge) => edge.includes(i)).length);
  const extra = count.indexOf(4);
  return { pairs: edges.map(([a, b]) => [order[a]!.id, order[b]!.id]), extraId: extra === -1 ? null : order[extra]!.id };
}

/** Everybody meets the two neighbours of a circle and the person opposite. */
function circle(n: number): [number, number][] {
  const half = Math.floor(n / 2);
  const edges: [number, number][] = Array.from({ length: n }, (_, i) => [i, (i + 1) % n]);
  for (let i = 0; i < half; i++) edges.push([i, i + half]);
  if (n % 2 === 1) edges.push([n - 1, half - 1]);
  return edges;
}

/** Swaps the rivals of two bouts while that leaves fewer bouts inside one club, and the league stays connected. */
function separateClubs(edges: [number, number][], club: string[], n: number, random: () => number): [number, number][] {
  const key = (a: number, b: number) => (a < b ? a * n + b : b * n + a);
  const used = new Set(edges.map(([a, b]) => key(a, b)));
  const cost = (a: number, b: number) => (club[a] === club[b] ? 1 : 0);
  for (let turn = 0; turn < 60 * n; turn++) {
    const conflicts = edges.flatMap(([a, b], index) => (cost(a, b) ? [index] : []));
    if (conflicts.length === 0) break;
    const i = conflicts[Math.floor(random() * conflicts.length)]!;
    const j = Math.floor(random() * edges.length);
    const [a, b] = edges[i]!;
    const [c, d] = random() < 0.5 ? edges[j]! : ([...edges[j]!].reverse() as [number, number]);
    if (new Set([a, b, c, d]).size < 4 || used.has(key(a, c)) || used.has(key(b, d))) continue;
    if (cost(a, c) + cost(b, d) > cost(a, b) + cost(c, d)) continue;
    const next = [...edges];
    next[i] = [a, c];
    next[j] = [b, d];
    if (!connected(next, n)) continue;
    used.delete(key(a, b));
    used.delete(key(c, d));
    used.add(key(a, c));
    used.add(key(b, d));
    edges = next;
  }
  return edges;
}

function connected(edges: readonly [number, number][], n: number): boolean {
  const seen = new Set([0]);
  for (let size = 0; size !== seen.size; ) {
    size = seen.size;
    for (const [a, b] of edges) if (seen.has(a) !== seen.has(b)) seen.add(a).add(b);
  }
  return seen.size === n;
}

/** Nobody wears the same colour in all their bouts when it can be avoided. */
function balanceSides(edges: [number, number][], n: number): [number, number][] {
  const balance = new Array<number>(n).fill(0);
  for (const [a, b] of edges) {
    balance[a]! += 1;
    balance[b]! -= 1;
  }
  const sides = edges.map(([a, b]): [number, number] => [a, b]);
  for (let changed = true; changed; ) {
    changed = false;
    for (const edge of sides) {
      const [blue, red] = edge;
      if (balance[blue]! - balance[red]! <= 2) continue;
      balance[blue]! -= 2;
      balance[red]! += 2;
      edge.reverse();
      changed = true;
    }
  }
  return sides;
}
