// A small invented event inside the fake Google: three leagues of 4 people on one tatami. Every private field holds a
// text that appears nowhere else, so a test can look for it in what goes out.
import { expect } from 'vitest';
import { buildLeagues } from '../../shared/leagues.ts';
import type { Action, Answer, RequestData, Responses } from '../../shared/api.ts';
import type { Club, Competitor } from '../../shared/model.ts';
import { planEvent } from '../../shared/planner.ts';
import { PUBLIC_TABS, readRows, type PublicBout } from '../../shared/tabs.ts';
import { rounds } from '../../shared/testing.ts';
import { defaultWeights } from '../../shared/weights.ts';
import type { ScriptConfig } from '../src/config.ts';
import { createGoogle, type Google } from './google.ts';

export const ADMIN_PASSWORD = 'clave-inventada-1';
export const REFEREE_PASSWORD = 'tatami-inventado';
export const SECRETS = ['PRIVcontacto', '611222333', '611 222 333', '644555666', '644 555 666', 'PRIVcorreo', 'PRIVnotas', '2014-03-0', 'PRIVlicencia', 'ES00INVENTADA', 'PRIVtitular', '123,45', 'naranja'];

export const clubs: Club[] = [
  { id: 'K901', name: 'Club Drac', contact: 'PRIVcontacto', phone: '611 222 333', email: 'PRIVcorreo@example.com', paid: 123.45, notes: 'PRIVnotas', test: true, createdAt: '' },
  { id: 'K902', name: 'Club Tigre', contact: 'PRIVcontacto', phone: '644 555 666', email: 'PRIVcorreo@example.com', paid: 0, notes: '', test: true, createdAt: '' },
];
export const people: Competitor[] = Array.from({ length: 12 }, (_, i) => ({
  id: `X${String(i + 1).padStart(3, '0')}`, name: ['Aina', 'Berta', 'Carla', 'Dina', 'Elsa', 'Fina', 'Gala', 'Hebe', 'Irma', 'Joana', 'Kira', 'Laia'][i]!, surname: 'Inventada', sex: 'F', birthDate: `2014-03-0${1 + (i % 9)}`,
  clubId: i % 2 ? 'K902' : 'K901', weightId: ['CF-29', 'CF-37', 'CF-41'][Math.floor(i / 4)]!, level: 'A', belt: 'naranja', licence: `PRIVlicencia${i}`, noMedals: false, levelChecked: false, leagueId: '', absent: false, createdAt: '',
}));

export function good<T>(answer: Answer<T>): T {
  expect(answer).toMatchObject({ ok: true });
  return (answer as { data: T }).data;
}

export function drawData(): RequestData<'admin.draw'> {
  const { leagues, members } = buildLeagues({ competitors: people, weights: defaultWeights(), leagues: [] });
  const tatamis = [{ id: 1, sizes: [0, 1] }];
  const plan = planEvent({
    leagues, tatamis, restTarget: 2, boutsPerHour: { P: 10, C: 10, J: 6.5, S: 6.5 },
    members: Object.fromEntries(leagues.map((league) => [league.id, people.filter((person) => members[person.id] === league.id)])),
  });
  if (!plan.ok) throw new Error(JSON.stringify(plan.problems));
  return { leagues: leagues.map((league) => ({ ...league, tatami: 1 })), members, tatamis, bouts: plan.bouts, summary: 'Sorteo', force: false };
}

export interface Event {
  google: Google; admin: string; referee: string;
  /** A request of the admin that must work. */
  as<A extends Action>(action: A, data: RequestData<A>): Responses[A];
  save(boutId: string, result: string[], more?: Partial<RequestData<'bout.save'>> & { key?: string; token?: string }): Answer<Responses['bout.save']>;
  /** The bouts as the pages read them. */
  bouts(): PublicBout[];
  bout(id: string): PublicBout;
}

/** Only the logins. */
export function open(config: Partial<ScriptConfig> = {}): Event {
  const google = createGoogle(config);
  google.setAdminPassword(ADMIN_PASSWORD);
  const admin = good(google.request('session.open', { role: 'admin', password: ADMIN_PASSWORD })).token;
  const event: Event = {
    google, admin, referee: '',
    as: (action, data) => good(google.request(action, data, { token: admin })),
    save(boutId, result, { key, token, version = event.bout(boutId).version, ...more } = {}) {
      return google.request('bout.save', { boutId, version, status: 'finished', rounds: rounds(...result), origin: 'manual', overwrite: false, ...more }, { token: token ?? event.referee, ...(key ? { key } : {}) });
    },
    bouts: () => readRows(PUBLIC_TABS.bouts, google.publicTabs().Combates!).items,
    bout: (id) => event.bouts().find((bout) => bout.id === id)!,
  };
  return event;
}

/** The whole small event, drawn and published, with a referee at the desk. */
export function published(config: Partial<ScriptConfig> = {}): Event {
  const event = open(config);
  event.as('admin.config', { values: { date: '2027-06-26', account: 'ES00INVENTADA', holder: 'PRIVtitular' } });
  event.as('admin.test', { action: 'fill', clubs, competitors: people });
  event.as('admin.draw', drawData());
  event.as('admin.publish', { published: true });
  event.as('admin.referee', { on: true, password: REFEREE_PASSWORD });
  event.referee = good(event.google.request('session.open', { role: 'referee', password: REFEREE_PASSWORD })).token;
  return event;
}

/** The first of the pair wins every bout of the league 2-0, so the table is the order of `best`. */
export function fightLeague(event: Event, leagueId: string, best: string[]): void {
  for (const bout of event.bouts().filter((one) => one.leagueId === leagueId && one.kind === 'league' && one.status !== 'finished')) {
    const blueWins = best.indexOf(bout.blueId) < best.indexOf(bout.redId);
    good(event.save(bout.id, blueWins ? ['5-0', '5-0'] : ['0-5', '0-5']));
  }
}
