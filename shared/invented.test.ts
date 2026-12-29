import { describe, expect, it } from 'vitest';
import { inventEvent } from './invented.ts';
import { duplicates } from './leagues.ts';
import { ageOf } from './model.ts';
import { defaultConfig } from './tabs.ts';
import { defaultWeights } from './weights.ts';

describe('invented event', () => {
  const config = defaultConfig();
  const weights = defaultWeights();
  const make = () => inventEvent({ seed: 7, clubs: 40, competitors: 260, config, weights });

  it('is a valid and repeatable event of test people', () => {
    const { clubs, competitors } = make();
    expect(make()).toEqual({ clubs, competitors });
    expect([clubs.length, competitors.length]).toEqual([40, 260]);
    expect(clubs.every((c) => c.test && /^600 ?000 ?0\d\d$/.test(c.phone))).toBe(true);
    for (const person of competitors) {
      const weight = weights.find((w) => w.id === person.weightId)!;
      expect([ageOf(person.birthDate, config), person.sex]).toEqual([weight.age, weight.sex]);
      expect(weight.open && config.ages[weight.age].open).toBe(true);
      expect(person.noMedals).toBe(person.level === 'B');
      expect(clubs.some((c) => c.id === person.clubId)).toBe(true);
    }
    expect(duplicates(competitors)).toEqual([]);
  });
});
