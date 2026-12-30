// The result of one bout, by hand or from the two files of the scoring system.
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { compareNames, readDaedo, type DaedoFile } from '../../../shared/daedo/index.ts';
import type { BoutStats, Round, Side } from '../../../shared/model.ts';
import { otherSide } from '../../../shared/model.ts';
import type { PublicBout } from '../../../shared/tabs.ts';
import type { LiveData } from '../data/live.ts';
import { keptStats } from '../data/stats.ts';
import { peopleOf } from '../ui/Bout.tsx';
import { Icon } from '../ui/Icon.tsx';
import { saveBout, storeFiles } from './desk.ts';
import { roundsShown, toDraft } from './rounds.ts';
import { ResultForm } from './ResultForm.tsx';
import { deskTexts } from './texts.ts';

/** The limits of `csv.store`. */
const MOST_FILES = 4;
const LONGEST_FILE = 400_000;

async function readFiles(list: Iterable<File>): Promise<DaedoFile[] | null> {
  const files = [...list];
  if (files.length > MOST_FILES || files.some((file) => file.size > LONGEST_FILE)) return null;
  return Promise.all(files.map(async (file) => {
    const bytes = await file.arrayBuffer();
    const text = new TextDecoder().decode(bytes);
    // An old Windows program can write the accents in its own way.
    return { name: file.name.slice(0, 200), text: text.includes('\uFFFD') ? new TextDecoder('windows-1252').decode(bytes) : text };
  }));
}

const turnRound = (round: Round): Round => ({ blue: round.red, red: round.blue, winner: round.winner && otherSide(round.winner) });
const turnStats = (stats: BoutStats): BoutStats => ({ blue: stats.red, red: stats.blue });

export function BoutForm({ bout, rounds, live: now, overwrite = false, onDone, onCancel }: {
  bout: PublicBout; rounds: Round[]; live: LiveData; overwrite?: boolean; onDone(): void; onCancel(): void;
}) {
  const t = deskTexts().csv;
  // The bout as it was when the person opened it: the screen must not change under their hands.
  const [seen] = useState(bout);
  const [live] = useState(now);
  const [saved] = useState(rounds);
  const [files, setFiles] = useState<DaedoFile[]>([]);
  const [turned, setTurned] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [over, setOver] = useState(false);
  const picker = useRef<HTMLInputElement>(null);
  const people = peopleOf(seen, live);

  const reading = useMemo(() => (files.length > 0 ? readDaedo(files) : null), [files]);
  // Without the second file there are no points, so nothing is filled.
  const found = reading?.ok && !reading.warnings.includes('no-items') ? reading : null;
  const filled = useMemo(() => {
    if (!found) return saved;
    const fought = seen.kind === 'league' ? found.bout.rounds.slice(0, 2) : found.bout.rounds;
    return turned ? fought.map(turnRound) : fought;
  }, [found, turned]);
  // The form asks inside each round. A round that it does not show is not a doubt.
  const doubtful = found?.doubtful ?? [];
  const asks = doubtful.length > 0 && roundsShown(seen.kind, filled.map((round, i) => toDraft(round, doubtful.includes(i + 1)))) >= doubtful[0]!;
  const person = (side: Side) => live.competitors.get(side === 'blue' ? seen.blueId : seen.redId) ?? { name: '', surname: '' };
  const names = found && compareNames(found.bout, { blue: person('blue'), red: person('red') });

  async function take(list: Iterable<File>): Promise<void> {
    const next = await readFiles(list);
    if (picker.current) picker.current.value = '';
    setMessage(null);
    if (!next) return setMessage(t.tooBig);
    if (next.length === 0) return;
    // The second file can come later. After two that do not match, the new ones start again.
    const all = reading && !reading.ok && reading.reason === 'different-bouts' || found ? next : [...files, ...next].slice(-MOST_FILES);
    const result = readDaedo(all);
    setTurned(false);
    if (result.ok || result.reason !== 'unknown-format') return setFiles(all);
    storeFiles(seen, all);
    setFiles([]);
    setMessage(t.unreadable);
  }
  // A file dropped outside the box would open in place of this page.
  useEffect(() => {
    const drag = (event: DragEvent) => { event.preventDefault(); setOver(event.type === 'dragover'); };
    const drop = (event: DragEvent) => { drag(event); void take(event.dataTransfer?.files ?? []); };
    addEventListener('dragover', drag);
    addEventListener('dragleave', drag);
    addEventListener('drop', drop);
    return () => { removeEventListener('dragover', drag); removeEventListener('dragleave', drag); removeEventListener('drop', drop); };
  });

  function save(result: Round[]): void {
    const counted = found?.bout.stats ?? null;
    // Points that the referee corrected do not match the kicks that the file counted.
    const stats = counted ? keptStats(result, { rounds: filled, stats: turned ? turnStats(counted) : counted }) : keptStats(result, seen);
    saveBout(seen, 'finished', result, { origin: found || stats ? 'csv' : 'manual', stats, overwrite });
    if (files.length > 0) storeFiles(seen, files);
    onDone();
  }

  const swapped = !turned && names === 'swapped';
  const notes = !found ? [] : [
    names === 'different' && t.different(found.bout.blueName, found.bout.redName), names === 'unknown' && t.unknown,
    seen.kind === 'league' && found.bout.rounds.length > 2 && t.third, found.warnings.includes('points-from-events') && t.events, asks && t.doubt,
  ].filter((note) => note !== false);
  const failure = !reading ? message : reading.ok ? (found ? null : t.noItems) : { 'missing-log': t.noLog, 'different-bouts': t.mixed, empty: t.empty, 'unknown-format': t.unreadable }[reading.reason];

  return (
    <ResultForm bout={seen} people={people} rounds={filled} doubtful={doubtful} onSave={save} onCancel={onCancel}
      onNotStarted={seen.status === 'ongoing' && !overwrite ? () => { saveBout(seen, 'scheduled', []); onDone(); } : undefined}>
      <div class={`csv ${over ? 'csv--over' : ''}`}>
        <input ref={picker} class="hidden-text" id="csv-files" type="file" multiple accept=".csv,text/csv" tabIndex={-1} aria-hidden="true" onChange={(event) => void take(event.currentTarget.files ?? [])} />
        <div class="row">
          <button type="button" class="link-button" onClick={() => picker.current?.click()}><Icon name="file" size={18} />{t.choose}</button>
          <span class="muted csv__drop">{t.drop}</span>
          {files.length > 0 && <button type="button" class="link-button" onClick={() => { setFiles([]); setTurned(false); }}><Icon name="cross" size={16} />{t.remove}</button>}
        </div>
        <div role="status" class="stack stack--tight">
          {swapped && <div class="note note--warn row row--apart"><strong>{t.swapped}</strong><button type="button" class="button" onClick={() => setTurned(true)}>{t.turn}</button></div>}
          {notes.map((note) => <p key={note} class="note note--warn">{note}</p>)}
          {found && !swapped && notes.length === 0 && <p class="note note--ok">{turned ? t.turned : t.read}</p>}
          {failure && <p class="note">{failure}</p>}
        </div>
      </div>
    </ResultForm>
  );
}
