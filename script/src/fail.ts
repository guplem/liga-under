import type { ApiError, RefusalReason } from '../../shared/api.ts';

/** An answer that the page understands. Its details never hold a private value that the page did not send. */
export class Fail extends Error {
  readonly error: ApiError;
  constructor(error: ApiError) {
    super(error.code);
    this.error = error;
  }
}
export const refuse = (reason: RefusalReason, details?: string[]): Fail => new Fail({ code: 'refused', reason, ...(details ? { details } : {}) });
export const badRequest = (...details: string[]): Fail => new Fail({ code: 'bad-request', details });
export const notFound = (...details: string[]): Fail => new Fail({ code: 'not-found', details });

/** Writes where it failed. The message of an error can hold the value of a cell, so it is left out. */
export function report(place: string, error: unknown): void {
  const { name = 'Error', message = '', stack = '' } = (error ?? {}) as Partial<Error>;
  const where = stack.replace(message, '').split('\n').filter((line) => /^\s*at /.test(line)).slice(0, 6).map((line) => line.trim());
  console.error(`${place}: ${name}`, where.join(' < '));
}
