import type { ComponentChildren } from 'preact';
import { ENVIRONMENT, ROOT } from '../env.ts';
import { language, setLanguage, type Language } from './i18n.ts';
import { words } from './words.ts';

const NAMES: Record<Language, string> = { ca: 'Català', es: 'Español', en: 'English' };

export function Languages({ allowed }: { allowed: readonly Language[] }) {
  return (
    <div class="langs" role="group" aria-label={words().language}>
      {allowed.map((code) => (
        <button type="button" key={code} aria-pressed={language.value === code} aria-label={NAMES[code]} onClick={() => setLanguage(code)}>{code.toUpperCase()}</button>
      ))}
    </div>
  );
}

/** The header, the main area and the footer of every page. */
export function Shell({ title, menu, end, foot, children }: { title?: string; menu?: ComponentChildren; end?: ComponentChildren; foot?: ComponentChildren; children: ComponentChildren }) {
  const w = words();
  return (
    <>
      <a class="skip" href="#main" onClick={(event) => { event.preventDefault(); document.getElementById('main')?.focus(); }}>{w.skip}</a>
      {ENVIRONMENT !== 'PRODUCTION' && <p class="test-strip">{w.test}</p>}
      <header class="top">
        <div class="top__in">
          <a class="brand" href={`${ROOT}#/`}><img src={`${ROOT}brand/logo-96.webp`} alt="" width="42" height="42" />{title ?? 'Liga UNDER'}</a>
          {menu}
          <div class="top__end">{end}</div>
        </div>
      </header>
      <main id="main" tabIndex={-1} style="flex:1;display:flex;flex-direction:column;outline:none">{children}</main>
      {foot}
    </>
  );
}
