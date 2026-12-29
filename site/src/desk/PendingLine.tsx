// What is not in the script yet, always in the same place at the bottom, until there is nothing.
import { Icon } from '../ui/Icon.tsx';
import { outbox, signedIn } from './desk.ts';
import { deskTexts } from './texts.ts';

export function PendingLine({ deciding, onDecide, onPassword }: { /** The person is already looking at it. */ deciding: boolean; onDecide(key: string): void; onPassword(): void }) {
  const t = deskTexts().line;
  const waiting = outbox.items.value.filter((item) => item.state === 'waiting');
  const problems = outbox.problems.value;
  const { errors, unsafe } = outbox.status.value;
  if (waiting.length === 0 && problems.length === 0) return null;
  const blocked = new Set(problems.map((problem) => problem.item.work.boutId));
  const results = new Set(waiting.filter(({ work }) => work.kind === 'save' && work.status === 'finished' && !blocked.has(work.boutId)).map((item) => item.work.boutId)).size;
  const others = waiting.filter((item) => !blocked.has(item.work.boutId)).length;
  if (others === 0 && deciding) return null;
  const stuck = errors > 0 || !signedIn.value;
  return (
    <div class="waiting no-print" role="status">
      {problems[0] && !deciding && (
        <div class="waiting__line waiting__line--decide">
          <Icon name="warning" /><strong>{t.decide(new Set(problems.map((problem) => problem.item.work.boutId)).size)}</strong>
          <button type="button" class="button button--light" onClick={() => onDecide(problems[0]!.item.key)}>{t.see}</button>
        </div>
      )}
      {others > 0 && (
        <div class={`waiting__line ${stuck ? 'waiting__line--stuck' : ''}`}>
          <Icon name="cloud" /><span><strong>{results > 0 ? t.results(results) : t.changes(others)}.</strong> {!signedIn.value ? t.password : unsafe ? '' : t.safe} {unsafe && <strong>{t.unsafe}</strong>}</span>
          {!signedIn.value ? <button type="button" class="link-button" onClick={onPassword}>{t.write}</button> : errors > 0 && <button type="button" class="link-button" onClick={() => outbox.now()}>{t.now}</button>}
        </div>
      )}
    </div>
  );
}
