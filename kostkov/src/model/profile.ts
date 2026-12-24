import type { Outcome } from './levels';
import type { Level, SkillId } from './types';

export const VERSION = 1;
export const GAPS = [1, 3, 7, 16, 30];
export const MAX_PROFILES = 6;

export interface SkillState {
  level: Level;
  /** pořadí odstupu v GAPS */
  box: number;
  /** den (číslo dne), kdy má přijít opakování */
  due: number;
  first: number;
  last: number;
  clean: number;
  miss: number;
  /** den, kdy dítě dovednost zvládlo bez viditelných kostek v jiný den než poprvé */
  mastered: number | null;
  /** lekce, ze které se berou úlohy na opakování */
  lesson: string;
}

export interface Profile {
  id: string;
  name: string;
  figure: string;
  voice: boolean;
  sound: boolean;
  /** kolikrát byla lekce dokončena */
  lessons: Record<string, number>;
  skills: Partial<Record<SkillId, SkillState>>;
  /** objevy a den, kdy přibyly */
  album: Record<string, number>;
  /** lekce, ke kterým už dítě vidělo ukázku */
  guided: string[];
  /** podoby úloh, které už dítě vyřešilo čistě */
  modes: string[];
  homeCard: number;
  /** naposledy hraná lekce */
  recent: string | null;
  /** kolikrát dítě dohrálo kterou minihru */
  games: Record<string, number>;
  /** co chtělo v minihrách naposledy počítat */
  gameTopic: string | null;
  /** příklady, které v minihrách nevyšly napoprvé, nejnovější první */
  tough: string[];
  /** věci z obchodu, které už stojí v pokoji, a kolikrát je dítě koupilo */
  room: Record<string, number>;
}

export interface Save { version: number; profiles: Profile[]; current: string | null }

/** Číslo dne v místním čase. */
export const dayOf = (d: Date) => Math.floor((d.getTime() - d.getTimezoneOffset() * 60000) / 86400000);

export const emptySave = (): Save => ({ version: VERSION, profiles: [], current: null });

export function newProfile(id: string, name: string, figure: string): Profile {
  return {
    id, name, figure, voice: true, sound: true,
    lessons: {}, skills: {}, album: {}, guided: [], modes: [], homeCard: 0, recent: null, games: {}, gameTopic: null, tough: [], room: {},
  };
}

export const MAX_TOUGH = 24;

/** Minihry si pamatují jen to, co nevyšlo napoprvé, a vrátí to v dalším kole. Dovednosti lekcí nemění. */
export function learnTough(p: Profile, key: string, clean: boolean): Profile {
  if (clean && !p.tough.includes(key)) return p;
  const rest = p.tough.filter((k) => k !== key);
  return { ...p, tough: clean ? rest : [key, ...rest].slice(0, MAX_TOUGH) };
}

/** Zapíše jednu vyřešenou úlohu do dovednosti. */
export function practise(
  p: Profile, skill: SkillId, lesson: string, level: Level, outcome: Outcome, today: number, review: boolean,
): Profile {
  const old = p.skills[skill];
  const s: SkillState = old
    ? { ...old }
    : { level: 1, box: 0, due: today + GAPS[0], first: today, last: today, clean: 0, miss: 0, mastered: null, lesson };
  if (outcome === 'clean') s.clean++;
  if (outcome === 'miss') s.miss++;
  if (outcome === 'clean' && level >= 2 && today > s.first && s.mastered === null) s.mastered = today;
  const due = old !== undefined && today >= old.due;
  if (outcome === 'miss') {
    // nezvládnutá úloha se připomene hned další den, i když předtím ten den něco vyšlo
    if (due || s.due > today + GAPS[0]) s.box = Math.max(0, s.box - 1);
    s.due = today + GAPS[0];
  } else if (due) {
    if (outcome === 'clean') s.box = Math.min(GAPS.length - 1, s.box + 1);
    s.due = today + GAPS[s.box];
  }
  s.last = today;
  if (!review) s.lesson = lesson;
  return { ...p, skills: { ...p.skills, [skill]: s } };
}

export function setLevel(p: Profile, skill: SkillId, level: Level): Profile {
  const s = p.skills[skill];
  return s ? { ...p, skills: { ...p.skills, [skill]: { ...s, level } } } : p;
}

/** Dovednosti k zopakování, nejdéle čekající první, bez té, která se právě cvičí. */
export function dueSkills(p: Profile, today: number, except: SkillId, limit = 2): SkillId[] {
  return (Object.entries(p.skills) as [SkillId, SkillState][])
    .filter(([id, s]) => id !== except && s.due <= today)
    .sort((x, y) => x[1].due - y[1].due)
    .slice(0, limit)
    .map(([id]) => id);
}

const isObj = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x);
const isNum = (x: unknown): x is number => typeof x === 'number' && Number.isFinite(x);

function readSkill(x: unknown): SkillState | null {
  if (!isObj(x) || !isNum(x.due) || !isNum(x.first) || typeof x.lesson !== 'string') return null;
  const level = x.level === 2 || x.level === 3 ? x.level : 1;
  return {
    level, due: x.due, first: x.first, lesson: x.lesson,
    box: isNum(x.box) ? Math.max(0, Math.min(GAPS.length - 1, Math.floor(x.box))) : 0,
    last: isNum(x.last) ? x.last : x.first,
    clean: isNum(x.clean) ? x.clean : 0,
    miss: isNum(x.miss) ? x.miss : 0,
    mastered: isNum(x.mastered) ? x.mastered : null,
  };
}

const numbers = (x: unknown): Record<string, number> =>
  isObj(x) ? Object.fromEntries(Object.entries(x).filter((e): e is [string, number] => isNum(e[1]))) : {};

/** Přečte postup jednoho stavitele, odkudkoli přišel. Nesmysly zahodí. */
export function readProfile(x: unknown): Profile | null {
  if (!isObj(x) || typeof x.id !== 'string' || typeof x.name !== 'string') return null;
  const p = newProfile(x.id, x.name.slice(0, 20), typeof x.figure === 'string' ? x.figure : 'liska');
  const skills: Profile['skills'] = {};
  if (isObj(x.skills)) {
    for (const [id, s] of Object.entries(x.skills)) {
      const ok = readSkill(s);
      if (ok) skills[id as SkillId] = ok;
    }
  }
  return {
    ...p, skills,
    voice: x.voice !== false,
    sound: x.sound !== false,
    lessons: numbers(x.lessons),
    album: numbers(x.album),
    guided: Array.isArray(x.guided) ? x.guided.filter((m): m is string => typeof m === 'string') : [],
    modes: Array.isArray(x.modes) ? x.modes.filter((m): m is string => typeof m === 'string') : [],
    homeCard: isNum(x.homeCard) ? x.homeCard : 0,
    recent: typeof x.recent === 'string' ? x.recent : null,
    games: numbers(x.games),
    gameTopic: typeof x.gameTopic === 'string' ? x.gameTopic : null,
    tough: Array.isArray(x.tough) ? x.tough.filter((m): m is string => typeof m === 'string').slice(0, MAX_TOUGH) : [],
    room: numbers(x.room),
  };
}

/** Přečte uložený postup nebo zálohu. Poškozený text vrátí null. */
export function parseSave(text: string | null): Save | null {
  if (!text) return null;
  let raw: unknown;
  try { raw = JSON.parse(text); } catch { return null; }
  if (!isObj(raw) || !isNum(raw.version) || raw.version > VERSION || !Array.isArray(raw.profiles)) return null;
  const profiles = raw.profiles.map(readProfile).filter((p): p is Profile => p !== null).slice(0, MAX_PROFILES);
  const current = typeof raw.current === 'string' && profiles.some((p) => p.id === raw.current) ? raw.current : null;
  return { version: VERSION, profiles, current };
}
