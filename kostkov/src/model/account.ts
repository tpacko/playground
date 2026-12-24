/** Pravidla účtu společná pro hru i server. */

/** Proč to nevyšlo. off = účty teď nejsou k mání, room = v zařízení už není místo. */
export type Fault = 'taken' | 'full' | 'unknown' | 'wrong' | 'token' | 'bad' | 'off' | 'room';

export const MAX_NAME = 20;

export const cleanName = (name: string) => name.trim().replace(/\s+/g, ' ').slice(0, MAX_NAME).trim();

/** Podoba přezdívky, která musí být jedinečná: Štěpán a stepan je totéž. */
export const nameKey = (name: string) => cleanName(name).normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

export const isPin = (x: unknown): x is string => typeof x === 'string' && /^\d{4}$/.test(x);
