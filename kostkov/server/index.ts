/** Účty: přezdívka, PIN a postup. Všechno ostatní na webu jsou statické soubory. */
import { cleanName, isPin, nameKey, type Fault } from '../src/model/account';
import { merge } from '../src/model/merge';
import { readProfile, type Profile } from '../src/model/profile';

interface Statement {
  bind(...values: unknown[]): Statement;
  first<T = Record<string, unknown>>(): Promise<T | null>;
  run(): Promise<{ meta: { changes: number } }>;
}

export interface Env {
  /** v náhledech ostatních větví chybí */
  DB?: { prepare(sql: string): Statement };
  MAX_ACCOUNTS?: number;
  /** tajné: kam se má ozvat ten, na koho se účet nedostal, a kam chodí upozornění */
  CONTACT_EMAIL?: string;
  RESEND_API_KEY?: string;
}

interface Context { waitUntil(p: Promise<unknown>): void }
interface Account { id: string; salt: string; pin_hash: string; token: string; profile: string; rev: number }
type DB = NonNullable<Env['DB']>;

const MAX_BODY = 100_000;

class Refusal extends Error {
  constructor(readonly status: number, readonly fault: Fault, readonly more: object = {}) { super(fault); }
}

const reply = (status: number, body: object) => Response.json(body, { status, headers: { 'cache-control': 'no-store' } });

const hex = (bytes: Uint8Array) => Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
const random = () => hex(crypto.getRandomValues(new Uint8Array(24)));
const hashPin = async (salt: string, pin: string) => hex(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(salt + ':' + pin))));

async function read(request: Request): Promise<Record<string, unknown>> {
  const text = await request.text();
  if (text.length > MAX_BODY) throw new Refusal(413, 'bad');
  let body: unknown;
  try { body = JSON.parse(text); } catch { throw new Refusal(400, 'bad'); }
  if (typeof body !== 'object' || body === null) throw new Refusal(400, 'bad');
  return body as Record<string, unknown>;
}

function readPin(x: unknown): string {
  if (!isPin(x)) throw new Refusal(400, 'bad');
  return x;
}

function readProgress(x: unknown): Profile {
  const p = readProfile(x);
  if (!p) throw new Refusal(400, 'bad');
  return p;
}

const stored = (a: Account) => readProgress(JSON.parse(a.profile));

async function signedIn(db: DB, request: Request): Promise<Account> {
  const token = /^Bearer (\w+)$/.exec(request.headers.get('authorization') ?? '')?.[1];
  const account = token ? await db.prepare('SELECT * FROM accounts WHERE token = ?').bind(token).first<Account>() : null;
  if (!account) throw new Refusal(401, 'token');
  return account;
}

/** Správce se má o plném stavu dozvědět dřív, než hra někoho odmítne. */
async function warn(env: Env, max: number) {
  if (!env.CONTACT_EMAIL || !env.RESEND_API_KEY) return;
  try {
    const r = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { authorization: 'Bearer ' + env.RESEND_API_KEY, 'content-type': 'application/json' },
      body: JSON.stringify({
        from: 'Kostkov <onboarding@resend.dev>', to: env.CONTACT_EMAIL, subject: 'Kostkov: účty jsou plné',
        text: 'V Kostkově je ' + max + ' účtů, víc se jich nevejde. Dalšímu člověku hra řekne, ať vám napíše.\n\nStrop zvednete číslem MAX_ACCOUNTS v souboru kostkov/wrangler.jsonc.',
      }),
    });
    if (!r.ok) console.error('Upozornění neodešlo:', r.status, await r.text());
  } catch (e) { console.error('Upozornění neodešlo:', e); }
}

async function create(db: DB, env: Env, ctx: Context, request: Request) {
  const body = await read(request);
  const name = typeof body.name === 'string' ? cleanName(body.name) : '';
  const key = nameKey(name);
  if (!key) throw new Refusal(400, 'bad');
  const pin = readPin(body.pin);
  const profile = { ...readProgress(body.profile), name };
  const max = Number(env.MAX_ACCOUNTS ?? 30);
  const salt = random(), token = random(), now = Date.now();
  // strop i jedinečnou přezdívku hlídá jediný příkaz, aby je neobešlo zakládání ve stejnou chvíli
  const made = await db.prepare(
    'INSERT INTO accounts (id, name_key, salt, pin_hash, token, profile, created, updated) SELECT ?, ?, ?, ?, ?, ?, ?, ? WHERE (SELECT COUNT(*) FROM accounts) < ? ON CONFLICT (name_key) DO NOTHING',
  ).bind(crypto.randomUUID(), key, salt, await hashPin(salt, pin), token, JSON.stringify(profile), now, now, max).run();
  if (made.meta.changes === 0) {
    if (await db.prepare('SELECT id FROM accounts WHERE name_key = ?').bind(key).first()) throw new Refusal(409, 'taken');
    throw new Refusal(403, 'full', { contact: env.CONTACT_EMAIL });
  }
  const count = await db.prepare('SELECT COUNT(*) AS n FROM accounts').first<{ n: number }>();
  if (count && count.n >= max) ctx.waitUntil(warn(env, max));
  return reply(201, { token, profile });
}

async function login(db: DB, request: Request) {
  const body = await read(request);
  const pin = readPin(body.pin);
  const account = await db.prepare('SELECT * FROM accounts WHERE name_key = ?').bind(nameKey(String(body.name ?? ''))).first<Account>();
  if (!account) throw new Refusal(404, 'unknown');
  if (await hashPin(account.salt, pin) !== account.pin_hash) throw new Refusal(401, 'wrong');
  return reply(200, { token: account.token, profile: stored(account) });
}

async function save(db: DB, request: Request) {
  let account = await signedIn(db, request);
  const sent = readProgress((await read(request)).profile);
  for (let i = 0; i < 8; i++) {
    const profile = merge(stored(account), sent);
    // když mezitím uložilo jiné zařízení, sloučí se to znovu s jeho postupem
    const done = await db.prepare('UPDATE accounts SET profile = ?, rev = rev + 1, updated = ? WHERE id = ? AND rev = ?')
      .bind(JSON.stringify(profile), Date.now(), account.id, account.rev).run();
    if (done.meta.changes > 0) return reply(200, { profile });
    account = await signedIn(db, request);
  }
  throw new Refusal(503, 'off');
}

async function changePin(db: DB, request: Request) {
  const account = await signedIn(db, request);
  const pin = readPin((await read(request)).pin);
  const salt = random();
  await db.prepare('UPDATE accounts SET salt = ?, pin_hash = ? WHERE id = ?').bind(salt, await hashPin(salt, pin), account.id).run();
  return reply(200, {});
}

async function remove(db: DB, request: Request) {
  const account = await signedIn(db, request);
  await db.prepare('DELETE FROM accounts WHERE id = ?').bind(account.id).run();
  return reply(200, {});
}

export default {
  async fetch(request: Request, env: Env, ctx: Context): Promise<Response> {
    const db = env.DB;
    try {
      if (!db) throw new Refusal(503, 'off');
      switch (request.method + ' ' + new URL(request.url).pathname) {
        case 'POST /api/account': return await create(db, env, ctx, request);
        case 'DELETE /api/account': return await remove(db, request);
        case 'POST /api/login': return await login(db, request);
        case 'GET /api/progress': return reply(200, { profile: stored(await signedIn(db, request)) });
        case 'PUT /api/progress': return await save(db, request);
        case 'PUT /api/pin': return await changePin(db, request);
        default: return reply(404, { error: 'bad' });
      }
    } catch (e) {
      if (e instanceof Refusal) return reply(e.status, { error: e.fault, ...e.more });
      console.error(e);
      return reply(500, { error: 'off' });
    }
  },
};
