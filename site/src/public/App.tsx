import { useEffect, useRef, useState } from 'preact/hooks';
import { live, startLive } from '../data/session.ts';
import { FIRST_EDITION, ROOT } from '../env.ts';
import { Contact } from '../ui/Contact.tsx';
import { Languages, Shell } from '../ui/Shell.tsx';
import { route } from '../ui/route.ts';
import { Bouts } from './Bouts.tsx';
import { Club } from './Club.tsx';
import { Home } from './Home.tsx';
import { League, Leagues } from './Leagues.tsx';
import { useTitle } from './parts.tsx';
import { Profile, Search } from './People.tsx';
import { publicTexts } from './texts.ts';

const MENU = [['home', ''], ['bouts', 'combates'], ['leagues', 'ligas'], ['people', 'competidores']] as const;

export function App() {
  const t = publicTexts();
  const [section = '', id = ''] = route.value;
  const data = live.data.value;
  useEffect(startLive, []);
  // A new page: the focus goes to its content, so the keyboard and the screen reader start there.
  const address = route.value;
  const first = useRef<string[] | null>(address);
  useEffect(() => {
    if (address === first.current) return;
    first.current = null;
    document.getElementById('main')?.focus({ preventScroll: true });
  }, [address]);
  return (
    <Shell
      menu={<nav class="menu" aria-label="Liga UNDER">{MENU.map(([key, path]) => <a key={key} href={`#/${path}`} aria-current={section === path || (section === 'clubes' && key === 'people') ? 'page' : undefined}>{t.menu[key]}</a>)}</nav>}
      end={<Languages allowed={['ca', 'es', 'en']} />}
      foot={(
        <footer class="foot"><div class="foot__in">
          {data?.config.published && <Freshness />}
          {data && <Contact config={data.config} label={t.contact} />}
          <a href={FIRST_EDITION}>{t.archive}</a>
          <a href={`${ROOT}privacidad.html`}>{t.privacy}</a>
          <a href={`${ROOT}mesa/`}>{t.referees}</a>
        </div></footer>
      )}
    >
      {section === '' && <HomePage data={data} />}
      {section === 'combates' && <Bouts data={data} tatami={id} />}
      {section === 'ligas' && (id ? <League key={id} data={data} id={id} /> : <Leagues data={data} />)}
      {section === 'competidores' && (id ? <Profile key={id} data={data} id={id} /> : <Search data={data} />)}
      {section === 'clubes' && <Club key={id} data={data} id={id} />}
    </Shell>
  );
}

function HomePage({ data }: { data: Parameters<typeof Home>[0]['live'] }) {
  useTitle('');
  return <Home live={data} />;
}

function Freshness() {
  const t = publicTexts();
  const [now, setNow] = useState(Date.now());
  useEffect(() => { const timer = setInterval(() => setNow(Date.now()), 5000); return () => clearInterval(timer); }, []);
  const age = Math.max(0, Math.round((now - live.data.value!.readAt) / 1000));
  return <span role="status">{live.failing.value && <strong>{t.failing} </strong>}{t.updated(age)}</span>;
}
