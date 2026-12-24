import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { getPlatformProxy } from 'wrangler';
import schema from '../migrations/0001_accounts.sql?raw';
import server, { type Env } from '../server/index';
import { nameKey } from '../src/model/account';
import { merge } from '../src/model/merge';
import { newProfile, practise, type Profile } from '../src/model/profile';

const D = 20000;
const kid = (over: Partial<Profile> = {}): Profile => ({ ...newProfile('p', 'Anička', 'liska'), ...over });

describe('slučování postupu', () => {
  it('lekce a hry vezmou vyšší počet, objevy dřívější den, seznamy všechno', () => {
    const a = kid({ lessons: { '1.1': 3, '1.2': 1 }, games: { most: 1 }, album: { rez: D + 5 }, explored: [1], guided: ['1.1'], modes: ['grid'], homeCard: 2 });
    const b = kid({ lessons: { '1.1': 1, '7.1': 1 }, games: { most: 4 }, album: { rez: D, oprava: D }, explored: [1, 7], guided: ['7.1'], modes: ['bridge'], homeCard: 1 });
    expect(merge(a, b)).toMatchObject({
      lessons: { '1.1': 3, '1.2': 1, '7.1': 1 }, games: { most: 4 }, album: { rez: D, oprava: D },
      explored: [1, 7], guided: ['1.1', '7.1'], modes: ['grid', 'bridge'], homeCard: 2,
    });
  });
  it('dovednost platí z posledního cvičení a zvládnutá zůstane zvládnutá', () => {
    const start = practise(kid(), 'otoc', '7.1', 2, 'clean', D, false);
    const mastered = practise(start, 'otoc', '7.1', 2, 'clean', D + 1, false);
    const later = practise(start, 'otoc', '7.4', 1, 'miss', D + 3, false);
    for (const m of [merge(mastered, later), merge(later, mastered)]) {
      expect(m.skills.otoc).toMatchObject({ first: D, last: D + 3, due: D + 4, lesson: '7.4', mastered: D + 1 });
    }
  });
  it('nastavení je podle druhého, jméno a id podle prvního', () => {
    const m = merge(kid({ sound: true, tough: ['7+8'] }), kid({ id: 'q', name: 'Jiná', sound: false, figure: 'medved', tough: [] }));
    expect(m).toMatchObject({ id: 'p', name: 'Anička', sound: false, figure: 'medved', tough: [] });
  });
  it('opakované sloučení už nic nemění', () => {
    const a = practise(kid({ lessons: { '1.1': 3 } }), 'osa', '3.1', 1, 'clean', D, false);
    const b = practise(kid({ album: { rez: D } }), 'do10', '4.1', 1, 'miss', D, false);
    const m = merge(a, b);
    expect(merge(m, b)).toEqual(m);
    expect(merge(m, m)).toEqual(m);
  });
});

describe('přezdívka', () => {
  it('nerozlišuje velikost, háčky ani mezery navíc', () => {
    expect(nameKey('  Štěpán  Malý ')).toBe(nameKey('stepan malý'));
    expect(nameKey('Anna')).not.toBe(nameKey('Hana'));
    expect(nameKey('   ')).toBe('');
  });
});

describe('server', () => {
  let proxy: Awaited<ReturnType<typeof getPlatformProxy>>;
  let env: Env;
  let after: Promise<unknown>[] = [];
  const db = () => env.DB!;
  const api = async (method: string, path: string, body?: unknown, token?: string) => {
    const r = await server.fetch(new Request('https://hra.test/api/' + path, {
      method, body: body === undefined ? undefined : typeof body === 'string' ? body : JSON.stringify(body), headers: token ? { authorization: 'Bearer ' + token } : {},
    }), env, { waitUntil: (p) => { after.push(p); } });
    return { status: r.status, ...(await r.json() as { token: string; profile: Profile; error?: string; contact?: string }) };
  };
  const create = (name: string, pin = '1234', over: Partial<Profile> = {}) => api('POST', 'account', { name, pin, profile: kid({ name, ...over }) });

  beforeAll(async () => {
    proxy = await getPlatformProxy({ persist: false });
    env = proxy.env as unknown as Env;
    await db().prepare(schema).run();
  }, 60000);
  afterAll(() => proxy.dispose());
  beforeEach(async () => {
    env = { DB: env.DB, MAX_ACCOUNTS: 30, CONTACT_EMAIL: 'spravce@example.com', RESEND_API_KEY: 'klic' };
    after = [];
    await db().prepare('DELETE FROM accounts').run();
  });

  it('založí účet a na jiném zařízení se k němu přihlásí', async () => {
    const made = await create('Štěpán', '0420', { lessons: { '1.1': 2 } });
    expect(made.status).toBe(201);
    const back = await api('POST', 'login', { name: 'stepan', pin: '0420' });
    expect(back).toMatchObject({ status: 200, token: made.token, profile: { name: 'Štěpán', lessons: { '1.1': 2 } } });
  });
  it('obsazenou přezdívku pozná i bez háčků, i když ji dva zakládají najednou', async () => {
    const both = await Promise.all([create('Štěpán'), create('STEPAN')]);
    expect(both.map((r) => r.status).sort()).toEqual([201, 409]);
    expect(await create(' štepán ')).toMatchObject({ status: 409, error: 'taken' });
  });
  it('PIN neukládá čitelně a do odpovědi nic navíc nedá', async () => {
    const made = await create('Kuba', '9876');
    expect(Object.keys(made).sort()).toEqual(['profile', 'status', 'token']);
    expect(JSON.stringify(await db().prepare('SELECT salt, pin_hash, profile FROM accounts').first())).not.toContain('9876');
  });
  it('odmítne prázdnou přezdívku, špatný PIN, nesmysl i příliš velký postup', async () => {
    expect((await create('  ')).status).toBe(400);
    for (const pin of ['123', '12345', 'abcd', '']) expect((await create('Kuba', pin)).status).toBe(400);
    expect((await api('POST', 'account', { name: 'Kuba', pin: 1234, profile: kid() })).status).toBe(400);
    expect((await api('POST', 'account', { name: 'Kuba', pin: '1234', profile: 5 })).status).toBe(400);
    for (const text of ['{', 'null', '"x"']) expect((await api('POST', 'account', text)).status).toBe(400);
    expect((await create('Kuba', '1234', { modes: ['x'.repeat(200_000)] })).status).toBe(413);
  });
  it('neznámou přezdívku odliší od špatného PINu', async () => {
    await create('Kuba');
    expect(await api('POST', 'login', { name: 'Kuba', pin: '0000' })).toMatchObject({ status: 401, error: 'wrong' });
    expect(await api('POST', 'login', { name: 'Nikdo', pin: '1234' })).toMatchObject({ status: 404, error: 'unknown' });
  });
  it('postup ze dvou zařízení sloučí, i když přijde najednou', async () => {
    const { token } = await create('Kuba');
    await Promise.all(['1.1', '1.2', '1.3', '1.4'].map((l) => api('PUT', 'progress', { profile: kid({ lessons: { [l]: 1 } }) }, token)));
    expect((await api('GET', 'progress', undefined, token)).profile).toMatchObject({ name: 'Kuba', lessons: { '1.1': 1, '1.2': 1, '1.3': 1, '1.4': 1 } });
  });
  it('bez platného přihlášení nic nevydá ani nezmění', async () => {
    await create('Kuba');
    for (const token of [undefined, '', 'x']) {
      expect(await api('GET', 'progress', undefined, token)).toMatchObject({ status: 401, error: 'token' });
      expect((await api('PUT', 'progress', { profile: kid() }, token)).status).toBe(401);
      expect((await api('PUT', 'pin', { pin: '1111' }, token)).status).toBe(401);
      expect((await api('DELETE', 'account', undefined, token)).status).toBe(401);
    }
  });
  it('nový PIN platí, starý ne', async () => {
    const { token } = await create('Kuba');
    expect((await api('PUT', 'pin', { pin: '5555' }, token)).status).toBe(200);
    expect((await api('POST', 'login', { name: 'Kuba', pin: '5555' })).status).toBe(200);
    expect((await api('POST', 'login', { name: 'Kuba', pin: '1234' })).status).toBe(401);
  });
  it('smazaný účet uvolní přezdívku', async () => {
    const { token } = await create('Kuba');
    expect((await api('DELETE', 'account', undefined, token)).status).toBe(200);
    expect((await api('GET', 'progress', undefined, token)).status).toBe(401);
    expect((await create('Kuba')).status).toBe(201);
  });
  it('strop platí, dá kontakt a správce se to dozví jednou a beze jmen', async () => {
    const sent = vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response('{}'));
    env.MAX_ACCOUNTS = 3;
    await create('A'); await create('B');
    expect(sent).not.toHaveBeenCalled();
    await create('Cyril');
    expect(await create('D')).toMatchObject({ status: 403, error: 'full', contact: 'spravce@example.com' });
    // kdo účet má, dozví se, že je obsazený, ne že je plno
    expect((await create('Cyril')).error).toBe('taken');
    await Promise.all(after);
    expect(sent).toHaveBeenCalledTimes(1);
    const [url, init] = sent.mock.calls[0];
    expect(url).toBe('https://api.resend.com/emails');
    expect(JSON.parse(init!.body as string).to).toBe('spravce@example.com');
    expect(init!.body).not.toContain('Cyril');
    vi.restoreAllMocks();
  });
  it('strop nepřekročí ani souběžné zakládání', async () => {
    env = { ...env, MAX_ACCOUNTS: 3, RESEND_API_KEY: undefined };
    const all = await Promise.all(Array.from({ length: 8 }, (_, i) => create('Dítě ' + i)));
    expect(all.filter((r) => r.status === 201)).toHaveLength(3);
  });
  it('nepovedený mail založení účtu nezkazí', async () => {
    vi.spyOn(globalThis, 'fetch').mockRejectedValue(new Error('síť'));
    vi.spyOn(console, 'error').mockImplementation(() => {});
    env.MAX_ACCOUNTS = 1;
    expect((await create('A')).status).toBe(201);
    await expect(Promise.all(after)).resolves.toBeDefined();
    vi.restoreAllMocks();
  });
  it('bez databáze odpoví, že účty nejsou, a neznámou adresu odmítne', async () => {
    expect((await api('GET', 'nic')).status).toBe(404);
    env = { MAX_ACCOUNTS: 30 };
    const r = await server.fetch(new Request('https://hra.test/api/login', { method: 'POST' }), env, { waitUntil: () => {} });
    expect(r.status).toBe(503);
  });
});
