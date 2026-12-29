// Step 3: everything, the total, the conditions, and the one message that registers.
import { useState } from 'preact/hooks';
import type { ApiError, Responses } from '../../../shared/api.ts';
import { fullName } from '../../../shared/model.ts';
import { ROOT } from '../env.ts';
import { euros, longDate } from '../ui/i18n.ts';
import { birthDate, checkPerson, type Draft, type Rules } from './draft.ts';
import { focusFirstError } from './parts.tsx';
import { weightLabel } from './People.tsx';
import { registrationTexts, type Texts } from './texts.ts';

/** What the last try to send said. `error` null means that no answer came. */
export interface Outcome { error: ApiError | null }

function explain(t: Texts, { error }: Outcome): string {
  if (!error) return t.noAnswer;
  if (error.code === 'closed' || error.reason === undefined) return error.code === 'closed' ? t.closedNow : t.failed;
  if (error.reason === 'duplicate') return t.duplicate((error.details ?? []).join(', '));
  if (error.reason === 'closed-weight') return t.closedWeight;
  if (error.reason === 'wrong-age') return t.wrongAge;
  if (error.reason === 'needs-declaration') return t.needsDeclaration;
  return t.failed;
}

export function Review({ draft, rules, info, sending, outcome, send }: { draft: Draft; rules: Rules; info: Responses['club.info']; sending: boolean; outcome: Outcome | null; send(): void }) {
  const t = registrationTexts();
  // A list that was sent once was accepted then.
  const [accepted, setAccepted] = useState(draft.pending !== null);
  const [tried, setTried] = useState(false);
  const { people } = draft;
  const broken = !draft.pending && people.some((person) => Object.keys(checkPerson(person, rules)).length > 0);
  const tooMany = people.length > 80;
  const price = info.price === null ? '' : euros(info.price);
  const finish = (event: Event) => {
    event.preventDefault();
    setTried(true);
    if (!accepted) focusFirstError();
    else if (!sending) send();
  };
  return (
    <form class="stack" onSubmit={finish} noValidate>
      <h2>{t.review}</h2>
      <p><strong>{draft.mode === 'existing' ? draft.existing?.name : draft.club.name}</strong></p>
      <ol class="reg-list">
        {people.map((person) => (
          <li key={person.id}>
            <span>
              <strong>{fullName(person)}</strong>
              <span class="muted reg-block">{person.sex === 'F' ? t.female : t.male} · {t.born(birthDate(person) ? longDate(birthDate(person)!) : '')}</span>
              <span class="muted reg-block">{weightLabel(person, rules)} · {t.levelShort(person.level)} · {t.belt}: {person.belt && t.belts[person.belt].toLowerCase()}{person.licence && ` · ${person.licence}`}</span>
            </span>
          </li>
        ))}
      </ol>
      <p class="reg-total num">{info.price === null ? t.noPrice : t.total(people.length, price, euros(info.price * people.length))}</p>
      {broken && <p class="note note--error" role="alert">{t.fixSome}</p>}
      {tooMany && <p class="note note--error" role="alert">{t.errMany}</p>}
      <div class="panel stack stack--tight">
        <h3>{t.conditionsTitle}</h3>
        <ul class="reg-conditions">{t.conditions(price).map((line) => <li key={line}>{line}</li>)}</ul>
        <a href={`${ROOT}privacidad.html`} target="_blank" rel="noopener">{t.privacy}</a>
        <label class="check"><input type="checkbox" checked={accepted} aria-invalid={tried && !accepted ? true : undefined} onChange={(event) => setAccepted(event.currentTarget.checked)} /><span>{t.accept}</span></label>
        {tried && !accepted && <span class="field__error">{t.errAccept}</span>}
      </div>
      {outcome && <p class="note note--error" role="alert">{explain(t, outcome)}</p>}
      <button type="submit" class="button button--big" disabled={sending || broken || tooMany || people.length === 0}>{sending ? t.sending : t.finish}</button>
    </form>
  );
}
