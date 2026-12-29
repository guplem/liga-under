// Talks to a script from Node: the trial, the rehearsal and the load test.
import type { Action, Answer, RequestData, Responses } from '../shared/api.ts';

export interface Client { call<A extends Action>(action: A, data: RequestData<A>, key?: string): Promise<Responses[A]>; token: string; /** How long each part of the last request took, in ms. Only TEST says it. */ trace: [string, number][] }
export function scriptClient(url: string, token = ''): Client {
  const client: Client = {
    token,
    trace: [],
    async call(action, data, key) {
      for (let turn = 1; ; turn++) {
        let answer: Answer<never> | null = null;
        try {
          const response = await fetch(url, { method: 'POST', body: JSON.stringify({ action, data, key, token: client.token || undefined, device: 'tools', trace: true }), headers: { 'content-type': 'text/plain' }, signal: AbortSignal.timeout(120_000) });
          answer = JSON.parse(await response.text()) as Answer<never>;
        } catch { /* A lost answer or a page of Google: try again with the same key. */ }
        if (answer?.ok) {
          client.trace = (answer as { trace?: Client['trace'] }).trace ?? [];
          return answer.data;
        }
        if (answer && answer.error.code !== 'busy') throw new Error(`${action}: ${JSON.stringify(answer.error)}`);
        if (turn >= 6) throw new Error(`${action}: no answer`);
        await new Promise((done) => setTimeout(done, 1500 * turn));
      }
    },
  };
  return client;
}

/** The first moment in which `check` is true, in ms from now. */
export async function until(check: () => Promise<boolean>, limit: number, every = 1000): Promise<number> {
  const start = Date.now();
  while (Date.now() - start < limit) {
    if (await check().catch(() => false)) return Date.now() - start;
    await new Promise((done) => setTimeout(done, every));
  }
  throw new Error(`Not seen after ${limit / 1000} s`);
}
