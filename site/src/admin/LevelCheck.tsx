// The people of level B: Steve searches their name in the results, and marks them.
import { fullName, type Competitor } from '../../../shared/model.ts';
import { words } from '../ui/words.ts';
import { confirm } from './Confirm.tsx';
import { explain } from './explain.ts';
import { ask, changeOf, run, state } from './store.ts';
import { adminTexts } from './texts.ts';

export function LevelCheck() {
  const t = adminTexts();
  const l = t.level;
  const { competitors, clubs, weights } = state.value!;
  const list = competitors.filter((person) => person.level === 'B')
    .sort((a, b) => Number(a.levelChecked) - Number(b.levelChecked) || a.surname.localeCompare(b.surname));
  const save = (person: Competitor, more: Partial<Competitor>, summary: string) =>
    run({ busy: t.saving, done: t.saved, explain }, () => ask('admin.save', { changes: [changeOf('competitors', person.id, { ...person, ...more })], summary }));

  async function toA(person: Competitor) {
    const name = fullName(person);
    const yes = await confirm({ title: l.toATitle, text: l.toAText(name, person.leagueId !== ''), action: l.toA });
    if (yes) await save(person, { level: 'A', levelChecked: false }, l.logToA(name));
  }
  return (
    <>
      <h1>{l.title}</h1>
      <p>{l.intro}</p>
      {list.length === 0 ? <p class="empty"><strong>{l.none}</strong>{l.noneText}</p> : (
        <>
          <p class="muted">{l.count(list.filter((person) => !person.levelChecked).length, list.length)}</p>
          <ul class="stack stack--tight">
            {list.map((person) => {
              const name = fullName(person);
              const weight = weights.find((item) => item.id === person.weightId);
              return (
                <li key={person.id} class="panel admin-level">
                  <div>
                    <strong>{name}</strong>
                    <div class="muted">{clubs.find((club) => club.id === person.clubId)?.name}{weight && `, ${words().ages[weight.age]} ${weight.label} kg`}</div>
                  </div>
                  <div class="row">
                    <a class="link-button" href={`https://www.google.com/search?q=${encodeURIComponent(l.query(name))}`} target="_blank" rel="noopener noreferrer" aria-label={`${l.search}: ${name}`}>{l.search}</a>
                    <label class="check"><input type="checkbox" checked={person.levelChecked} aria-label={`${l.checked}: ${name}`}
                      onChange={(event) => void save(person, { levelChecked: event.currentTarget.checked }, l.logChecked(name, event.currentTarget.checked))} />{l.checked}</label>
                    <button type="button" class="link-button" aria-label={`${l.toA}: ${name}`} onClick={() => void toA(person)}>{l.toA}</button>
                  </div>
                </li>
              );
            })}
          </ul>
        </>
      )}
    </>
  );
}
