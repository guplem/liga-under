// The only way to write: one POST to the script. A retry with the same key is saved only once.
import type { Action, Answer, ApiError, Envelope, RequestData, Responses } from '../../../shared/api.ts';
import { SCRIPT_URL, storageKey } from '../env.ts';

/** The script said no, and trying again the same thing changes nothing (except `busy` and `internal`). */
export class ScriptError extends Error {
  readonly error: ApiError;
  constructor(error: ApiError) {
    super(error.code);
    this.error = error;
  }
}
/** The message did not arrive, or its answer was lost: nobody knows if it was saved. Try again with the same key. */
export class NoAnswer extends Error {}

export const newKey = (): string => crypto.randomUUID();
const device = (): string => {
  try {
    const saved = localStorage.getItem(storageKey('device')) ?? newKey();
    localStorage.setItem(storageKey('device'), saved);
    return saved;
  } catch { return 'private'; }
};

export async function callScript<A extends Action>(action: A, data: RequestData<A>, more: { token?: string; key?: string } = {}): Promise<Responses[A]> {
  const body: Envelope<A> = { action, data, device: device(), ...more };
  let answer: Answer<Responses[A]>;
  try {
    // text/plain avoids the CORS check, which Apps Script does not answer.
    const response = await fetch(SCRIPT_URL, { method: 'POST', body: JSON.stringify(body), headers: { 'content-type': 'text/plain;charset=utf-8' }, signal: AbortSignal.timeout(60_000) });
    answer = await response.json() as Answer<Responses[A]>;
  } catch (error) {
    throw new NoAnswer(String(error));
  }
  if (!answer.ok) throw new ScriptError(answer.error);
  return answer.data;
}

/** Tries again while the answer is lost or the script is busy. For writes, give a `key`. */
export async function callPatiently<A extends Action>(action: A, data: RequestData<A>, more: { token?: string; key?: string } = {}, tries = 4): Promise<Responses[A]> {
  for (let turn = 1; ; turn++) {
    try {
      return await callScript(action, data, more);
    } catch (error) {
      const again = error instanceof NoAnswer || (error instanceof ScriptError && error.error.code === 'busy');
      if (!again || turn >= tries) throw error;
      await new Promise((done) => setTimeout(done, 1000 * 2 ** turn * (0.5 + Math.random())));
    }
  }
}
