// A result that needs a person: somebody saved another one, or the script did not accept it.
import { useEffect, useRef, useState } from 'preact/hooks';
import type { Round } from '../../../shared/model.ts';
import type { PublicBout } from '../../../shared/tabs.ts';
import type { LiveData } from '../data/live.ts';
import { peopleOf } from '../ui/Bout.tsx';
import { language } from '../ui/i18n.ts';
import { words } from '../ui/words.ts';
import { outbox } from './desk.ts';
import type { Problem, SaveWork } from './outbox.ts';
import { resultSentence } from './ResultForm.tsx';
import { deskTexts } from './texts.ts';

const clock = (iso: string): string | null => {
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? null : date.toLocaleTimeString(language.value, { hour: '2-digit', minute: '2-digit' });
};

function Result({ title, note, bout, rounds, live }: { title: string; note?: string | null; bout: PublicBout; rounds: readonly Round[]; live: LiveData }) {
  const t = deskTexts().problems;
  const w = words();
  const people = peopleOf(bout, live);
  return (
    <section class="panel compare__one">
      <h2>{title}</h2>
      {note && <p class="muted">{note}</p>}
      <p class="compare__people"><span class="won--blue">{people.name.blue}</span><span class="won--red">{people.name.red}</span></p>
      {rounds.map((round, i) => <p key={i} class="compare__round"><span>{w.round(i + 1)}</span><b><span class="won--blue">{round.blue}</span>–<span class="won--red">{round.red}</span></b></p>)}
      <p><strong>{resultSentence(bout.kind, rounds, people) ?? t.none}</strong></p>
    </section>
  );
}

const asBout = (work: SaveWork, bout: PublicBout | undefined): PublicBout => ({
  ...(bout ?? { extraFor: '', origin: '', updatedAt: '', walkover: false, blueWins: 0, redWins: 0, winner: null, stats: null }),
  id: work.boutId, leagueId: work.leagueId, kind: work.isFinal ? 'final' : 'league', tatami: work.tatami, number: work.number,
  blueId: work.blueId, redId: work.redId, status: work.status, rounds: work.rounds, version: work.version,
});

export function ProblemView({ problem, bout, live, onCheck, onDone }: { problem: Problem; bout: PublicBout | undefined; live: LiveData; onCheck(): void; onDone(): void }) {
  const t = deskTexts().problems;
  const [sure, setSure] = useState(false);
  const title = useRef<HTMLHeadingElement>(null);
  useEffect(() => { title.current?.focus(); }, []);
  const { mine, item } = problem;
  const head = (text: string, help: string) => <><h1 ref={title} tabIndex={-1} style="outline:none">{text}</h1><p>{help}</p></>;
  const back = <button type="button" class="link-button" onClick={onDone}>{t.back}</button>;

  if (problem.kind === 'conflict') {
    const { current, otherRivals } = problem;
    const time = clock(current.updatedAt);
    const choose = (choice: 'mine' | 'other') => () => { outbox.resolve(current.id, choice); onDone(); };
    return (
      <div class="stack compare">
        {otherRivals ? head(t.rivals(mine.number), t.rivalsHelp) : head(t.conflict(mine.number), t.conflictHelp)}
        <div class="compare__both">
          <div class="stack">
            <Result title={t.other} note={time && t.at(time)} bout={current} rounds={current.rounds} live={live} />
            <button type="button" class="button button--second" onClick={choose('other')}>{otherRivals ? t.forget : t.keepOther}</button>
          </div>
          <div class="stack">
            <Result title={t.mine} note={t.wrote(clock(new Date(item.at).toISOString())!)} bout={asBout(problem.mine, bout)} rounds={problem.mine.rounds} live={live} />
            <button type="button" class="button" onClick={otherRivals ? onCheck : choose('mine')}>{otherRivals ? t.check : t.saveMine}</button>
          </div>
        </div>
        <div>{back}</div>
      </div>
    );
  }
  const { reason = '', code } = problem.error;
  return (
    <div class="stack compare">
      {mine.kind === 'csv' ? head(t.files(mine.number), t.filesReason) : head(t.refused(mine.number), t.reasons[reason] ?? t.reasons[code] ?? t.reason)}
      {mine.kind === 'save' && <Result title={t.mine} bout={asBout(mine, bout)} rounds={mine.rounds} live={live} />}
      <div class="row">
        <button type="button" class="button" onClick={() => { outbox.retry(item.key); onDone(); }}>{t.retry}</button>
        {mine.kind === 'save' && mine.status === 'finished' && bout && <button type="button" class="button button--second" onClick={onCheck}>{deskTexts().edit}</button>}
        <button type="button" class="link-button" onClick={() => { if (!sure) return setSure(true); outbox.drop(item.key); onDone(); }}>{sure ? t.sure : t.drop}</button>
      </div>
      <div>{back}</div>
    </div>
  );
}
