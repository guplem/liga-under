// The referee desk: the password, the tatami, its list, and the result of one bout. The address says which
// screen is open, so the "back" of a phone goes to the list and never out of the desk.
import { useEffect, useLayoutEffect, useMemo, useRef } from 'preact/hooks';
import type { PublicBout } from '../../../shared/tabs.ts';
import type { LiveData } from '../data/live.ts';
import { live, startLive } from '../data/session.ts';
import { language } from '../ui/i18n.ts';
import { route } from '../ui/route.ts';
import { Icon } from '../ui/Icon.tsx';
import { Languages, Shell } from '../ui/Shell.tsx';
import { words } from '../ui/words.ts';
import { deskBouts } from './board.ts';
import { BoutForm } from './BoutForm.tsx';
import { BoutList, currentBout, type SendState } from './BoutList.tsx';
import { chooseTatami, outbox, saveBout, signOut, signedIn, startDesk, tatami } from './desk.ts';
import { Login } from './Login.tsx';
import { PendingLine } from './PendingLine.tsx';
import { PrintList } from './PrintList.tsx';
import { ProblemView } from './ProblemView.tsx';
import { Tatamis } from './Tatamis.tsx';
import { deskTexts } from './texts.ts';

const go = (...path: string[]) => { location.hash = `#/${path.map(encodeURIComponent).join('/')}`; };
const toList = () => go();
const problemOf = (boutId: string) => outbox.problems.value.find((problem) => problem.item.work.boutId === boutId && problem.item.work.kind === 'save');

function stateOf(boutId: string): SendState {
  if (problemOf(boutId)) return 'problem';
  const own = outbox.items.value.filter((item) => item.work.kind === 'save' && item.work.boutId === boutId);
  if (own.length === 0) return outbox.answers.value[boutId]?.bout.status === 'finished' ? 'saved' : null;
  return outbox.status.value.errors === 0 && signedIn.value ? 'sending' : 'pending';
}

/** The list, with the current bout in sight and its button ready for the keyboard. */
function ListView({ bouts, data }: { bouts: PublicBout[]; data: LiveData }) {
  const t = deskTexts();
  // It changes only when the person types the password again: a session that ends must not move the list.
  const entered = useRef(0);
  const before = useRef(signedIn.value);
  if (signedIn.value && !before.current) entered.current += 1;
  before.current = signedIn.value;
  useLayoutEffect(() => {
    // After the change of address, which goes to the top of the page.
    const timer = setTimeout(() => {
      const current = currentBout(bouts);
      const row = current && document.getElementById(`bout-${current.id}`);
      row?.scrollIntoView({ block: 'center' });
      row?.querySelector('button')?.focus({ preventScroll: true });
    });
    return () => clearTimeout(timer);
  }, [entered.current]);
  const open = (bout: PublicBout) => {
    const problem = problemOf(bout.id);
    if (problem) go('decidir', problem.item.key);
    else go('combate', bout.id);
  };
  return (
    <>
      <div class="row tools no-print">
        <button type="button" class="link-button" onClick={() => go('tatamis')}>{t.change}</button>
        <button type="button" class="link-button" onClick={() => print()}><Icon name="print" size={18} />{t.print}</button>
        <button type="button" class="link-button" onClick={signOut}>{t.leave}</button>
      </div>
      {!signedIn.value && <Login again />}
      <BoutList bouts={bouts} live={data} stateOf={stateOf} onStart={(bout) => saveBout(bout, 'ongoing', [])} onOpen={open} />
    </>
  );
}

/** The bout of the open form, as it was when it opened. */
type OpenForm = { current: PublicBout | null };

function Desk({ data, form }: { data: LiveData; form: OpenForm }) {
  const [view, id = ''] = route.value;
  const all = useMemo(() => deskBouts({ bouts: data.bouts, leagues: [...data.leagues.values()], competitors: [...data.competitors.values()] }, outbox.items.value, outbox.answers.value), [data, outbox.items.value, outbox.answers.value]);
  const bout = view === 'combate' ? all.find((one) => one.id === id) : undefined;
  const problem = view === 'decidir' || view === 'revisar' ? outbox.problems.value.find((one) => one.item.key === id) : undefined;
  const own = all.filter((one) => one.tatami === tatami.value).sort((a, b) => a.number - b.number);

  if (problem) {
    const now = all.find((one) => one.id === problem.item.work.boutId);
    const { mine } = problem;
    if (view === 'revisar' && mine.kind === 'save') {
      const base = problem.kind === 'conflict' ? problem.current : now;
      if (base) return <BoutForm key={id} bout={base} rounds={mine.rounds} live={data} overwrite={problem.kind === 'conflict'} onDone={toList} onCancel={toList} />;
    }
    return <ProblemView key={id} problem={problem} bout={now} live={data} onCheck={() => go('revisar', id)} onDone={toList} />;
  }
  // Only the referee closes the form. An absence, a draw that is hidden or another finalist must not take away what they
  // type: the script says later if it cannot be saved, and the desk asks.
  if (view !== 'combate' || form.current?.id !== id) form.current = bout?.blueId && bout.redId ? bout : null;
  if (form.current) return <BoutForm key={id} bout={form.current} rounds={form.current.rounds} live={data} onDone={toList} onCancel={toList} />;
  if (own.length === 0 || view === 'tatamis') return <Tatamis bouts={all} onChoose={(n) => { chooseTatami(n); toList(); }} />;
  return (
    <>
      <ListView key={tatami.value} bouts={own} data={data} />
      <PrintList tatami={tatami.value!} bouts={own} live={data} />
    </>
  );
}

function Waiting({ title, help }: { title: string; help: string }) {
  return <div class="empty" role="status"><strong>{title}</strong>{help}</div>;
}

export function App() {
  useEffect(startLive, []);
  useEffect(startDesk, []);
  const t = deskTexts();
  const data = live.data.value;
  const form = useRef<PublicBout | null>(null);
  const typing = route.value[0] === 'combate' && form.current?.id === route.value[1];
  const published = data !== null && data.config.published && data.bouts.length > 0;
  // Without a draw there is nothing to do here, so it asks more often than a public page.
  useEffect(() => {
    if (published) return;
    const timer = setInterval(() => { if (!document.hidden) live.refresh(); }, 30_000);
    return () => clearInterval(timer);
  }, [published]);
  const first = !signedIn.value && tatami.value === null;
  const title = !first && tatami.value !== null ? words().tatami(tatami.value) : t.title;
  useEffect(() => { document.title = `${title} · Liga UNDER`; }, [title, language.value]);
  return (
    <Shell title={title} end={<Languages allowed={['es', 'ca']} />}>
      <div class="page desk-page">
        {first ? <Login />
          : published || (data && typing) ? <Desk data={data} form={form} />
          : <>
            {!signedIn.value && <Login again />}
            {data ? <Waiting title={t.tatamis.none} help={t.tatamis.noneHelp} />
              : live.failing.value ? <Waiting title={t.tatamis.noData} help={t.tatamis.noDataHelp} />
              : <p aria-busy="true">{words().loading}</p>}
          </>}
      </div>
      <PendingLine deciding={route.value[0] === 'decidir'} onDecide={(key) => go('decidir', key)} onPassword={() => {
        if (!document.getElementById('login')) toList();
        setTimeout(() => {
          const input = document.getElementById('password');
          input?.scrollIntoView({ block: 'center' });
          input?.focus();
        }, 50);
      }} />
    </Shell>
  );
}
