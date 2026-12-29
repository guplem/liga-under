import { eventMoment, tatamiBoard } from '../../../shared/running.ts';
import { fullName } from '../../../shared/model.ts';
import type { LiveData } from '../data/live.ts';
import { ROOT } from '../env.ts';
import { BoutCard } from '../ui/Bout.tsx';
import { Icon } from '../ui/Icon.tsx';
import { longDate } from '../ui/i18n.ts';
import { leagueTitle, words } from '../ui/words.ts';
import { publicTexts } from './texts.ts';

export const todayIso = (): string => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Madrid' }).format(new Date());

export function Home({ live }: { live: LiveData | null }) {
  const t = publicTexts();
  const moment = live && eventMoment(live.config, live.bouts, todayIso());
  return (
    <>
      <section class={`hero ${live?.config.published ? 'hero--small' : ''}`}>
        <div class="hero__in">
          <div class="hero__text">
            <h1 class="hero__title"><span>Liga</span> <span>Under</span></h1>
            <p class="hero__slogan">{t.slogan}</p>
            <Facts live={live} />
          </div>
          <img class="hero__logo" src={`${ROOT}brand/logo-560.webp`} alt="" width="560" height="560" fetchpriority="high" />
        </div>
      </section>
      <div class="page">
        {live?.config.notice && <p class="note note--warn"><strong>{live.config.notice}</strong></p>}
        {!live && <div class="stack" aria-busy="true"><span class="hidden-text">{words().loading}</span><div class="ghost" style="height:2.2rem;width:60%" /><div class="ghost" style="height:9rem" /></div>}
        {live && moment === 'registration' && (
          <section class="stack">
            <h2>{t.registration.title}</h2>
            <p>{t.registration.text} {live.config.registrationCloses && <strong>{t.registration.closes(longDate(live.config.registrationCloses))}</strong>}</p>
            <p><a class="button button--big" href={`${ROOT}inscripcion/`}>{t.registration.button}</a></p>
          </section>
        )}
        {live && moment === 'waiting' && (() => {
          const closed = live.config.registrationCloses !== '' && live.config.registrationCloses < todayIso();
          return <section class="stack"><h2>{closed ? t.waiting.closed : t.waiting.title}</h2><p>{closed ? t.waiting.closedText : t.waiting.text}</p></section>;
        })()}
        {live && (moment === 'draw' || moment === 'live') && <Search title={moment === 'draw' ? t.draw.title : ''} text={moment === 'draw' ? t.draw.text : ''} />}
        {live && moment === 'live' && <Now live={live} />}
        {live && moment === 'finished' && <><Champions live={live} /><Search title="" text="" /></>}
        {(moment === 'registration' || moment === 'waiting') && (
          <section class="stack">
            <h2>{t.howTitle}</h2>
            <ol class="steps">{t.how.map((step, i) => <li key={i}><span class="steps__n" aria-hidden="true">{i + 1}</span>{step}</li>)}</ol>
          </section>
        )}
        {live && live.config.sponsors.length > 0 && <section class="stack stack--tight"><h3>{t.sponsors}</h3><p>{live.config.sponsors.join(' · ')}</p></section>}
      </div>
    </>
  );
}

function Facts({ live }: { live: LiveData | null }) {
  const t = publicTexts();
  const config = live?.config;
  const place = [config?.place, config?.address].filter(Boolean).join(', ');
  return (
    <ul class="facts">
      <li><Icon name="calendar" /><span>{config?.date ? longDate(config.date) : t.dateOpen}</span></li>
      <li><Icon name="pin" /><span>{place || t.placeOpen} {config?.mapUrl.startsWith('https://') && <a href={config.mapUrl} rel="noopener">{t.map}</a>}</span></li>
      {config?.instagram && <li><Icon name="camera" /><a href={`https://www.instagram.com/${encodeURIComponent(config.instagram.replace(/^@/, ''))}/`} rel="noopener">@{config.instagram.replace(/^@/, '')}</a></li>}
    </ul>
  );
}

/** The question of every family. It opens the search with the words already in it. */
export function Search({ title, text }: { title: string; text: string }) {
  const t = publicTexts();
  return (
    <section class="stack stack--tight">
      {title && <h2>{title}</h2>}
      {text && <p>{text}</p>}
      <form class="finder" role="search" onSubmit={(event) => {
        event.preventDefault();
        location.hash = `#/competidores?q=${encodeURIComponent(String(new FormData(event.currentTarget).get('q') ?? ''))}`;
      }}>
        <label for="find" class="hidden-text">{t.search.label}</label>
        <input id="find" name="q" class="input" type="search" placeholder={t.search.label} autocomplete="off" enterkeyhint="search" />
        <button class="button" type="submit"><Icon name="search" /><span class="finder__word">{t.search.button}</span></button>
      </form>
    </section>
  );
}

function Now({ live }: { live: LiveData }) {
  const t = publicTexts();
  const w = words();
  return (
    <section class="stack">
      <div class="row row--apart"><h2>{t.live.title}</h2><a href="#/combates">{t.live.all}</a></div>
      <div class="grid" data-nosnippet>
        {tatamiBoard(live.bouts).map(({ tatami, now, next }) => {
          const bout = now ?? next;
          return bout
            ? <BoutCard key={tatami} bout={bout} live={live} note={now ? undefined : t.nextUp} />
            : <article key={tatami} class="panel row row--apart"><span class="bout__place">{w.tatami(tatami)}</span><span class="tag tag--ok">{t.tatamiDone}</span></article>;
        })}
      </div>
    </section>
  );
}

function Champions({ live }: { live: LiveData }) {
  const t = publicTexts();
  const won = [...live.leagues.values()].flatMap((league) => {
    const person = live.competitors.get(live.results.get(league.id)?.champion ?? '');
    return person ? [{ league, person }] : [];
  });
  return (
    <section class="stack">
      <h2>{t.finished.title}</h2>
      <p>{t.finished.text(live.leagues.size)}</p>
      <ul class="champions" data-nosnippet>
        {won.map(({ league, person }) => (
          <li key={league.id}><a href={`#/ligas/${encodeURIComponent(league.id)}`}>
            <Icon name="trophy" size={26} />
            <span><b>{fullName(person)}</b><small>{live.clubs.get(person.clubId)?.name}</small><small>{leagueTitle(league)}</small></span>
          </a></li>
        ))}
      </ul>
    </section>
  );
}
