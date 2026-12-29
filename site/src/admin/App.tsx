// The door of the panel, its menu, and the line that says what is happening.
import type { ComponentType } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import { NoAnswer, ScriptError, callPatiently } from '../data/script.ts';
import { language } from '../ui/i18n.ts';
import { route } from '../ui/route.ts';
import { Languages, Shell } from '../ui/Shell.tsx';
import { words } from '../ui/words.ts';
import { Bouts } from './Bouts.tsx';
import { ConfirmHost } from './Confirm.tsx';
import { EventDay } from './EventDay.tsx';
import { explain } from './explain.ts';
import { Leagues } from './Leagues.tsx';
import { LevelCheck } from './LevelCheck.tsx';
import { LogView } from './LogView.tsx';
import { Overview } from './Overview.tsx';
import { Registrations } from './Registrations.tsx';
import { Settings } from './Settings.tsx';
import { load, message, setToken, state, token } from './store.ts';
import { Tatamis } from './Tatamis.tsx';
import { adminTexts } from './texts.ts';

const SCREENS: Record<string, ComponentType> = {
  '': Overview, inscripciones: Registrations, nivel: LevelCheck, ligas: Leagues, tatamis: Tatamis, combates: Bouts, dia: EventDay, ajustes: Settings, registro: LogView,
};
const REFRESH = 60_000;

function Login() {
  const t = adminTexts();
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [seconds, setSeconds] = useState(0);
  const [wrong, setWrong] = useState<unknown>(null);

  async function enter() {
    setBusy(true);
    setWrong(null);
    try {
      const session = await callPatiently('session.open', { role: 'admin', password });
      message.value = null;
      setToken(session.token);
    } catch (error) {
      if (error instanceof ScriptError && error.error.code === 'wait') setSeconds(error.error.seconds ?? 1);
      else setWrong(error);
    }
    setBusy(false);
  }
  useEffect(() => {
    if (seconds <= 0) return;
    const timer = setTimeout(() => {
      setSeconds(seconds - 1);
      if (seconds === 1) void enter(); // The page tries again by itself.
    }, 1000);
    return () => clearTimeout(timer);
  }, [seconds]);

  return (
    <div class="page admin-login">
      <h1>{t.login.title}</h1>
      <form class="panel stack" onSubmit={(event) => { event.preventDefault(); if (!busy && !seconds) void enter(); }}>
        <label class="field"><span>{t.login.password}</span>
          <input type="password" autocomplete="current-password" required autofocus value={password} onInput={(event) => setPassword(event.currentTarget.value)} />
        </label>
        {wrong !== null && <p class="note note--error" role="alert">{explain(wrong)}</p>}
        {seconds > 0 && <p class="note note--warn" role="status">{t.login.wait(seconds)}</p>}
        <button type="submit" class="button" disabled={busy || seconds > 0}>{busy ? t.login.entering : t.login.enter}</button>
      </form>
    </div>
  );
}

/**
 * A read in the background must not move what somebody is writing: any form inside the page, anything
 * with `data-editing`, a dialog or a field with the focus. A form with `data-clean` has nothing to lose.
 */
const writing = (): boolean => message.value?.kind === 'busy'
  || document.querySelector('main form:not([data-clean]), main [data-editing], dialog[open]') !== null
  || /^(INPUT|SELECT|TEXTAREA)$/.test(document.activeElement?.tagName ?? '');

async function read() {
  try {
    await load();
    if (message.value?.kind === 'error') message.value = null;
  } catch (error) {
    if (!(error instanceof ScriptError || error instanceof NoAnswer)) throw error;
    if (token.value) message.value = { kind: 'error', text: explain(error) };
  }
}

export function App() {
  const t = adminTexts();
  const signed = token.value !== '';
  const screen = route.value[0] ?? '';
  const Screen = SCREENS[screen] ?? Overview;

  useEffect(() => { document.title = t.panel; }, [language.value]);
  useEffect(() => {
    if (!signed) return;
    void read();
    const timer = setInterval(() => { if (!document.hidden && !writing()) void read(); }, REFRESH);
    return () => clearInterval(timer);
  }, [signed]);
  useEffect(() => { document.querySelector('.admin-menu [aria-current]')?.scrollIntoView({ block: 'nearest', inline: 'center' }); }, [screen, signed]);

  const menu = signed && (
    <nav class="menu admin-menu">
      {Object.keys(SCREENS).map((key) => <a key={key} href={`#/${key}`} aria-current={key === screen ? 'page' : undefined}>{t.menu[key]}</a>)}
    </nav>
  );
  const end = (
    <>
      <Languages allowed={['es', 'ca']} />
      {signed && <button type="button" class="admin-logout" onClick={() => { message.value = null; setToken(''); }}>{t.logout}</button>}
    </>
  );
  return (
    <Shell menu={menu} end={end}>
      {!signed ? <Login />
        : !state.value ? (
          <div class="page">
            {message.value?.kind === 'error' ? <button type="button" class="button" onClick={() => void read()}>{words().retry}</button> : <p class="ghost admin-wait" aria-busy="true">{t.loading}</p>}
          </div>
        ) : <div class="page admin-page" key={screen}><Screen /></div>}
      <div class="admin-message" role="status">
        {message.value && (
          <p class={`note${message.value.kind === 'error' ? ' note--error' : message.value.kind === 'ok' ? ' note--ok' : ''}`}>
            <span>{message.value.text}</span>
            {message.value.kind !== 'busy' && <button type="button" class="link-button" onClick={() => { message.value = null; }}>{t.close}</button>}
          </p>
        )}
      </div>
      <ConfirmHost />
    </Shell>
  );
}
