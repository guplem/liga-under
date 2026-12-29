// All the bouts of one tatami, in order, like the spreadsheet of the first edition.
import type { PublicBout } from '../../../shared/tabs.ts';
import type { LiveData } from '../data/live.ts';
import { peopleOf } from '../ui/Bout.tsx';
import { Icon } from '../ui/Icon.tsx';
import { words } from '../ui/words.ts';
import { deskTexts } from './texts.ts';

export type SendState = 'pending' | 'sending' | 'saved' | 'problem' | null;
/** The bout that the table must look at: the one on the mat, or the first one that can be fought. */
export const currentBout = (bouts: readonly PublicBout[]): PublicBout | null =>
  bouts.find((bout) => bout.status === 'ongoing') ?? bouts.find((bout) => bout.status === 'scheduled' && bout.blueId !== '' && bout.redId !== '') ?? null;

export function BoutList({ bouts, live, stateOf, onStart, onOpen }: {
  bouts: readonly PublicBout[]; live: LiveData; stateOf(boutId: string): SendState; onStart(bout: PublicBout): void; onOpen(bout: PublicBout): void;
}) {
  const t = deskTexts();
  const w = words();
  const current = currentBout(bouts);
  return (
    // A key that stays pressed after saving must not start the next bout.
    <table class="desk no-print" onKeyDown={(event) => { if (event.repeat && event.key === 'Enter') event.preventDefault(); }}>
      <thead><tr><th class="desk__n" scope="col">{t.head.number}</th><th scope="col">{t.head.blue}</th><th class="desk__score" scope="col"><span class="hidden-text">{t.head.state}</span></th><th class="desk__red" scope="col">{t.head.red}</th><th scope="col"><span class="hidden-text">{t.enter}</span></th></tr></thead>
      <tbody>
        {bouts.map((bout) => {
          const people = peopleOf(bout, live);
          const open = bout.blueId !== '' && bout.redId !== '';
          const done = bout.status === 'finished';
          const sending = stateOf(bout.id);
          return (
            <tr key={bout.id} id={`bout-${bout.id}`} data-bout={bout.id} class={`${bout === current ? 'is-current' : ''} ${done ? 'is-done' : ''}`} aria-current={bout === current ? 'true' : undefined}>
              <td class="desk__n">{bout.number}</td>
              <td class={`desk__side desk__blue ${bout.winner === 'blue' ? 'is-winner' : ''}`}><b>{people.name.blue}</b><small>{people.club.blue}</small></td>
              <td class="desk__score">
                {done && !bout.walkover ? <b>{bout.blueWins}–{bout.redWins}</b> : bout.status === 'ongoing' ? <span class="tag tag--live">{w.now}</span> : done ? '—' : w.versus}
                {sending === 'saved' ? <span class="tag tag--ok"><Icon name="check" size={14} />{t.saved}</span>
                  : sending === 'problem' ? <span class="tag tag--error"><Icon name="warning" size={14} />{t.problem}</span>
                  : sending && <span class="tag tag--warn"><Icon name="cloud" size={14} />{sending === 'pending' ? t.pending : t.saving}</span>}
              </td>
              <td class={`desk__side desk__red ${bout.winner === 'red' ? 'is-winner' : ''}`}><b>{people.name.red}</b><small>{people.club.red}</small></td>
              <td class="desk__do">
                {sending === 'problem' ? <button type="button" class="button button--danger" onClick={() => onOpen(bout)}>{t.decide}</button>
                  : bout.walkover ? <><span class="muted">{t.walkover}</span> <button type="button" class="link-button" onClick={() => onOpen(bout)}>{t.fought}</button></>
                  : !open ? <span class="muted">{t.waiting}</span>
                  : done ? <button type="button" class="desk__edit" onClick={() => onOpen(bout)}><Icon name="edit" size={18} />{t.edit}</button>
                  : bout.status === 'ongoing' ? <button type="button" class="button" onClick={() => onOpen(bout)}>{t.enter}</button>
                  : <button type="button" class={`button ${bout === current ? '' : 'button--second'}`} onClick={() => onStart(bout)}><Icon name="play" size={18} />{t.start}</button>}
              </td>
              <td class="desk__league">{bout.kind === 'final' && <strong>{w.final} · </strong>}{people.league}{bout.extraFor && ` · ${w.extra(live.competitors.get(bout.extraFor)?.name ?? '')}`}</td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}
