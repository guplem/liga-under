// Who fights in each league: joins, moves, and the messages for the clubs.
import { useEffect, useState } from 'preact/hooks';
import { groupBy } from '../../../shared/effective.ts';
import { fullName, type Competitor, type League } from '../../../shared/model.ts';
import { matches, whatsappLink } from '../../../shared/text.ts';
import { Icon } from '../ui/Icon.tsx';
import { route } from '../ui/route.ts';
import { leagueTitle, words } from '../ui/words.ts';
import { CopyButton, DrawBar, draft, edit } from './Bouts.tsx';
import { confirm } from './Confirm.tsx';
import { isMoved, join, move, newcomers, notices, peopleOf, relatives, restart, small, split, withoutLeague, type Draft } from './draft.ts';
import { drawTexts } from './drawTexts.ts';
import { resolved, state } from './store.ts';

const clubName = (id: string) => state.value!.clubs.find((club) => club.id === id)?.name ?? '';
/** The weight and level that a person registered with. */
const entry = (person: Competitor) => `${state.value!.weights.find((weight) => weight.id === person.weightId)?.label ?? person.weightId} kg ${person.level}`;
const short = (league: League) => `${league.weightLabel} ${league.level}`;

/** One message for each club with people in a league that changed. */
function Notices({ now, leagueId }: { now: Draft; leagueId: string }) {
  const t = drawTexts().league;
  const s = state.value!;
  const league = now.leagues.find((one) => one.id === leagueId)!;
  return (
    <ul class="draw-notices">
      {notices(now, leagueId, s).map(({ club, people }) => {
        const text = t.message(club.contact, s.config.name || 'Liga UNDER', club.name, leagueTitle(league), people.map(({ person, weight }) => t.person(fullName(person), weight)));
        const link = whatsappLink(club.phone, text);
        return (
          <li key={club.id}>
            <span><strong>{club.name}</strong><small>{people.map(({ person, weight }) => `${fullName(person)} (${weight})`).join(', ')}</small>{!link && <small>{t.noPhone}</small>}</span>
            <span class="row">
              {link && <a class="link-button" href={link} target="_blank" rel="noopener noreferrer"><Icon name="share" size={18} />{t.whatsapp}</a>}
              <CopyButton text={text} label={t.copyMessage} />
            </span>
          </li>
        );
      })}
    </ul>
  );
}

function Person({ now, person, league }: { now: Draft; person: Competitor; league: League | null }) {
  const t = drawTexts().league;
  const s = state.value!;
  const weight = s.weights.find((one) => one.id === person.weightId);
  const targets = weight ? relatives(now, { age: weight.age, sex: weight.sex, id: league?.id ?? '' }) : now.leagues.filter((one) => one.sex === person.sex);
  const moved = league !== null && isMoved(person, league);
  return (
    <li class="draw-person">
      <span>{fullName(person)}<small>{clubName(person.clubId)} · {entry(person)}</small></span>
      {moved && <span class="tag">{t.moved}</span>}
      <select class="input" aria-label={t.move(fullName(person))} value="" onChange={(event) => { const to = event.currentTarget.value; event.currentTarget.value = ''; edit(move(now, person.id, to === 'own' ? '' : to, s)); }}>
        <option value="" disabled>{t.stay}</option>
        {moved && weight && <option value="own">{t.own}: {entry(person)}</option>}
        {targets.map((one) => <option key={one.id} value={one.id}>{leagueTitle(one)} ({peopleOf(now, one.id, s).length})</option>)}
      </select>
    </li>
  );
}

function LeagueBody({ now, league, people, onJoin }: { now: Draft; league: League; people: Competitor[]; onJoin(target: string, other: string): void }) {
  const t = drawTexts();
  const s = state.value!;
  const [other, setOther] = useState('');
  const targets = relatives(now, league);
  const told = notices(now, league.id, s);
  const result = resolved.value?.leagues.get(league.id);
  return (
    <div class="draw-league__body stack">
      {result && (result.tie || result.finalistsChanged) && <p class="note note--warn">{t.league.problem} <a href="#/dia">{t.league.toDay}</a></p>}
      <ul>{people.map((person) => <Person key={person.id} now={now} person={person} league={league} />)}</ul>
      {targets.length > 0 && (
        <div class="draw-join">
          <label class="field"><span>{t.league.joinOther}</span>
            <select value={other} onChange={(event) => setOther(event.currentTarget.value)}>
              <option value="">{t.league.choose}</option>
              {targets.map((one) => <option key={one.id} value={one.id}>{leagueTitle(one)} ({peopleOf(now, one.id, s).length})</option>)}
            </select>
          </label>
          <button type="button" class="button button--second" disabled={!targets.some((one) => one.id === other)} onClick={() => onJoin(league.id, other)}>{t.league.join}</button>
        </div>
      )}
      {league.divisions.length > 1 && <button type="button" class="link-button" onClick={() => edit(split(now, league.id, s))}><Icon name="undo" size={18} />{t.league.undo}</button>}
      {told.length > 0 && <details class="draw-fold"><summary>{t.league.notify(t.clubs(told.length))}</summary><Notices now={now} leagueId={league.id} /></details>}
    </div>
  );
}

export function Leagues() {
  const t = drawTexts();
  const w = words();
  const s = state.value!;
  const now = draft.value!;
  const wanted = route.value[1] ?? '';
  const [open, setOpen] = useState<ReadonlySet<string>>(new Set([wanted]));
  const [query, setQuery] = useState('');
  const [joined, setJoined] = useState('');
  const show = (id: string) => {
    setOpen(new Set([...open, id]));
    setTimeout(() => { const item = document.getElementById(`league-${id}`); item?.scrollIntoView({ block: 'start' }); item?.querySelector('summary')?.focus({ preventScroll: true }); });
  };
  useEffect(() => { if (wanted) show(wanted); }, [wanted]);

  if (s.competitors.length === 0) return <><h1>{t.league.title}</h1><div class="empty"><strong>{t.league.none}</strong>{t.league.noneText}</div></>;

  const members = groupBy(s.competitors.filter((person) => now.members[person.id]), (person) => now.members[person.id]!);
  const smalls = small(now, s);
  const lost = withoutLeague(now, s);
  const fresh = newcomers(now, s);
  const order = (league: League) => s.weights.findIndex((weight) => league.divisions.some((division) => division.startsWith(`${weight.id}-`)));
  const shown = [...now.leagues].sort((a, b) => order(a) - order(b) || a.level.localeCompare(b.level))
    .filter((league) => !query.trim() || matches(query, leagueTitle(league)) || members.get(league.id)?.some((person) => matches(query, fullName(person), clubName(person.clubId))));
  const groups = groupBy(shown, (league) => `${w.ages[league.age]} ${w.sexes[league.sex]}`);
  const find = (id: string) => now.leagues.find((league) => league.id === id)!;
  const doJoin = (target: string, other: string) => {
    edit(join(now, target, other, s));
    setJoined(target);
    setTimeout(() => document.getElementById('draw-joined')?.focus());
  };
  async function reset() {
    if (await confirm({ title: t.league.resetTitle, text: t.league.resetText, action: t.league.reset, danger: true })) { edit(restart(draft.value!, state.value!)); setJoined(''); }
  }
  const justJoined = now.leagues.find((league) => league.id === joined && league.divisions.length > 1);

  return (
    <>
      <div class="row row--apart">
        <h1>{t.league.title}</h1>
        <button type="button" class="link-button" onClick={() => void reset()}>{t.league.reset}</button>
      </div>
      <p>{t.people(s.competitors.length)}, {t.leagues(now.leagues.length)}.</p>
      {fresh.length > 0 && <p class="note">{t.league.news(fresh.map((person) => `${fullName(person)} (${entry(person)})`).join(', '))}</p>}
      {lost.length > 0 && (
        <section class="note note--error stack stack--tight">
          <h2>{t.league.without}: {t.people(lost.length)}</h2>
          <p>{t.league.withoutText}</p>
          <ul>{lost.map((person) => <Person key={person.id} now={now} person={person} league={null} />)}</ul>
        </section>
      )}
      {justJoined && (
        <section id="draw-joined" tabIndex={-1} class="note note--ok stack stack--tight">
          <h2>{t.league.joined(leagueTitle(justJoined))}</h2>
          <p>{t.league.joinedText}</p>
          <Notices now={now} leagueId={joined} />
          <button type="button" class="link-button" onClick={() => edit(split(now, joined, s))}><Icon name="undo" size={18} />{t.league.undo}</button>
        </section>
      )}
      {smalls.length > 0 && (
        <section class="stack stack--tight">
          <h2>{t.league.small}: {smalls.length}</h2>
          <p class="muted">{t.league.smallText}</p>
          <ul class="draw-small">
            {smalls.map(({ leagueId, people, joinWith }) => (
              <li key={leagueId} class={people < 2 ? 'draw-small--stop' : ''}>
                <span><button type="button" class="link-button" onClick={() => { setQuery(''); show(leagueId); }}>{leagueTitle(find(leagueId))}</button><small>{t.league.size[people]}{joinWith.length === 0 && ` ${t.league.noNeighbour}`}</small></span>
                <span class="row">{joinWith.map((other) => <button type="button" key={other.leagueId} class="button button--second" onClick={() => doJoin(other.leagueId, leagueId)}>{t.league.joinWith(short(find(other.leagueId)), t.people(other.people))}</button>)}</span>
              </li>
            ))}
          </ul>
        </section>
      )}
      <label class="field"><span>{t.league.search}</span><input type="search" autocomplete="off" value={query} onInput={(event) => setQuery(event.currentTarget.value)} /></label>
      {shown.length === 0 && <p role="status">{t.league.nothing}</p>}
      {[...groups].map(([title, leagues]) => (
        <section key={title} class="stack stack--tight">
          <h2>{title}</h2>
          <div class="draw-leagues">
            {leagues.map((league) => {
              const people = members.get(league.id) ?? [];
              return (
                <details key={league.id} id={`league-${league.id}`} class="draw-league" open={open.has(league.id)}
                  onToggle={(event) => { const next = new Set(open); if (event.currentTarget.open) next.add(league.id); else next.delete(league.id); if (next.size !== open.size) setOpen(next); }}>
                  <summary>
                    <strong>{league.weightLabel} kg {league.level}</strong>
                    <span>{t.people(people.length)}, {t.clubs(new Set(people.map((person) => person.clubId)).size)}</span>
                    {people.length < 4 && <span class={`tag ${people.length < 2 ? 'tag--error' : 'tag--warn'}`}><Icon name="warning" size={14} />{people.length < 2 ? '1' : people.length}</span>}
                    {league.divisions.length > 1 && <span class="tag">{new Set(league.divisions.map((division) => division.slice(-1))).size > 1 ? t.league.mixed : t.league.joinedTag}</span>}
                  </summary>
                  {open.has(league.id) && <LeagueBody now={now} league={league} people={people} onJoin={doJoin} />}
                </details>
              );
            })}
          </div>
        </section>
      ))}
      <DrawBar />
    </>
  );
}
