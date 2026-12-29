// What Steve has to look at now, the most urgent first.
import type { AdminState } from '../../../shared/api.ts';
import type { ResolvedEvent } from '../../../shared/effective.ts';
import { buildLeagues, duplicates, smallLeagues } from '../../../shared/leagues.ts';
import { fullName, type League } from '../../../shared/model.ts';
import type { CellIssue } from '../../../shared/tabs.ts';
import { clubMoney } from './clubs.ts';

const QUIET_MINUTES = 25;

export type Attention = { href: string } & (
  | { kind: 'quiet'; tatami: number; minutes: number; left: number }
  | { kind: 'copy'; error: string }
  | ({ kind: 'cell' } & CellIssue)
  | { kind: 'rivals'; league: League }
  | { kind: 'tie'; league: League; decides: 'final' | 'bronze' }
  | { kind: 'loose'; names: string[] }
  | { kind: 'small'; leagues: { league: League; people: number }[] }
  | { kind: 'twice'; names: string[] }
  | { kind: 'unpaid'; clubs: { name: string; left: number }[] }
  | { kind: 'level'; count: number }
);

/** The leagues of the entries of now: the drawn ones, and new ones for who is not in one. */
export function leaguesNow(state: AdminState): { leagues: League[]; members: Record<string, string>; count: Map<string, number> } {
  const { leagues, members } = buildLeagues(state);
  const count = new Map<string, number>();
  for (const id of Object.values(members)) count.set(id, (count.get(id) ?? 0) + 1);
  return { leagues, members, count };
}

function quiet(state: AdminState, resolved: ResolvedEvent, now: Date): Attention[] {
  const day = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  if (state.config.date !== day && state.config.date !== now.toISOString().slice(0, 10)) return [];
  const news = resolved.bouts.map((bout) => Date.parse(bout.updatedAt)).filter((at) => !Number.isNaN(at));
  if (news.length === 0) return [];
  const start = Math.min(...news);
  return [...new Set(resolved.bouts.map((bout) => bout.tatami))].sort((a, b) => a - b).flatMap((tatami): Attention[] => {
    const own = resolved.bouts.filter((bout) => bout.tatami === tatami);
    const left = own.filter((bout) => bout.status !== 'finished').length;
    const last = Math.max(start, ...own.map((bout) => Date.parse(bout.updatedAt) || 0));
    const minutes = Math.floor((now.getTime() - last) / 60_000);
    return left > 0 && minutes >= QUIET_MINUTES ? [{ kind: 'quiet', tatami, minutes, left, href: '#/dia' }] : [];
  });
}

const PLACES: Record<string, string> = { 'Configuración': '#/ajustes', Clubes: '#/inscripciones', Competidores: '#/inscripciones', Ligas: '#/ligas', Tatamis: '#/tatamis', Combates: '#/combates' };

export function attention(state: AdminState, resolved: ResolvedEvent, now = new Date()): Attention[] {
  const list: Attention[] = quiet(state, resolved, now);
  if (state.sync.pending || state.sync.error) list.push({ kind: 'copy', error: state.sync.error, href: '#/' });
  list.push(...state.issues.map((issue): Attention => ({ kind: 'cell', ...issue, href: PLACES[issue.tab] ?? '#/registro' })));

  const results = state.leagues.flatMap((league) => {
    const result = resolved.leagues.get(league.id);
    return result ? [{ league, result }] : [];
  });
  for (const { league, result } of results) if (result.finalistsChanged) list.push({ kind: 'rivals', league, href: `#/ligas/${league.id}` });
  for (const { league, result } of results) if (result.tie) list.push({ kind: 'tie', league, decides: result.tie.decides, href: `#/ligas/${league.id}` });

  if (state.leagues.length > 0) {
    const drawn = new Set(state.leagues.map((league) => league.id));
    const names = state.competitors.filter((person) => !drawn.has(person.leagueId)).map(fullName);
    if (names.length > 0) list.push({ kind: 'loose', names, href: '#/ligas' });
  }

  // Once somebody fought, the leagues cannot change any more.
  if (state.bouts.every((bout) => bout.status === 'scheduled')) {
    const { leagues, members, count } = leaguesNow(state);
    const small = smallLeagues({ leagues, members, weights: state.weights })
      .map(({ leagueId, people }) => ({ league: leagues.find((league) => league.id === leagueId)!, people: count.get(leagueId) ?? people }));
    if (small.length > 0) list.push({ kind: 'small', leagues: small, href: '#/ligas' });
  }

  for (const group of duplicates(state.competitors)) {
    const names = group.map((id) => fullName(state.competitors.find((person) => person.id === id)!));
    list.push({ kind: 'twice', names, href: `#/inscripciones?q=${encodeURIComponent(names[0]!)}` });
  }
  const unpaid = state.clubs.map((club) => ({ name: club.name, left: clubMoney(state, club).left })).filter((club) => club.left > 0).sort((a, b) => b.left - a.left);
  if (unpaid.length > 0) list.push({ kind: 'unpaid', clubs: unpaid, href: '#/inscripciones?pendientes' });
  const count = state.competitors.filter((person) => person.level === 'B' && !person.levelChecked).length;
  if (count > 0 && state.bouts.every((bout) => bout.status === 'scheduled')) list.push({ kind: 'level', count, href: '#/nivel' });
  return list;
}
