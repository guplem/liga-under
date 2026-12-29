import { describe, expect, it } from 'vitest';
import { matches, plain, samePhone, similarClubs, whatsappLink } from './text.ts';

const names = (name: string, clubs: string[]) => similarClubs(name, clubs.map((n) => ({ name: n }))).map((c) => c.name);

describe('search', () => {
  it('ignores accents and finds by surname and club', () => {
    expect(matches('damian', 'Damián', 'Roca')).toBe(true);
    expect(matches('roca avell', 'Pau Roca', 'Club Taekwondo Avellaneda')).toBe(true);
    expect(matches('roca hwarang', 'Pau Roca', 'Avellaneda')).toBe(false);
    expect(plain('  Col·legi  Peña-Força! ')).toBe('collegi pena forca');
  });
});

describe('similar clubs', () => {
  it('sees the same club written another way, best first', () => {
    expect(names('avellaneda tkd', ['Avellanada', 'Club Taekwondo Avellaneda', 'Drac'])).toEqual(['Club Taekwondo Avellaneda', 'Avellanada']);
    expect(names('Avellaneda', ["C.E. Taekwondo l'Avellaneda Nord"])).toHaveLength(1);
  });
  it('does not join two clubs for one common town word', () => {
    expect(names('Hwarang BCN', ['Taegeuk BCN'])).toEqual([]);
  });
});

describe('phones', () => {
  it('accepts prefixes and spaces', () => {
    expect(samePhone('+34 600 111 222', '600111222')).toBe(true);
    expect(samePhone('0034600111222', '600-11-12-22')).toBe(true);
    expect(samePhone('', '')).toBe(false);
    expect(whatsappLink('600 111 222', 'Hola a todos')).toBe('https://wa.me/34600111222?text=Hola%20a%20todos');
    expect(whatsappLink('123', 'Hola')).toBe('');
  });
});
