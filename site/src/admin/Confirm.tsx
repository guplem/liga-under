// The question before anything that is hard to take back: what will happen, and to whom.
// `if (await confirm({ title, text, action, danger })) …`. The App renders <ConfirmHost /> once.
import { signal } from '@preact/signals';
import { useEffect, useRef, useState } from 'preact/hooks';
import { adminTexts } from './texts.ts';

export interface Question {
  title: string;
  /** Each line is a paragraph. */
  text: string;
  /** The words of the button that does it. */
  action: string;
  danger?: boolean;
  /** A word that the person must type before the button works. */
  type?: string;
}
const open = signal<(Question & { answer(yes: boolean): void }) | null>(null);

export function confirm(question: Question): Promise<boolean> {
  open.value?.answer(false);
  return new Promise((resolve) => {
    open.value = { ...question, answer: (yes) => { open.value = null; resolve(yes); } };
  });
}

function Dialog({ question }: { question: NonNullable<typeof open.value> }) {
  const ref = useRef<HTMLDialogElement>(null);
  const [typed, setTyped] = useState('');
  const t = adminTexts();
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    ref.current!.showModal();
    return () => before?.focus();
  }, []);
  const ready = !question.type || typed.trim().toUpperCase() === question.type.toUpperCase();
  return (
    <dialog ref={ref} class="ask" aria-labelledby="ask-title" onCancel={(event) => { event.preventDefault(); question.answer(false); }}>
      <form class="stack" onSubmit={(event) => { event.preventDefault(); if (ready) question.answer(true); }}>
        <h2 id="ask-title">{question.title}</h2>
        <div class="stack stack--tight ask__text">{question.text.split('\n').map((line, i) => <p key={i}>{line}</p>)}</div>
        {question.type && (
          <label class="field"><span>{t.typeWord(question.type)}</span><input value={typed} autocomplete="off" onInput={(event) => setTyped(event.currentTarget.value)} /></label>
        )}
        <div class="row ask__actions">
          <button type="button" class="button button--second" autofocus onClick={() => question.answer(false)}>{t.cancel}</button>
          <button type="submit" class={`button${question.danger ? ' button--danger' : ''}`} disabled={!ready}>{question.action}</button>
        </div>
      </form>
    </dialog>
  );
}

export function ConfirmHost() {
  return open.value && <Dialog key={open.value.title + open.value.text} question={open.value} />;
}
