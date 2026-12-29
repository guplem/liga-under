// The words that every screen shares.
import type { Age, Level, Sex } from '../../../shared/model.ts';
import { texts } from './i18n.ts';

const es = {
  tatami: (n: number) => `Tatami ${n}`,
  bout: (n: number) => `Combate ${n}`,
  final: 'Final',
  round: (n: number) => `Asalto ${n}`,
  blue: 'Azul', red: 'Rojo',
  now: 'En curso', next: 'Siguiente', finished: 'Terminado', scheduled: 'Pendiente',
  won: 'Gana', draw: 'Empate', versus: 'vs',
  walkover: 'No se disputa: incomparecencia',
  extra: (name: string) => `Combate extra: no cuenta para ${name}`,
  finalistOpen: 'Por decidir',
  firstOf: '1.º de la liga', secondOf: '2.º de la liga',
  ages: { P: 'Precadete', C: 'Cadete', J: 'Junior', S: 'Senior' } as Record<Age, string>,
  sexes: { M: 'masculino', F: 'femenino' } as Record<Sex, string>,
  league: (age: string, sex: string, weight: string, level: Level) => `${age} ${sex} ${weight} kg ${level}`,
  loading: 'Cargando', retry: 'Reintentar', test: 'Entorno de pruebas: personas y resultados inventados',
  skip: 'Ir al contenido', language: 'Idioma',
};
const ca: typeof es = {
  tatami: (n) => `Tatami ${n}`,
  bout: (n) => `Combat ${n}`,
  final: 'Final',
  round: (n) => `Assalt ${n}`,
  blue: 'Blau', red: 'Vermell',
  now: 'En curs', next: 'Següent', finished: 'Acabat', scheduled: 'Pendent',
  won: 'Guanya', draw: 'Empat', versus: 'vs',
  walkover: 'No es disputa: incompareixença',
  extra: (name) => `Combat extra: no compta per a ${name}`,
  finalistOpen: 'Per decidir',
  firstOf: '1r de la lliga', secondOf: '2n de la lliga',
  ages: { P: 'Precadet', C: 'Cadet', J: 'Júnior', S: 'Sènior' },
  sexes: { M: 'masculí', F: 'femení' },
  league: (age, sex, weight, level) => `${age} ${sex} ${weight} kg ${level}`,
  loading: 'Carregant', retry: 'Torna-ho a provar', test: 'Entorn de proves: persones i resultats inventats',
  skip: 'Ves al contingut', language: 'Idioma',
};
const en: typeof es = {
  tatami: (n) => `Tatami ${n}`,
  bout: (n) => `Bout ${n}`,
  final: 'Final',
  round: (n) => `Round ${n}`,
  blue: 'Blue', red: 'Red',
  now: 'On now', next: 'Next', finished: 'Finished', scheduled: 'To come',
  won: 'Wins', draw: 'Draw', versus: 'vs',
  walkover: 'Not fought: absence',
  extra: (name) => `Extra bout: it does not count for ${name}`,
  finalistOpen: 'To be decided',
  firstOf: '1st of the league', secondOf: '2nd of the league',
  ages: { P: 'Pre-cadet', C: 'Cadet', J: 'Junior', S: 'Senior' },
  sexes: { M: 'male', F: 'female' },
  league: (age, sex, weight, level) => `${age} ${sex} ${weight} kg ${level}`,
  loading: 'Loading', retry: 'Try again', test: 'Test site: invented people and results',
  skip: 'Skip to content', language: 'Language',
};
export const words = () => texts({ es, ca, en });
export const leagueTitle = (league: { age: Age; sex: Sex; weightLabel: string; level: Level }): string => {
  const w = words();
  return w.league(w.ages[league.age], w.sexes[league.sex], league.weightLabel, league.level);
};
