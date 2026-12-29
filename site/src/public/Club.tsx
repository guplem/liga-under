import { fullName } from '../../../shared/model.ts';
import { boutsBefore, nextBoutOf } from '../../../shared/running.ts';
import type { LiveData } from '../data/live.ts';
import { words } from '../ui/words.ts';
import { bySooner } from './facts.ts';
import { pageTexts } from './pageTexts.ts';
import { Empty, Page, useNoindex, useTitle } from './parts.tsx';

/** Made for a coach with ten children: one short row for each, who fights sooner on top. */
export function Club({ data, id }: { data: LiveData | null; id: string }) {
  const t = pageTexts().club;
  const found = data?.clubs.get(id);
  useTitle(found?.name ?? pageTexts().people.clubs);
  useNoindex();
  return (
    <Page data={data} title={pageTexts().people.clubs} soon="club">
      {(live) => {
        const club = live.clubs.get(id);
        if (!club) return <Empty title={t.unknown}><a href="#/competidores">{t.unknownText}</a></Empty>;
        const people = [...live.competitors.values()].filter((person) => person.clubId === id);
        return (
          <div class="stack" data-nosnippet>
            <header>
              <h1>{club.name}</h1>
              <p class="muted">{t.people(people.length)}. {t.order}</p>
            </header>
            <ul class="squad">
              {bySooner(people.map((person) => person.id), live.bouts).map((personId) => <Row key={personId} id={personId} live={live} />)}
            </ul>
          </div>
        );
      }}
    </Page>
  );
}

function Row({ id, live }: { id: string; live: LiveData }) {
  const t = pageTexts().club;
  const person = live.competitors.get(id)!;
  const next = nextBoutOf(id, live.bouts);
  const before = next ? boutsBefore(next, live.bouts) : 0;
  return (
    <li>
      <a class={next?.status === 'ongoing' ? 'squad__now' : ''} href={`#/competidores/${id}`}>
        <span>
          <b>{fullName(person)}</b>
          <small>{next ? `${words().tatami(next.tatami)} · ${words().bout(next.number)}` : t.done}</small>
        </span>
        {next && (
          <span class="squad__wait">
            {next.status === 'ongoing' ? <span class="tag tag--live">{t.onMat}</span>
              : before === 0 ? <span class="tag tag--ok">{t.isNext}</span>
                : <><strong class="num">{before}</strong> <small>{t.before}</small></>}
          </span>
        )}
      </a>
    </li>
  );
}
