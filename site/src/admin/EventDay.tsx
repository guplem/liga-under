// What Steve needs while he walks between the tatamis: problems, the tatamis of now, absences, results, and the access of the desks.
import { effect, signal } from '@preact/signals';
import { useEffect, useState } from 'preact/hooks';
import type { Versioned } from '../../../shared/api.ts';
import type { League, Round } from '../../../shared/model.ts';
import type { LeagueResult } from '../../../shared/effective.ts';
import { fullName, type Competitor } from '../../../shared/model.ts';
import { boutsOf, tatamiBoard } from '../../../shared/running.ts';
import type { PublicBout } from '../../../shared/tabs.ts';
import { matches } from '../../../shared/text.ts';
import { NoAnswer, ScriptError } from '../data/script.ts';
import { keptStats } from '../data/stats.ts';
import { ROOT } from '../env.ts';
import { ResultForm, resultSentence } from '../desk/ResultForm.tsx';
import '../styles/desk.css';
import { Icon } from '../ui/Icon.tsx';
import { leagueTitle, words } from '../ui/words.ts';
import { BoutRow, CopyButton, boutPeople, clubOf, nameOf } from './Bouts.tsx';
import { confirm } from './Confirm.tsx';
import { absenceEffect, proposePassword } from './draft.ts';
import { drawTexts } from './drawTexts.ts';
import { explain } from './explain.ts';
import { ask, changeOf, load, message, resolved, run, state } from './store.ts';

const QUIET_MINUTES = 15;
const MOST_PEOPLE = 12;
/** When the data on the screen were read. */
const readAt = signal(Date.now());
effect(() => { if (state.value) readAt.value = Date.now(); });
const minutesSince = (at: number): number => Math.max(0, Math.floor((Date.now() - at) / 60_000));
const bouts = (): PublicBout[] => (resolved.value?.bouts ?? []) as PublicBout[];
const busy = (): boolean => message.value?.kind === 'busy';

// ---- problems ----

function Tie({ league, tie, result }: { league: Versioned<League>; tie: NonNullable<LeagueResult['tie']>; result: LeagueResult }) {
  const t = drawTexts().day;
  const [order, setOrder] = useState(tie.competitorIds);
  // A correction can change who is level while this is open.
  const ids = [...order].sort().join() === [...tie.competitorIds].sort().join() ? order : tie.competitorIds;
  const up = (i: number) => setOrder(ids.map((id, at) => (at === i - 1 ? ids[i]! : at === i ? ids[i - 1]! : id)));
  const save = () => run({ busy: t.savingOrder, done: t.savedOrder, explain }, () => ask('admin.save', {
    changes: [changeOf('leagues', league.id, { ...league, manualOrder: [...ids, ...league.manualOrder.filter((id) => !ids.includes(id))] })], summary: t.orderLog(league.name),
  }));
  return (
    <section class="note note--warn stack stack--tight">
      <h3>{leagueTitle(league)}</h3>
      <p><strong>{t.tie[tie.decides]}</strong> {t.tieHelp}</p>
      <ol class="draw-order">
        {ids.map((id, i) => {
          const row = result.table.find((one) => one.competitorId === id);
          return (
            <li key={id}>
              <b class="num">{i + 1}</b>
              <span>{nameOf(id)}<small>{clubOf(id)}{row && ` · ${t.level(row.roundsWon, row.diff > 0 ? `+${row.diff}` : String(row.diff), row.pointsFor)}`}</small></span>
              {i > 0 && <button type="button" class="draw-step" aria-label={t.up(nameOf(id))} onClick={() => up(i)}>↑</button>}
            </li>
          );
        })}
      </ol>
      <div><button type="button" class="button" disabled={busy()} onClick={() => void save()}>{t.saveOrder}</button></div>
    </section>
  );
}

function ChangedFinal({ league, result }: { league: League; result: LeagueResult }) {
  const t = drawTexts().day;
  const final = bouts().find((bout) => bout.leagueId === league.id && bout.kind === 'final');
  if (!final) return null;
  const known = result.complete && result.tie?.decides !== 'final';
  async function clear() {
    if (!await confirm({ title: t.clearTitle, text: t.clearText, action: t.clear, danger: true })) return;
    await run({ busy: t.clearing, done: t.cleared, explain }, () => ask('bout.save', { boutId: final!.id, version: final!.version, blueId: final!.blueId, redId: final!.redId, status: 'scheduled', rounds: [], origin: 'manual', overwrite: false }));
  }
  return (
    <section class="note note--warn stack stack--tight">
      <h3>{leagueTitle(league)}</h3>
      <p><strong>{t.changed}</strong></p>
      <p>{t.inFinal}: {nameOf(final.blueId)}, {nameOf(final.redId)}.<br />{t.byTable}: {known ? result.table.slice(0, 2).map((row) => nameOf(row.competitorId)).join(', ') : t.unknown}.</p>
      <p>{t.changedHelp}</p>
      <div><button type="button" class="button button--second" disabled={busy()} onClick={() => void clear()}>{t.clear}</button></div>
    </section>
  );
}

// ---- absences and results ----

async function setAbsent(person: Versioned<Competitor>, absent: boolean) {
  const t = drawTexts().day;
  const w = words();
  const name = fullName(person);
  if (absent) {
    const won = absenceEffect(state.value!, person.id).map((bout) => {
      const winner = bout.winner && (bout.winner === 'blue' ? bout.blueId : bout.redId);
      return winner ? t.wins(w.bout(bout.number), w.tatami(bout.tatami), nameOf(winner)) : t.nobodyWins(w.bout(bout.number), w.tatami(bout.tatami));
    });
    if (!await confirm({ title: t.markTitle(name), text: [...(won.length ? won : [t.noneLeft]), t.kept].join('\n'), action: t.mark })) return;
  }
  await run({ busy: absent ? t.marking : t.backing, done: absent ? t.marked(name) : t.backDone(name), explain }, () => ask('admin.save', {
    changes: [changeOf('competitors', person.id, { ...person, absent })], summary: absent ? t.marked(name) : t.backDone(name),
  }));
}
const AbsentButton = ({ person }: { person: Versioned<Competitor> }) => (
  <button type="button" class="link-button" disabled={busy()} onClick={() => void setAbsent(person, !person.absent)}>
    <Icon name={person.absent ? 'undo' : 'cross'} size={18} />{person.absent ? drawTexts().day.back : drawTexts().day.mark}
  </button>
);

function Row({ bout, showTatami, onOpen }: { bout: PublicBout; showTatami?: boolean; onOpen(bout: PublicBout): void }) {
  const t = drawTexts().day;
  const w = words();
  const done = bout.status === 'finished';
  return (
    <BoutRow bout={bout} showTatami={showTatami} middle={bout.walkover ? '—' : done ? `${bout.blueWins}–${bout.redWins}` : bout.status === 'ongoing' ? <span class="tag tag--live">{w.now}</span> : undefined}>
      {bout.walkover ? <><span class="muted">{t.walkover}</span><button type="button" class="link-button" onClick={() => onOpen(bout)}>{t.fought}</button></> : !bout.blueId || !bout.redId ? <span class="muted">{t.open}</span>
        : <button type="button" class="link-button" onClick={() => onOpen(bout)}><Icon name="edit" size={18} />{done ? t.correct : t.enter}</button>}
    </BoutRow>
  );
}

/** Corrects one bout. It keeps the bout as it was when it was opened, so new data never move what is written. */
function Correct({ bout, close }: { bout: PublicBout; close(): void }) {
  const t = drawTexts().day;
  const w = words();
  const [start] = useState(() => bout.rounds.map((round) => ({ ...round })));
  const [clash, setClash] = useState<{ theirs: PublicBout; mine: Round[] } | null>(null);
  const people = boutPeople(bout);
  /** `over` is the result of somebody else that the person compared with this one. */
  async function save(rounds: Round[], status: 'finished' | 'scheduled', over?: PublicBout) {
    let theirs: PublicBout | undefined;
    const saved = await run({ busy: t.saving, done: t.saved, explain }, async () => {
      try {
        await ask('bout.save', { boutId: bout.id, version: (over ?? bout).version, blueId: bout.blueId, redId: bout.redId, status, rounds, origin: 'manual', stats: keptStats(rounds, bout), overwrite: over !== undefined });
      } catch (error) {
        if (error instanceof ScriptError && error.error.code === 'conflict') theirs = error.error.current;
        throw error;
      }
    });
    if (saved) close();
    else if (theirs) {
      message.value = null;
      setClash({ theirs, mine: rounds });
    }
  }
  if (clash) {
    const { theirs } = clash;
    const otherPeople = theirs.blueId !== bout.blueId || theirs.redId !== bout.redId;
    const card = (title: string, rounds: readonly Round[], of: PublicBout) => (
      <div class="panel"><h4>{title}</h4>{otherPeople && <p>{[of.blueId, of.redId].map((id) => (id ? nameOf(id) : '?')).join(' – ')}</p>}<p>{rounds.length ? rounds.map((round) => `${round.blue}–${round.red}`).join(', ') : t.noResult}</p><p><strong>{resultSentence(bout.kind, rounds, boutPeople(of))}</strong></p></div>
    );
    return (
      <div class="note note--warn stack stack--tight" role="alert" data-editing>
        <h3>{otherPeople ? t.otherPeople : t.saveOther}</h3>
        <p>{w.bout(bout.number)}, {w.tatami(bout.tatami)}</p>
        <div class="draw-other__both">{card(t.theirs, theirs.rounds, theirs)}{card(t.yours, clash.mine, bout)}</div>
        <div class="row">
          {!otherPeople && <button type="button" class="button" disabled={busy()} onClick={() => void save(clash.mine, clash.mine.length ? 'finished' : 'scheduled', theirs)}>{t.overwrite}</button>}
          <button type="button" class="button button--second" onClick={close}>{t.leaveOther}</button>
        </div>
      </div>
    );
  }
  return <ResultForm bout={bout} people={people} rounds={start} onSave={(rounds) => void save(rounds, 'finished')} onCancel={close} onNotStarted={bout.status === 'ongoing' ? () => void save([], 'scheduled') : undefined} />;
}

function Find() {
  const t = drawTexts().day;
  const w = words();
  const s = state.value!;
  const all = bouts();
  const [by, setBy] = useState<'person' | 'number'>('person');
  const [query, setQuery] = useState('');
  const tatamis = [...new Set(all.map((bout) => bout.tatami))].sort((a, b) => a - b);
  const [tatami, setTatami] = useState(tatamis[0] ?? 1);
  const [number, setNumber] = useState('');
  const [open, setOpen] = useState<PublicBout | null>(null);
  const close = () => { setOpen(null); setTimeout(() => document.getElementById('draw-find')?.focus()); };
  const show = (bout: PublicBout) => { setOpen(bout); setTimeout(() => document.getElementById('draw-find')?.scrollIntoView({ block: 'start' })); };

  const found = query.trim().length > 1 ? s.competitors.filter((person) => person.leagueId && matches(query, fullName(person), clubOf(person.id))) : [];
  const exact = number ? all.find((bout) => bout.tatami === tatami && bout.number === Number(number)) : undefined;
  const absent = s.competitors.filter((person) => person.absent);
  return (
    <section class="stack" id="draw-find" tabIndex={-1}>
      <h2>{t.find}</h2>
      {open ? <Correct key={open.id} bout={open} close={close} /> : (
        <>
          <fieldset class="choice">
            <legend class="hidden-text">{t.by}</legend>
            {(['person', 'number'] as const).map((one) => <label key={one}><input type="radio" name="draw-by" checked={by === one} onChange={() => setBy(one)} /><span>{one === 'person' ? t.byPerson : t.byNumber}</span></label>)}
          </fieldset>
          {by === 'person' ? (
            <>
              <label class="field"><span>{t.person}</span><input type="search" autocomplete="off" value={query} onInput={(event) => setQuery(event.currentTarget.value)} /></label>
              {query.trim().length > 1 && found.length === 0 && <p role="status">{t.nobody}</p>}
              {found.slice(0, MOST_PEOPLE).map((person) => (
                <article key={person.id} class="stack stack--tight">
                  <div class="draw-found">
                    <div>
                      <h3 class="draw-name">{fullName(person)} {person.absent && <span class="tag tag--error">{t.absent}</span>}<small>{clubOf(person.id)}</small></h3>
                      {found.length > 3 && <button type="button" class="link-button" onClick={() => setQuery(fullName(person))}>{drawTexts().bouts(boutsOf(person.id, all).length)}<Icon name="next" size={16} /></button>}
                    </div>
                    <AbsentButton person={person} />
                  </div>
                  {found.length <= 3 && <ul class="lines">{boutsOf(person.id, all).map((bout) => <Row key={bout.id} bout={bout} showTatami onOpen={show} />)}</ul>}
                </article>
              ))}
              {found.length > MOST_PEOPLE && <p role="status">{t.tooMany(found.length - MOST_PEOPLE)}</p>}
            </>
          ) : (
            <>
              <div class="fields draw-two">
                <label class="field"><span>{w.tatami(tatami).replace(/ \d+$/, '')}</span><select value={String(tatami)} onChange={(event) => setTatami(Number(event.currentTarget.value))}>{tatamis.map((id) => <option key={id} value={String(id)}>{id}</option>)}</select></label>
                <label class="field"><span>{t.number}</span><input inputMode="numeric" autocomplete="off" maxLength={3} value={number} onInput={(event) => setNumber(event.currentTarget.value.replace(/\D/g, ''))} /></label>
              </div>
              {number && !exact && <p role="status">{t.noBout}</p>}
              {exact && <ul class="lines"><Row bout={exact} onOpen={show} /></ul>}
            </>
          )}
          {absent.length > 0 && (
            <div class="panel"><h3>{t.absences}: {absent.length}</h3>
              <ul>{absent.map((person) => <li key={person.id} class="row row--apart"><span>{fullName(person)} <small class="muted">{clubOf(person.id)}</small></span><AbsentButton person={person} /></li>)}</ul>
            </div>
          )}
        </>
      )}
    </section>
  );
}

// ---- the access of the desks ----

function Referees() {
  const t = drawTexts().day;
  const { on, hasPassword } = state.value!.referee;
  const [password, setPassword] = useState('');
  const [inUse, setInUse] = useState('');
  const typed = password.trim();
  const ready = typed.length >= 6;
  async function open(next: string | null) {
    if (on && !await confirm({ title: t.changeTitle, text: t.changeText, action: t.change })) return;
    if (await run({ busy: t.opening, done: t.opened, explain }, () => ask('admin.referee', { on: true, password: next })) && next) { setInUse(next); setPassword(''); }
  }
  async function close() {
    if (await confirm({ title: t.closeTitle, text: t.closeText, action: t.close, danger: true })) await run({ busy: t.closing, done: t.closed, explain }, () => ask('admin.referee', { on: false, password: null }));
  }
  const big = ready ? typed : inUse;
  return (
    <section class="panel stack" data-editing={typed ? true : undefined}>
      <div class="row row--apart"><h2>{t.referee}</h2><span class={`tag ${on ? 'tag--ok' : 'tag--warn'}`}>{on ? t.on : t.off}</span></div>
      <p><a href={`${ROOT}hoja-arbitros.html`} target="_blank" rel="noopener">{t.paper}</a></p>
      <label class="field"><span>{t.password}</span>
        <input autocomplete="off" autocapitalize="none" spellcheck={false} maxLength={100} value={password} onInput={(event) => setPassword(event.currentTarget.value)} />
        <span class="field__help">{t.passwordHelp}</span>
      </label>
      {big && <div class="draw-password">{!ready && <span>{t.inUse}</span>}<strong>{big}</strong><CopyButton text={big} label={drawTexts().copy} /></div>}
      <div class="row">
        {ready && <button type="button" class="button" disabled={busy()} onClick={() => void open(typed)}>{on ? t.change : t.openWith}</button>}
        {!ready && !on && hasPassword && <button type="button" class="button" disabled={busy()} onClick={() => void open(null)}>{t.openBefore}</button>}
        <button type="button" class="button button--second" onClick={() => setPassword(proposePassword())}>{t.propose}</button>
        {on && <button type="button" class="link-button" disabled={busy()} onClick={() => void close()}>{t.close}</button>}
      </div>
    </section>
  );
}

// ---- the page ----

export function EventDay() {
  const t = drawTexts().day;
  const w = words();
  const s = state.value!;
  const [, tick] = useState(0);
  const [failed, setFailed] = useState<string | null>(null);
  useEffect(() => { const timer = setInterval(() => tick((n) => n + 1), 30_000); return () => clearInterval(timer); }, []);
  async function refresh() {
    try {
      await load();
      setFailed(null);
    } catch (error) {
      if (!(error instanceof ScriptError || error instanceof NoAnswer)) throw error;
      setFailed(explain(error));
    }
  }
  const results = resolved.value!.leagues;
  const problems = s.config.published ? s.leagues.flatMap((league) => { const result = results.get(league.id); return result && (result.tie || result.finalistsChanged) ? [{ league, result }] : []; }) : [];
  return (
    <>
      <div class="row row--apart">
        <h1>{t.title}</h1>
        <span class="row"><span class="muted">{t.read(minutesSince(readAt.value))}</span><button type="button" class="link-button" onClick={() => void refresh()}>{t.refresh}</button></span>
      </div>
      {failed && <p class="note note--error" role="alert">{failed}</p>}
      {!s.config.published || s.bouts.length === 0 ? <div class="empty"><strong>{t.waiting}</strong>{t.waitingText} <a href="#/combates">{t.toBouts}</a></div> : (
        <>
          {problems.length > 0 && (
            <section class="stack">
              <h2>{t.solve}</h2>
              {problems.map(({ league, result }) => (
                <div key={league.id} class="stack stack--tight">
                  {result.finalistsChanged && <ChangedFinal league={league} result={result} />}
                  {result.tie && <Tie league={league} tie={result.tie} result={result} />}
                </div>
              ))}
            </section>
          )}
          <section class="stack stack--tight">
            <h2>{t.tatamis}</h2>
            <div class="draw-board">
              {tatamiBoard(bouts()).map(({ tatami, bouts: own, now, next, left }) => {
                const last = Math.max(0, ...own.map((bout) => Date.parse(bout.updatedAt) || 0));
                const minutes = minutesSince(last);
                const shown = now ?? next;
                const people = shown && boutPeople(shown);
                return (
                  <article key={tatami} class={`panel ${now ? 'draw-board--now' : ''}`}>
                    <div class="row row--apart"><h3>{w.tatami(tatami)}</h3><strong>{left ? t.left(left) : w.finished}</strong></div>
                    {shown && people && <p><span class={now ? 'tag tag--live' : 'tag'}>{now ? w.now : t.nextOne}</span> {w.bout(shown.number)}{shown.kind === 'final' && ` · ${w.final}`}<br /><b class="draw-blue">{w.blue}</b> {people.name.blue}<br /><b class="draw-red">{w.red}</b> {people.name.red}</p>}
                    {left > 0 && <p class={last && minutes >= QUIET_MINUTES ? 'draw-quiet' : 'muted'}>{last ? t.news(minutes) : t.noNews}</p>}
                  </article>
                );
              })}
            </div>
          </section>
          <Find />
        </>
      )}
      <Referees />
    </>
  );
}
