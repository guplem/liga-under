// What needs attention, and the numbers of the entries of now.
import { AGES, type Age } from '../../../shared/model.ts';
import { estimateHours } from '../../../shared/planner.ts';
import { euros, language } from '../ui/i18n.ts';
import { leagueTitle, words } from '../ui/words.ts';
import { attention, leaguesNow, type Attention } from './attention.ts';
import { settle, summaries } from './draft.ts';
import { duration } from './drawTexts.ts';
import { explain } from './explain.ts';
import { ask, resolved, run, state } from './store.ts';
import { adminTexts } from './texts.ts';

const LONG_DAY = 10;

function Item({ item }: { item: Attention }) {
  const o = adminTexts().over;
  const sentence = (() => {
    switch (item.kind) {
      case 'quiet': return o.quiet(item.tatami, item.minutes, item.left);
      case 'copy': return o.copy(item.error);
      case 'cell': return o.cell(item.tab, item.cell, item.header, item.value);
      case 'rivals': return o.rivals(leagueTitle(item.league));
      case 'tie': return o.tie(leagueTitle(item.league), item.decides);
      case 'loose': return o.loose(item.names.length);
      case 'small': return o.small(item.leagues.length);
      case 'twice': return o.twice(item.names.join(' / '));
      case 'unpaid': return o.unpaid(item.clubs.length, euros(item.clubs.reduce((sum, club) => sum + club.left, 0)));
      case 'level': return o.level(item.count);
    }
  })();
  const list = item.kind === 'small' ? item.leagues.map(({ league, people }) => `${leagueTitle(league)}: ${o.people(people)}`)
    : item.kind === 'unpaid' ? item.clubs.map((club) => `${club.name}: ${euros(club.left)}`)
      : item.kind === 'loose' ? item.names : [];
  const urgent = item.kind === 'quiet' || item.kind === 'copy' || item.kind === 'cell' || item.kind === 'rivals';
  return (
    <li class={`note ${urgent ? 'note--error' : 'note--warn'} admin-todo`}>
      <div>
        <p>{sentence}</p>
        {list.length > 0 && <details><summary>{o.which}</summary><ul>{list.map((line, i) => <li key={`${line}${i}`}>{line}</li>)}</ul></details>}
      </div>
      {item.kind === 'copy'
        ? <button type="button" class="link-button" onClick={() => void run({ busy: o.copying, done: o.copied, explain }, () => ask('admin.sync', {}))}>{o.copyNow}</button>
        : <a class="link-button" href={item.href} aria-label={`${o.go}: ${sentence}`}>{o.go}</a>}
    </li>
  );
}

export function Overview() {
  const o = adminTexts().over;
  const now = state.value!;
  const items = attention(now, resolved.value!);
  const { leagues, count } = leaguesNow(now);
  const tatamis = now.tatamis.length || 6;
  const boutsPerHour = Object.fromEntries(AGES.map((age) => [age, now.config.ages[age].boutsPerHour])) as Record<Age, number>;
  const { hoursEach } = estimateHours(leagues.map((league) => ({ age: league.age, people: count.get(league.id) ?? 0 })), tatamis, boutsPerHour);
  // With a saved plan, each tatami has its own hours.
  const plans = now.bouts.length ? summaries(settle(null, now), now) : [];
  const long = plans.length ? plans.some((one) => one.hours > LONG_DAY) : hoursEach > LONG_DAY;
  const numbers: [string, string][] = [
    [o.clubs, String(now.clubs.length)], [o.competitors, String(now.competitors.length)],
    [o.expected, euros(now.competitors.length * (now.config.price ?? 0))], [o.received, euros(now.clubs.reduce((sum, club) => sum + club.paid, 0))],
  ];
  return (
    <>
      <h1>{o.title}</h1>
      <section class="stack">
        <h2>{o.attention}</h2>
        {items.length === 0
          ? <p class="empty"><strong>{o.nothing}</strong>{o.nothingText}</p>
          : <ul class="stack stack--tight">{items.map((item, i) => <Item key={`${item.kind}${i}`} item={item} />)}</ul>}
      </section>
      <section class="stack">
        <h2>{o.numbers}</h2>
        <dl class="admin-numbers">
          {numbers.map(([label, value]) => <div class="panel" key={label}><dt>{label}</dt><dd class="num">{value}</dd></div>)}
        </dl>
        {now.competitors.length > 0 && (
          <div class={`note${long ? ' note--warn' : ''}`}>
            {plans.length ? (
              <>
                <p>{o.planHours}{long ? ` ${o.tooLong}` : ''}</p>
                <ul>{plans.map((one) => <li key={one.tatami}>{words().tatami(one.tatami)}: {duration(one.hours)}</li>)}</ul>
              </>
            ) : <p>{o.hours(hoursEach.toLocaleString(language.value === 'ca' ? 'ca-ES' : 'es-ES', { maximumFractionDigits: 1 }), tatamis)}{long ? ` ${o.tooLong}` : ''}</p>}
            <p class="muted">{o.onlyYou}</p>
          </div>
        )}
      </section>
    </>
  );
}
