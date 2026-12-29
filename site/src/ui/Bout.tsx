// A bout as a card, for the ones that matter now, and as a line, for the long lists. Blue is always on the left.
import { fullName, type Side } from '../../../shared/model.ts';
import { roundWinner } from '../../../shared/results.ts';
import type { PublicBout } from '../../../shared/tabs.ts';
import type { LiveData } from '../data/live.ts';
import { Icon } from './Icon.tsx';
import { leagueTitle, words } from './words.ts';

export interface BoutPeople { name: Record<Side, string>; club: Record<Side, string>; id: Record<Side, string>; league: string }

export function peopleOf(bout: PublicBout, live: LiveData): BoutPeople {
  const w = words();
  const side = (id: string, open: string) => {
    const person = live.competitors.get(id);
    return person ? { name: fullName(person), club: live.clubs.get(person.clubId)?.name ?? '' } : { name: w.finalistOpen, club: open };
  };
  const blue = side(bout.blueId, w.firstOf);
  const red = side(bout.redId, w.secondOf);
  const league = live.leagues.get(bout.leagueId);
  return {
    name: { blue: blue.name, red: red.name }, club: { blue: blue.club, red: red.club }, id: { blue: bout.blueId, red: bout.redId },
    league: league ? leagueTitle(league) : '',
  };
}

const profile = (id: string) => (id ? `#/competidores/${id}` : undefined);

export function BoutCard({ bout, live, note }: { bout: PublicBout; live: LiveData; note?: string }) {
  const w = words();
  const people = peopleOf(bout, live);
  const done = bout.status === 'finished';
  const side = (which: Side) => (
    <a class={`side side--${which}`} href={profile(people.id[which])}>
      <span class="side__colour">{w[which].toUpperCase()}</span>
      <span class="side__name">{people.name[which]}</span>
      <span class="side__club">{people.club[which]}</span>
      {done && bout.winner === which && <span class="side__won"><Icon name="check" size={14} />{w.won}</span>}
    </a>
  );
  return (
    <article class={`bout ${bout.status === 'ongoing' ? 'bout--ongoing' : ''}`} data-bout={bout.id}>
      <header class="bout__head">
        <span class="bout__place">{w.tatami(bout.tatami)} · {w.bout(bout.number)}</span>
        <BoutState bout={bout} note={note} />
        <a class="bout__league" href={`#/ligas/${encodeURIComponent(bout.leagueId)}`} style="flex-basis:100%">{bout.kind === 'final' && <strong>{w.final} · </strong>}{people.league}</a>
      </header>
      <div class="bout__sides">
        {side('blue')}
        {done && !bout.walkover
          ? <span class="bout__score arrive" key={bout.version}>{bout.blueWins}–{bout.redWins}</span>
          : <span class="bout__score bout__score--vs">{w.versus}</span>}
        {side('red')}
      </div>
      {done && <Rounds bout={bout} />}
    </article>
  );
}

function BoutState({ bout, note }: { bout: PublicBout; note?: string }) {
  const w = words();
  if (bout.status === 'ongoing') return <span class="tag tag--live">{w.now}</span>;
  if (note) return <span class="tag">{note}</span>;
  if (bout.status === 'finished') return <span class="tag">{w.finished}</span>;
  return null;
}

function Rounds({ bout }: { bout: PublicBout }) {
  const w = words();
  if (bout.walkover) return <p class="bout__rounds">{w.walkover}</p>;
  return (
    <p class="bout__rounds">
      {bout.rounds.map((round, i) => (
        <span key={i}>{w.round(i + 1)} <b>{round.blue}–{round.red}</b> <span class="muted">{w[roundWinner(round) ?? 'blue'].toLowerCase()}</span></span>
      ))}
    </p>
  );
}

export function BoutLine({ bout, live, showTatami = false }: { bout: PublicBout; live: LiveData; showTatami?: boolean }) {
  const w = words();
  const people = peopleOf(bout, live);
  const done = bout.status === 'finished';
  const side = (which: Side) => (
    <a class={`line__side line__side--${which} ${done && bout.winner === which ? 'line__side--won' : ''}`} href={profile(people.id[which])}>
      <span class="hidden-text">{w[which]}: </span>{people.name[which]}<small>{people.club[which]}</small>
    </a>
  );
  const info = [showTatami && w.tatami(bout.tatami), bout.kind === 'final' && w.final, people.league, bout.walkover && w.walkover, bout.extraFor && w.extra(live.competitors.get(bout.extraFor)?.name ?? '')].filter(Boolean);
  return (
    <div class={`line ${bout.status === 'ongoing' ? 'line--now' : ''}`} data-bout={bout.id}>
      <span class="line__number"><span class="hidden-text">{w.bout(bout.number)}</span><span aria-hidden="true">{bout.number}</span></span>
      {side('blue')}
      <span class="line__score arrive" key={bout.version}>{done && !bout.walkover ? `${bout.blueWins}–${bout.redWins}` : bout.status === 'ongoing' ? <span class="tag tag--live">{w.now}</span> : done ? '—' : w.versus}</span>
      {side('red')}
      <span class="line__info">{info.join(' · ')}</span>
    </div>
  );
}
