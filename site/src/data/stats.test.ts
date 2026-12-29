import { expect, it } from 'vitest';
import type { BoutStats } from '../../../shared/model.ts';
import { rounds } from '../../../shared/testing.ts';
import { keptStats } from './stats.ts';

const stats = { blue: {}, red: {} } as BoutStats;
const before = { rounds: rounds('7-3', '4-2'), stats };

it('keeps the counted kicks of a file only while the points are those of the file', () => {
  expect(keptStats(rounds('7-3', '4-2'), before)).toBe(stats);
  expect(keptStats(rounds('7-3', '2-4'), before)).toBeNull();
  expect(keptStats(rounds('7-3'), before)).toBeNull();
});
