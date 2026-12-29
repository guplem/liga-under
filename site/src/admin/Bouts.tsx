// The list of bouts before everybody sees it, and what the pages of the draw share: the draft, and the bar that saves and publishes it.
import { computed, signal } from '@preact/signals';
import type { ComponentChildren } from 'preact';
import { useState } from 'preact/hooks';
import { groupBy } from '../../../shared/effective.ts';
import { fullName, type Bout } from '../../../shared/model.ts';
import { ENVIRONMENT } from '../env.ts';
import type { BoutPeople } from '../ui/Bout.tsx';
import { Icon } from '../ui/Icon.tsx';
import { route } from '../ui/route.ts';
import { leagueTitle, words } from '../ui/words.ts';
import { confirm } from './Confirm.tsx';
import { affected, blockers, changedElsewhere, isDirty, isPlanned, results, savedDraw, settle, summaries, toSave, type Draft } from './draft.ts';
import { drawTexts, duration } from './drawTexts.ts';
import { explain } from './explain.ts';
import { ask, message, run, state } from './store.ts';

// ---- the draft ----

// Test and production share one origin, so each one has its own copy. It holds ids and no names.
const STORE = `liga-under:draw:${ENVIRONMENT}`;
const kept = signal<Draft | null>((() => { try { return JSON.parse(localStorage.getItem(STORE) ?? 'null') as Draft | null; } catch { return null; } })());
export const draft = computed<Draft | null>(() => (state.value ? settle(kept.value, state.value) : null));
export function edit(next: Draft | null): void {
  kept.value = next;
  try { localStorage.setItem(STORE, JSON.stringify(next)); } catch { /* It lasts while the page is open. */ }
}

// ---- names ----

const book = computed(() => ({
  people: new Map(state.value?.competitors.map((person) => [person.id, person])),
  clubs: new Map(state.value?.clubs.map((club) => [club.id, club])),
}));
export const nameOf = (id: string): string => { const person = book.value.people.get(id); return person ? fullName(person) : id; };
export const clubOf = (id: string): string => book.value.clubs.get(book.value.people.get(id)?.clubId ?? '')?.name ?? '';
export const titleOf = (leagueId: string): string => {
  const league = draft.value?.leagues.find((one) => one.id === leagueId) ?? state.value?.leagues.find((one) => one.id === leagueId);
  return league ? leagueTitle(league) : leagueId;
};
export function boutPeople(bout: Bout): BoutPeople {
  const w = words();
  const name = (id: string) => (id ? nameOf(id) : w.finalistOpen);
  return {
    id: { blue: bout.blueId, red: bout.redId }, name: { blue: name(bout.blueId), red: name(bout.redId) },
    club: { blue: bout.blueId ? clubOf(bout.blueId) : w.firstOf, red: bout.redId ? clubOf(bout.redId) : w.secondOf }, league: titleOf(bout.leagueId),
  };
}

/** A bout of a list, as in the public site but with no links. `middle` is what is between the two sides. */
export function BoutRow({ bout, middle, showTatami = false, children }: { bout: Bout; middle?: ComponentChildren; showTatami?: boolean; children?: ComponentChildren }) {
  const w = words();
  const people = boutPeople(bout);
  const info = [showTatami && w.tatami(bout.tatami), bout.kind === 'final' && w.final, people.league, bout.extraFor && drawTexts().bout.extra(nameOf(bout.extraFor))].filter(Boolean);
  return (
    <li class={`line ${bout.status === 'ongoing' ? 'line--now' : ''}`} data-bout={bout.id}>
      <span class="line__number"><span class="hidden-text">{w.bout(bout.number)}</span><span aria-hidden="true">{bout.number}</span></span>
      {(['blue', 'red'] as const).map((side) => (
        <span key={side} class={`line__side line__side--${side}`} style={side === 'red' ? 'grid-column:4;grid-row:1' : ''}><span class="hidden-text">{w[side]}: </span>{people.name[side]}<small>{people.club[side]}</small></span>
      ))}
      <span class="line__score" style="grid-column:3;grid-row:1">{middle ?? w.versus}</span>
      <span class="line__info">{info.join(' · ')}</span>
      {children && <span class="draw-line__do">{children}</span>}
    </li>
  );
}

// ---- saving and publishing ----

const count = (now: Draft, bouts: number): string => {
  const t = drawTexts();
  return [t.people(Object.keys(now.members).length), t.leagues(now.leagues.length), t.bouts(bouts)].join(', ');
};
/** The people who notice the change, by club: "Club Drac: Aina Roca (otro número)". */
function affectedLines(now: Draft): { people: number; clubs: number; lines: string[] } {
  const t = drawTexts();
  const list = affected(savedDraw(state.value!), now);
  const clubs = [...groupBy(list, (one) => clubOf(one.id))].sort(([a], [b]) => a.localeCompare(b));
  return { people: list.length, clubs: clubs.length, lines: clubs.map(([club, people]) => `${club}: ${people.map((one) => `${nameOf(one.id)} (${one.effects.map((effect) => t.effects[effect]).join(', ')})`).join(', ')}.`) };
}
const canSave = (now: Draft): boolean => {
  const s = state.value!;
  if (isPlanned(now)) return !blockers(now, s).some((one) => one.kind === 'broken');
  return !s.config.published && s.bouts.every((bout) => bout.status === 'scheduled');
};

async function save(): Promise<void> {
  const t = drawTexts();
  // Somebody can have registered, or fought, since this page was read. What follows is about the data of now.
  if (!await run({ busy: t.bar.checking, done: '', explain }, async () => undefined)) return;
  message.value = null;
  const s = state.value!;
  const now = draft.value!;
  if (!isDirty(now, s) || !canSave(now)) return;
  const { fought, lost } = results(now, s);
  const text: string[] = changedElsewhere(now, s) ? [t.bar.elsewhere] : [];
  if (fought) text.push(t.bar.fought(fought), t.bar.lost(lost));
  if (s.config.published) {
    const { people, clubs, lines } = affectedLines(now);
    text.push(...(people ? [t.bar.affected(t.people(people), t.clubs(clubs)), ...lines] : [t.bar.nobody]));
  }
  if (text.length && !await confirm({ title: fought ? t.bar.resultsTitle : s.config.published ? t.bar.changeTitle : t.bar.replaceTitle, text: text.join('\n'), action: s.config.published ? t.bar.change : t.bar.replace, danger: fought > 0 })) return;
  const data = toSave(now, s, t.bar.log(count(now, isPlanned(now) ? now.bouts.length : 0)), fought > 0);
  const saved = await run({ busy: t.bar.saving, done: t.bar.savedNow, explain }, () => ask('admin.draw', data));
  if (saved) edit({ ...now, touched: false });
}

async function publish(): Promise<void> {
  const t = drawTexts();
  const now = draft.value!;
  const lines = summaries(now, state.value!).filter((one) => one.bouts > 0).map((one) => t.bar.tatami(words().tatami(one.tatami), t.bouts(one.bouts), duration(one.hours)));
  if (!await confirm({ title: t.bar.publishTitle, text: [`${count(now, now.bouts.length)}.`, ...lines, t.bar.publishText].join('\n'), action: t.bar.publish })) return;
  await run({ busy: t.bar.publishing, done: t.bar.publishedNow, explain }, () => ask('admin.publish', { published: true }));
}
async function unpublish(): Promise<void> {
  const t = drawTexts();
  if (!await confirm({ title: t.bar.unpublishTitle, text: t.bar.unpublishText, action: t.bar.unpublish, danger: true })) return;
  await run({ busy: t.bar.hiding, done: t.bar.hidden, explain }, () => ask('admin.publish', { published: false }));
}
async function discard(): Promise<void> {
  const t = drawTexts();
  if (await confirm({ title: t.bar.discardTitle, text: t.bar.discardText, action: t.bar.discard, danger: true })) edit(null);
}

/** What is not saved or not published yet, why, and the next step. It is always in sight in the three pages of the draw. */
export function DrawBar() {
  const s = state.value;
  const now = draft.value;
  if (!s || !now || now.leagues.length === 0) return null;
  const t = drawTexts().bar;
  const dirty = isDirty(now, s);
  const stops = blockers(now, s);
  const planned = isPlanned(now);
  const { published } = s.config;
  const busy = message.value?.kind === 'busy';
  const saving = canSave(now);
  const screen = route.value[0];
  return (
    <section class={`draw-bar ${dirty ? 'draw-bar--dirty' : ''}`} aria-label={t.label}>
      <div class="draw-bar__text">
        <p><strong>{dirty ? (s.leagues.length ? t.unsaved : t.never) : published ? t.published : t.saved}</strong>{changedElsewhere(now, s) && ` ${t.elsewhere}`}</p>
        {stops.map((stop) => (
          <p key={stop.kind}>
            {stop.kind === 'alone' && <>{t.alone(stop.leagueIds.length)} {screen !== 'ligas' && <a href="#/ligas">{t.toLeagues}</a>}</>}
            {stop.kind === 'broken' && t.broken}
            {stop.kind === 'no-plan' && <>{stop.old ? t.oldPlan : t.noPlan}{' '}{screen !== 'tatamis' && <a href="#/tatamis">{t.toPlan}</a>}</>}
          </p>
        ))}
      </div>
      <div class="row">
        {dirty && <button type="button" class="button" disabled={busy || !saving} onClick={() => void save()}>{planned || !saving ? t.save : t.saveLeagues}</button>}
        {dirty && now.touched && s.leagues.length > 0 && <button type="button" class="link-button" disabled={busy} onClick={() => void discard()}>{t.discard}</button>}
        {!dirty && !published && <button type="button" class="button" disabled={busy || stops.length > 0} onClick={() => void publish()}>{t.publish}</button>}
        {!dirty && published && <button type="button" class="link-button" disabled={busy} onClick={() => void unpublish()}>{t.unpublish}</button>}
      </div>
    </section>
  );
}

// ---- the page ----

export function Bouts() {
  const t = drawTexts();
  const w = words();
  const s = state.value!;
  const now = draft.value!;
  const [chosen, setChosen] = useState(1);
  const tatamis = [...new Set(now.bouts.map((bout) => bout.tatami))].sort((a, b) => a - b);
  const tatami = tatamis.includes(chosen) ? chosen : tatamis[0];
  const planned = isPlanned(now);
  const dirty = isDirty(now, s);
  const who = s.config.published && dirty && planned ? affectedLines(now) : null;
  return (
    <>
      <h1>{t.bout.title}</h1>
      {now.bouts.length === 0 ? <div class="empty"><strong>{t.bout.none}</strong>{t.bout.noneText} <a href="#/tatamis">{t.bar.toPlan}</a></div> : (
        <>
          <p class={`note ${planned && !(s.config.published && dirty) ? '' : 'note--warn'}`}>{!planned ? t.bout.old : !s.config.published ? t.bout.unpublished : dirty ? t.bout.pending : t.bout.live}</p>
          {who && who.people > 0 && (
            <details class="panel draw-fold">
              <summary>{t.bout.who}: {t.people(who.people)}, {t.clubs(who.clubs)}</summary>
              <ul class="stack stack--tight">{who.lines.map((line) => <li key={line}>{line}</li>)}</ul>
            </details>
          )}
          <fieldset class="choice">
            <legend class="hidden-text">{t.tatami.title}</legend>
            {tatamis.map((id) => <label key={id}><input type="radio" name="draw-tatami" checked={id === tatami} onChange={() => setChosen(id)} /><span>{w.tatami(id)}</span></label>)}
          </fieldset>
          <section class="stack stack--tight">
            <h2>{w.tatami(tatami!)}, {t.bouts(now.bouts.filter((bout) => bout.tatami === tatami).length)}</h2>
            <ol class="lines">{now.bouts.filter((bout) => bout.tatami === tatami).sort((a, b) => a.number - b.number).map((bout) => <BoutRow key={bout.id} bout={bout} />)}</ol>
          </section>
        </>
      )}
      <DrawBar />
    </>
  );
}

/** Copies a text, and says so in the button. */
export function CopyButton({ text, label }: { text: string; label: string }) {
  const [done, setDone] = useState(false);
  return (
    <button type="button" class="link-button" onClick={() => void navigator.clipboard.writeText(text).then(() => { setDone(true); setTimeout(() => setDone(false), 2500); }, () => undefined)}>
      <Icon name={done ? 'check' : 'copy'} size={18} /><span aria-live="polite">{done ? drawTexts().copied : label}</span>
    </button>
  );
}
