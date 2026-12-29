// The registration of a club: four steps on one page, and a list that survives a closed tab.
import { useEffect, useRef, useState } from 'preact/hooks';
import type { Responses } from '../../../shared/api.ts';
import { callPatiently, newKey, ScriptError } from '../data/script.ts';
import { ROOT } from '../env.ts';
import { language, longDate } from '../ui/i18n.ts';
import { Icon } from '../ui/Icon.tsx';
import { Languages, Shell } from '../ui/Shell.tsx';
import { words } from '../ui/words.ts';
import { Club } from './Club.tsx';
import { answered, clearDraft, emptyDraft, failed, loadDraft, saveDraft, startSend, type Draft, type Step, type Store } from './draft.ts';
import { Payment } from './Payment.tsx';
import { People } from './People.tsx';
import { Review, type Outcome } from './Review.tsx';
import { registrationTexts } from './texts.ts';

const STEPS: Step[] = ['club', 'people', 'review', 'payment'];
function deviceStore(): Store {
  try { return localStorage; } catch { return { getItem: () => null, setItem: () => {}, removeItem: () => {} }; }
}

export function App() {
  const t = registrationTexts();
  const store = useRef(deviceStore()).current;
  const [draft, setDraft] = useState(() => loadDraft(store));
  const latest = useRef(draft);
  const set = (next: Draft) => {
    latest.current = next;
    saveDraft(store, next); // Before anything else can happen: the key is on the device when the message leaves.
    setDraft(next);
  };
  const [info, setInfo] = useState<Responses['club.info'] | null>(null);
  const [noInfo, setNoInfo] = useState(false);
  const [sending, setSending] = useState(false);
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  const [expired, setExpired] = useState(false);

  const load = () => {
    setNoInfo(false);
    callPatiently('club.info', {}).then(setInfo, () => setNoInfo(true));
  };
  useEffect(load, []);
  useEffect(() => { document.title = t.docTitle; }, [language.value]);

  // Without a club there is nothing after step 1. A message without an answer keeps the list as it was sent.
  const ready = draft.mode === 'existing' ? draft.existing !== null : draft.mode === 'new' && draft.club.name !== '';
  const step: Step = draft.pending ? 'review' : ready ? draft.step : 'club';

  const shown = useRef<Step | null>(null);
  useEffect(() => {
    if (!info) return;
    if (shown.current && shown.current !== step) {
      scrollTo(0, 0);
      document.getElementById('main')?.focus({ preventScroll: true });
    }
    shown.current = step;
  }, [step, info]);

  const send = async () => {
    const sent = startSend(latest.current, newKey);
    set(sent);
    setSending(true);
    setOutcome(null);
    const { key, token, request } = sent.pending!;
    try {
      const answer = await callPatiently('club.register', request, { key, ...(token && { token }) });
      set(answered(latest.current, answer, info!.weights));
      load(); // A new club is now in the list.
    } catch (error) {
      const said = error instanceof ScriptError ? error.error : null;
      set(failed(latest.current, said));
      if (said?.code === 'session') {
        setExpired(true);
        set({ ...latest.current, step: 'club', mode: '', existing: null });
      } else setOutcome({ error: said });
      if (said) load(); // The open weights, or the registration itself, may have changed.
    } finally { setSending(false); }
  };

  const go = (next: Step) => { setOutcome(null); set({ ...latest.current, step: next }); };
  const clear = () => {
    if (!confirm(t.clearAsk)) return;
    clearDraft(store);
    latest.current = emptyDraft();
    setDraft(latest.current);
    setOutcome(null);
    load();
  };
  const hasData = draft.people.length > 0 || draft.form.name !== '' || draft.club.name !== '' || draft.existing !== null;
  const rules = info && { config: info.config, weights: info.weights };
  const closed = info !== null && !info.open && step !== 'payment' && !draft.pending;
  const at = STEPS.indexOf(step);

  return (
    <Shell end={<Languages allowed={['ca', 'es', 'en']} />}>
      <div class="page reg" aria-busy={!info && !noInfo ? true : undefined}>
        <h1>{t.title}</h1>
        {!info || !rules ? (noInfo ? (
          <div class="stack"><p class="note note--error" role="alert">{t.loadError}</p><button type="button" class="button" onClick={load}>{words().retry}</button></div>
        ) : (
          <div class="stack" role="status"><span class="hidden-text">{words().loading}</span><div class="ghost reg-ghost" /><div class="ghost reg-ghost" /></div>
        )) : closed ? (
          <div class="empty"><strong>{t.closedTitle}</strong>{t.closedText}<p><a href={`${ROOT}#/`}>{t.home}</a></p></div>
        ) : (
          <>
            <nav class="reg-where no-print" aria-label={t.where(at + 1)}>
              <p><strong>{t.where(at + 1)}: {t.steps[step]}</strong></p>
              <ol>{STEPS.map((name, i) => <li key={name} aria-current={name === step ? 'step' : undefined} class={i <= at ? 'is-done' : undefined}>{t.steps[name]}</li>)}</ol>
              {at > 0 && step !== 'payment' && !draft.pending && <button type="button" class="link-button" onClick={() => go(STEPS[at - 1]!)}><Icon name="back" />{t.back}: {t.steps[STEPS[at - 1]!]}</button>}
            </nav>
            {step === 'club' && info.closes && <p class="muted">{t.closes(longDate(info.closes))}</p>}
            {draft.pending && !sending && !outcome && <p class="note note--warn" role="alert">{t.unanswered}</p>}
            {step === 'club' && <Club draft={draft} info={info} expired={expired} set={(next) => { setExpired(false); set(next); }} />}
            {step === 'people' && <People draft={draft} rules={rules} set={set} />}
            {step === 'review' && <Review draft={draft} rules={rules} info={info} sending={sending} outcome={outcome} send={() => void send()} />}
            {step === 'payment' && <Payment club={draft.existing!} more={() => go('people')} />}
          </>
        )}
        {hasData && (
          <p class="reg-device muted no-print">
            {step !== 'payment' && <>{t.device} </>}
            <button type="button" class="link-button" onClick={clear}>{t.clear}</button>
          </p>
        )}
      </div>
    </Shell>
  );
}
