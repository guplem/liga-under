// Passwords, sessions, and the wait after wrong attempts.
import { isTest, settings, type PasswordRecord } from './config.ts';
import { Fail } from './fail.ts';
import type { Properties } from './properties.ts';
import { hash } from './sheets.ts';

export type Role = 'admin' | 'referee' | 'club';
export interface Session { role: Role; clubId: string }

const HOUR = 3_600_000;
/** An event day is long, and nobody should have to find the password again in the middle of it. */
const LIFE: Record<Role, number> = { admin: 16 * HOUR, referee: 16 * HOUR, club: 12 * HOUR };
const HASH_ITERATIONS = 500;

// ---------- passwords ----------

/**
 * HMAC-SHA256, repeated: each round signs the hex text of the one before, with the salt as the key.
 * The first script stored the admin passwords in this format, so it cannot change.
 */
export function hashPassword(password: string, salt: string, iterations: number): string {
  let value = password;
  for (let i = 0; i < iterations; i++) {
    value = Utilities.computeHmacSha256Signature(value, salt, Utilities.Charset.UTF_8)
      .map((byte) => ((byte + 256) % 256).toString(16).padStart(2, '0')).join('');
  }
  return value;
}

export function passwordRecord(password: string): string {
  const salt = Utilities.getUuid() + Utilities.getUuid();
  const record: PasswordRecord = { v: 1, salt, iterations: HASH_ITERATIONS, hash: hashPassword(password, salt, HASH_ITERATIONS) };
  return JSON.stringify(record);
}

function isPassword(password: string, record: PasswordRecord | undefined): boolean {
  return record !== undefined && hashPassword(password, record.salt, record.iterations) === record.hash;
}
const stored = (text: string | undefined): PasswordRecord | undefined => (text ? JSON.parse(text) : undefined);

export function isRolePassword(role: 'admin' | 'referee', password: string, properties: Properties): boolean {
  if (role === 'referee') return isPassword(password, stored(properties.REFEREE_PASSWORD));
  return isPassword(password, stored(properties.ADMIN_PASSWORD)) || (isTest() && isPassword(password, settings().testLogin));
}

/** Spaces and prefixes do not matter. */
export function isPhone(typed: string, phone: string): boolean {
  const [a, b] = [typed, phone].map((text) => text.replace(/\D/g, '').slice(-9)) as [string, string];
  return a.length === 9 && a === b;
}

// ---------- sessions ----------

interface Token { r: Role; c: string; /** Random part. */ n: string; /** Expires, in ms. */ x: number; e: string }

const epoch = (role: Role, properties: Properties): string => (role === 'club' ? '' : properties[`EPOCH_${role}`] ?? '0');
const sign = (text: string, properties: Properties): string => {
  if (!properties.SECRET) throw new Error('No secret yet');
  return Utilities.base64EncodeWebSafe(Utilities.computeHmacSha256Signature(text, properties.SECRET, Utilities.Charset.UTF_8));
};

/** A signed session. `from` and `key` make the same one again for a request that is repeated. */
export function openSession(role: Role, clubId: string, properties: Properties, from = Date.now(), key = Utilities.getUuid()): { token: string; expires: number } {
  const expires = from + LIFE[role];
  const token: Token = { r: role, c: clubId, n: sign(`random ${key}`, properties).slice(0, 22), x: expires, e: epoch(role, properties) };
  const body = Utilities.base64EncodeWebSafe(JSON.stringify(token), Utilities.Charset.UTF_8);
  return { token: `${body}.${sign(body, properties)}`, expires };
}

export function readSession(token: string | undefined, properties: Properties): Session | null {
  const [body = '', signature = ''] = (token ?? '').split('.');
  if (body === '' || signature !== sign(body, properties)) return null;
  const { r: role, c: clubId, x: expires, e } = JSON.parse(Utilities.newBlob(Utilities.base64DecodeWebSafe(body)).getDataAsString()) as Token;
  return expires > Date.now() && e === epoch(role, properties) ? { role, clubId } : null;
}

// ---------- wrong attempts ----------

const FREE_ATTEMPTS = 5;
const REMEMBERED = 21_600; // Seconds: the most that the cache of Google allows.
const WAITS = { role: [2, 4, 8, 16, 20], club: [10, 20, 40, 80, 160, 300] };
interface Attempts { count: number; until: number }

/**
 * Checks a password and slows down who guesses. An attempt during the wait is not counted, so nobody can make it
 * longer for the others. A device that entered before has its own count: the guesses of a stranger do not stop it.
 */
export function attempt(kind: 'role' | 'club', name: string, device: string | undefined, isRight: () => boolean): void {
  const cache = CacheService.getScriptCache();
  const known = `known:${name}:${hash(device ?? '')}`;
  const key = device && cache.get(known) ? `tries:${known}` : `tries:${name}`;
  const read = (): Attempts => JSON.parse(cache.get(key) ?? '{"count":0,"until":0}');
  const check = (tries: Attempts): Attempts => {
    const left = tries.until - Date.now();
    if (left > 0) throw new Fail({ code: 'wait', seconds: Math.ceil(left / 1000) });
    return tries;
  };
  check(read()); // Most guesses end here, without disturbing the lock of the saves.

  const lock = LockService.getScriptLock();
  if (!lock.tryLock(25_000)) throw new Fail({ code: 'busy' });
  try {
    // Counted before the check, so many guesses at once are not free.
    const count = check(read()).count + 1;
    const waits = WAITS[kind];
    const seconds = count < FREE_ATTEMPTS ? 0 : waits[Math.min(count - FREE_ATTEMPTS, waits.length - 1)]!;
    cache.put(key, JSON.stringify({ count, until: Date.now() + seconds * 1000 }), REMEMBERED);
  } finally {
    lock.releaseLock();
  }
  if (!isRight()) throw new Fail({ code: 'bad-password' });
  cache.remove(key);
  if (device) cache.put(known, '1', REMEMBERED);
}
