// Step 2: one competitor after another, with the list below.
import { useState } from 'preact/hooks';
import { BELTS, fullName } from '../../../shared/model.ts';
import { Icon } from '../ui/Icon.tsx';
import { words } from '../ui/words.ts';
import { birthDate, categoryOf, checkPerson, emptyPerson, openYears, sameAs, savePerson, type Draft, type Person, type PersonErrors, type Rules } from './draft.ts';
import { Choice, Field, focusFirstError } from './parts.tsx';
import { registrationTexts } from './texts.ts';

const focusOn = (id: string) => setTimeout(() => document.getElementById(id)?.focus(), 50);

export const weightLabel = (person: Person, rules: Rules): string => {
  const weight = rules.weights.find((item) => item.id === person.weightId);
  return weight ? `${words().ages[weight.age]} ${weight.label} kg` : '';
};

export function People({ draft, rules, set }: { draft: Draft; rules: Rules; set(next: Draft): void }) {
  const t = registrationTexts();
  const w = words();
  const { form, people } = draft;
  const [tried, setTried] = useState(false);
  const [warned, setWarned] = useState('');
  const [done, setDone] = useState('');
  const [listError, setListError] = useState(false);
  const change = (more: Partial<Person>) => { setDone(''); set({ ...draft, form: { ...form, ...more } }); };

  const errors: PersonErrors = tried ? checkPerson(form, rules) : {};
  const category = categoryOf(form, rules);
  const yearClosed = /^(19|20)\d\d$/.test(form.year) && !category;
  const twin = sameAs(form, people);
  const signature = `${form.name} ${form.surname} ${birthDate(form)}`;
  const dirty = form.id !== '' || form.name.trim() !== '' || form.surname.trim() !== '';

  /** The draft with the form in the list, or null when something is wrong or needs a second press. */
  const save = (): Draft | null => {
    setTried(true);
    if (Object.keys(checkPerson(form, rules)).length > 0) { focusFirstError(); return null; }
    if (twin && warned !== signature) { setWarned(signature); focusOn('person-same'); return null; }
    setTried(false);
    setWarned('');
    setListError(false);
    setDone(fullName(form));
    return savePerson(draft);
  };
  const submit = (event: Event) => {
    event.preventDefault();
    const next = save();
    if (next) { set(next); focusOn('person-name'); }
  };
  const review = () => {
    const next = dirty ? save() : draft;
    if (!next) return;
    if (next.people.length === 0) { setListError(true); return; }
    set({ ...next, step: 'review' });
  };
  const edit = (person: Person) => { setTried(false); setDone(''); set({ ...draft, form: person }); focusOn('person-name'); };
  const cancel = () => { setTried(false); set({ ...draft, form: emptyPerson() }); };
  const remove = (person: Person) => {
    if (!confirm(t.removeAsk(fullName(person)))) return;
    set({ ...draft, people: people.filter((other) => other.id !== person.id), form: form.id === person.id ? emptyPerson() : form });
  };
  const years = openYears(rules).map((item) => t.years(w.ages[item.age], item.from, item.to)).join('; ');
  const dateError = errors.date && { required: t.required, date: t.errDate, year: t.errYear }[errors.date];
  const box = (key: 'day' | 'month' | 'year', label: string, length: number) => (
    <Field id={`person-${key}`} label={label} inputMode="numeric" autocomplete="off" maxLength={length} value={form[key]} aria-invalid={dateError ? true : undefined}
      onInput={(event) => change({ [key]: event.currentTarget.value.replace(/\D/g, '') })} />
  );

  return (
    <>
      <form class="stack panel" onSubmit={submit} noValidate>
        <h2>{form.id ? t.editPerson : t.newPerson}</h2>
        {done && <p class="note note--ok" role="status">{t.saved(done)}</p>}
        <div class="fields">
          <Field id="person-name" label={t.name} autocomplete="off" maxLength={60} value={form.name} error={errors.name && t.required} onInput={(event) => change({ name: event.currentTarget.value })} />
          <Field id="person-surname" label={t.surname} autocomplete="off" maxLength={80} value={form.surname} error={errors.surname && t.required} onInput={(event) => change({ surname: event.currentTarget.value })} />
        </div>
        <Choice name="sex" legend={t.sex} value={form.sex} error={errors.sex && t.required} options={[['F', t.female], ['M', t.male]]} onChoose={(sex) => change({ sex: sex as Person['sex'] })} />
        <fieldset class="reg-set">
          <legend class="legend">{t.birth}</legend>
          <div class="reg-date">{box('day', t.day, 2)}{box('month', t.month, 2)}{box('year', t.year, 4)}</div>
          {dateError && !yearClosed && <span class="field__error">{dateError}</span>}
          {category && <p class="note note--ok" role="status">{t.category(w.ages[category.age], form.year)}</p>}
          {yearClosed && <p class={`note ${dateError ? 'note--error' : 'note--warn'}`} role="status">{t.yearsClosed(form.year, years)}</p>}
        </fieldset>
        {category && form.sex ? (
          <Choice name="weight" legend={`${t.weight} (kg)`} value={form.weightId} error={errors.weightId && t.errWeight} options={category.weights.map((weight) => [weight.id, weight.label] as const)} onChoose={(weightId) => change({ weightId })} />
        ) : <p class="muted">{t.weightWait}</p>}
        <div class="field">
          <label for="person-belt">{t.belt}</label>
          <select id="person-belt" value={form.belt} aria-invalid={errors.belt ? true : undefined} onChange={(event) => change({ belt: event.currentTarget.value as Person['belt'] })}>
            <option value="">{t.beltChoose}</option>
            {BELTS.map((belt) => <option key={belt} value={belt}>{t.belts[belt]}</option>)}
          </select>
          {errors.belt && <span class="field__error">{t.required}</span>}
        </div>
        <Choice name="level" legend={t.level} value={form.level} error={errors.level && t.required} options={[['A', 'A'], ['B', 'B']]} onChoose={(level) => change({ level: level as Person['level'], noMedals: false })}>
          <p class="field__help">{t.levelA}<br />{t.levelB}</p>
        </Choice>
        {form.level === 'B' && (
          <div>
            <label class="check"><input type="checkbox" checked={form.noMedals} aria-invalid={errors.noMedals ? true : undefined} onChange={(event) => change({ noMedals: event.currentTarget.checked })} /><span>{t.declare}</span></label>
            {errors.noMedals && <span class="field__error">{t.errDeclare}</span>}
          </div>
        )}
        <Field id="person-licence" label={t.licence} autocomplete="off" maxLength={40} value={form.licence} onInput={(event) => change({ licence: event.currentTarget.value })} />
        {twin && warned === signature && <p class="note note--warn" role="alert" tabIndex={-1} id="person-same">{t.same(fullName(twin))}</p>}
        <div class="row">
          <button type="submit" class="button">{form.id ? t.saveChange : t.saveMore}</button>
          {form.id && <button type="button" class="link-button" onClick={cancel}>{t.cancel}</button>}
        </div>
      </form>

      <section class="stack">
        <h2>{t.list(people.length)}</h2>
        {people.length === 0 ? <div class="empty"><strong>{t.listEmpty}</strong>{t.listEmptyText}</div> : (
          <ul class="reg-list">
            {people.map((person) => (
              <li key={person.id}>
                <span>
                  <strong>{fullName(person)}</strong>{' '}
                  <span class="muted">{weightLabel(person, rules)} · {t.levelShort(person.level)}</span>
                  {Object.keys(checkPerson(person, rules)).length > 0 && <span class="field__error reg-block">{t.fix}</span>}
                </span>
                <span class="row">
                  <button type="button" class="link-button" onClick={() => edit(person)}><Icon name="edit" />{t.edit}<span class="hidden-text"> {fullName(person)}</span></button>
                  <button type="button" class="link-button" onClick={() => remove(person)}><Icon name="cross" />{t.remove}<span class="hidden-text"> {fullName(person)}</span></button>
                </span>
              </li>
            ))}
          </ul>
        )}
        {listError && <p class="field__error" role="alert">{t.errEmpty}</p>}
        <button type="button" class="button button--second" onClick={review}>{t.toReview}<Icon name="next" /></button>
      </section>
    </>
  );
}
