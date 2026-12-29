// Invented clubs and people, to try the app. Nobody here is real.
import { AGES, BELTS, SEXES, ageOf, seasonYear } from './model.ts';
import type { Age, Club, Competitor, EventConfig, Weight } from './model.ts';
import { randomFrom, shuffled } from './random.ts';

const BOYS = 'Marc Pol Jan Pau Nil Arnau Biel Eric Hugo Martí Àlex Iker Daniel Pablo Lucas Mateo Leo Adrián Sergio Joel Oriol Izan Bruno Gerard'.split(' ');
const GIRLS = 'Júlia Laia Martina Ona Emma Carla Noa Aina Paula Lucía Sofía María Claudia Sara Irene Alba Mireia Nerea Vera Chloe Abril Jana Elena Marta'.split(' ');
const SURNAMES = 'García Martínez López Sánchez Rodríguez Fernández Pérez González Gómez Ruiz Serra Vila Puig Soler Roca Ferrer Vidal Font Bosch Sala Moreno Jiménez Romero Navarro Torres Molina Casals Prat Riera Mas Pujol Costa'.split(' ');
const CLUB_WORDS = 'Drac Fènix Tigre Lleó Àliga Llop Falcó Pantera Cobra Guineu Tauró Linx Bisó Trueno Rayo Volcán Cometa Titán Samurái Centella Ola Cumbre Roble Acero Ámbar Coral Jade Zafiro Norte Sur Aurora Brisa Cierzo Marea Nieve Estrella Luna Sol Bosque Delta'.split(' ');

/** Invented clubs and people, always the same for a seed. */
export function inventEvent(options: { seed: number; clubs: number; competitors: number; config: EventConfig; weights: readonly Weight[] }): { clubs: Club[]; competitors: Competitor[] } {
  const { config } = options;
  const random = randomFrom(options.seed);
  const pick = <T>(list: readonly T[]): T => list[Math.floor(random() * list.length)]!;
  const two = (value: number) => String(value).padStart(2, '0');
  const year = seasonYear(config);
  const createdAt = `${year}-01-01T00:00:00.000Z`;

  const words = shuffled(CLUB_WORDS, random);
  const clubs: Club[] = Array.from({ length: options.clubs }, (_, i) => {
    const round = Math.floor(i / words.length);
    return {
      id: `K${901 + i}`, name: `Club Taekwondo ${words[i % words.length]}${round ? ` ${round + 1}` : ''}`,
      contact: `${pick([...BOYS, ...GIRLS])} ${pick(SURNAMES)}`, phone: `6000000${two((i + 1) % 100)}`,
      email: `club${901 + i}@example.com`, paid: 0, notes: '', test: true, createdAt,
    };
  });

  const open = options.weights.filter((weight) => weight.open && config.ages[weight.age].open);
  const ages = AGES.filter((age) => open.some((weight) => weight.age === age));
  if (options.competitors > 0 && (!ages.length || !clubs.length)) throw new Error('No open weight or no club for the invented people');

  const taken = new Set<string>();
  const competitors: Competitor[] = Array.from({ length: options.competitors }, (_, i) => {
    const others = ages.filter((age) => age !== 'C');
    const age: Age = ages.includes('C') && (random() < 0.65 || !others.length) ? 'C' : pick(others);
    const wanted = random() < 0.6 ? 'M' : 'F';
    const sex = open.some((weight) => weight.age === age && weight.sex === wanted) ? wanted : SEXES.find((other) => other !== wanted)!;
    const weights = open.filter((weight) => weight.age === age && weight.sex === sex);
    // Each weight as many times as it is far from the ends: the middle ones are the fullest.
    const weight = pick(weights.flatMap((item, at) => Array<Weight>(Math.min(at + 1, weights.length - at)).fill(item)));
    let name = '';
    let surname = '';
    do {
      name = pick(sex === 'M' ? BOYS : GIRLS);
      surname = `${pick(SURNAMES)} ${pick(SURNAMES)}`;
    } while (taken.has(`${name} ${surname}`));
    taken.add(`${name} ${surname}`);
    const { minAge, maxAge } = config.ages[age];
    const years = Array.from({ length: maxAge - minAge + 1 }, (_, n) => year - minAge - n)
      .filter((born) => ageOf(`${born}-01-01`, config) === age);
    const level = random() < 0.7 ? 'A' : 'B';
    return {
      id: `X${String(i + 1).padStart(4, '0')}`, name, surname, sex,
      birthDate: `${pick(years)}-${two(1 + Math.floor(random() * 12))}-${two(1 + Math.floor(random() * 28))}`,
      // Every club gets somebody first.
      clubId: (clubs[i] ?? pick(clubs)).id,
      weightId: weight.id, level, belt: pick(BELTS), licence: '',
      noMedals: level === 'B', levelChecked: false, leagueId: '', absent: false, createdAt,
    };
  });
  return { clubs, competitors };
}
