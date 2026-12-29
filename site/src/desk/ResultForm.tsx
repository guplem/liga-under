// The points of each round. The page says who wins; the referee only decides when the points are level or do not decide.
import { useEffect, useRef, useState } from 'preact/hooks';
import type { Round, Side } from '../../../shared/model.ts';
import { checkResult, outcome, roundWinner } from '../../../shared/results.ts';
import type { PublicBout } from '../../../shared/tabs.ts';
import type { BoutPeople } from '../ui/Bout.tsx';
import { words } from '../ui/words.ts';
import { deskTexts } from './texts.ts';

interface Draft { blue: string; red: string; winner: Side | null }
const empty = (): Draft => ({ blue: '', red: '', winner: null });
const toDraft = (round: Round | undefined): Draft => (round ? { blue: String(round.blue), red: String(round.red), winner: round.winner } : empty());
const isFull = (draft: Draft) => draft.blue !== '' && draft.red !== '';
const toRound = (draft: Draft): Round => ({ blue: Number(draft.blue), red: Number(draft.red), winner: draft.winner });

export function ResultForm({ bout, people, rounds, children, onSave, onCancel, onNotStarted }: {
  bout: PublicBout; people: BoutPeople;
  /** Rounds to start from: the saved ones, or the ones of a CSV. */
  rounds: readonly Round[];
  children?: preact.ComponentChildren;
  onSave(rounds: Round[]): void; onCancel(): void; onNotStarted?(): void;
}) {
  const t = deskTexts().form;
  const w = words();
  const [drafts, setDrafts] = useState<Draft[]>(() => [0, 1, 2].map((i) => toDraft(rounds[i])));
  const [tried, setTried] = useState(false);
  const first = useRef<HTMLInputElement>(null);
  useEffect(() => { setDrafts([0, 1, 2].map((i) => toDraft(rounds[i]))); }, [rounds]);
  useEffect(() => { first.current?.focus(); first.current?.select(); }, [bout.id]);

  const opening = drafts.slice(0, 2).filter(isFull).map(toRound);
  const split = opening.length === 2 && outcome(opening).blueWins === 1 && outcome(opening).redWins === 1;
  const shown = bout.kind === 'final' && split ? 3 : 2;
  const visible = drafts.slice(0, shown);
  const full = visible.every(isFull);
  const result = visible.filter(isFull).map(toRound);
  const check = full ? checkResult(bout.kind, result) : null;
  const total = check?.ok ? outcome(result) : null;
  const problem = !full ? (shown === 3 && isFull(drafts[0]!) && isFull(drafts[1]!) ? t.third : t.missing) : check && !check.ok ? t.level : null;
  const change = (index: number, part: Partial<Draft>) => setDrafts(drafts.map((draft, i) => (i === index ? { ...draft, ...part } : draft)));
  const type = (index: number, side: Side, text: string) => change(index, { [side]: text.replace(/\D/g, '').slice(0, 2), winner: null });
  const names = { blue: w.blue.toUpperCase(), red: w.red.toUpperCase() };

  return (
    <form class="result" onSubmit={(event) => { event.preventDefault(); if (check?.ok) onSave(result); else setTried(true); }}>
      <h2 class="hidden-text">{t.title(bout.number)}</h2>
      <div class="bout__sides result__sides">
        {(['blue', 'red'] as const).map((side) => <div key={side} class={`side side--${side}`} style={side === 'red' ? 'grid-column:3' : ''}><span class="side__colour">{names[side]}</span><span class="side__name">{people.name[side]}</span><span class="side__club">{people.club[side]}</span></div>)}
        <span class="bout__score bout__score--vs" style="grid-column:2;grid-row:1">{w.bout(bout.number)}</span>
      </div>
      {children}
      {visible.map((draft, i) => {
        const ready = isFull(draft);
        const winner = ready ? roundWinner(toRound(draft)) : null;
        const level = ready && draft.blue !== '' && Number(draft.blue) === Number(draft.red);
        return (
          <fieldset key={i} class="result__round">
            <legend>{w.round(i + 1)}</legend>
            {(['blue', 'red'] as const).map((side) => (
              <input key={side} ref={i === 0 && side === 'blue' ? first : undefined} class={`points points--${side} ${winner === side ? 'is-winner' : ''}`} inputMode="numeric" autocomplete="off" maxLength={2}
                aria-label={t.points(names[side], i + 1)} value={draft[side]} onInput={(event) => type(i, side, event.currentTarget.value)} onFocus={(event) => event.currentTarget.select()} />
            ))}
            <div class="result__winner" aria-live="polite">
              {level ? (
                <div class={`stack stack--tight ${tried && !winner ? 'note note--error' : ''}`}>
                  <span>{t.level}</span>
                  <div class="pick">{(['blue', 'red'] as const).map((side) => <button type="button" key={side} class={`pick__${side}`} aria-pressed={draft.winner === side} onClick={() => change(i, { winner: side })}>{t.wins(names[side])}</button>)}</div>
                </div>
              ) : winner && (
                <>
                  <strong class={`won won--${winner}`}>{t.wins(names[winner])}</strong>
                  <button type="button" class="link-button" onClick={() => change(i, { winner: draft.winner ? null : winner === 'blue' ? 'red' : 'blue' })}>{draft.winner ? t.byPoints : t.other}</button>
                </>
              )}
            </div>
          </fieldset>
        );
      })}
      <div class="result__end">
        <p class={`result__total ${total ? `result__total--${total.winner ?? 'draw'}` : ''}`} role="status">
          {total ? (total.winner ? t.winner(names[total.winner], people.name[total.winner], total.winner === 'blue' ? `${total.blueWins}-${total.redWins}` : `${total.redWins}-${total.blueWins}`) : t.draw) : <span class={tried ? 'field__error' : 'muted'}>{problem}</span>}
        </p>
        <button class="button button--big" type="submit">{t.save}</button>
        <div class="row"><button type="button" class="link-button" onClick={onCancel}>{t.cancel}</button>{onNotStarted && <button type="button" class="link-button" onClick={onNotStarted}>{t.notStarted}</button>}</div>
      </div>
    </form>
  );
}
