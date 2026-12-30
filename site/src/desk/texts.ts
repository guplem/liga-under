import { texts } from '../ui/i18n.ts';

const es = {
  title: 'Mesa',
  change: 'Cambiar de tatami', print: 'Imprimir la lista', leave: 'Salir',
  start: 'Empezar', enter: 'Poner resultado', edit: 'Corregir', waiting: 'Espera a los finalistas', walkover: 'No se disputa', fought: 'Sí se ha disputado', decide: 'Decidir',
  head: { number: 'N.º', blue: 'Azul', red: 'Rojo', state: 'Estado' },
  pending: 'Sin enviar', saving: 'Enviando', saved: 'Guardado', problem: 'Hay que decidir',
  login: {
    title: 'Mesa de árbitros', password: 'Contraseña de las mesas', help: 'Te la da el organizador. Es la misma para todas las mesas.', show: 'Ver la contraseña', enter: 'Entrar', entering: 'Entrando',
    again: 'Escribe otra vez la contraseña', againHelp: 'La sesión ha terminado. Puedes seguir trabajando: los resultados se guardan en este aparato y se envían cuando entres.',
    bad: 'La contraseña no es correcta. Mira las mayúsculas y prueba otra vez.', closed: 'Las mesas están cerradas. Pide al organizador que las abra en su panel.',
    noAnswer: 'No hay respuesta. Comprueba internet y pulsa «Entrar» otra vez.', failed: 'Algo ha fallado. Prueba otra vez. Si se repite, avisa al organizador.',
    wait: (seconds: number) => `Demasiados intentos. Se prueba otra vez solo en ${seconds} s.`, busy: 'Hay muchas mesas entrando a la vez. Se prueba otra vez solo.',
  },
  tatamis: {
    title: '¿En qué tatami estás?', now: (n: number) => `En curso: combate ${n}`, next: (n: number) => `Siguiente: combate ${n}`, done: 'Ha terminado', left: (n: number) => (n === 1 ? 'Queda 1 combate' : `Quedan ${n} combates`),
    none: 'El sorteo todavía no está publicado', noneHelp: 'Cuando el organizador lo publique, los tatamis aparecen aquí solos. No hace falta recargar la página.',
    noData: 'No se pueden leer los combates', noDataHelp: 'Comprueba internet. La página lo intenta sola cada pocos segundos.',
  },
  line: {
    results: (n: number) => (n === 1 ? '1 resultado sin enviar' : `${n} resultados sin enviar`), changes: (n: number) => (n === 1 ? '1 cambio sin enviar' : `${n} cambios sin enviar`),
    safe: 'Todo está guardado en este aparato y se envía solo.', unsafe: 'Este aparato no tiene espacio: no cierres esta página hasta que se envíe.', now: 'Enviar ahora',
    decide: (n: number) => (n === 1 ? '1 combate necesita que decidas' : `${n} combates necesitan que decidas`), see: 'Ver', password: 'Falta la contraseña para enviar.', write: 'Escribirla',
  },
  problems: {
    conflict: (n: number) => `Combate ${n}: hay otro resultado`, conflictHelp: 'Alguien ha guardado otro resultado para este combate. Compara los dos y elige el bueno.',
    other: 'El que ya está guardado', at: (time: string) => `Guardado a las ${time}`, mine: 'El tuyo', wrote: (time: string) => `Escrito a las ${time}`, none: 'Sin resultado', keepOther: 'Dejar el guardado', saveMine: 'Guardar el mío',
    rivals: (n: number) => `Combate ${n}: los competidores han cambiado`, rivalsHelp: 'Tu resultado era para otras personas. Comprueba quién ha peleado antes de guardarlo.', check: 'Revisar mi resultado', forget: 'No guardar mi resultado',
    refused: (n: number) => `Combate ${n}: no se ha podido guardar`, files: (n: number) => `Combate ${n}: no se ha guardado la copia de los archivos`,
    reasons: {
      'finalists-unknown': 'Todavía no se sabe quién está en esta final. Mira si falta algún combate de su liga y envíalo otra vez.', 'invalid-result': 'El resultado no está completo. Corrígelo y guárdalo otra vez.',
      'not-published': 'El sorteo no está publicado ahora. Avisa al organizador y envíalo otra vez.', 'not-found': 'Este combate ya no existe en el sorteo. Avisa al organizador.',
    } as Record<string, string>,
    reason: 'El servidor no lo ha aceptado. Prueba a enviarlo otra vez. Si se repite, avisa al organizador.', filesReason: 'El resultado no se pierde: los archivos son solo una copia.',
    retry: 'Enviar otra vez', drop: 'Borrar', sure: 'Pulsa otra vez para borrar', back: 'Volver a la lista',
  },
  form: {
    title: (n: number) => `Resultado del combate ${n}`, points: (side: string, round: number) => `Puntos de ${side}, asalto ${round}`,
    level: 'Empate a puntos: ¿quién gana el asalto?', wins: (side: string) => `Gana ${side}`, other: 'Ganó el otro (descalificación o retirada)', byPoints: 'Gana quien tiene más puntos',
    doubt: 'El marcador lo dejó en empate, pero los puntos son distintos. ¿Quién ganó el asalto?', undecided: (round: number) => `Falta decir quién ganó el asalto ${round}.`,
    missing: 'Escribe los puntos de los dos lados.', third: 'Van 1-1: falta el tercer asalto.',
    winner: (side: string, name: string, score: string) => `Gana ${side}, ${name}, ${score}`, draw: 'Empate, 1-1',
    save: 'Guardar y pasar al siguiente', cancel: 'Volver a la lista', notStarted: 'Todavía no ha empezado: quitar «En curso»',
  },
  csv: {
    choose: 'Usar los archivos del marcador (CSV)', drop: 'o arrástralos aquí, los dos juntos', remove: 'Quitar los archivos',
    read: 'Archivos leídos. Comprueba los puntos y guarda.', swapped: 'En los archivos, azul y rojo están al revés.', turn: 'Girar los lados', turned: 'Lados girados. Comprueba los puntos y guarda.',
    different: (blue: string, red: string) => `Los nombres no son los de este combate. En los archivos: azul ${blue}, rojo ${red}. ¿Son los archivos buenos?`,
    unknown: 'Los archivos no dicen los nombres. Comprueba que son de este combate.', third: 'Los archivos tienen un tercer asalto. En la liga solo cuentan dos.', events: 'Falta el final de algún asalto. Comprueba los puntos.',
    doubt: 'Archivos leídos. En algún asalto no está claro quién ganó: elígelo abajo y guarda.',
    noItems: 'Falta el otro archivo, el que termina en «matchLogItems». Añádelo o escribe los puntos a mano.', noLog: 'Falta el otro archivo, el que termina en «matchLog». Añádelo o escribe los puntos a mano.',
    mixed: 'Estos archivos no son del mismo combate. Elige otra vez los dos, o escribe los puntos a mano.', empty: 'El archivo está vacío. Escribe los puntos a mano.',
    unreadable: 'No se han podido leer, pero no pasa nada: hay una copia guardada. Escribe los puntos a mano.', tooBig: 'Estos archivos no parecen del marcador. Escribe los puntos a mano.',
  },
  sheet: {
    boxes: 'Azul a la izquierda, rojo a la derecha. Con empate a puntos, rodea al que gana el asalto. El tercer asalto es solo para las finales con 1-1.', wins: 'Gana', waiting: 'Finalistas',
  },
};
const ca: typeof es = {
  title: 'Taula',
  change: 'Canvia de tatami', print: 'Imprimeix la llista', leave: 'Surt',
  start: 'Comença', enter: 'Posa el resultat', edit: 'Corregeix', waiting: 'Espera els finalistes', walkover: 'No es disputa', fought: 'Sí que s’ha disputat', decide: 'Decideix',
  head: { number: 'Núm.', blue: 'Blau', red: 'Vermell', state: 'Estat' },
  pending: 'Sense enviar', saving: 'Enviant', saved: 'Desat', problem: 'Cal decidir',
  login: {
    title: 'Taula d’àrbitres', password: 'Contrasenya de les taules', help: 'Te la dona l’organitzador. És la mateixa per a totes les taules.', show: 'Mostra la contrasenya', enter: 'Entra', entering: 'Entrant',
    again: 'Torna a escriure la contrasenya', againHelp: 'La sessió s’ha acabat. Pots continuar treballant: els resultats es desen en aquest aparell i s’envien quan entris.',
    bad: 'La contrasenya no és correcta. Mira les majúscules i torna-ho a provar.', closed: 'Les taules estan tancades. Demana a l’organitzador que les obri al seu tauler.',
    noAnswer: 'No hi ha resposta. Comprova internet i prem «Entra» una altra vegada.', failed: 'Alguna cosa ha fallat. Torna-ho a provar. Si es repeteix, avisa l’organitzador.',
    wait: (seconds) => `Massa intents. Es torna a provar sol d’aquí a ${seconds} s.`, busy: 'Hi ha moltes taules entrant alhora. Es torna a provar sol.',
  },
  tatamis: {
    title: 'A quin tatami ets?', now: (n) => `En curs: combat ${n}`, next: (n) => `Següent: combat ${n}`, done: 'Ha acabat', left: (n) => (n === 1 ? 'Queda 1 combat' : `Queden ${n} combats`),
    none: 'El sorteig encara no està publicat', noneHelp: 'Quan l’organitzador el publiqui, els tatamis apareixeran aquí sols. No cal tornar a carregar la pàgina.',
    noData: 'No es poden llegir els combats', noDataHelp: 'Comprova internet. La pàgina ho intenta sola cada pocs segons.',
  },
  line: {
    results: (n) => (n === 1 ? '1 resultat sense enviar' : `${n} resultats sense enviar`), changes: (n) => (n === 1 ? '1 canvi sense enviar' : `${n} canvis sense enviar`),
    safe: 'Tot està desat en aquest aparell i s’envia sol.', unsafe: 'Aquest aparell no té espai: no tanquis aquesta pàgina fins que s’enviï.', now: 'Envia ara',
    decide: (n) => (n === 1 ? '1 combat necessita que decideixis' : `${n} combats necessiten que decideixis`), see: 'Mostra', password: 'Falta la contrasenya per enviar.', write: 'Escriu-la',
  },
  problems: {
    conflict: (n) => `Combat ${n}: hi ha un altre resultat`, conflictHelp: 'Algú ha desat un altre resultat per a aquest combat. Compara’ls i tria el bo.',
    other: 'El que ja està desat', at: (time) => `Desat a les ${time}`, mine: 'El teu', wrote: (time) => `Escrit a les ${time}`, none: 'Sense resultat', keepOther: 'Deixa el desat', saveMine: 'Desa el meu',
    rivals: (n) => `Combat ${n}: els competidors han canviat`, rivalsHelp: 'El teu resultat era per a altres persones. Comprova qui ha combatut abans de desar-lo.', check: 'Revisa el meu resultat', forget: 'No desis el meu resultat',
    refused: (n) => `Combat ${n}: no s’ha pogut desar`, files: (n) => `Combat ${n}: no s’ha desat la còpia dels fitxers`,
    reasons: {
      'finalists-unknown': 'Encara no se sap qui és en aquesta final. Mira si falta algun combat de la seva lliga i torna-ho a enviar.', 'invalid-result': 'El resultat no està complet. Corregeix-lo i torna’l a desar.',
      'not-published': 'El sorteig no està publicat ara. Avisa l’organitzador i torna-ho a enviar.', 'not-found': 'Aquest combat ja no existeix al sorteig. Avisa l’organitzador.',
    },
    reason: 'El servidor no l’ha acceptat. Prova d’enviar-lo una altra vegada. Si es repeteix, avisa l’organitzador.', filesReason: 'El resultat no es perd: els fitxers són només una còpia.',
    retry: 'Torna a enviar', drop: 'Esborra', sure: 'Prem una altra vegada per esborrar', back: 'Torna a la llista',
  },
  form: {
    title: (n) => `Resultat del combat ${n}`, points: (side, round) => `Punts de ${side}, assalt ${round}`,
    level: 'Empat a punts: qui guanya l’assalt?', wins: (side) => `Guanya ${side}`, other: 'Va guanyar l’altre (desqualificació o retirada)', byPoints: 'Guanya qui té més punts',
    doubt: 'El marcador el va deixar en empat, però els punts són diferents. Qui va guanyar l’assalt?', undecided: (round) => `Falta dir qui va guanyar l’assalt ${round}.`,
    missing: 'Escriu els punts dels dos costats.', third: 'Van 1-1: falta el tercer assalt.',
    winner: (side, name, score) => `Guanya ${side}, ${name}, ${score}`, draw: 'Empat, 1-1',
    save: 'Desa i passa al següent', cancel: 'Torna a la llista', notStarted: 'Encara no ha començat: treu «En curs»',
  },
  csv: {
    choose: 'Fes servir els fitxers del marcador (CSV)', drop: 'o arrossega’ls aquí, tots dos junts', remove: 'Treu els fitxers',
    read: 'Fitxers llegits. Comprova els punts i desa.', swapped: 'Als fitxers, blau i vermell estan al revés.', turn: 'Gira els costats', turned: 'Costats girats. Comprova els punts i desa.',
    different: (blue, red) => `Els noms no són els d’aquest combat. Als fitxers: blau ${blue}, vermell ${red}. Són els fitxers bons?`,
    unknown: 'Els fitxers no diuen els noms. Comprova que són d’aquest combat.', third: 'Els fitxers tenen un tercer assalt. A la lliga només en compten dos.', events: 'Falta el final d’algun assalt. Comprova els punts.',
    doubt: 'Fitxers llegits. En algun assalt no queda clar qui va guanyar: tria-ho a sota i desa.',
    noItems: 'Falta l’altre fitxer, el que acaba en «matchLogItems». Afegeix-lo o escriu els punts a mà.', noLog: 'Falta l’altre fitxer, el que acaba en «matchLog». Afegeix-lo o escriu els punts a mà.',
    mixed: 'Aquests fitxers no són del mateix combat. Torna a triar els dos, o escriu els punts a mà.', empty: 'El fitxer està buit. Escriu els punts a mà.',
    unreadable: 'No s’han pogut llegir, però no passa res: n’hi ha una còpia desada. Escriu els punts a mà.', tooBig: 'Aquests fitxers no semblen del marcador. Escriu els punts a mà.',
  },
  sheet: {
    boxes: 'Blau a l’esquerra, vermell a la dreta. Amb empat a punts, encercla qui guanya l’assalt. El tercer assalt és només per a les finals amb 1-1.', wins: 'Guanya', waiting: 'Finalistes',
  },
};
export const deskTexts = () => texts({ es, ca });
