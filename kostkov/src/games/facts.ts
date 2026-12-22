import { initView, int, makeTask, maxV, pick } from '../model/tasks';
import type { Rng, Task, View } from '../model/types';

export type Op = '+' | '−' | '·' | ':';
export interface Fact { op: Op; a: number; b: number }

/** Co chce dítě ve hře počítat. Vybírá si samo, nic se neodemyká. */
export type Topic = 'do10' | 'do20' | 'do100' | 'krat' | 'deleno';
export const TOPICS: Record<Topic, { name: string; sample: string }> = {
  do10: { name: 'Do 10', sample: '4 + 3' },
  do20: { name: 'Do 20', sample: '8 + 5' },
  do100: { name: 'Do 100', sample: '46 + 7' },
  krat: { name: 'Krát', sample: '6 · 7' },
  deleno: { name: 'Děleno', sample: '42 : 6' },
};
export const isTopic = (x: unknown): x is Topic => typeof x === 'string' && x in TOPICS;

export const valueOf = ({ op, a, b }: Fact) => (op === '+' ? a + b : op === '−' ? a - b : op === '·' ? a * b : a / b);
export const keyOf = (f: Fact) => f.a + ' ' + f.op + ' ' + f.b;

/** Přečte uložený příklad. Nesmysl vrátí null. */
export function parseFact(key: string): Fact | null {
  const m = /^(\d{1,3}) ([+−·:]) (\d{1,3})$/.exec(key);
  if (!m) return null;
  const f: Fact = { a: Number(m[1]), op: m[2] as Op, b: Number(m[3]) };
  const v = valueOf(f);
  return Number.isInteger(v) && v >= 1 && v <= 100 ? f : null;
}

export function topicOf(f: Fact): Topic {
  if (f.op === '·') return 'krat';
  if (f.op === ':') return 'deleno';
  const top = Math.max(f.a, valueOf(f));
  return top <= 10 ? 'do10' : top <= 20 ? 'do20' : 'do100';
}

/** Stejné obory jako v lekcích: do 20 vždy přes desítku, do 100 desítky, jednotky i přechod. */
export function makeFact(topic: Topic, rng: Rng): Fact {
  const plus = rng() < 0.5;
  switch (topic) {
    case 'do10': {
      const whole = int(rng, 3, 10);
      const part = int(rng, 1, whole - 1);
      return plus ? { op: '+', a: part, b: whole - part } : { op: '−', a: whole, b: part };
    }
    case 'do20': {
      if (plus) { const a = int(rng, 5, 9); return { op: '+', a, b: int(rng, 11 - a, 9) }; }
      const a = int(rng, 11, 17);
      return { op: '−', a, b: int(rng, a - 9, 9) };
    }
    case 'do100': {
      const kind = pick(rng, ['tens', 'ones', 'cross', 'cross'] as const);
      if (kind === 'tens') {
        const d = int(rng, 2, 7);
        const u = int(rng, 0, 9);
        return plus ? { op: '+', a: d * 10 + u, b: int(rng, 1, 9 - d) * 10 } : { op: '−', a: d * 10 + u, b: int(rng, 1, d - 1) * 10 };
      }
      const d = int(rng, 2, 8) * 10;
      if (kind === 'ones') {
        const u = int(rng, 3, 7);
        return plus ? { op: '+', a: d + u, b: int(rng, 2, 9 - u) } : { op: '−', a: d + u, b: int(rng, 2, u - 1) };
      }
      if (plus) { const u = int(rng, 5, 9); return { op: '+', a: d + u, b: int(rng, 11 - u, 9) }; }
      const u = int(rng, 1, 5);
      return { op: '−', a: d + u, b: int(rng, u + 1, 9) };
    }
    case 'krat': return { op: '·', a: int(rng, 2, 10), b: int(rng, 2, 10) };
    case 'deleno': { const b = int(rng, 2, 10); return { op: ':', a: b * int(rng, 2, 10), b }; }
  }
}

/**
 * Příklady na jedno kolo. Dva mohou být z těch, které minule nevyšly.
 * Nic se neopakuje a dva sousední nemají stejný výsledek, aby se nedal opsat.
 */
export function pickFacts(topic: Topic, n: number, rng: Rng, tough: string[] = []): Fact[] {
  const old = tough.map(parseFact).filter((f): f is Fact => f !== null && topicOf(f) === topic);
  const back: Fact[] = [];
  while (back.length < 2 && old.length) back.push(...old.splice(Math.floor(rng() * old.length), 1));
  const out: Fact[] = [];
  const fits = (f: Fact) => !out.some((g) => keyOf(g) === keyOf(f)) && (!out.length || valueOf(out[out.length - 1]) !== valueOf(f));
  for (let guard = 0; out.length < n && guard < 2000; guard++) {
    const again = out.length % 2 === 1 ? back[0] : undefined;
    const f = again && fits(again) ? again : makeFact(topic, rng);
    if (again === f) back.shift();
    else if (back.some((g) => keyOf(g) === keyOf(f))) continue;
    if (fits(f)) out.push(f);
  }
  return out;
}

/** Tři chybné výsledky, ke kterým vedou obvyklé chyby. Když to jde, je mezi nimi menší i větší. */
export function nearMisses(f: Fact, rng: Rng): number[] {
  const { op, a, b } = f;
  const v = valueOf(f);
  const typical = op === '·' ? [v - a, v + a, v - b, v + b, v - 10, v + 10, a + b]
    : op === ':' ? [v - 1, v + 1, v + 2, v - 2, b]
    : [v - 1, v + 1, v - 2, v + 2, ...(v > 10 || a > 20 ? [v - 10, v + 10] : [])];
  const pool = [...new Set(typical)].filter((x) => x > 0 && x <= 110 && x !== v);
  const take = (from: number[]) => { const x = from[Math.floor(rng() * from.length)]; pool.splice(pool.indexOf(x), 1); return x; };
  const out: number[] = [];
  const low = pool.filter((x) => x < v);
  if (low.length) out.push(take(low));
  const high = pool.filter((x) => x > v);
  if (high.length) out.push(take(high));
  for (let x = v + 3; out.length < 3; x++) out.push(pool.length ? take(pool) : x);
  return out;
}

/** Plocha s hotovou stavbou: všechny kostky leží na místě, spočítat je musí dítě samo. */
export const cubesView = (t: Task, plan: number): View => ({ ...initView(t), v: t.mode === 'side' ? t.answer[0] : maxV(t), plan });

/** Stejný příklad jako úloha z lekce, aby šel ukázat na kostkách. */
export function factTask(f: Fact): Task {
  const { op, a, b } = f;
  const as = (mode: Task['mode'], ...n: number[]) => makeTask({ mode, n }, 1, 'pocet5', '1.1');
  if (op === '·') {
    if (a === 9) return as('gridcut', a, b, -1);
    const cut = a === 6 || a === 7 ? 5 : a === 8 ? 4 : a === 3 || a === 4 ? 2 : 0;
    return cut ? as('gridcut', a, b, cut) : as('times', a, b);
  }
  if (op === ':') return as('side', a, b);
  const d = op === '+' ? b : -b;
  const v = valueOf(f);
  if (Math.max(a, v) <= 10) return op === '+' ? as('join', a, b) : as('take', a, b);
  if (op === '+' && a < 10 && b < 10) return as('bridge', Math.max(a, b), Math.min(a, b));
  if (op === '−' && a < 20 && b < 10 && v < 10) return as('minus10', a, b);
  if (b % 10 === 0) return as('tens', a, d);
  return as(Math.floor(v / 10) === Math.floor(a / 10) ? 'ones' : 'cross', a, d);
}
