import { useState } from 'preact/hooks';
import type { LeagueResult } from '../../../shared/effective.ts';
import { AGES, SEXES, fullName } from '../../../shared/model.ts';
import type { PublicBout, PublicLeague } from '../../../shared/tabs.ts';
import { matches } from '../../../shared/text.ts';
import type { LiveData } from '../data/live.ts';
import { BoutCard, BoutLine } from '../ui/Bout.tsx';
import { Icon } from '../ui/Icon.tsx';
import { leagueTitle, words } from '../ui/words.ts';
import { pageTexts } from './pageTexts.ts';
import { Empty, Page, useTitle } from './parts.tsx';

const nameOf = (live: LiveData, id: string | null): string => {
  const person = live.competitors.get(id ?? '');
  return person ? fullName(person) : '';
};

export function Leagues({ data }: { data: LiveData | null }) {
  const t = pageTexts().leagues;
  const [query, setQuery] = useState('');
  useTitle(t.title);
  return (
    <Page data={data} title={t.title} soon="leagues">
      {(live) => {
        const w = words();
        const all = [...live.leagues.values()].sort((a, b) => a.weightLabel.localeCompare(b.weightLabel, undefined, { numeric: true }) || a.level.localeCompare(b.level));
        const found = all.filter((league) => matches(query, leagueTitle(league), league.name, nameOf(live, live.results.get(league.id)?.champion ?? null)));
        const groups = AGES.flatMap((age) => SEXES.map((sex) => ({ key: `${age}${sex}`, title: `${w.ages[age]} ${w.sexes[sex]}`, items: found.filter((l) => l.age === age && l.sex === sex) })))
          .filter((group) => group.items.length > 0);
        return (
          <>
            <div class="stack">
              <h1>{t.title}</h1>
              <label class="field"><span>{t.filter}</span><input type="search" value={query} autocomplete="off" onInput={(event) => setQuery(event.currentTarget.value)} /></label>
            </div>
            {groups.length === 0 && <Empty title={t.none}>{t.noneText}</Empty>}
            {groups.map((group) => (
              <section key={group.key} class="stack stack--tight" data-nosnippet>
                <h2>{group.title}</h2>
                <ul class="cards">{group.items.map((league) => <LeagueCard key={league.id} league={league} live={live} />)}</ul>
              </section>
            ))}
          </>
        );
      }}
    </Page>
  );
}

function LeagueCard({ league, live }: { league: PublicLeague; live: LiveData }) {
  const t = pageTexts().leagues;
  const result = live.results.get(league.id);
  const left = live.bouts.filter((bout) => bout.leagueId === league.id && bout.status !== 'finished').length;
  const champion = nameOf(live, result?.champion ?? null);
  return (
    <li>
      <a class={`card ${champion ? 'card--won' : ''}`} href={`#/ligas/${encodeURIComponent(league.id)}`}>
        <b>{league.weightLabel} kg {league.level}</b>
        {champion
          ? <span class="card__state"><Icon name="trophy" size={16} />{t.champion(league.sex)}: {champion}</span>
          : <span class="card__state muted">{result?.tie ? t.tie : left > 0 ? t.left(left) : t.over}</span>}
      </a>
    </li>
  );
}

export function League({ data, id }: { data: LiveData | null; id: string }) {
  const t = pageTexts().leagues;
  const found = data?.leagues.get(id);
  useTitle(found ? leagueTitle(found) : t.title);
  return (
    <Page data={data} title={t.title} soon="leagues">
      {(live) => {
        const league = live.leagues.get(id);
        const result = live.results.get(id);
        if (!league || !result) return <Empty title={t.unknown}><a href="#/ligas">{t.unknownText}</a></Empty>;
        const bouts = live.bouts.filter((bout) => bout.leagueId === id).sort((a, b) => a.number - b.number);
        const final = bouts.find((bout) => bout.kind === 'final');
        const rounds = bouts.filter((bout) => bout.kind === 'league');
        return (
          <div class="stack league" data-nosnippet>
            <div>
              <p><a class="back" href="#/ligas"><Icon name="back" size={16} />{t.allLeagues}</a></p>
              <h1>{leagueTitle(league)}</h1>
              {bouts[0] && <p><a class="back" href={`#/combates/${bouts[0].tatami}`}>{words().tatami(bouts[0].tatami)}</a></p>}
            </div>
            {final && (
              <section class="stack stack--tight league__final">
                <h2>{words().final}</h2>
                {(!final.blueId || !final.redId) && <p>{t.finalOpen}</p>}
                <BoutCard bout={final} live={live} />
              </section>
            )}
            {result.champion && <Podium league={league} result={result} live={live} />}
            {result.tie && <p class="note note--warn"><strong>{t.tie}</strong>: {result.tie.competitorIds.map((person) => nameOf(live, person)).join(', ')}.</p>}
            {rounds.length > 0 && (
              <>
                <Table result={result} final={final} started={rounds.some((bout) => bout.status === 'finished')} live={live} />
                <section class="stack stack--tight">
                  <h2>{t.bouts}</h2>
                  <div class="lines">{rounds.map((bout) => <BoutLine key={bout.id} bout={bout} live={live} />)}</div>
                </section>
                <Cross result={result} bouts={rounds} live={live} />
              </>
            )}
          </div>
        );
      }}
    </Page>
  );
}

function Podium({ league, result, live }: { league: PublicLeague; result: LeagueResult; live: LiveData }) {
  const t = pageTexts().leagues;
  const places = [[t.champion(league.sex), result.champion], [t.silver, result.silver], [t.bronze, result.bronze]] as const;
  return (
    <ol class="podium">
      {places.map(([label, id]) => {
        const person = live.competitors.get(id ?? '');
        return person && (
          <li key={label}><a href={`#/competidores/${person.id}`}>
            <small>{label}</small><b>{fullName(person)}</b><small>{live.clubs.get(person.clubId)?.name}</small>
          </a></li>
        );
      })}
    </ol>
  );
}

function Table({ result, final, started, live }: { result: LeagueResult; final: PublicBout | undefined; started: boolean; live: LiveData }) {
  const t = pageTexts().leagues;
  const tied = result.tie?.decides === 'final' ? result.tie.competitorIds : [];
  const mark = (id: string, index: number) => {
    if (!final || result.champion || !started || index > 1 || tied.includes(id)) return '';
    return result.complete ? t.toFinal : t.inFinal;
  };
  const columns = [t.played, t.rounds, t.diff, t.points] as const;
  return (
    <section class="stack stack--tight">
      <h2>{t.table}</h2>
      <div class="table-wrap">
        <table class="table standings">
          <thead><tr>
            <th scope="col"><span class="hidden-text">{t.position}</span><span aria-hidden="true">#</span></th>
            <th scope="col">{t.person}</th>
            {columns.map(([short, long]) => <th key={long} scope="col" class="n"><abbr title={long} aria-label={long}>{short}</abbr></th>)}
          </tr></thead>
          <tbody>
            {result.table.map((row, index) => {
              const person = live.competitors.get(row.competitorId);
              const label = mark(row.competitorId, index);
              return (
                <tr key={row.competitorId} class={label ? 'standings__final' : ''}>
                  <td class="num">{row.rank}</td>
                  <th scope="row">
                    <a href={`#/competidores/${row.competitorId}`}>{nameOf(live, row.competitorId)}</a>
                    <small>{live.clubs.get(person?.clubId ?? '')?.name}</small>
                    {label && <span class="tag tag--ok">{label}</span>}
                  </th>
                  <td class="n">{row.played}</td><td class="n"><strong>{row.roundsWon}</strong></td>
                  <td class="n">{row.diff > 0 ? `+${row.diff}` : row.diff}</td><td class="n">{row.pointsFor}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p class="muted">{t.rule}</p>
    </section>
  );
}

/** Wide screens only. On a phone the list of bouts above says the same. */
function Cross({ result, bouts, live }: { result: LeagueResult; bouts: PublicBout[]; live: LiveData }) {
  const t = pageTexts().leagues;
  const ids = result.table.map((row) => row.competitorId);
  const cell = (blue: string, red: string) => bouts.filter((bout) => bout.blueId === blue && bout.redId === red).map((bout) => (
    <span key={bout.id}>
      {bout.status !== 'finished' ? <small>{t.pending(bout.number)}</small> : bout.walkover ? <small>{t.noFight}</small> : <b>{bout.blueWins}–{bout.redWins}</b>}
    </span>
  ));
  return (
    <section class="stack stack--tight cross">
      <h2>{t.cross}</h2>
      <p class="muted">{t.crossNote}</p>
      <div class="table-wrap">
        <table class="table">
          <thead><tr>
            <th scope="col"><span class="cross__blue">{words().blue}</span> / <span class="cross__red">{words().red}</span></th>
            {ids.map((id) => <th key={id} scope="col" class="cross__col">{nameOf(live, id)}</th>)}
          </tr></thead>
          <tbody>
            {ids.map((blue) => (
              <tr key={blue}>
                <th scope="row" class="cross__row">{nameOf(live, blue)}</th>
                {ids.map((red) => <td key={red} class={`num ${red === blue ? 'cross__self' : ''}`}>{cell(blue, red)}</td>)}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
