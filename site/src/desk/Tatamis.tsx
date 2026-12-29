import { useEffect, useRef } from 'preact/hooks';
import { tatamiBoard } from '../../../shared/running.ts';
import type { PublicBout } from '../../../shared/tabs.ts';
import { words } from '../ui/words.ts';
import { deskTexts } from './texts.ts';

export function Tatamis({ bouts, onChoose }: { bouts: readonly PublicBout[]; onChoose(tatami: number): void }) {
  const t = deskTexts().tatamis;
  const w = words();
  const title = useRef<HTMLHeadingElement>(null);
  useEffect(() => { title.current?.focus(); }, []);
  return (
    <div class="stack no-print">
      <h1 ref={title} tabIndex={-1} style="outline:none">{t.title}</h1>
      <div class="tatamis">
        {tatamiBoard(bouts).map(({ tatami, now, next, left }) => (
          <button type="button" key={tatami} class="tatamis__one" onClick={() => onChoose(tatami)}>
            <strong>{w.tatami(tatami)}</strong>
            <span>{now ? <span class="tag tag--live">{t.now(now.number)}</span> : next ? t.next(next.number) : t.done}</span>
            {left > 0 && <small>{t.left(left)}</small>}
          </button>
        ))}
      </div>
    </div>
  );
}
