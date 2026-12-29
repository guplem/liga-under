// How long each part of a request takes, for the trial of each deployment. Only TEST answers it.
const steps: [name: string, ms: number][] = [];
let last = Date.now();
/** What was done since the step before. Google writes late, so the time of a write can show in the next read. */
export function step(name: string): void {
  const now = Date.now();
  steps.push([name, now - last]);
  last = now;
}
export const trace = (): readonly [string, number][] => steps;
