// The words of the tournament, used by the site and by the script.
// Codes are short and stable. Texts for people live in the translations and in tabs.ts.

export const AGES = ['P', 'C', 'J', 'S'] as const; // pre-cadet, cadet, junior, senior
export type Age = (typeof AGES)[number];
export const SEXES = ['M', 'F'] as const;
export type Sex = (typeof SEXES)[number];
export const LEVELS = ['A', 'B'] as const;
export type Level = (typeof LEVELS)[number];
export type Side = 'blue' | 'red';
export const BELTS = ['blanco', 'amarillo', 'naranja', 'verde', 'azul', 'rojo', 'negro'] as const;
export type Belt = (typeof BELTS)[number];

/** One weight of one age and sex. Its id is readable: "CM-33", "JF+68". */
export interface Weight { id: string; age: Age; sex: Sex; label: string; size: number; open: boolean }

export interface AgeRule { minAge: number; maxAge: number; open: boolean; boutsPerHour: number }

/** A division is a weight and a level. Its id is "<weight>-<level>", such as "CM-33-A". */
export interface Division { id: string; weightId: string; level: Level }

export interface Club {
  id: string; name: string; contact: string; phone: string; email: string;
  /** Euros already received. */
  paid: number; notes: string; test: boolean; createdAt: string;
}

export interface Competitor {
  id: string; name: string; surname: string; sex: Sex; birthDate: string; clubId: string;
  weightId: string; level: Level; belt: Belt | ''; licence: string;
  /** The coach declared that there is no medal in this season or the last one. */
  noMedals: boolean;
  /** Steve searched the federation's results and found nothing against level B. */
  levelChecked: boolean;
  /** League of the draw, or '' before it. */
  leagueId: string; absent: boolean; createdAt: string;
}

/** One league holds one division, or several joined by Steve. Its id is the id of its first division. */
export interface League {
  id: string; name: string; divisions: string[]; age: Age; sex: Sex; level: Level; weightLabel: string;
  /** Protector sizes of its divisions. Its tatami must have all of them. */
  sizes: number[]; seed: number; tatami: number | null;
  /** Steve's decision for a tie that the rules cannot break: competitor ids, best first. */
  manualOrder: string[];
}

export interface Tatami { id: number; sizes: number[] }

export interface Round { blue: number; red: number; winner: Side | null }
export type BoutKind = 'league' | 'final';
export type BoutStatus = 'scheduled' | 'ongoing' | 'finished';

/** A bout as it is stored. Blue and red of a final are '' until its league ends. */
export interface Bout {
  id: string; leagueId: string; kind: BoutKind; tatami: number; number: number;
  blueId: string; redId: string;
  /** The competitor for whom this bout does not count (the fourth bout of an odd league), or ''. */
  extraFor: string;
  status: BoutStatus; rounds: Round[];
  origin: '' | 'manual' | 'csv'; updatedAt: string;
  /** Counted from a Daedo file, when there is one. */
  stats?: BoutStats | null;
}

export interface SideStats { head: number; body: number; punch: number; penalties: number }
export interface BoutStats { blue: SideStats; red: SideStats }

/** A bout as everybody must see it, after the absences and the finalists are applied. */
export interface EffectiveBout extends Bout {
  /** Decided without a fight. `status` is then 'finished'. With two absent rivals `winner` is null. */
  walkover: boolean;
  /** Round wins of each side. */
  blueWins: number; redWins: number;
  winner: Side | null;
}

export interface EventConfig {
  name: string; edition: string;
  /** "2027-06-26", or '' while it is not known. */
  date: string; place: string; address: string; mapUrl: string; instagram: string;
  contactName: string; contactPhone: string; contactEmail: string;
  sponsors: string[]; notice: string;
  price: number | null; account: string; holder: string;
  /** Used for the ages while `date` is empty. */
  year: number;
  registrationOpen: boolean; registrationCloses: string;
  published: boolean; restTarget: number;
  ages: Record<Age, AgeRule>;
}

/** Everything the rules need. The private Sheet holds it. */
export interface EventState {
  config: EventConfig; weights: Weight[]; clubs: Club[]; competitors: Competitor[];
  leagues: League[]; tatamis: Tatami[]; bouts: Bout[];
}

export const LEAGUE_ROUNDS = 2;
export const BOUTS_EACH = 3;

export const divisionId = (weightId: string, level: Level): string => `${weightId}-${level}`;
export const fullName = (person: { name: string; surname: string }): string => `${person.name} ${person.surname}`.trim();
export const otherSide = (side: Side): Side => (side === 'blue' ? 'red' : 'blue');

/** The year that decides the ages: the one of the event, or the configured one while there is no date. */
export const seasonYear = (config: Pick<EventConfig, 'date' | 'year'>): number =>
  /^\d{4}-/.test(config.date) ? Number(config.date.slice(0, 4)) : config.year;

/** The age category of a birth date, by year of birth. */
export function ageOf(birthDate: string, config: Pick<EventConfig, 'date' | 'year' | 'ages'>): Age | null {
  const age = seasonYear(config) - Number(birthDate.slice(0, 4));
  return AGES.find((id) => age >= config.ages[id].minAge && age <= config.ages[id].maxAge) ?? null;
}
