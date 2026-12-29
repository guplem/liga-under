import { useEffect, useState } from 'preact/hooks';
import { fullName } from '../../../shared/model.ts';
import { boutsBefore, boutsOf, nextBoutOf } from '../../../shared/running.ts';
import type { PublicBout, PublicCompetitor } from '../../../shared/tabs.ts';
import { matches } from '../../../shared/text.ts';
import type { LiveData } from '../data/live.ts';
import { BoutCard, BoutLine } from '../ui/Bout.tsx';
import { Icon } from '../ui/Icon.tsx';
import { route } from '../ui/route.ts';
import { leagueTitle } from '../ui/words.ts';
import { statsOf } from './facts.ts';
import { pageTexts } from './pageTexts.ts';
import { Empty, Page, useNoindex, useTitle } from './parts.tsx';

const SHOWN = 60;
const queryInAddress = () => new URLSearchParams(location.hash.split('?')[1] ?? '').get('q') ?? '';

export function Search({ data }: { data: LiveData | null }) {
  const t = pageTexts().people;
  const [query, setQuery] = useState(queryInAddress);
  const address = route.value;
  useEffect(() => setQuery(queryInAddress()), [address]);
  useTitle(t.title);
  const type = (value: string) => {
    setQuery(value);
    // The address keeps the search, to share it or to come back, without a history entry for each letter.
    history.replaceState(history.state, '', value ? `#/competidores?q=${encodeURIComponent(value)}` : '#/competidores');
  };
  return (
    <Page data={data} title={t.title} soon="people">
      {(live) => {
        const asked = query.trim() !== '';
        const clubs = asked ? [...live.clubs.values()].filter((club) => matches(query, club.name, club.id)).sort((a, b) => a.name.localeCompare(b.name)) : [];
        const people = asked ? [...live.competitors.values()]
          .filter((person) => matches(query, fullName(person), live.clubs.get(person.clubId)?.name ?? '', person.id))
          .sort((a, b) => fullName(a).localeCompare(fullName(b))) : [];
        return (
          <>
            <div class="stack">
              <h1>{t.title}</h1>
              <label class="field"><span>{t.label}</span><input type="search" value={query} autocomplete="off" enterkeyhint="search" onInput={(event) => type(event.currentTarget.value)} /></label>
              <p class="hidden-text" role="status">{asked ? t.found(clubs.length + people.length) : ''}</p>
            </div>
            {!asked && <Empty title={t.hint}>{t.hintText}</Empty>}
            {asked && clubs.length + people.length === 0 && <Empty title={t.none}>{t.noneText}</Empty>}
            {clubs.length > 0 && (
              <section class="stack stack--tight" data-nosnippet>
                <h2>{t.clubs}</h2>
                <ul class="cards">{clubs.map((club) => <li key={club.id}><a class="card" href={`#/clubes/${club.id}`}><b>{club.name}</b></a></li>)}</ul>
              </section>
            )}
            {people.length > 0 && (
              <section class="stack stack--tight" data-nosnippet>
                <h2>{t.people}</h2>
                <ul class="cards">{people.slice(0, SHOWN).map((person) => <PersonItem key={person.id} person={person} live={live} />)}</ul>
                {people.length > SHOWN && <p class="muted">{t.more(people.length - SHOWN)}</p>}
              </section>
            )}
          </>
        );
      }}
    </Page>
  );
}

function PersonItem({ person, live }: { person: PublicCompetitor; live: LiveData }) {
  const league = live.leagues.get(person.leagueId);
  return (
    <li><a class="card" href={`#/competidores/${person.id}`}>
      <b>{fullName(person)}</b>
      <span class="card__state muted">{[live.clubs.get(person.clubId)?.name, league && leagueTitle(league)].filter(Boolean).join(' · ')}</span>
    </a></li>
  );
}

export function Profile({ data, id }: { data: LiveData | null; id: string }) {
  const t = pageTexts().people;
  const found = data?.competitors.get(id);
  useTitle(found ? fullName(found) : t.title);
  useNoindex();
  return (
    <Page data={data} title={t.title} soon="people">
      {(live) => {
        const person = live.competitors.get(id);
        if (!person) return <><h1>{t.title}</h1><Empty title={t.unknown}>{t.unknownText} <a href="#/competidores">{t.search}</a></Empty></>;
        return <Person person={person} live={live} />;
      }}
    </Page>
  );
}

function Person({ person, live }: { person: PublicCompetitor; live: LiveData }) {
  const t = pageTexts().people;
  const club = live.clubs.get(person.clubId);
  const league = live.leagues.get(person.leagueId);
  const result = live.results.get(person.leagueId);
  const own = boutsOf(person.id, live.bouts);
  const next = nextBoutOf(person.id, live.bouts);
  const coming = own.filter((bout) => bout.status !== 'finished' && bout !== next);
  const past = own.filter((bout) => bout.status === 'finished');
  const row = result?.table.find((item) => item.competitorId === person.id);
  const before = next ? boutsBefore(next, live.bouts) : 0;
  const waitsForFinal = !next && result && !result.champion && !result.complete;
  return (
    <div class="stack profile" data-nosnippet>
      <header class="stack stack--tight">
        <h1>{fullName(person)}</h1>
        <p>
          {club && <a href={`#/clubes/${club.id}`}>{club.name}</a>}
          {league && <> · <a href={`#/ligas/${encodeURIComponent(league.id)}`}>{leagueTitle(league)}</a></>}
          <span class="muted"> · {t.id} {person.id}</span>
        </p>
        <Share key={person.id} title={fullName(person)} />
      </header>
      <section class="stack stack--tight">
        <h2>{t.next}</h2>
        {!next && <Empty title={t.noNext}>{waitsForFinal ? t.maybeFinal : ''}</Empty>}
        {next && (
          <>
            <p class="countdown">
              {next.status === 'ongoing' ? <b>{t.onMat}</b> : before === 0 ? <b>{t.isNext}</b> : <><b class="countdown__n num">{before}</b> <span>{t.before(before)}</span></>}
            </p>
            <BoutCard bout={next} live={live} />
          </>
        )}
      </section>
      {league && result && row && (
        <section class="stack stack--tight">
          <h2>{t.place}</h2>
          <a class="card" href={`#/ligas/${encodeURIComponent(league.id)}`}>
            <b>{result.champion === person.id ? pageTexts().leagues.champion(league.sex)
              : result.table.some((item) => item.played > 0) ? t.rank(row.rank, result.table.length) : t.noRank}</b>
            <span class="card__state muted">{result.tie?.competitorIds.includes(person.id) ? pageTexts().leagues.tie : t.roundsWon(row.roundsWon)}</span>
          </a>
        </section>
      )}
      <List title={t.coming} bouts={coming} live={live} />
      <List title={t.past} bouts={past} live={live} />
      <Stats id={person.id} live={live} />
    </div>
  );
}

function List({ title, bouts, live }: { title: string; bouts: PublicBout[]; live: LiveData }) {
  if (bouts.length === 0) return null;
  return (
    <section class="stack stack--tight">
      <h2>{title}</h2>
      <div class="lines">{bouts.map((bout) => <BoutLine key={bout.id} bout={bout} live={live} showTatami />)}</div>
    </section>
  );
}

function Stats({ id, live }: { id: string; live: LiveData }) {
  const t = pageTexts().stats;
  const stats = statsOf(id, live.bouts);
  if (!stats) return null;
  return (
    <section class="stack stack--tight">
      <h2>{t.title}</h2>
      <div class="table-wrap">
        <table class="table">
          <thead><tr><th scope="col">{t.what}</th><th scope="col" class="n">{t.given}</th><th scope="col" class="n">{t.received}</th></tr></thead>
          <tbody>{(['head', 'body', 'punch', 'penalties'] as const).map((key) => (
            <tr key={key}><th scope="row">{t[key]}</th><td class="n">{stats.given[key]}</td><td class="n">{stats.received[key]}</td></tr>
          ))}</tbody>
        </table>
      </div>
      <p class="muted">{t.from(stats.bouts)}</p>
    </section>
  );
}

function Share({ title }: { title: string }) {
  const t = pageTexts().people;
  const [said, setSaid] = useState('');
  const share = async () => {
    try {
      if (navigator.share) return await navigator.share({ title, url: location.href });
      await navigator.clipboard.writeText(location.href);
      setSaid(t.copied);
    } catch (error) {
      if ((error as Error).name !== 'AbortError') setSaid(t.copyFailed);
    }
  };
  return (
    <p class="row">
      <button type="button" class="button button--second" onClick={share}><Icon name="share" />{t.share}</button>
      <span role="status">{said}</span>
    </p>
  );
}
