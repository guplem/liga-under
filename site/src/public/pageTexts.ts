import type { Sex } from '../../../shared/model.ts';
import { texts } from '../ui/i18n.ts';

const n1 = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

const es = {
  soon: {
    title: 'Todavía no está el sorteo', when: 'Se publica 2 o 3 días antes del torneo.',
    bouts: 'Aquí verás los combates de cada tatami.', leagues: 'Aquí verás las ligas, con su tabla y su final.',
    people: 'Aquí podrás buscar a cada competidor y ver cuándo pelea.', club: 'Aquí verás a los competidores del club y cuándo pelea cada uno.',
  },
  bouts: {
    title: 'Combates', filter: 'Elegir tatami', all: 'Todos', next: 'Siguiente', upcoming: 'Después',
    done: (n: number) => `Terminados (${n})`, over: 'Tatami terminado', unknown: 'Ese tatami no existe', unknownText: 'Elige uno de la lista.',
  },
  leagues: {
    title: 'Ligas', filter: 'Filtrar ligas', none: 'Ninguna liga coincide', noneText: 'Prueba con la edad, el peso o el nombre del campeón.',
    left: (n: number) => n1(n, 'combate por disputar', 'combates por disputar'),
    champion: (sex: Sex): string => (sex === 'F' ? 'Campeona' : 'Campeón'), silver: 'Plata', bronze: 'Bronce',
    tie: 'Desempate pendiente de la organización', over: 'Liga terminada',
    unknown: 'No encontramos esa liga', unknownText: 'Mira la lista de ligas.', allLeagues: 'Todas las ligas',
    finalOpen: 'La disputan los dos primeros de la tabla.', table: 'Clasificación', position: 'Puesto', person: 'Competidor/a',
    played: ['Comb.', 'Combates'], rounds: ['Asal.', 'Asaltos ganados'], diff: ['Dif.', 'Diferencia de puntos'], points: ['A favor', 'Puntos marcados'],
    toFinal: 'Va a la final', inFinal: 'En puesto de final',
    rule: 'Se ordena por asaltos ganados; con empate, por diferencia de puntos, puntos marcados, el combate entre ellos y, al final, decisión de la organización.',
    bouts: 'Combates de la liga', cross: 'Todos contra todos',
    crossNote: 'Filas: azul. Columnas: rojo. Cada resultado se lee azul primero. «C. 14» es el número de un combate pendiente.',
    pending: (n: number) => `C. ${n}`, noFight: 'No disp.',
  },
  people: {
    title: 'Competidores', label: 'Nombre, club o número', hint: 'Busca a tu competidor', hintText: 'Escribe un nombre, un club o su número.',
    none: 'No hay resultados', noneText: 'Revisa cómo está escrito o prueba solo con el apellido.', clubs: 'Clubes', people: 'Competidores',
    found: (n: number) => n1(n, 'resultado', 'resultados'), more: (n: number) => `Y ${n} más. Escribe algo más para verlos.`,
    unknown: 'No encontramos a ese competidor', unknownText: 'Búscalo por su nombre o su club.', search: 'Ir a la búsqueda',
    id: 'Número', next: 'Su próximo combate', before: (n: number): string => (n === 1 ? 'combate antes del suyo' : 'combates antes del suyo'),
    isNext: 'Es el siguiente', onMat: 'Está en el tatami', noNext: 'No tiene combates pendientes', maybeFinal: 'Si queda entre los dos primeros de su liga, peleará la final.',
    place: 'En la liga', rank: (rank: number, of: number) => `${rank}.º de ${of}`, roundsWon: (n: number) => n1(n, 'asalto ganado', 'asaltos ganados'), noRank: 'Todavía sin clasificación',
    coming: 'Próximos combates', past: 'Combates disputados', share: 'Compartir', copied: 'Enlace copiado', copyFailed: 'No se pudo copiar. Copia la dirección del navegador.',
  },
  stats: {
    title: 'Estadísticas', from: (n: number) => `De ${n1(n, 'combate', 'combates')} con datos.`, what: 'Acción', given: 'Suyas', received: 'Del rival',
    head: 'Patadas a la cabeza', body: 'Patadas al tronco', punch: 'Puños', penalties: 'Faltas',
  },
  club: {
    unknown: 'No encontramos ese club', unknownText: 'Búscalo por su nombre.', people: (n: number) => n1(n, 'competidor/a', 'competidores/as'),
    order: 'Primero quien pelea antes.', before: 'antes', isNext: 'Siguiente', onMat: 'En el tatami', done: 'Sin combates pendientes',
  },
};
const ca: typeof es = {
  soon: {
    title: 'Encara no hi ha el sorteig', when: 'Es publica 2 o 3 dies abans del torneig.',
    bouts: 'Aquí veuràs els combats de cada tatami.', leagues: 'Aquí veuràs les lligues, amb la taula i la final.',
    people: 'Aquí podràs cercar cada competidor i veure quan combat.', club: 'Aquí veuràs els competidors del club i quan combat cadascun.',
  },
  bouts: {
    title: 'Combats', filter: 'Triar tatami', all: 'Tots', next: 'Següent', upcoming: 'Després',
    done: (n) => `Acabats (${n})`, over: 'Tatami acabat', unknown: 'Aquest tatami no existeix', unknownText: 'Tria’n un de la llista.',
  },
  leagues: {
    title: 'Lligues', filter: 'Filtrar lligues', none: 'Cap lliga coincideix', noneText: 'Prova amb l’edat, el pes o el nom del campió.',
    left: (n) => n1(n, 'combat per disputar', 'combats per disputar'),
    champion: (sex) => (sex === 'F' ? 'Campiona' : 'Campió'), silver: 'Plata', bronze: 'Bronze',
    tie: 'Desempat pendent de l’organització', over: 'Lliga acabada',
    unknown: 'No trobem aquesta lliga', unknownText: 'Mira la llista de lligues.', allLeagues: 'Totes les lligues',
    finalOpen: 'La disputen els dos primers de la taula.', table: 'Classificació', position: 'Posició', person: 'Competidor/a',
    played: ['Comb.', 'Combats'], rounds: ['Assal.', 'Assalts guanyats'], diff: ['Dif.', 'Diferència de punts'], points: ['A favor', 'Punts marcats'],
    toFinal: 'Va a la final', inFinal: 'En lloc de final',
    rule: 'S’ordena per assalts guanyats; amb empat, per diferència de punts, punts marcats, el combat entre ells i, finalment, decisió de l’organització.',
    bouts: 'Combats de la lliga', cross: 'Tots contra tots',
    crossNote: 'Files: blau. Columnes: vermell. Cada resultat es llegeix blau primer. «C. 14» és el número d’un combat pendent.',
    pending: (n) => `C. ${n}`, noFight: 'No disp.',
  },
  people: {
    title: 'Competidors', label: 'Nom, club o número', hint: 'Cerca el teu competidor', hintText: 'Escriu un nom, un club o el seu número.',
    none: 'No hi ha resultats', noneText: 'Revisa com està escrit o prova només amb el cognom.', clubs: 'Clubs', people: 'Competidors',
    found: (n) => n1(n, 'resultat', 'resultats'), more: (n) => `I ${n} més. Escriu alguna cosa més per veure’ls.`,
    unknown: 'No trobem aquest competidor', unknownText: 'Cerca’l pel nom o pel club.', search: 'Anar a la cerca',
    id: 'Número', next: 'El seu pròxim combat', before: (n) => (n === 1 ? 'combat abans del seu' : 'combats abans del seu'),
    isNext: 'És el següent', onMat: 'És al tatami', noNext: 'No té combats pendents', maybeFinal: 'Si queda entre els dos primers de la lliga, farà la final.',
    place: 'A la lliga', rank: (rank, of) => `${rank}${['r', 'n', 'r', 't'][rank - 1] ?? 'è'} de ${of}`, roundsWon: (n) => n1(n, 'assalt guanyat', 'assalts guanyats'), noRank: 'Encara sense classificació',
    coming: 'Pròxims combats', past: 'Combats disputats', share: 'Compartir', copied: 'Enllaç copiat', copyFailed: 'No s’ha pogut copiar. Copia l’adreça del navegador.',
  },
  stats: {
    title: 'Estadístiques', from: (n) => `De ${n1(n, 'combat', 'combats')} amb dades.`, what: 'Acció', given: 'Seves', received: 'Del rival',
    head: 'Puntades al cap', body: 'Puntades al tronc', punch: 'Cops de puny', penalties: 'Faltes',
  },
  club: {
    unknown: 'No trobem aquest club', unknownText: 'Cerca’l pel nom.', people: (n) => n1(n, 'competidor/a', 'competidors/es'),
    order: 'Primer qui combat abans.', before: 'abans', isNext: 'Següent', onMat: 'Al tatami', done: 'Sense combats pendents',
  },
};
const en: typeof es = {
  soon: {
    title: 'The draw is not out yet', when: 'It is published 2 or 3 days before the tournament.',
    bouts: 'The bouts of each tatami will appear here.', leagues: 'The leagues will appear here, with their table and final.',
    people: 'Here you will find each competitor and see when they fight.', club: 'The competitors of the club and their times will appear here.',
  },
  bouts: {
    title: 'Bouts', filter: 'Choose a tatami', all: 'All', next: 'Next', upcoming: 'After that',
    done: (n) => `Finished (${n})`, over: 'Tatami finished', unknown: 'There is no such tatami', unknownText: 'Choose one from the list.',
  },
  leagues: {
    title: 'Leagues', filter: 'Filter leagues', none: 'No league matches', noneText: 'Try the age, the weight or the name of the champion.',
    left: (n) => n1(n, 'bout to fight', 'bouts to fight'),
    champion: () => 'Champion', silver: 'Silver', bronze: 'Bronze',
    tie: 'Tie to be decided by the organisers', over: 'League finished',
    unknown: 'We cannot find that league', unknownText: 'See the list of leagues.', allLeagues: 'All the leagues',
    finalOpen: 'The first two of the table fight it.', table: 'Table', position: 'Place', person: 'Competitor',
    played: ['Bouts', 'Bouts fought'], rounds: ['Rds', 'Rounds won'], diff: ['Diff.', 'Point difference'], points: ['For', 'Points scored'],
    toFinal: 'Goes to the final', inFinal: 'In a final place',
    rule: 'Ordered by rounds won; when level, by point difference, points scored, the bout between them and, last, a decision of the organisers.',
    bouts: 'Bouts of the league', cross: 'Everybody against everybody',
    crossNote: 'Rows: blue. Columns: red. Each result reads blue first. “B. 14” is the number of a bout still to come.',
    pending: (n) => `B. ${n}`, noFight: 'Not fought',
  },
  people: {
    title: 'Competitors', label: 'Name, club or number', hint: 'Find your competitor', hintText: 'Type a name, a club or their number.',
    none: 'No results', noneText: 'Check the spelling or try the surname alone.', clubs: 'Clubs', people: 'Competitors',
    found: (n) => n1(n, 'result', 'results'), more: (n) => `And ${n} more. Type a bit more to see them.`,
    unknown: 'We cannot find that competitor', unknownText: 'Search by name or club.', search: 'Go to the search',
    id: 'Number', next: 'Next bout', before: (n) => (n === 1 ? 'bout before theirs' : 'bouts before theirs'),
    isNext: 'Next on the mat', onMat: 'On the mat now', noNext: 'No bouts left', maybeFinal: 'The first two of the league fight the final.',
    place: 'In the league', rank: (rank, of) => `${rank}${['st', 'nd', 'rd'][rank - 1] ?? 'th'} of ${of}`, roundsWon: (n) => n1(n, 'round won', 'rounds won'), noRank: 'No table yet',
    coming: 'Coming bouts', past: 'Past bouts', share: 'Share', copied: 'Link copied', copyFailed: 'Could not copy. Copy the address of the browser.',
  },
  stats: {
    title: 'Statistics', from: (n) => `From ${n1(n, 'bout', 'bouts')} with data.`, what: 'Action', given: 'Own', received: 'Rival',
    head: 'Kicks to the head', body: 'Kicks to the body', punch: 'Punches', penalties: 'Penalties',
  },
  club: {
    unknown: 'We cannot find that club', unknownText: 'Search it by name.', people: (n) => n1(n, 'competitor', 'competitors'),
    order: 'Who fights sooner comes first.', before: 'before', isNext: 'Next', onMat: 'On the mat', done: 'No bouts left',
  },
};
export const pageTexts = () => texts({ es, ca, en });
