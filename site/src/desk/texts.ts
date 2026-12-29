import { texts } from '../ui/i18n.ts';

const es = {
  title: 'Mesa',
  change: 'Cambiar de tatami', print: 'Imprimir la lista', leave: 'Salir',
  start: 'Empezar', enter: 'Poner resultado', edit: 'Corregir', waiting: 'Espera a los finalistas', walkover: 'No se disputa',
  head: { number: 'N.º', blue: 'Azul', red: 'Rojo', state: 'Estado' },
  pending: 'Sin enviar', saving: 'Enviando', saved: 'Guardado',
  form: {
    title: (n: number) => `Resultado del combate ${n}`, points: (side: string, round: number) => `Puntos de ${side}, asalto ${round}`,
    level: 'Empate a puntos: ¿quién gana el asalto?', wins: (side: string) => `Gana ${side}`, other: 'Ganó el otro (descalificación o retirada)', byPoints: 'Gana quien tiene más puntos',
    missing: 'Escribe los puntos de los dos lados.', third: 'Van 1-1: falta el tercer asalto.',
    winner: (side: string, name: string, score: string) => `Gana ${side}, ${name}, ${score}`, draw: 'Empate, 1-1',
    save: 'Guardar y pasar al siguiente', cancel: 'Volver a la lista', notStarted: 'Todavía no ha empezado: quitar «En curso»',
    csv: 'Usar los archivos del marcador (CSV)',
  },
};
const ca: typeof es = {
  title: 'Taula',
  change: 'Canvia de tatami', print: 'Imprimeix la llista', leave: 'Surt',
  start: 'Comença', enter: 'Posa el resultat', edit: 'Corregeix', waiting: 'Espera els finalistes', walkover: 'No es disputa',
  head: { number: 'Núm.', blue: 'Blau', red: 'Vermell', state: 'Estat' },
  pending: 'Sense enviar', saving: 'Enviant', saved: 'Desat',
  form: {
    title: (n) => `Resultat del combat ${n}`, points: (side, round) => `Punts de ${side}, assalt ${round}`,
    level: 'Empat a punts: qui guanya l’assalt?', wins: (side) => `Guanya ${side}`, other: 'Va guanyar l’altre (desqualificació o retirada)', byPoints: 'Guanya qui té més punts',
    missing: 'Escriu els punts dels dos costats.', third: 'Van 1-1: falta el tercer assalt.',
    winner: (side, name, score) => `Guanya ${side}, ${name}, ${score}`, draw: 'Empat, 1-1',
    save: 'Desa i passa al següent', cancel: 'Torna a la llista', notStarted: 'Encara no ha començat: treu «En curs»',
    csv: 'Fes servir els fitxers del marcador (CSV)',
  },
};
export const deskTexts = () => texts({ es, ca });
