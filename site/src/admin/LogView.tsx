// The last changes, with their undo.
import { useEffect, useState } from 'preact/hooks';
import type { LogLine } from '../../../shared/api.ts';
import { NoAnswer, ScriptError } from '../data/script.ts';
import { language } from '../ui/i18n.ts';
import { confirm } from './Confirm.tsx';
import { explain } from './explain.ts';
import { ask, run, state } from './store.ts';
import { adminTexts } from './texts.ts';

const when = (at: string): string => (Number.isNaN(Date.parse(at)) ? at
  : new Date(at).toLocaleString(language.value === 'ca' ? 'ca-ES' : 'es-ES', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }));

export function LogView() {
  const t = adminTexts();
  const l = t.log;
  const [lines, setLines] = useState<LogLine[] | null>(null);
  const [failed, setFailed] = useState<unknown>(null);
  // Again after every read of the data, so that a change appears.
  useEffect(() => {
    ask('admin.log', { limit: 100 }).then((answer) => { setLines(answer.lines); setFailed(null); }, (error) => {
      if (!(error instanceof ScriptError || error instanceof NoAnswer)) throw error;
      setFailed(error);
    });
  }, [state.value]);

  async function undo(line: LogLine) {
    if (!await confirm({ title: l.undoTitle, text: l.undoText(line.summary, line.who, when(line.at)), action: l.undo })) return;
    await run({ busy: t.saving, done: l.undone, explain }, () => ask('admin.undo', { logId: line.id }));
  }
  return (
    <>
      <h1>{l.title}</h1>
      <p class="muted">{l.intro}</p>
      {failed !== null && <p class="note note--error">{explain(failed)}</p>}
      {lines === null ? failed === null && <p class="ghost admin-wait" aria-busy="true">{t.loading}</p>
        : lines.length === 0 ? <p class="empty"><strong>{l.none}</strong>{l.noneText}</p> : (
          <ul class="admin-log">
            {lines.map((line) => (
              <li key={line.id}>
                <span class="muted num">{when(line.at)}, {line.who}</span>
                <span>{line.summary}</span>
                {line.canUndo && <button type="button" class="link-button" aria-label={`${l.undo}: ${line.summary}`} onClick={() => void undo(line)}>{l.undo}</button>}
              </li>
            ))}
          </ul>
        )}
    </>
  );
}
