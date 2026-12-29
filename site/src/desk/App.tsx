// A first version without a session, to look at the list and the form. The write path replaces it.
import { useEffect, useMemo, useState } from 'preact/hooks';
import { tatamiBoard } from '../../../shared/running.ts';
import type { PublicBout } from '../../../shared/tabs.ts';
import { live, startLive } from '../data/session.ts';
import { peopleOf } from '../ui/Bout.tsx';
import { Shell } from '../ui/Shell.tsx';
import { words } from '../ui/words.ts';
import { BoutList } from './BoutList.tsx';
import { ResultForm } from './ResultForm.tsx';

export function App() {
  useEffect(startLive, []);
  const [open, setOpen] = useState<PublicBout | null>(null);
  const data = live.data.value;
  const rounds = useMemo(() => open?.rounds ?? [], [open]);
  if (!data) return <Shell><p aria-busy="true" class="page">{words().loading}</p></Shell>;
  const bouts = tatamiBoard(data.bouts)[2]?.bouts ?? [];
  return (
    <Shell title={words().tatami(3)}>
      <div class="page">
        {open ? <ResultForm bout={open} people={peopleOf(open, data)} rounds={rounds} onSave={() => setOpen(null)} onCancel={() => setOpen(null)} onNotStarted={() => setOpen(null)} />
          : <BoutList bouts={bouts} live={data} stateOf={() => null} onStart={setOpen} onOpen={setOpen} />}
      </div>
    </Shell>
  );
}
