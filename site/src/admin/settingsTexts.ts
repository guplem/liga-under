// The settings of the panel. In Spanish they have the same words as the rows of the Sheet; here is the Catalan.
import { AGES } from '../../../shared/model.ts';
import type { ConfigRow } from '../../../shared/tabs.ts';
import type { Language } from '../ui/i18n.ts';

export const GROUPS = {
  event: ['name', 'edition', 'date', 'place', 'address', 'mapUrl', 'instagram', 'sponsors', 'notice'],
  contact: ['contactName', 'contactPhone', 'contactEmail'],
  money: ['price', 'account', 'holder'],
  entry: ['year', 'registrationCloses', 'restTarget'],
  ages: AGES.flatMap((age) => ['minAge', 'maxAge', 'open', 'boutsPerHour'].map((part) => `${part}_${age}`)),
};
export const SETTING_KEYS: string[] = Object.values(GROUPS).flat();

type Text = { label: string; note: string };
const of = (label: string, note = ''): Text => ({ label, note });

const AGE_WORDS = { P: 'Precadet', C: 'Cadet', J: 'Júnior', S: 'Sènior' };
const ca: Record<string, Text> = {
  name: of('Nom de la competició'),
  edition: of('Edició'),
  date: of('Data', 'Per exemple, 2027-06-26. Buida: el web diu «per anunciar».'),
  place: of('Lloc', 'Nom del pavelló i ciutat.'),
  address: of('Adreça'),
  mapUrl: of('Enllaç del mapa', 'Ha de començar per https://'),
  instagram: of('Instagram', 'Sense l’arrova.'),
  contactName: of('Contacte: nom', 'Es veu al web.'),
  contactPhone: of('Contacte: WhatsApp', 'Es veu al web.'),
  contactEmail: of('Contacte: correu', 'Es veu al web.'),
  sponsors: of('Patrocinadors', 'Separats per comes.'),
  notice: of('Avís', 'Un text curt a la portada. Buit: no es veu.'),
  price: of('Preu per persona (€)'),
  account: of('Compte bancari (IBAN)', 'Només el veu un club quan acaba la seva inscripció.'),
  holder: of('Titular del compte'),
  year: of('Any de la competició', 'Decideix les edats mentre no hi hagi data.'),
  registrationCloses: of('Últim dia d’inscripció', 'Només informa. La inscripció es tanca a mà.'),
  restTarget: of('Combats de descans desitjats'),
  ...Object.fromEntries(AGES.flatMap((age) => [
    [`minAge_${age}`, of(`${AGE_WORDS[age]}: edat mínima`, 'Per any de naixement.')],
    [`maxAge_${age}`, of(`${AGE_WORDS[age]}: edat màxima`, 'Per any de naixement.')],
    [`open_${age}`, of(`${AGE_WORDS[age]}: inscripció oberta`, 'sí o no.')],
    [`boutsPerHour_${age}`, of(`${AGE_WORDS[age]}: combats per hora`, 'Per calcular les hores de cada tatami.')],
  ])),
};

export const settingText = (row: ConfigRow, language: Language): Text => (language === 'ca' && ca[row.key]) || row;
