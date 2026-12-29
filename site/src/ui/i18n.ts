// Languages. Each part of the site has its own texts: an object for Spanish, and the same shape for the others.
import { signal } from '@preact/signals';

export type Language = 'es' | 'ca' | 'en';
const STORE = 'liga-under:language';

export function pickLanguage(saved: string | null, browser: readonly string[], allowed: readonly Language[]): Language {
  const wanted = [saved ?? '', ...browser].map((tag) => tag.slice(0, 2).toLowerCase());
  return (wanted.find((tag) => (allowed as readonly string[]).includes(tag)) as Language | undefined) ?? 'es';
}

const read = () => { try { return localStorage.getItem(STORE); } catch { return null; } };
export const language = signal<Language>('es');
export function startLanguage(allowed: readonly Language[]): void {
  language.value = pickLanguage(read(), navigator.languages ?? [navigator.language], allowed);
  document.documentElement.lang = language.value;
}
export function setLanguage(next: Language): void {
  language.value = next;
  document.documentElement.lang = next;
  try { localStorage.setItem(STORE, next); } catch { /* Private mode: it lasts for this visit. */ }
}
/** `const t = texts(HOME)` inside a component gives the texts of the current language. */
export const texts = <T,>(all: { es: T } & Partial<Record<Language, T>>): T => all[language.value] ?? all.es;

const LOCALES = { es: 'es-ES', ca: 'ca-ES', en: 'en-GB' };
export const longDate = (iso: string): string =>
  new Intl.DateTimeFormat(LOCALES[language.value], { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${iso}T00:00:00Z`));
export const euros = (amount: number): string =>
  new Intl.NumberFormat(LOCALES[language.value], { style: 'currency', currency: 'EUR', minimumFractionDigits: Number.isInteger(amount) ? 0 : 2 }).format(amount);
