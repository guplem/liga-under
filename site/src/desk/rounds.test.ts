import { expect, it } from 'vitest';
import { roundsShown, type Draft } from './rounds.ts';

const draft = (text: string, doubt = false, winner: Draft['winner'] = null): Draft => { const [blue = '', red = ''] = text.split('-'); return { blue, red, winner, doubt }; };

it('keeps the third round of a final in sight until the referee decides the doubtful one', () => {
  // By points red leads 2-0, but the files bring a third round, so blue may have won the second.
  const files = (winner: Draft['winner']) => [draft('2-6'), draft('4-5', true, winner), draft('7-1')];
  expect(roundsShown('final', files(null))).toBe(3);
  expect(roundsShown('final', files('blue'))).toBe(3);
  expect(roundsShown('final', files('red'))).toBe(2);
  expect(roundsShown('league', files(null))).toBe(2);
  expect(roundsShown('final', [draft('2-6'), draft('4-5', true), draft('')])).toBe(2);
});
