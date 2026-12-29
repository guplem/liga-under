import type { Age, Sex, Weight } from './model.ts';

// Default weights and protector sizes, from official results of Spanish events of 2025 and 2026.
// They fill the tab Categorías once. After that, the Sheet decides.
const TABLE: [Age, Sex, string][] = [
  ['C', 'M', '-33 0, -37 1, -41 1, -45 1, -49 2, -53 2, -57 3, -61 3, -65 3, +65 3'],
  ['C', 'F', '-29 0, -33 0, -37 1, -41 1, -44 1, -47 2, -51 2, -55 2, -59 3, +59 3'],
  ['J', 'M', '-45 1, -48 2, -51 2, -55 2, -59 3, -63 3, -68 3, -73 4, -78 4, +78 4'],
  ['J', 'F', '-42 1, -44 1, -46 1, -49 2, -52 2, -55 2, -59 3, -63 3, -68 3, +68 4'],
  ['S', 'M', '-54 2, -58 3, -63 3, -68 3, -74 4, -80 4, -87 4, +87 5'],
  ['S', 'F', '-46 2, -49 2, -53 2, -57 3, -62 3, -67 3, -73 4, +73 4'],
];

export const defaultWeights = (): Weight[] =>
  TABLE.flatMap(([age, sex, list]) => list.split(', ').map((item) => {
    const [label, size] = item.split(' ') as [string, string];
    return { id: `${age}${sex}${label}`, age, sex, label, size: Number(size), open: true };
  }));
