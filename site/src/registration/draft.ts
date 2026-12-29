// The unfinished registration of a coach: what stays on the device, and the rules of one person. No screen, no network.
import type { ApiError, OwnCompetitor, Payment, RequestData, Responses } from '../../../shared/api.ts';
import { AGES, ageOf, seasonYear, type Age, type Belt, type EventConfig, type Level, type Sex, type Weight } from '../../../shared/model.ts';
import { plain } from '../../../shared/text.ts';
import { storageKey } from '../env.ts';

export type Step = 'club' | 'people' | 'review' | 'payment';
export interface Person {
  id: string; name: string; surname: string; sex: Sex | '';
  /** The birth date as typed, in three boxes. */
  day: string; month: string; year: string;
  weightId: string; belt: Belt | ''; level: Level | ''; licence: string; noMedals: boolean;
}
export interface NewClubForm { name: string; contact: string; phone: string; email: string }
/** A club that the script knows, after its phone was proved or after a registration. */
export interface Existing { name: string; token: string; competitors: OwnCompetitor[]; payment: Payment }
export type Request = RequestData<'club.register'>;
/** A registration that was sent and has no answer yet. It goes again exactly as it was, with the same key. */
export interface Pending { key: string; token?: string; request: Request }
export interface Draft {
  step: Step; mode: '' | 'new' | 'existing'; club: NewClubForm; existing: Existing | null;
  people: Person[]; form: Person; pending: Pending | null;
}

export const emptyPerson = (): Person => ({ id: '', name: '', surname: '', sex: '', day: '', month: '', year: '', weightId: '', belt: '', level: '', licence: '', noMedals: false });
export const emptyDraft = (): Draft => ({ step: 'club', mode: '', club: { name: '', contact: '', phone: '', email: '' }, existing: null, people: [], form: emptyPerson(), pending: null });

// ---------- the device ----------

export type Store = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;
const KEY = storageKey('registration');

export function loadDraft(store: Store): Draft {
  try {
    const saved = JSON.parse(store.getItem(KEY) ?? 'null') as Partial<Draft> | null;
    return { ...emptyDraft(), ...saved };
  } catch { return emptyDraft(); }
}
export function saveDraft(store: Store, draft: Draft): void {
  try { store.setItem(KEY, JSON.stringify(draft)); } catch { /* Private mode: it lasts while the page is open. */ }
}
export function clearDraft(store: Store): void {
  try { store.removeItem(KEY); } catch { /* Nothing was saved. */ }
}

// ---------- one person ----------

export type Rules = { config: Pick<EventConfig, 'date' | 'year' | 'ages'>; weights: readonly Weight[] };

/** "3", "5", "2014" is "2014-05-03". Null when it is not a day of the calendar. */
export function birthDate({ day, month, year }: Pick<Person, 'day' | 'month' | 'year'>): string | null {
  if (!/^\d{1,2}$/.test(day) || !/^\d{1,2}$/.test(month) || !/^(19|20)\d\d$/.test(year)) return null;
  const iso = `${year}-${month.padStart(2, '0')}-${day.padStart(2, '0')}`;
  const time = Date.parse(`${iso}T00:00:00Z`);
  return !Number.isNaN(time) && new Date(time).toISOString().startsWith(iso) ? iso : null;
}

const openWeightsOf = (age: Age, rules: Rules, sex: Person['sex'] = '') =>
  rules.config.ages[age].open ? rules.weights.filter((weight) => weight.age === age && weight.open && (sex === '' || weight.sex === sex)) : [];

/** The age category of the typed year, and whether people of it can enter. */
export function categoryOf(person: Pick<Person, 'year' | 'sex'>, rules: Rules): { age: Age; weights: Weight[] } | null {
  if (!/^(19|20)\d\d$/.test(person.year)) return null;
  const age = ageOf(`${person.year}-01-01`, rules.config);
  if (!age) return null;
  const weights = openWeightsOf(age, rules, person.sex);
  return weights.length > 0 ? { age, weights } : null;
}

/** The birth years of each open category, youngest first. */
export function openYears(rules: Rules): { age: Age; from: number; to: number }[] {
  const season = seasonYear(rules.config);
  return AGES.filter((age) => openWeightsOf(age, rules).length > 0)
    .map((age) => ({ age, from: season - rules.config.ages[age].maxAge, to: season - rules.config.ages[age].minAge }));
}

export type PersonErrors = Partial<Record<'name' | 'surname' | 'sex' | 'weightId' | 'belt' | 'level' | 'noMedals', 'required'> & { date: 'required' | 'date' | 'year' }>;

export function checkPerson(person: Person, rules: Rules): PersonErrors {
  const errors: PersonErrors = {};
  if (!person.name.trim()) errors.name = 'required';
  if (!person.surname.trim()) errors.surname = 'required';
  if (!person.sex) errors.sex = 'required';
  if (!person.day || !person.month || !person.year) errors.date = 'required';
  else if (!birthDate(person)) errors.date = 'date';
  else if (!categoryOf(person, rules)) errors.date = 'year';
  const category = categoryOf(person, rules);
  if (category && person.sex && !category.weights.some((weight) => weight.id === person.weightId)) errors.weightId = 'required';
  if (!person.belt) errors.belt = 'required';
  if (!person.level) errors.level = 'required';
  if (person.level === 'B' && !person.noMedals) errors.noMedals = 'required';
  return errors;
}

/** The person of the list with the same name and birth date, if there is one. */
export const sameAs = (person: Person, people: readonly Person[]): Person | undefined =>
  people.find((other) => other.id !== person.id && plain(`${other.name} ${other.surname}`) === plain(`${person.name} ${person.surname}`) && birthDate(other) === birthDate(person));

// ---------- the list ----------

/** Puts the form in the list, new or edited. The next one starts with the same level and sex. */
export function savePerson(draft: Draft, makeId: () => string = () => Math.random().toString(36).slice(2)): Draft {
  const { form } = draft;
  const people = form.id ? draft.people.map((person) => (person.id === form.id ? form : person)) : [...draft.people, { ...form, id: makeId() }];
  return { ...draft, people, form: { ...emptyPerson(), sex: form.sex, level: form.level } };
}

// ---------- sending ----------

export function startSend(draft: Draft, makeKey: () => string): Draft {
  if (draft.pending) return draft;
  const competitors = draft.people.map((person) => ({
    name: person.name, surname: person.surname, sex: person.sex as Sex, birthDate: birthDate(person)!, weightId: person.weightId,
    belt: person.belt, level: person.level as Level, licence: person.licence, noMedals: person.level === 'B' && person.noMedals,
  }));
  const token = draft.mode === 'existing' ? draft.existing?.token : undefined;
  return { ...draft, pending: { key: makeKey(), ...(token && { token }), request: { club: token ? null : draft.club, competitors, accepted: true } } };
}

/** The script saved it: the list and its birth dates leave the device. What to pay stays. */
export function answered(draft: Draft, answer: Responses['club.register'], weights: readonly Weight[] = []): Draft {
  const added = (draft.pending?.request.competitors ?? []).map(({ name, surname, weightId, level }) => ({ name, surname, level, weightLabel: weights.find((weight) => weight.id === weightId)?.label ?? weightId }));
  const before = draft.mode === 'existing' ? draft.existing?.competitors ?? [] : [];
  return { ...emptyDraft(), step: 'payment', mode: 'existing', existing: { name: answer.payment.clubName, token: answer.token, competitors: [...before, ...added], payment: answer.payment } };
}

/** No answer (null) or a busy script: it may be saved, so the same message must go again. A refusal saved nothing. */
export function failed(draft: Draft, error: ApiError | null): Draft {
  return !error || error.code === 'busy' || error.code === 'internal' ? draft : { ...draft, pending: null };
}
