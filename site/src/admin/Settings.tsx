// The cells of Configuración, the test data, and what is done after the event.
import { useState } from 'preact/hooks';
import { inventEvent } from '../../../shared/invented.ts';
import { AGES } from '../../../shared/model.ts';
import { CONFIG_ROWS, type ConfigRow } from '../../../shared/tabs.ts';
import { language } from '../ui/i18n.ts';
import { confirm } from './Confirm.tsx';
import { explain } from './explain.ts';
import { ask, run, state } from './store.ts';
import { adminTexts } from './texts.ts';

const GROUPS = {
  event: ['name', 'edition', 'date', 'place', 'address', 'mapUrl', 'instagram', 'sponsors', 'notice'],
  contact: ['contactName', 'contactPhone', 'contactEmail'],
  money: ['price', 'account', 'holder'],
  entry: ['year', 'registrationCloses', 'restTarget'],
  ages: AGES.flatMap((age) => ['minAge', 'maxAge', 'open', 'boutsPerHour'].map((part) => `${part}_${age}`)),
};
const DATES = ['date', 'registrationCloses'];

/** The text of a cell, tidied when it can be read. A wrong one stays as it is, to be corrected. */
function shown(row: ConfigRow): string {
  const cell = (state.value!.configCells[row.key] ?? '').trim();
  const value = row.codec.read(cell);
  if (value === undefined) return cell;
  return row.codec.options ? (value ? 'sí' : 'no') : row.codec.write(value);
}

function Config() {
  const t = adminTexts();
  const s = t.settings;
  const [draft, setDraft] = useState<Record<string, string>>({});
  const rows = new Map(CONFIG_ROWS.map((row) => [row.key, row]));
  const changed = Object.fromEntries(Object.entries(draft).filter(([key, value]) => value !== shown(rows.get(key)!)));
  const count = Object.keys(changed).length;
  async function submit(event: Event) {
    event.preventDefault();
    if (count && await run({ busy: t.saving, done: t.saved, explain }, () => ask('admin.config', { values: changed }))) setDraft({});
  }
  return (
    // With no change there is nothing to lose, and the data can be read again.
    <form class="stack" onSubmit={submit} data-clean={count ? undefined : true}>
      {Object.entries(GROUPS).map(([group, keys]) => (
        <fieldset class="panel admin-group" key={group}>
          <legend class="legend">{s.groups[group as keyof typeof GROUPS]}</legend>
          <div class="fields">
            {keys.map((key) => {
              const row = rows.get(key)!;
              const value = draft[key] ?? shown(row);
              const set = (event: { currentTarget: { value: string } }) => setDraft({ ...draft, [key]: event.currentTarget.value });
              return (
                <label class="field" key={key}>
                  <span>{row.label}</span>
                  {row.codec.options ? (
                    <select value={value} onChange={set}><option value="sí">{s.yes}</option><option value="no">{s.no}</option></select>
                  ) : <input type={DATES.includes(key) && /^(\d{4}-\d{2}-\d{2})?$/.test(shown(row)) ? 'date' as 'text' : 'text'} value={value} onInput={set} />}
                  {row.note && <span class="field__help">{row.note}</span>}
                </label>
              );
            })}
          </div>
        </fieldset>
      ))}
      <div class="admin-save"><button type="submit" class="button" disabled={count === 0}>{s.save(count)}</button></div>
    </form>
  );
}

function TestData() {
  const t = adminTexts();
  const s = t.settings;
  const { clubs, competitors, config, weights } = state.value!;
  async function fill() {
    if (!await confirm({ title: s.fillTitle, text: s.fillText, action: s.fill })) return;
    await run({ busy: t.saving, done: s.filled, explain }, () =>
      ask('admin.test', { action: 'fill', ...inventEvent({ seed: Date.now() % 100_000, clubs: 40, competitors: 260, config, weights }) }));
  }
  async function clear() {
    if (!await confirm({ title: s.clearTitle, text: s.clearText(clubs.length, competitors.length), action: s.clear, danger: true })) return;
    await run({ busy: t.saving, done: s.cleared, explain }, () => ask('admin.test', { action: 'clear' }));
  }
  return (
    <section class="stack">
      <h2>{s.test}</h2>
      <p>{s.testText}</p>
      <div class="row">
        <button type="button" class="button button--second" onClick={() => void fill()}>{s.fill}</button>
        <button type="button" class="link-button admin-danger" onClick={() => void clear()}>{s.clear}</button>
      </div>
    </section>
  );
}

function AfterEvent() {
  const t = adminTexts();
  const s = t.settings;
  const { archivedAt, clubs, competitors } = state.value!;
  const [url, setUrl] = useState('');
  async function archive() {
    if (!await confirm({ title: s.archiveTitle, text: s.archiveText, action: s.archive })) return;
    await run({ busy: t.saving, done: t.saved, explain }, async () => setUrl((await ask('admin.archive', {})).url));
  }
  async function erase() {
    if (!await confirm({ title: s.eraseTitle, text: s.eraseText(clubs.length, competitors.length), action: s.erase, danger: true, type: s.eraseWord })) return;
    await run({ busy: t.saving, done: s.erased, explain }, () => ask('admin.erase', { confirmed: true }));
  }
  return (
    <section class="stack">
      <h2>{s.after}</h2>
      <p>{s.afterText}</p>
      {(archivedAt || url) && (
        <p class="note note--ok">
          {archivedAt && s.archived(new Date(archivedAt).toLocaleDateString(language.value === 'ca' ? 'ca-ES' : 'es-ES'))} {url && <a href={url} target="_blank" rel="noopener noreferrer">{s.archiveLink}</a>}
        </p>
      )}
      <div class="row">
        <button type="button" class="button button--second" onClick={() => void archive()}>{s.archive}</button>
        <button type="button" class="button button--danger" disabled={!archivedAt} onClick={() => void erase()}>{s.erase}</button>
      </div>
    </section>
  );
}

export function Settings() {
  return (
    <>
      <h1>{adminTexts().settings.title}</h1>
      <Config />
      <TestData />
      <AfterEvent />
    </>
  );
}
