// One password. `again` is the small form over the list, when the session ends in the middle of the day.
import { useEffect, useRef, useState } from 'preact/hooks';
import { ScriptError } from '../data/script.ts';
import { signIn } from './desk.ts';
import { deskTexts } from './texts.ts';

type Trouble = { kind: 'bad' | 'closed' | 'noAnswer' | 'failed' } | { kind: 'wait' | 'busy'; seconds: number };
const troubleOf = (error: unknown): Trouble => {
  if (!(error instanceof ScriptError)) return { kind: 'noAnswer' };
  const { code, seconds = 5 } = error.error;
  if (code === 'wait') return { kind: 'wait', seconds };
  if (code === 'busy') return { kind: 'busy', seconds: 3 };
  return { kind: code === 'bad-password' ? 'bad' : code === 'closed' ? 'closed' : 'failed' };
};

export function Login({ again = false }: { again?: boolean }) {
  const t = deskTexts().login;
  const [password, setPassword] = useState('');
  const [visible, setVisible] = useState(false);
  const [sending, setSending] = useState(false);
  const [trouble, setTrouble] = useState<Trouble | null>(null);
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => { if (!again) input.current?.focus(); }, []);

  async function enter(): Promise<void> {
    if (password === '' || sending) return input.current?.focus();
    setSending(true);
    try {
      await signIn(password);
    } catch (error) {
      const next = troubleOf(error);
      setTrouble(next);
      setSending(false);
      if (!('seconds' in next)) input.current?.select();
    }
  }
  const left = trouble && 'seconds' in trouble ? trouble.seconds : null;
  useEffect(() => {
    if (left === null || sending) return;
    const timer = setTimeout(() => (left > 1 ? setTrouble({ ...trouble!, seconds: left - 1 } as Trouble) : void enter()), 1000);
    return () => clearTimeout(timer);
  }, [trouble, sending]);

  const Title = again ? 'h2' : 'h1';
  return (
    <form id="login" class={`panel stack login no-print ${again ? 'login--again' : ''}`} onSubmit={(event) => { event.preventDefault(); void enter(); }}>
      <Title>{again ? t.again : t.title}</Title>
      {again && <p>{t.againHelp}</p>}
      <div class="field">
        <label for="password">{t.password}</label>
        <input id="password" ref={input} type={(visible ? 'text' : 'password') as 'password'} autocomplete="current-password" autocapitalize="none" autocorrect="off" spellcheck={false} value={password}
          aria-invalid={trouble?.kind === 'bad'} aria-describedby="password-help" onInput={(event) => setPassword(event.currentTarget.value)} />
        <span id="password-help" class={trouble ? 'field__error' : 'field__help'} role="status">
          {!trouble ? t.help : trouble.kind === 'wait' ? t.wait(trouble.seconds) : trouble.kind === 'busy' ? t.busy : t[trouble.kind]}
        </span>
      </div>
      <label class="check"><input type="checkbox" checked={visible} onChange={(event) => setVisible(event.currentTarget.checked)} /><span>{t.show}</span></label>
      <button type="submit" class="button button--big" disabled={sending}>{sending ? t.entering : t.enter}</button>
    </form>
  );
}
