// The list on paper, with boxes to write in, for the day when everything fails. Only the printer sees it.
import type { Side } from '../../../shared/model.ts';
import type { PublicBout } from '../../../shared/tabs.ts';
import type { LiveData } from '../data/live.ts';
import { peopleOf } from '../ui/Bout.tsx';
import { longDate } from '../ui/i18n.ts';
import { words } from '../ui/words.ts';
import { deskTexts } from './texts.ts';

/** The winner of a level round has a circle, as a person would draw it. */
function points(bout: PublicBout, index: number, side: Side) {
  const round = bout.status === 'finished' ? bout.rounds[index] : undefined;
  if (!round) return null;
  return round.blue === round.red && round.winner === side ? <span class="paper__circle">{round[side]}</span> : round[side];
}

export function PrintList({ tatami, bouts, live }: { tatami: number; bouts: readonly PublicBout[]; live: LiveData }) {
  const t = deskTexts();
  const w = words();
  const { name, edition, date } = live.config;
  return (
    <div class="paper">
      <h1>{w.tatami(tatami)}</h1>
      <p><strong>{name} · {edition}</strong>{date && ` · ${longDate(date)}`}</p>
      <p>{t.sheet.boxes}</p>
      <table>
        <thead><tr><th>{t.head.number}</th><th>{t.head.blue}</th>{[1, 2, 3].map((n) => <th key={n} colSpan={2}>{w.round(n)}</th>)}<th>{t.head.red}</th><th>{t.sheet.wins}</th></tr></thead>
        <tbody>
          {bouts.map((bout) => {
            const people = peopleOf(bout, live);
            const known = bout.blueId !== '' && bout.redId !== '';
            const side = (which: 'blue' | 'red') => <td class={`paper__${which}`}>{known && <><b>{people.name[which]}</b><small>{people.club[which]}</small></>}{which === 'blue' && <small>{people.league}</small>}</td>;
            return (
              <tr key={bout.id}>
                <td class="paper__n"><b>{bout.number}</b><small>{bout.kind === 'final' ? w.final : ''}</small></td>
                {side('blue')}
                {bout.walkover ? <td colSpan={6} class="paper__off">{t.walkover}</td> : [0, 1, 2].flatMap((i) => (['blue', 'red'] as const).map((which) => (
                  <td key={`${i}${which}`} class={`paper__box paper__box--${which} ${i === 2 && bout.kind === 'league' ? 'paper__box--none' : ''}`}>{points(bout, i, which)}</td>
                )))}
                {side('red')}
                <td class="paper__wins">{bout.status !== 'finished' || bout.walkover ? '' : bout.winner ? w[bout.winner] : w.draw}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
