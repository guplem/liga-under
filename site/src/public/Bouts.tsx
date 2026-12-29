import { tatamiBoard } from '../../../shared/running.ts';
import type { PublicBout } from '../../../shared/tabs.ts';
import type { LiveData } from '../data/live.ts';
import { BoutCard, BoutLine } from '../ui/Bout.tsx';
import { words } from '../ui/words.ts';
import { pageTexts } from './pageTexts.ts';
import { Empty, Page, useTitle } from './parts.tsx';

export function Bouts({ data, tatami }: { data: LiveData | null; tatami: string }) {
  const t = pageTexts().bouts;
  useTitle(tatami ? `${words().tatami(Number(tatami))} · ${t.title}` : t.title);
  return (
    <Page data={data} title={t.title} soon="bouts">
      {(live) => {
        const board = tatamiBoard(live.bouts);
        const shown = tatami ? board.filter((item) => String(item.tatami) === tatami) : board;
        return (
          <>
            <div class="stack">
              <h1>{t.title}</h1>
              <nav class="chips" aria-label={t.filter}>
                <a href="#/combates" aria-current={tatami ? undefined : 'true'}>{t.all}</a>
                {board.map((item) => <a key={item.tatami} href={`#/combates/${item.tatami}`} aria-current={String(item.tatami) === tatami ? 'true' : undefined}>{words().tatami(item.tatami)}</a>)}
              </nav>
            </div>
            {shown.length === 0 && <Empty title={t.unknown}>{t.unknownText}</Empty>}
            {shown.map((item) => <Tatami key={item.tatami} number={item.tatami} bouts={item.bouts} live={live} />)}
          </>
        );
      }}
    </Page>
  );
}

function Tatami({ number, bouts, live }: { number: number; bouts: PublicBout[]; live: LiveData }) {
  const t = pageTexts().bouts;
  const ongoing = bouts.filter((bout) => bout.status === 'ongoing');
  const [next, ...upcoming] = bouts.filter((bout) => bout.status === 'scheduled');
  const done = bouts.filter((bout) => bout.status === 'finished').reverse();
  return (
    <section class="stack" data-nosnippet aria-labelledby={`tatami-${number}`}>
      <h2 id={`tatami-${number}`}>{words().tatami(number)}</h2>
      {ongoing.length === 0 && !next && <p><span class="tag tag--ok">{t.over}</span></p>}
      {(ongoing.length > 0 || next) && (
        <div class="grid">
          {ongoing.map((bout) => <BoutCard key={bout.id} bout={bout} live={live} />)}
          {next && <BoutCard key={next.id} bout={next} live={live} note={t.next} />}
        </div>
      )}
      {upcoming.length > 0 && (
        <div class="stack stack--tight">
          <h3>{t.upcoming}</h3>
          <div class="lines">{upcoming.map((bout) => <BoutLine key={bout.id} bout={bout} live={live} />)}</div>
        </div>
      )}
      {done.length > 0 && (
        <details class="fold">
          <summary>{t.done(done.length)}</summary>
          <div class="lines">{done.map((bout) => <BoutLine key={bout.id} bout={bout} live={live} />)}</div>
        </details>
      )}
    </section>
  );
}
