// Step 1: which club. A known club proves its phone; a new one gives its data.
import { useEffect, useState } from 'preact/hooks';
import { newClub, type ClubChoice, type Responses } from '../../../shared/api.ts';
import type { EventConfig } from '../../../shared/model.ts';
import { matches, similarClubs } from '../../../shared/text.ts';
import { sheetReader } from '../data/publicSheet.ts';
import { callPatiently, ScriptError } from '../data/script.ts';
import { SHEET_URL } from '../env.ts';
import { Contact } from '../ui/Contact.tsx';
import { euros } from '../ui/i18n.ts';
import { Icon } from '../ui/Icon.tsx';
import type { Draft, NewClubForm } from './draft.ts';
import { Field, focusFirstError } from './parts.tsx';
import { registrationTexts } from './texts.ts';

export function Club({ draft, info, set, expired }: { draft: Draft; info: Responses['club.info']; set(next: Draft): void; expired: boolean }) {
  const t = registrationTexts();
  const [query, setQuery] = useState('');
  const [chosen, setChosen] = useState<ClubChoice | null>(null);
  const found = info.clubs.filter((club) => matches(query, club.name)).sort((a, b) => a.name.localeCompare(b.name));
  const choose = (club: ClubChoice) => { setChosen(club); set({ ...draft, mode: 'existing', existing: null }); };
  const back = () => { setChosen(null); set({ ...draft, mode: '', existing: null }); };

  if (draft.mode === 'new') return <NewClub draft={draft} info={info} set={set} choose={choose} back={back} />;
  if (draft.mode === 'existing' && draft.existing) {
    const { name, competitors, payment } = draft.existing;
    return (
      <section class="stack">
        <h2>{name}</h2>
        {competitors.length > 0 ? (
          <>
            <p><strong>{t.registered(competitors.length)}</strong>. {t.amount(euros(payment.total))}</p>
            <ul class="reg-list">{competitors.map((person, i) => <li key={i}><span><strong>{person.name} {person.surname}</strong> <span class="muted">{person.weightLabel} kg · {t.levelShort(person.level)}</span></span></li>)}</ul>
          </>
        ) : <p>{t.nobody}</p>}
        <div class="row">
          <button type="button" class="button" onClick={() => set({ ...draft, step: 'people' })}>{t.continue}</button>
          <button type="button" class="link-button" onClick={back}>{t.otherClub}</button>
        </div>
      </section>
    );
  }
  if (chosen) return <Prove club={chosen} draft={draft} set={set} back={back} />;
  return (
    <section class="stack">
      <h2>{t.chooseClub}</h2>
      {expired && <p class="note note--warn" role="alert">{t.expired}</p>}
      <Field id="club-search" label={t.search} type="search" autocomplete="off" value={query} onInput={(event) => setQuery(event.currentTarget.value)} />
      {found.length > 0 ? (
        <ul class="reg-clubs">{found.map((club) => <li key={club.id}><button type="button" onClick={() => choose(club)}>{club.name}<Icon name="next" /></button></li>)}</ul>
      ) : <p class="muted" role="status">{t.noResult}</p>}
      <button type="button" class="button button--second" onClick={() => set({ ...draft, mode: 'new', existing: null })}><Icon name="plus" />{t.notListed}</button>
    </section>
  );
}

function Prove({ club, draft, set, back }: { club: ClubChoice; draft: Draft; set(next: Draft): void; back(): void }) {
  const t = registrationTexts();
  const [phone, setPhone] = useState('');
  const [problem, setProblem] = useState<'' | 'wrong' | 'short' | 'gone' | 'offline'>('');
  const [seconds, setSeconds] = useState(0);
  const [busy, setBusy] = useState(false);
  // The contact of the organiser is in the public data. Without it, the form works the same.
  const [config, setConfig] = useState<EventConfig | null>(null);
  useEffect(() => { sheetReader(SHEET_URL).event().then((event) => setConfig(event.config), () => {}); }, []);
  useEffect(() => {
    if (seconds <= 0) return;
    const timer = setTimeout(() => setSeconds(seconds - 1), 1000);
    return () => clearTimeout(timer);
  }, [seconds]);

  const send = async (event: Event) => {
    event.preventDefault();
    if (busy || seconds > 0) return;
    if (phone.replace(/\D/g, '').length < 9) { setProblem('short'); focusFirstError(); return; }
    setBusy(true);
    setProblem('');
    try {
      const data = await callPatiently('club.open', { clubId: club.id, phone });
      set({ ...draft, mode: 'existing', existing: { name: data.name, token: data.token, competitors: data.competitors, payment: data.payment } });
    } catch (error) {
      const code = error instanceof ScriptError ? error.error.code : null;
      if (code === 'wait') setSeconds((error as ScriptError).error.seconds ?? 60);
      else setProblem(code === 'not-found' ? 'gone' : code === 'bad-password' || code === 'refused' || code === 'bad-request' ? 'wrong' : 'offline');
      focusFirstError();
    } finally { setBusy(false); }
  };
  const error = { '': '', wrong: t.wrongPhone, short: t.errPhone, gone: t.notFound, offline: t.loadError }[problem];
  return (
    <form class="stack" onSubmit={send} noValidate>
      <h2>{club.name}</h2>
      <Field id="club-proof" label={t.phoneEnds(club.hint)} type="tel" inputMode="tel" autocomplete="tel" value={phone} error={error} onInput={(event) => setPhone(event.currentTarget.value)} />
      {seconds > 0 && <p class="note note--warn" role="status">{t.wait(seconds)}</p>}
      {(problem || seconds > 0) && config && <p class="row"><Contact config={config} label={t.help} /></p>}
      <div class="row">
        <button type="submit" class="button" disabled={busy || seconds > 0}>{busy ? t.opening : t.open}</button>
        <button type="button" class="link-button" onClick={back}>{t.otherClub}</button>
      </div>
    </form>
  );
}

function NewClub({ draft, info, set, choose, back }: { draft: Draft; info: Responses['club.info']; set(next: Draft): void; choose(club: ClubChoice): void; back(): void }) {
  const t = registrationTexts();
  const [tried, setTried] = useState(false);
  const checked = newClub.safeParse(draft.club);
  const wrong = new Set(tried && !checked.success ? checked.error.issues.map((issue) => issue.path[0]) : []);
  const like = draft.club.name.trim().length > 2 ? similarClubs(draft.club.name, info.clubs)[0] : undefined;
  const field = (key: keyof NewClubForm, label: string, message: string, more: { type?: string; autocomplete: string; maxLength: number }) => (
    <Field id={`club-${key}`} label={label} value={draft.club[key]} error={wrong.has(key) ? message : undefined} {...(more as object)}
      onInput={(event) => set({ ...draft, club: { ...draft.club, [key]: event.currentTarget.value } })} />
  );
  const next = (event: Event) => {
    event.preventDefault();
    setTried(true);
    if (checked.success) set({ ...draft, step: 'people' });
    else focusFirstError();
  };
  return (
    <form class="stack" onSubmit={next} noValidate>
      <h2>{t.notListed}</h2>
      {field('name', t.clubName, t.errName, { autocomplete: 'organization', maxLength: 80 })}
      {like && (
        <div class="note note--warn stack stack--tight" role="status">
          <p>{t.similar(like.name)}</p>
          <button type="button" class="button button--second" onClick={() => choose(like)}>{t.choose(like.name)}</button>
        </div>
      )}
      {field('contact', t.contact, t.errContact, { autocomplete: 'name', maxLength: 80 })}
      {field('phone', t.phone, t.errPhone, { type: 'tel', autocomplete: 'tel', maxLength: 30 })}
      {field('email', t.email, t.errEmail, { type: 'email', autocomplete: 'email', maxLength: 120 })}
      <div class="row">
        <button type="submit" class="button">{t.continue}</button>
        <button type="button" class="link-button" onClick={back}>{t.otherClub}</button>
      </div>
    </form>
  );
}
