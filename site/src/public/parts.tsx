// What the pages under the home share: title, loading, "not yet" and "not found".
import type { ComponentChildren } from 'preact';
import { useEffect } from 'preact/hooks';
import type { LiveData } from '../data/live.ts';
import { words } from '../ui/words.ts';
import { pageTexts } from './pageTexts.ts';

export function useTitle(title: string): void {
  useEffect(() => { document.title = title ? `${title} · Liga UNDER` : 'Liga UNDER · Taekwondo'; }, [title]);
}

/** Pages with the name of a person or a club stay out of the search engines. */
export function useNoindex(): void {
  useEffect(() => {
    const meta = document.createElement('meta');
    meta.name = 'robots';
    meta.content = 'noindex';
    document.head.append(meta);
    return () => meta.remove();
  }, []);
}

export function Empty({ title, children }: { title: string; children?: ComponentChildren }) {
  return <div class="empty"><strong>{title}</strong>{children}</div>;
}

/** The frame of a page: it waits for the data, and before the draw it says when the content will appear. */
export function Page({ data, title, soon, children }: { data: LiveData | null; title: string; soon: 'bouts' | 'leagues' | 'people' | 'club'; children: (data: LiveData) => ComponentChildren }) {
  const t = pageTexts();
  const ready = data && data.config.published && data.bouts.length > 0;
  return (
    <div class="page">
      {!data && <div class="stack" aria-busy="true"><span class="hidden-text">{words().loading}</span><div class="ghost" style="height:2.2rem;width:60%" /><div class="ghost" style="height:9rem" /></div>}
      {data && !ready && <><h1>{title}</h1><Empty title={t.soon.title}>{t.soon[soon]} {t.soon.when}</Empty></>}
      {ready && children(data)}
    </div>
  );
}
