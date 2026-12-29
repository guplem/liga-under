// The contract between the pages and the script. Every request is a POST with a JSON body in `text/plain`,
// and every answer is HTTP 200 with `ok` in the body, because Apps Script cannot do anything else.
import { z } from 'zod';
import { AGES, BELTS, LEVELS, SEXES, type Bout, type Club, type Competitor, type EventConfig, type League, type Tatami, type Weight } from './model.ts';
import type { CellIssue, PublicBout } from './tabs.ts';

/** Increase it only for a change that an old page cannot survive. The script must accept the one before. */
export const API_VERSION = 1;

/** One line of text typed by a person. The first "=" would become a formula in the Sheet. */
const line = (max: number) => z.string().max(max * 2).transform((value) => value.replace(/\s+/g, ' ').trim().replace(/^[=\s]+/, '')).pipe(z.string().max(max));
const id = z.string().regex(/^[\w+.-]{1,40}$/);
const idOrBlank = z.union([z.literal(''), id]);
const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine((value) => !Number.isNaN(Date.parse(`${value}T00:00:00Z`)));
const version = z.string().max(64);
const round = z.object({ blue: z.number().int().min(0).max(99), red: z.number().int().min(0).max(99), winner: z.enum(['blue', 'red']).nullable() });
const sideStats = z.object({ head: z.number().int().min(0), body: z.number().int().min(0), punch: z.number().int().min(0), penalties: z.number().int().min(0) });
const sizes = z.array(z.number().int().min(0).max(5));

export const newCompetitor = z.object({
  name: line(60).pipe(z.string().min(1)), surname: line(80).pipe(z.string().min(1)), sex: z.enum(SEXES), birthDate: isoDate,
  weightId: id, belt: z.union([z.enum(BELTS), z.literal('')]), level: z.enum(LEVELS), licence: line(40), noMedals: z.boolean(),
});
export const newClub = z.object({
  name: line(80).pipe(z.string().min(2)), contact: line(80).pipe(z.string().min(2)),
  phone: z.string().max(30).refine((value) => value.replace(/\D/g, '').length >= 9), email: z.union([z.literal(''), z.email().max(120)]),
});

/** The records that the admin panel can write. `id` '' asks the script for a new one. */
export const records = {
  weights: z.object({ id, age: z.enum(AGES), sex: z.enum(SEXES), label: line(20), size: z.number().int().min(0).max(5), open: z.boolean() }),
  // The names, the weight and the club can be empty only in a row that already is: `admin.save` checks it.
  clubs: z.object({
    id: idOrBlank, name: line(80), contact: line(80), phone: line(30), email: line(120), paid: z.number().min(0).max(100000),
    notes: line(500), test: z.boolean(), createdAt: line(40),
  }),
  competitors: newCompetitor.extend({ id: idOrBlank, name: line(60), surname: line(80), weightId: idOrBlank, clubId: idOrBlank, levelChecked: z.boolean(), leagueId: idOrBlank, absent: z.boolean(), createdAt: line(40), birthDate: z.union([z.literal(''), isoDate]) }),
  leagues: z.object({
    id, name: line(120), divisions: z.array(id).min(1), age: z.enum(AGES), sex: z.enum(SEXES), level: z.enum(LEVELS), weightLabel: line(60), sizes,
    seed: z.number().int().min(0), tatami: z.number().int().min(1).nullable(), manualOrder: z.array(id),
  }),
  tatamis: z.object({ id: z.number().int().min(1).max(40), sizes }),
  bouts: z.object({
    id, tatami: z.number().int().min(1), number: z.number().int().min(1), leagueId: id, kind: z.enum(['league', 'final']), blueId: idOrBlank, redId: idOrBlank,
    extraFor: idOrBlank, status: z.enum(['scheduled', 'ongoing', 'finished']), rounds: z.array(round).max(3), origin: z.enum(['', 'manual', 'csv']), updatedAt: line(40),
    stats: z.object({ blue: sideStats, red: sideStats }).nullish(),
  }),
};

/** A change of one row. `version` is the one that the page saw, or '' for a new row. `record` null deletes it. */
const change = z.discriminatedUnion('tab', [
  z.object({ tab: z.literal('weights'), id, version, record: records.weights.nullable() }),
  z.object({ tab: z.literal('clubs'), id: idOrBlank, version, record: records.clubs.nullable() }),
  z.object({ tab: z.literal('competitors'), id: idOrBlank, version, record: records.competitors.nullable() }),
  z.object({ tab: z.literal('leagues'), id, version, record: records.leagues.nullable() }),
]);
export type Change = z.infer<typeof change>;

const none = z.object({});
export const REQUESTS = {
  // ---- a coach ----
  'club.info': none,
  /** Proves the phone of an existing club. */
  'club.open': z.object({ clubId: id, phone: z.string().max(30) }),
  /** Needs `key`. Without `token`, `club` is new. */
  'club.register': z.object({ club: newClub.nullable(), competitors: z.array(newCompetitor).min(1).max(80), accepted: z.literal(true) }),
  // ---- a session ----
  'session.open': z.object({ role: z.enum(['admin', 'referee']), password: z.string().min(1).max(200) }),
  // ---- the referee desk, and the admin too ----
  /** Needs `key`. "ongoing" starts a bout, "finished" saves its result, "scheduled" takes back a start by mistake. */
  'bout.save': z.object({
    boutId: id, version, status: z.enum(['scheduled', 'ongoing', 'finished']), rounds: z.array(round).max(3), origin: z.enum(['manual', 'csv']),
    stats: z.object({ blue: sideStats, red: sideStats }).nullish(), tatami: z.number().int().optional(),
    /** The people that the page showed. The script never saves their result for other two. Pages of before do not say it. */
    blueId: idOrBlank.optional(), redId: idOrBlank.optional(),
    /** The person compared both and wants this one. It gives no right: only the version of the result on the screen does. */
    overwrite: z.boolean(),
  }),
  /** Needs `key`. Keeps the files as they are, also when nobody can read them. */
  'csv.store': z.object({ boutId: id, files: z.array(z.object({ name: z.string().max(200), text: z.string().max(400_000) })).min(1).max(4) }),
  // ---- the admin panel ----
  'admin.load': none,
  /** Needs `key`. All the changes are saved, or none. `summary` is the line of the log. */
  'admin.save': z.object({ changes: z.array(change).min(1).max(1000), summary: line(300) }),
  /** Needs `key`. Each value is the text of its cell in Configuración. */
  'admin.config': z.object({ values: z.record(z.string().max(40), z.string().max(2000)) }),
  /** Needs `key`. Replaces the leagues, the league of each competitor, the tatamis and the bouts. Refused after a result exists, unless `force`. */
  'admin.draw': z.object({
    leagues: z.array(records.leagues), members: z.record(id, idOrBlank), tatamis: z.array(records.tatamis), bouts: z.array(records.bouts), summary: line(300), force: z.boolean(),
  }),
  'admin.registration': z.object({ open: z.boolean() }),
  'admin.publish': z.object({ published: z.boolean() }),
  /** `password` null keeps the one before. Off ends every referee session. */
  'admin.referee': z.object({ on: z.boolean(), password: z.string().min(6).max(100).nullable() }),
  'admin.log': z.object({ limit: z.number().int().min(1).max(500) }),
  /** Needs `key`. Refused when a row changed again after that line. */
  'admin.undo': z.object({ logId: id }),
  /** "fill" needs the invented rows, made in the browser. Both are refused on production once it has a real club. */
  'admin.test': z.object({ action: z.enum(['fill', 'clear']), clubs: z.array(records.clubs).max(100).optional(), competitors: z.array(records.competitors).max(800).optional() }),
  /** Copies the whole private Sheet inside the owner's Drive. */
  'admin.archive': none,
  /** Deletes phones, emails, birth dates and licences. Needs an archive before. */
  'admin.erase': z.object({ confirmed: z.literal(true) }),
  /** Copies everything to the public Sheet again. */
  'admin.sync': none,
  /** Only in TEST: writes one cell of the private Sheet as a person would, outside the write path. */
  'test.edit': z.object({ tab: z.string(), id: z.string(), header: z.string(), value: z.string() }),
} satisfies Record<string, z.ZodType>;

export type Action = keyof typeof REQUESTS;
/** What the page sends, before the texts are cleaned. */
export type RequestData<A extends Action> = z.input<(typeof REQUESTS)[A]>;
/** What the script works with. */
export type CleanData<A extends Action> = z.output<(typeof REQUESTS)[A]>;

export interface Envelope<A extends Action = Action> {
  action: A;
  data: RequestData<A>;
  token?: string;
  /** Made once on the device for each write. A retry sends the same one, and it is saved only once. */
  key?: string;
  /** A random name of this device. It only helps to slow down wrong passwords. */
  device?: string;
}

export type ErrorCode =
  | 'bad-request' | 'internal'
  | 'busy' // the lock was taken for too long: try again
  | 'wait' // too many wrong attempts: `seconds` says how long
  | 'bad-password' | 'session' | 'closed' | 'not-found'
  | 'conflict' // somebody changed it before: `current` has the row of now
  | 'refused'; // a rule forbids it: `reason` says which
export type RefusalReason =
  | 'missing-config' | 'not-published' | 'club-has-competitors' | 'has-bouts' | 'has-results' | 'real-data' | 'only-test' | 'changed-after'
  | 'finalists-unknown' | 'invalid-result' | 'duplicate' | 'closed-weight' | 'wrong-age' | 'needs-declaration' | 'too-few' | 'broken-plan' | 'cannot-undo' | 'bad-config' | 'needs-archive' | 'test-data' | 'registration-open';
export interface ApiError { code: ErrorCode; reason?: RefusalReason; seconds?: number; current?: PublicBout; details?: string[] }
export type Answer<T> = { ok: true; data: T } | { ok: false; error: ApiError };

export type Versioned<T> = T & { version: string };
export interface ClubChoice { id: string; name: string; /** The last 3 digits of its phone. */ hint: string }
export interface OwnCompetitor { name: string; surname: string; weightLabel: string; level: string }
export interface Payment {
  clubName: string; competitors: number; total: number;
  /** Only the people of this visit. */
  added: number; addedAmount: number; price: number;
  /** Empty while the organiser has not set it. */
  account: string; holder: string; concept: string;
}
export interface LogLine { id: string; at: string; who: string; action: string; summary: string; canUndo: boolean }
export interface AdminState {
  environment: 'TEST' | 'PRODUCTION';
  config: EventConfig;
  /** The text of each cell of Configuración, by its key. */
  configCells: Record<string, string>;
  weights: Versioned<Weight>[]; clubs: Versioned<Club>[]; competitors: Versioned<Competitor>[]; leagues: Versioned<League>[]; tatamis: Tatami[]; bouts: Versioned<Bout>[];
  /** Cells that hold a wrong value. The site keeps the last good one. */
  issues: CellIssue[];
  /** `pending` means that the public Sheet does not have the last change yet. */
  sync: { pending: boolean; lastAt: string; error: string };
  referee: { on: boolean; hasPassword: boolean };
  /** When it was archived, or ''. */
  archivedAt: string;
}

export interface Responses {
  'club.info': { open: boolean; price: number | null; closes: string; config: Pick<EventConfig, 'date' | 'year' | 'ages'>; weights: Weight[]; clubs: ClubChoice[] };
  'club.open': { token: string; name: string; competitors: OwnCompetitor[]; payment: Payment };
  'club.register': { token: string; payment: Payment };
  'session.open': { token: string; /** Epoch ms. */ expires: number };
  'bout.save': { bout: PublicBout; /** The final of the league, when this result decided or changed its rivals. */ final: PublicBout | null };
  'csv.store': { stored: true };
  'admin.load': AdminState;
  'admin.save': { ids: string[] };
  'admin.config': { saved: true };
  'admin.draw': { saved: true };
  'admin.registration': { open: boolean };
  'admin.publish': { published: boolean };
  'admin.referee': { on: boolean };
  'admin.log': { lines: LogLine[] };
  'admin.undo': { undone: true };
  'admin.test': { clubs: number; competitors: number };
  'admin.archive': { archivedAt: string; url: string };
  'admin.erase': { erased: number };
  'admin.sync': { lastAt: string };
  'test.edit': { cell: string };
}

/** The answer of a visit to the script (GET). It needs no session and shows nothing private. */
export interface Health { ok: boolean; api: number; environment: 'TEST' | 'PRODUCTION'; revision: string; build: string; schema: number; adminPassword: boolean; publicCopy: string; pending: boolean; trigger: boolean }
