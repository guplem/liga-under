import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { PUBLIC_TABS, defaultConfig, headersOf, writeRow } from '../../../shared/tabs.ts';
import { bout } from '../../../shared/testing.ts';
import { createLive } from './live.ts';
import { sheetReader } from './publicSheet.ts';

// A Google made of answers: each tab is the CSV text that the real address gives.
const csv = (rows: string[][]) => rows.map((row) => row.map((cell) => `"${cell.replaceAll('"', '""')}"`).join(',')).join('\n');
function google() {
  const tabs: Record<string, string> = {
    Evento: csv([['Clave', 'Valor'], ['published', 'sí'], ['date', '2027-06-26'], ['gid_Combates', '77']]),
    Clubes: csv([['ID', 'Club'], ['K001', 'Avellaneda']]),
    Competidores: csv([headersOf(PUBLIC_TABS.competitors), ['C001', 'Aina', 'Roca "Nina"', 'K001', 'CM-33-A'], ['C002', 'Berta', 'Solé', 'K001', 'CM-33-A']]),
    Ligas: csv([headersOf(PUBLIC_TABS.leagues), ['CM-33-A', 'Cadete', 'Cadete', 'Masculino', 'A', '-33', '1', '']]),
    Combates: '',
  };
  const setBout = (result: string[]) => {
    const row = { ...bout('C001', 'C002', result, { id: 'B1', kind: 'final', number: 1 }), walkover: false, blueWins: 0, redWins: 0, winner: null, version: 'v' };
    tabs.Combates = csv([headersOf(PUBLIC_TABS.bouts), writeRow(PUBLIC_TABS.bouts, row)]);
  };
  setBout([]);
  const state = { down: false, gvizDown: false, asked: [] as string[] };
  const fetcher = vi.fn(async (url: string) => {
    const name = decodeURIComponent(/sheet=([^&]+)/.exec(url)?.[1] ?? 'Combates');
    state.asked.push(name);
    if (state.down || (state.gvizDown && url.includes('gviz'))) return new Response('blocked', { status: 429 });
    return new Response(tabs[name]);
  });
  return { state, setBout, reader: sheetReader('https://sheet', fetcher as never) };
}

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());
const storage = () => { const map = new Map<string, string>(); return { getItem: (key: string) => map.get(key) ?? null, setItem: (key: string, value: string) => void map.set(key, value) }; };

it('shows a new result in 15 seconds or less, asking only for the bouts', async () => {
  const { state, setBout, reader } = google();
  const live = createLive(reader, { random: () => 1 });
  live.start();
  await vi.advanceTimersByTimeAsync(0);
  expect(live.data.value?.competitors.get('C001')?.surname).toBe('Roca "Nina"');
  expect(live.data.value?.config).toMatchObject({ date: '2027-06-26', published: true, price: defaultConfig().price });
  state.asked = [];
  setBout(['0-3', '0-3']);
  await vi.advanceTimersByTimeAsync(15_000);
  expect(live.data.value?.results.get('CM-33-A')?.champion).toBe('C002');
  expect(new Set(state.asked)).toEqual(new Set(['Combates']));
});

it('keeps the last good data when Google fails, waits longer each time, and recovers', async () => {
  const { state, reader } = google();
  const live = createLive(reader, { random: () => 0 });
  live.start();
  await vi.advanceTimersByTimeAsync(0);
  state.down = true;
  state.asked = [];
  await vi.advanceTimersByTimeAsync(100_000);
  expect(live.failing.value).toBe(true);
  expect(live.data.value?.bouts).toHaveLength(1);
  expect(state.asked.length).toBeLessThan(8); // Two addresses for each try, and only 3 tries.
  state.down = false;
  await vi.advanceTimersByTimeAsync(180_000);
  expect(live.failing.value).toBe(false);
});

it('reads by the second address when the first is blocked', async () => {
  const { state, setBout, reader } = google();
  const live = createLive(reader);
  live.start();
  await vi.advanceTimersByTimeAsync(0);
  state.gvizDown = true;
  setBout(['3-0', '3-0']);
  await vi.advanceTimersByTimeAsync(15_000);
  expect(live.data.value?.results.get('CM-33-A')?.champion).toBe('C001');
});

it('opens at once with the data of the last visit, and asks nothing while it is hidden', async () => {
  const { state, reader } = google();
  const store = storage();
  const first = createLive(reader, { storage: store });
  first.start();
  await vi.advanceTimersByTimeAsync(0);
  first.stop();
  state.asked = [];
  await vi.advanceTimersByTimeAsync(600_000);
  expect(state.asked).toEqual([]);
  expect(createLive(reader, { storage: store }).data.value?.bouts).toHaveLength(1);
});
