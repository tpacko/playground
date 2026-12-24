import { useCallback, useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { nameKey, type Fault } from './model/account';
import { merge } from './model/merge';
import { MAX_PROFILES, readProfile, type Profile, type Save } from './model/profile';

/** Přihlášení k účtům. Leží mimo postup, aby se nedostalo do zálohy. */
const KEY = 'kostkov.ucty';
/** chvíle klidu, po které se změna pošle, a odstup dalšího pokusu, když to nevyšlo */
const QUIET = 3000, RETRY = 60000;
/** jak často se otevřená hra podívá, jestli něco nepřibylo jinde */
const LOOK = 15000;

interface Link {
  token: string;
  /** postup, jak ho naposledy potvrdil server */
  synced: string;
  saved: number;
}
type Links = Record<string, Link>;

export type Failed = { ok: false; fault: Fault; contact?: string };
type Answer = { ok: true; token?: string; profile: Profile | null } | Failed;
export type Result = { ok: true; id: string } | Failed;

function readLinks(): Links {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? '{}') as Links;
    return Object.fromEntries(Object.entries(raw).filter(([, l]) => typeof l?.token === 'string'));
  } catch { return {}; }
}

const FAULTS: readonly string[] = ['taken', 'full', 'unknown', 'wrong', 'token', 'bad'] satisfies Fault[];

/** Hra běží i bez serveru, proto je každá nesrozumitelná odpověď totéž co žádná. */
async function call(method: string, path: string, body?: object, token?: string, leaving = false): Promise<Answer> {
  try {
    const r = await fetch('api/' + path, {
      method, body: body && JSON.stringify(body), keepalive: leaving, cache: 'no-store', signal: AbortSignal.timeout(10000),
      headers: { ...(body ? { 'content-type': 'application/json' } : {}), ...(token ? { authorization: 'Bearer ' + token } : {}) },
    });
    const data = await r.json() as { token?: string; profile?: unknown; error?: string; contact?: string };
    if (r.ok) return { ok: true, token: data.token, profile: readProfile(data.profile) };
    return { ok: false, fault: FAULTS.includes(data.error ?? '') ? data.error as Fault : 'off', contact: data.contact };
  } catch { return { ok: false, fault: 'off' }; }
}

const OFF: Failed = { ok: false, fault: 'off' };

export interface Accounts {
  /** kdy se postup naposledy uložil do účtu; null = stavitel účet nemá */
  saved: (id: string) => number | null;
  /** je v účtu všechno, co je v zařízení */
  fresh: (p: Profile) => boolean;
  create: (p: Profile, name: string, pin: string) => Promise<Result>;
  /** into = stavitel z tohoto zařízení, jehož postup se má s účtem spojit */
  login: (name: string, pin: string, into?: string) => Promise<Result>;
  setPin: (id: string, pin: string) => Promise<Result>;
  /** Odebere stavitele z tohoto zařízení, účet zůstane. Neuložený postup nezahodí. */
  leave: (id: string) => Promise<Result>;
  /** Smaže účet i stavitele. */
  remove: (id: string) => Promise<Result>;
}

/** Posílá postup do účtů a slučuje ho s tím, co přišlo z jiných zařízení. */
export function useAccounts(save: Save, change: (fn: (s: Save) => Save) => void): Accounts {
  const [links, setLinks] = useState(readLinks);
  const now = useRef(save);
  now.current = save;
  const running = useRef<Promise<void> | null>(null);
  const failedAt = useRef(0);
  const [failures, setFailures] = useState(0);

  const link = useCallback((id: string, l: Link | null) => {
    const { [id]: _, ...rest } = readLinks();
    const next = l ? { ...rest, [id]: l } : rest;
    try { localStorage.setItem(KEY, JSON.stringify(next)); } catch { /* bez úložiště platí jen do zavření */ }
    setLinks(next);
  }, []);

  const syncAll = useCallback(async (leaving: boolean) => {
    let failed = false;
    for (const p of now.current.profiles) {
      const l = readLinks()[p.id];
      if (!l) continue;
      const text = JSON.stringify(p);
      const dirty = text !== l.synced;
      if (!dirty && p.id !== now.current.current) continue;
      const r = await call(dirty ? 'PUT' : 'GET', 'progress', dirty ? { profile: p } : undefined, l.token, leaving);
      // mezitím mohl stavitel ze zařízení odejít nebo se přihlásit jinam
      if (readLinks()[p.id]?.token !== l.token) continue;
      if (!r.ok && r.fault === 'token') { link(p.id, null); continue; }
      if (!r.ok || !r.profile) { failed = true; continue; }
      const got = { ...r.profile, id: p.id };
      const synced = JSON.stringify(got);
      if (synced !== text) change((s) => ({ ...s, profiles: s.profiles.map((q) => (q.id !== p.id ? q : JSON.stringify(q) === text ? got : merge(got, q))) }));
      link(p.id, { ...l, synced, saved: Date.now() });
    }
    failedAt.current = failed ? Date.now() : 0;
    setFailures((n) => (failed ? n + 1 : 0));
  }, [change, link]);

  const sync = useCallback((leaving = false): Promise<void> => {
    running.current ??= syncAll(leaving).finally(() => { running.current = null; });
    return running.current;
  }, [syncAll]);

  const dirty = useMemo(() => save.profiles.some((p) => links[p.id] && links[p.id].synced !== JSON.stringify(p)), [save, links]);
  const isDirty = useRef(dirty);
  isDirty.current = dirty;

  useEffect(() => {
    if (!dirty) return;
    const t = setTimeout(() => { void sync(); }, Math.max(QUIET, failedAt.current + RETRY - Date.now()));
    return () => clearTimeout(t);
  }, [dirty, save, links, failures, sync]);
  // co přibylo jinde, se načte při otevření a při výběru stavitele
  useEffect(() => { void sync(); }, [save.current, sync]);
  useEffect(() => {
    const back = () => { void sync(); };
    const seen = () => { if (!document.hidden) back(); else if (isDirty.current) void sync(true); };
    const other = (e: StorageEvent) => { if (e.key === KEY) setLinks(readLinks()); };
    const look = setInterval(() => { if (!document.hidden && navigator.onLine) back(); }, LOOK);
    addEventListener('online', back);
    addEventListener('storage', other);
    document.addEventListener('visibilitychange', seen);
    return () => { clearInterval(look); removeEventListener('online', back); removeEventListener('storage', other); document.removeEventListener('visibilitychange', seen); };
  }, [sync]);

  return useMemo<Accounts>(() => {
    const drop = (id: string) => {
      link(id, null);
      change((s) => ({ ...s, profiles: s.profiles.filter((p) => p.id !== id), current: s.current === id ? null : s.current }));
    };
    return {
      saved: (id) => links[id]?.saved ?? null,
      fresh: (p) => links[p.id]?.synced === JSON.stringify(p),
      create: async (p, name, pin) => {
        const r = await call('POST', 'account', { name, pin, profile: p });
        if (!r.ok) return r;
        if (!r.profile || !r.token) return OFF;
        const made = { ...r.profile, id: p.id };
        link(p.id, { token: r.token, synced: JSON.stringify(made), saved: Date.now() });
        change((s) => ({
          ...s, current: p.id,
          profiles: s.profiles.some((q) => q.id === p.id) ? s.profiles.map((q) => (q.id === p.id ? merge(made, q) : q)) : [...s.profiles, made],
        }));
        return { ok: true, id: p.id };
      },
      login: async (name, pin, into) => {
        const r = await call('POST', 'login', { name, pin });
        if (!r.ok) return r;
        if (!r.profile || !r.token) return OFF;
        const { profile, token } = r;
        const have = readLinks(), here = now.current.profiles;
        const free = here.filter((p) => !have[p.id]);
        // totéž dítě už tu může být: přihlášené, vybrané rodičem, z obnovené zálohy, nebo pod stejnou přezdívkou bez účtu
        const same = here.find((p) => have[p.id]?.token === token) ?? free.find((p) => p.id === into)
          ?? free.find((p) => p.id === profile.id) ?? free.find((p) => nameKey(p.name) === nameKey(profile.name));
        if (!same && here.length >= MAX_PROFILES) return { ok: false, fault: 'room' };
        const id = same?.id ?? (here.some((p) => p.id === profile.id) ? crypto.randomUUID() : profile.id);
        const got = { ...profile, id };
        link(id, { token, synced: JSON.stringify(got), saved: Date.now() });
        change((s) => ({ ...s, current: id, profiles: same ? s.profiles.map((q) => (q.id === id ? merge(got, q) : q)) : [...s.profiles, got] }));
        return { ok: true, id };
      },
      setPin: async (id, pin) => {
        const r = await call('PUT', 'pin', { pin }, readLinks()[id]?.token);
        return r.ok ? { ok: true, id } : r;
      },
      leave: async (id) => {
        const clean = () => { const p = now.current.profiles.find((q) => q.id === id); return !p || readLinks()[id]?.synced === JSON.stringify(p); };
        // podruhé kvůli tomu, že první volání mohlo jen počkat na dřívější odesílání
        for (let i = 0; i < 2 && !clean(); i++) await sync();
        if (!clean()) return OFF;
        drop(id);
        return { ok: true, id };
      },
      remove: async (id) => {
        const r = await call('DELETE', 'account', undefined, readLinks()[id]?.token);
        // když už účet neexistuje, zbývá uklidit zařízení
        if (!r.ok && r.fault !== 'token') return r;
        drop(id);
        return { ok: true, id };
      },
    };
  }, [links, change, link, sync]);
}
