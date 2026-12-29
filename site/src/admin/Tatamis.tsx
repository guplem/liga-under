// How many tatamis there are, their protector sizes, and the plan that puts each league on one of them.
import { useState } from 'preact/hooks';
import { groupBy } from '../../../shared/effective.ts';
import { AGES, type League } from '../../../shared/model.ts';
import { estimateHours, type PlanProblem } from '../../../shared/planner.ts';
import { Icon } from '../ui/Icon.tsx';
import { leagueTitle, words } from '../ui/words.ts';
import { DrawBar, draft, edit, nameOf, titleOf } from './Bouts.tsx';
import { blockers, calculate, fits, homeless, isPlanned, keepsPlaces, otherDraw, peopleOf, resize, setFixed, setSeed, summaries, toggleSize, type Draft } from './draft.ts';
import { drawTexts, duration } from './drawTexts.ts';
import { message, state } from './store.ts';

const SIZES = [0, 1, 2, 3, 4, 5];
const inWords = (items: readonly (string | number)[]): string => {
  const list = items.map(String);
  return list.length < 2 ? list.join('') : `${list.slice(0, -1).join(', ')}${drawTexts().and}${list.at(-1)}`;
};

/** Each problem as a sentence with what to do, and a button when the page can do it. */
function Problems({ problems, now, change }: { problems: PlanProblem[]; now: Draft; change(next: Draft): void }) {
  const t = drawTexts().tatami;
  const w = words();
  const sizesOf = (id: string) => now.leagues.find((league) => league.id === id)?.sizes ?? [];
  // A tatami without company gives one problem for each of its leagues: one sentence is enough.
  const alone = groupBy(problems.filter((problem) => problem.kind === 'needs-company'), (problem) => String(problem.tatami));
  return (
    <section class="note note--error stack stack--tight" role="alert">
      <h2>{t.problems}</h2>
      <ul class="stack stack--tight">
        {problems.map((problem) => {
          if (problem.kind === 'needs-company') return null;
          const league = titleOf(problem.leagueId);
          return (
            <li key={problem.kind + problem.leagueId}>
              {problem.kind === 'too-few' && <>{t.tooFew(league)} <a href={`#/ligas/${encodeURIComponent(problem.leagueId)}`}>{t.toLeagues}</a></>}
              {problem.kind === 'no-tatami-with-size' && t.noSize(league, inWords(problem.sizes), problem.sizes.length > 1)}
              {problem.kind === 'fixed-without-size' && <>{t.fixedSize(league, w.tatami(problem.tatami))} <button type="button" class="link-button" onClick={() => change(setFixed(now, problem.leagueId, null))}>{t.free}</button></>}
            </li>
          );
        })}
        {[...alone].map(([tatami, list]) => {
          const mix = list[0]!.mixWith;
          const together = () => [...list.map((problem) => problem.leagueId), ...mix].reduce((next, id) => setFixed(next, id, Number(tatami)), now);
          return (
            <li key={tatami}>
              {t.company(w.tatami(Number(tatami)), list.map((problem) => titleOf(problem.leagueId)).join('; '))} {mix.length ? t.mix(inWords(mix.map(titleOf))) : t.noMix}{' '}
              {mix.length > 0 && mix.every((id) => sizesOf(id).length > 0) && <button type="button" class="link-button" onClick={() => change(together())}>{t.mixButton}</button>}
            </li>
          );
        })}
      </ul>
    </section>
  );
}

/** Another draw of one league: its pairs before and after. */
function OtherDraw({ now, league, change, close }: { now: Draft; league: League; change(next: Draft): void; close(): void }) {
  const t = drawTexts().tatami;
  const [seed, setSeedShown] = useState<number>();
  const other = otherDraw(now, league.id, state.value!, seed);
  if (!other) return <p class="note">{t.noOther} <button type="button" class="link-button" onClick={close}>{t.leave}</button></p>;
  const same = new Set(other.before.map((pair) => [...pair].sort().join()));
  const list = (title: string, pairs: [string, string][], mark: boolean) => (
    <div><h4>{title}</h4><ol>{pairs.map(([a, b], i) => { const isNew = mark && !same.has([a, b].sort().join()); return <li key={i}>{isNew ? <strong>{nameOf(a)} – {nameOf(b)}</strong> : <>{nameOf(a)} – {nameOf(b)}</>}</li>; })}</ol></div>
  );
  return (
    <div class="draw-other stack stack--tight">
      <div class="draw-other__both">{list(t.before, other.before, false)}{list(t.after, other.after, true)}</div>
      <p class="muted">{t.extra}</p>
      <div class="row">
        <button type="button" class="button button--second" onClick={() => { change(setSeed(now, league.id, other.seed)); close(); }}>{t.use}</button>
        <button type="button" class="link-button" onClick={() => setSeedShown(other.seed)}>{t.next}</button>
        <button type="button" class="link-button" onClick={close}>{t.leave}</button>
      </div>
    </div>
  );
}

export function Tatamis() {
  const t = drawTexts();
  const w = words();
  const s = state.value!;
  const now = draft.value!;
  const [problems, setProblems] = useState<PlanProblem[]>([]);
  const [working, setWorking] = useState(false);
  const [other, setOther] = useState('');
  const planned = isPlanned(now);
  const without = homeless(now);
  const change = (next: Draft) => { setProblems([]); edit(next); };

  function plan() {
    setWorking(true);
    setProblems([]);
    message.value = null;
    // Two frames: the page paints that it is working before the work takes the browser.
    requestAnimationFrame(() => requestAnimationFrame(() => {
      const result = calculate(draft.value!, state.value!);
      if (result.problems.length === 0) {
        edit(result.draft);
        const broken = blockers(result.draft, state.value!).some((one) => one.kind === 'broken');
        message.value = broken ? { kind: 'error', text: t.tatami.broken } : { kind: 'ok', text: t.tatami.ready };
      }
      setProblems(result.problems);
      setWorking(false);
    }));
  }

  const perHour = Object.fromEntries(AGES.map((age) => [age, s.config.ages[age].boutsPerHour])) as Parameters<typeof estimateHours>[2];
  const guess = estimateHours(now.leagues.map((league) => ({ age: league.age, people: peopleOf(now, league.id, s).length })), now.tatamis.length, perHour);
  const plans = now.bouts.length ? summaries(now, s) : [];
  const busiest = plans.reduce((most, one) => (one.hours > most.hours ? one : most), plans[0] ?? { tatami: 0, hours: 0 });
  const average = plans.reduce((sum, one) => sum + one.hours, 0) / Math.max(1, plans.length);

  return (
    <>
      <h1>{t.tatami.title}</h1>
      <section class="stack">
        <div class="draw-count" role="group" aria-label={t.tatami.how}>
          <span>{t.tatami.how}</span>
          <button type="button" class="draw-step" aria-label={t.tatami.less} disabled={now.tatamis.length <= 1} onClick={() => change(resize(now, now.tatamis.length - 1))}>−</button>
          <strong class="num" aria-live="polite">{now.tatamis.length}</strong>
          <button type="button" class="draw-step" aria-label={t.tatami.more} disabled={now.tatamis.length >= 40} onClick={() => change(resize(now, now.tatamis.length + 1))}>+</button>
        </div>
        <div class="draw-tatamis">
          {now.tatamis.map((tatami) => (
            <fieldset key={tatami.id} class="panel draw-sizes">
              <legend><strong>{w.tatami(tatami.id)}</strong> <span class="muted">{t.tatami.sizes}</span></legend>
              <div>{SIZES.map((size) => <button type="button" key={size} aria-pressed={tatami.sizes.includes(size)} aria-label={t.tatami.size(w.tatami(tatami.id), size)} onClick={() => change(toggleSize(now, tatami.id, size))}>{size}</button>)}</div>
            </fieldset>
          ))}
        </div>
        {without.length > 0 && (
          <div class="note note--warn"><ul>{without.map((league) => <li key={league.id}>{t.tatami.homeless(leagueTitle(league), inWords(league.sizes), league.sizes.length > 1)}</li>)}</ul><p>{t.tatami.homelessText}</p></div>
        )}
        {now.leagues.length > 0 && (
          <>
            {!planned && <p>{t.tatami.estimate(t.bouts(guess.leagueBouts + guess.finals), duration(guess.hoursEach))}</p>}
            {s.bouts.length > 0 && <label class="check"><input type="checkbox" checked={keepsPlaces(now, s)} onChange={(event) => change({ ...now, keep: event.currentTarget.checked, touched: true })} /><span>{t.tatami.keep}</span></label>}
            <div><button type="button" class={`button ${planned ? 'button--second' : ''}`} disabled={working} aria-busy={working || undefined} onClick={plan}>{working ? t.tatami.working : now.bouts.length ? t.tatami.again : t.tatami.calculate}</button></div>
          </>
        )}
        {problems.length > 0 && <Problems problems={problems} now={now} change={change} />}
      </section>

      <section class="stack">
        <h2>{t.tatami.preview}</h2>
        {plans.length === 0 ? <div class="empty"><strong>{t.tatami.noPlan}</strong>{t.tatami.noPlanText}</div> : (
          <>
            {!planned && <p class="note note--warn">{t.tatami.old}</p>}
            <p>{t.tatami.busiest(w.tatami(busiest.tatami), duration(busiest.hours), duration(average))}{plans.some((one) => one.shortRests > 0) && ` ${t.tatami.restsHelp(s.config.restTarget)}`}</p>
            <div class="draw-plans">
              {plans.map((one) => (
                <article key={one.tatami} class="panel draw-plan">
                  <h3>{w.tatami(one.tatami)}</h3>
                  <p class="row">
                    <strong>{t.tatami.hours(duration(one.hours))}</strong><span>{t.bouts(one.bouts)}</span>
                    {one.sizes.length > 0 && <span>{t.tatami.sizesUsed(inWords(one.sizes))}</span>}
                    {one.shortRests > 0 && <span class="tag tag--warn">{t.tatami.rests(one.shortRests)}</span>}
                  </p>
                  <div class="draw-load" aria-hidden="true"><span style={`width:${Math.round((100 * one.hours) / Math.max(busiest.hours, 0.01))}%`} /></div>
                  {one.leagues.length === 0 && <p class="muted">{t.tatami.empty}</p>}
                  <ul>
                    {one.leagues.map(({ league, bouts }) => (
                      <li key={league.id}>
                        <span>{leagueTitle(league)}<small>{t.bouts(bouts)}</small></span>
                        <select class="input" aria-label={t.tatami.place(leagueTitle(league))} value={String(now.fixed[league.id] ?? '')} onChange={(event) => change(setFixed(now, league.id, event.currentTarget.value ? Number(event.currentTarget.value) : null))}>
                          <option value="">{t.tatami.auto}</option>
                          {now.tatamis.map((tatami) => <option key={tatami.id} value={String(tatami.id)} disabled={!fits(league, tatami)}>{fits(league, tatami) ? w.tatami(tatami.id) : t.tatami.without(w.tatami(tatami.id))}</option>)}
                        </select>
                        {bouts > 1 && other !== league.id && <button type="button" class="link-button" onClick={() => setOther(league.id)}><Icon name="edit" size={16} />{t.tatami.other}</button>}
                        {other === league.id && <OtherDraw now={now} league={league} change={change} close={() => setOther('')} />}
                      </li>
                    ))}
                  </ul>
                </article>
              ))}
            </div>
          </>
        )}
      </section>
      <DrawBar />
    </>
  );
}
