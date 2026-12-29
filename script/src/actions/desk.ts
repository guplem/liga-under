// What a referee can do: save a result, and keep the files of the Daedo.
import { CSV_TAB, type PublicBout } from '../../../shared/tabs.ts';
import { fullName, type Bout } from '../../../shared/model.ts';
import { checkResult } from '../../../shared/results.ts';
import { Fail, notFound, refuse } from '../fail.ts';
import { copyBouts, leagueBouts } from '../publish.ts';
import { writeBlock } from '../sheets.ts';
import type { Store } from '../store.ts';
import { sameResult } from '../table.ts';
import type { Write } from '../write.ts';

const nameOf = ({ role }: { role: string }, tatami?: number): string => (role === 'admin' ? 'Administrador' : `Árbitro${tatami ? `, tatami ${tatami}` : ''}`);
const STATUS = { scheduled: 'sin empezar', ongoing: 'en curso', finished: '' };

function describe(store: Store, bout: PublicBout): string {
  const name = (id: string) => {
    const person = store.table('competitors').get(id);
    return person ? fullName(person) : id || '?';
  };
  const side = { blue: ' (gana azul)', red: ' (gana rojo)' };
  const rounds = bout.rounds.map((round) => `${round.blue}-${round.red}${round.winner ? side[round.winner] : ''}`).join(', ');
  return `Combate ${bout.number}, tatami ${bout.tatami}: azul ${name(bout.blueId)}, rojo ${name(bout.redId)}: ${STATUS[bout.status] || rounds}`;
}

export const saveBout: Write<'bout.save'> = {
  quiet: true,
  prepare({ store, properties }) {
    store.recall(properties.REVISION ?? '0', () => {
      store.config();
      store.table('leagues');
      store.table('competitors');
    });
    store.log();
  },
  run({ data, session, store }, { at }) {
    if (!store.config().published) throw refuse('not-published');
    const table = store.table('bouts');
    const stored = table.get(data.boutId);
    if (!stored) throw notFound('boutId');
    if (data.status === 'finished') {
      const check = checkResult(stored.kind, data.rounds);
      if (!check.ok) throw refuse('invalid-result', [check.problem, String(check.round)]);
    }
    const before = leagueBouts(store, stored.leagueId);
    const seen = before.get(stored.id)!;
    // The same result from another device is not a conflict.
    const others = data.blueId !== undefined && (data.blueId !== seen.blueId || data.redId !== seen.redId);
    if (others || (seen.version !== data.version && !sameResult(stored, data))) throw new Fail({ code: 'conflict', current: seen });

    const next: Bout = { ...stored, status: data.status, rounds: data.status === 'scheduled' ? [] : data.rounds, origin: data.status === 'scheduled' ? '' : data.origin, stats: data.status === 'scheduled' ? null : data.stats ?? null, updatedAt: at };
    if (stored.kind === 'final') {
      if (data.status !== 'scheduled') {
        if (!seen.blueId || !seen.redId) throw refuse('finalists-unknown');
        Object.assign(next, { blueId: seen.blueId, redId: seen.redId });
      } else if ([...before.values()].some((bout) => bout.kind === 'league')) {
        Object.assign(next, { blueId: '', redId: '' }); // It waits again for whoever the table says.
      }
    }
    const changes = table.apply([{ id: stored.id, item: next }]);

    const after = leagueBouts(store, stored.leagueId);
    const bout = after.get(stored.id)!;
    const final = [...after.values()].find((other) => other.kind === 'final' && other.id !== stored.id) ?? null;
    const old = final && before.get(final.id)!;
    const decided = final && old && (final.blueId !== old.blueId || final.redId !== old.redId) ? final : null;
    return {
      who: nameOf(session(), data.tatami), summary: describe(store, bout), changes, answer: { bout, final: decided },
      publish: () => copyBouts(store, final ? [bout, final] : [bout]),
    };
  },
};

const PART = 20_000;

/** Each cell holds a JSON text: that keeps the lines, the quotes and a first "=" exactly as they were. */
function parts(text: string): string[] {
  const list: string[] = [];
  for (let from = 0; from === 0 || from < text.length; from += PART) list.push(text.slice(from, from + PART));
  // Strange characters take more room in JSON.
  return list.flatMap((part) => (JSON.stringify(part).length < 45_000 ? [JSON.stringify(part)] : [0, 1, 2, 3].map((i) => JSON.stringify(part.slice(i * PART / 4, (i + 1) * PART / 4)))));
}

export const storeCsv: Write<'csv.store'> = {
  quiet: true,
  run({ data, session, store }, { id, at }) {
    const sheet = store.sheet('csv', CSV_TAB.name);
    const rows = data.files.flatMap((file, f) => parts(file.text).map((text, i, all) => [`${id}-${f + 1}-${i + 1}`, data.boutId, file.name, String(i + 1), String(all.length), at, text]));
    writeBlock(sheet, sheet.getLastRow() + 1, 1, rows);
    return { who: nameOf(session()), summary: `Archivos del combate ${data.boutId}: ${data.files.length}`, changes: [], answer: { stored: true }, publish: () => true };
  },
};
