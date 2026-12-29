// Every answer of the script that is not "done", as a sentence that says what to do.
import type { ErrorCode, RefusalReason } from '../../../shared/api.ts';
import { NoAnswer, ScriptError } from '../data/script.ts';
import { texts } from '../ui/i18n.ts';

type Codes = Exclude<ErrorCode, 'wait' | 'refused'>;
const es = {
  noAnswer: 'No ha llegado respuesta: no se sabe si se ha guardado. Mira cómo ha quedado y, si falta, hazlo otra vez.',
  unknown: 'Algo ha fallado. Vuelve a cargar la página y prueba otra vez.',
  wait: (s: number) => `Demasiados intentos. Espera ${s} segundos.`,
  codes: {
    'bad-request': 'Hay un dato que no es válido. Revisa lo que has escrito (nombres, fechas, teléfono y correo).',
    internal: 'El programa de Google ha fallado. Espera un minuto y prueba otra vez.',
    busy: 'Se está guardando otra cosa ahora mismo. Espera unos segundos y prueba otra vez.',
    'bad-password': 'La contraseña no es correcta.',
    session: 'La sesión ha terminado. Escribe la contraseña otra vez.',
    closed: 'Ahora está cerrado.',
    'not-found': 'Eso ya no existe: quizá alguien lo ha borrado. Vuelve a cargar la página.',
    conflict: 'Alguien lo ha cambiado antes que tú. Ya tienes los datos de ahora: revísalos y repite tu cambio.',
  } as Record<Codes, string>,
  reasons: {
    'missing-config': 'Falta rellenar en Ajustes',
    'not-published': 'El sorteo todavía no está publicado. Publícalo primero en Ligas.',
    'club-has-competitors': 'El club todavía tiene competidores. Bórralos o pásalos a otro club primero.',
    'has-bouts': 'Ya tiene combates en el sorteo. Cambia antes el sorteo en Ligas, o márcalo como ausente en Día del evento.',
    'has-results': 'Ya hay combates disputados: el cambio necesita tu confirmación.',
    'real-data': 'Aquí hay inscripciones reales: los datos de prueba no se pueden usar.',
    'only-test': 'Esto solo se puede hacer en el entorno de pruebas.',
    'changed-after': 'No se puede deshacer: esos datos han vuelto a cambiar después. Corrígelos a mano.',
    'finalists-unknown': 'Todavía no se sabe quién disputa la final. Termina la liga o resuelve el empate.',
    'invalid-result': 'El resultado no es válido. Revisa los puntos y el ganador de cada asalto.',
    duplicate: 'Eso ya está guardado. Borra los datos de prueba antes de volver a rellenar.',
    'closed-weight': 'Ese peso está cerrado. Elige otro o ábrelo en la hoja privada.',
    'wrong-age': 'La fecha de nacimiento no corresponde a la edad de ese peso.',
    'needs-declaration': 'El nivel B necesita la declaración de que no tiene medallas.',
    'too-few': 'Hay ligas con menos de 2 personas. Júntalas con otra en Ligas',
    'broken-plan': 'El reparto de tatamis no cumple las reglas. Vuelve a generarlo en Tatamis',
    'cannot-undo': 'Ese cambio no se puede deshacer. Corrígelo a mano.',
    'bad-config': 'Hay valores que no son válidos. Corrígelos',
    'needs-archive': 'Primero guarda la copia de archivo, y después borra los datos.',
    'test-data': 'Todavía hay datos de prueba. Bórralos primero en Ajustes: después de la primera inscripción real ya no se podrán borrar.',
    'registration-open': 'La inscripción está abierta. Ciérrala antes de añadir datos de prueba.',
  } as Record<RefusalReason, string>,
};
const ca: typeof es = {
  noAnswer: 'No ha arribat resposta: no se sap si s’ha desat. Mira com ha quedat i, si falta, torna-ho a fer.',
  unknown: 'Alguna cosa ha fallat. Torna a carregar la pàgina i prova-ho un altre cop.',
  wait: (s) => `Massa intents. Espera ${s} segons.`,
  codes: {
    'bad-request': 'Hi ha una dada que no és vàlida. Revisa el que has escrit (noms, dates, telèfon i correu).',
    internal: 'El programa de Google ha fallat. Espera un minut i torna-ho a provar.',
    busy: 'Ara mateix s’està desant una altra cosa. Espera uns segons i torna-ho a provar.',
    'bad-password': 'La contrasenya no és correcta.',
    session: 'La sessió ha acabat. Escriu la contrasenya un altre cop.',
    closed: 'Ara està tancat.',
    'not-found': 'Això ja no existeix: potser algú ho ha esborrat. Torna a carregar la pàgina.',
    conflict: 'Algú ho ha canviat abans que tu. Ja tens les dades d’ara: revisa-les i repeteix el canvi.',
  },
  reasons: {
    'missing-config': 'Falta omplir a Configuració',
    'not-published': 'El sorteig encara no està publicat. Publica’l primer a Lligues.',
    'club-has-competitors': 'El club encara té competidors. Esborra’ls o passa’ls a un altre club primer.',
    'has-bouts': 'Ja té combats al sorteig. Canvia abans el sorteig a Lligues, o marca’l com a absent a Dia de la competició.',
    'has-results': 'Ja hi ha combats disputats: el canvi necessita la teva confirmació.',
    'real-data': 'Aquí hi ha inscripcions reals: les dades de prova no es poden fer servir.',
    'only-test': 'Això només es pot fer a l’entorn de proves.',
    'changed-after': 'No es pot desfer: aquestes dades han tornat a canviar després. Corregeix-les a mà.',
    'finalists-unknown': 'Encara no se sap qui disputa la final. Acaba la lliga o resol l’empat.',
    'invalid-result': 'El resultat no és vàlid. Revisa els punts i el guanyador de cada assalt.',
    duplicate: 'Això ja està desat. Esborra les dades de prova abans de tornar a omplir.',
    'closed-weight': 'Aquest pes està tancat. Tria’n un altre o obre’l al full privat.',
    'wrong-age': 'La data de naixement no correspon a l’edat d’aquest pes.',
    'needs-declaration': 'El nivell B necessita la declaració que no té medalles.',
    'too-few': 'Hi ha lligues amb menys de 2 persones. Ajunta-les amb una altra a Lligues',
    'broken-plan': 'El repartiment de tatamis no compleix les regles. Torna’l a generar a Tatamis',
    'cannot-undo': 'Aquest canvi no es pot desfer. Corregeix-lo a mà.',
    'bad-config': 'Hi ha valors que no són vàlids. Corregeix-los',
    'needs-archive': 'Primer desa la còpia d’arxiu, i després esborra les dades.',
    'test-data': 'Encara hi ha dades de prova. Esborra-les primer a Configuració: després de la primera inscripció real ja no es podran esborrar.',
    'registration-open': 'La inscripció és oberta. Tanca-la abans d’afegir dades de prova.',
  },
};

/** The details of these reasons are words for Steve. Those of the others are ids. */
const NAMED: RefusalReason[] = ['missing-config', 'bad-config', 'too-few', 'broken-plan'];

export function explain(error: unknown): string {
  const t = texts({ es, ca });
  if (error instanceof NoAnswer) return t.noAnswer;
  if (!(error instanceof ScriptError)) return t.unknown;
  const { code, reason, seconds, details } = error.error;
  if (code === 'wait') return t.wait(seconds ?? 1);
  if (code !== 'refused') return t.codes[code] ?? t.unknown;
  if (!reason) return t.unknown;
  const sentence = t.reasons[reason];
  return NAMED.includes(reason) && details?.length ? `${sentence.replace(/\.$/, '')}: ${details.join('; ')}.` : sentence;
}
