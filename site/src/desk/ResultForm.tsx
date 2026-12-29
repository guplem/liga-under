// The points of each round. The page says who wins; the referee only decides when the points are level or do not decide.
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import type { BoutKind, Round, Side } from '../../../shared/model.ts';
import { checkResult, outcome, roundWinner } from '../../../shared/results.ts';
import type { PublicBout } from '../../../shared/tabs.ts';
import type { BoutPeople } from '../ui/Bout.tsx';
import { words } from '../ui/words.ts';
import { deskTexts } from './texts.ts';

/** After Preact has drawn the change. */
const afterPaint = (work: () => void) => void setTimeout(work);
interface Draft { blue: string; red: string; winner: Side | null }
const empty = (): Draft => ({ blue: '', red: '', winner: null });
const toDraft = (round: Round | undefined): Draft => (round ? { blue: String(round.blue), red: String(round.red), winner: round.winner } : empty());
const isFull = (draft: Draft) => draft.blue !== '' && draft.red !== '';
/** "Gana AZUL, Aina Roca, 2-0", or null while the rounds do not decide a result. */
export function resultSentence(kind: BoutKind, rounds: readonly Round[], people: BoutPeople): string | null {
  if (!checkResult(kind, rounds).ok) return null;
  const t = deskTexts().form;
  const { blueWins, redWins, winner } = outcome(rounds);
  if (!winner) return t.draw;
  return t.winner(words()[winner].toUpperCase(), people.name[winner], winner === 'blue' ? `${blueWins}-${redWins}` : `${redWins}-${blueWins}`);
}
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
  const form = useRef<HTMLFormElement>(null);
  const shownRounds = useRef(rounds);
  useEffect(() => {
    if (shownRounds.current === rounds) return;
    // The points of the files: go to what is still missing, or to save.
    shownRounds.current = rounds;
    setDrafts([0, 1, 2].map((i) => toDraft(rounds[i])));
    afterPaint(() => missing()?.focus());
  }, [rounds]);
  // Before the screen is painted: later, it would take the cursor from somebody who already types in another box.
  useLayoutEffect(() => { steps()[0]?.focus(); }, [bout.id]);

  // The keyboard walks over the boxes, the choice of a level round, and the button that saves.
  const steps = () => [...form.current?.querySelectorAll<HTMLElement>('.points, .pick:not(:has([aria-pressed=true])) button:first-child, [type=submit]') ?? []];
  const missing = () => steps().find((step) => !(step instanceof HTMLInputElement) || step.value === '');
  const after = (place: Element) => steps().find((step) => place.compareDocumentPosition(step) & Node.DOCUMENT_POSITION_FOLLOWING);
  /** Somebody quick is already in another box: the cursor is theirs. */
  const isTyping = () => document.activeElement instanceof HTMLInputElement;
  function onEnter(event: KeyboardEvent): void {
    if (event.key !== 'Enter' || !(event.target instanceof HTMLInputElement)) return;
    event.preventDefault();
    if (event.repeat) return;
    const next = after(event.target);
    if (next?.matches('[type=submit]')) submit();
    else next?.focus();
  }
  function submit(): void {
    if (check?.ok) return onSave(result);
    setTried(true);
    missing()?.focus();
  }

  const opening = drafts.slice(0, 2).filter(isFull).map(toRound);
  const split = opening.length === 2 && outcome(opening).blueWins === 1 && outcome(opening).redWins === 1;
  const shown = bout.kind === 'final' && split ? 3 : 2;
  const visible = drafts.slice(0, shown);
  const full = visible.every(isFull);
  const result = visible.filter(isFull).map(toRound);
  const check = full ? checkResult(bout.kind, result) : null;
  const total = check?.ok ? outcome(result) : null;
  const sentence = full ? resultSentence(bout.kind, result, people) : null;
  const problem = !full ? (shown === 3 && isFull(drafts[0]!) && isFull(drafts[1]!) ? t.third : t.missing) : check && !check.ok ? t.level : null;
  const change = (index: number, part: Partial<Draft>) => setDrafts((now) => now.map((draft, i) => (i === index ? { ...draft, ...part } : draft)));
  const type = (index: number, side: Side, text: string) => change(index, { [side]: text.replace(/\D/g, '').slice(0, 2), winner: null });
  const names = { blue: w.blue.toUpperCase(), red: w.red.toUpperCase() };

  return (
    <form class="result" ref={form} noValidate onKeyDown={onEnter} onSubmit={(event) => { event.preventDefault(); submit(); }}>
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
              <input key={side} class={`points points--${side} ${winner === side ? 'is-winner' : ''}`} inputMode="numeric" autocomplete="off" maxLength={2}
                aria-label={t.points(names[side], i + 1)} value={draft[side]} onInput={(event) => type(i, side, event.currentTarget.value)} onFocus={(event) => event.currentTarget.select()} />
            ))}
            <div class="result__winner" aria-live="polite">
              {level ? (
                <div class={`stack stack--tight ${tried && !winner ? 'note note--error' : ''}`}>
                  <span>{t.level}</span>
                  <div class="pick">{(['blue', 'red'] as const).map((side) => <button type="button" key={side} class={`pick__${side}`} aria-pressed={draft.winner === side} onClick={(event) => { const { currentTarget } = event; change(i, { winner: side }); afterPaint(() => { if (!isTyping()) after(currentTarget)?.focus(); }); }}>{t.wins(names[side])}</button>)}</div>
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
          {sentence ?? <span class={tried ? 'field__error' : 'muted'}>{problem}</span>}
        </p>
        <button class="button button--big" type="submit">{t.save}</button>
        <div class="row"><button type="button" class="link-button" onClick={onCancel}>{t.cancel}</button>{onNotStarted && <button type="button" class="link-button" onClick={onNotStarted}>{t.notStarted}</button>}</div>
      </div>
    </form>
  );
}
