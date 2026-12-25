import { pick } from './tasks';
import type { Rng, Task } from './types';

/** Hlouběji je skála: do díry se vejde nejvýš deset kostek. */
export const ROCK = 10;

/** Lekce, které se hrají jako cesta s dírami. Výzva bez kostek, ukázky a minihry zůstávají na ploše. */
export const ROADS = ['2.3', '2.4', '2.5', '3.2', '4.1', '4.2', '4.3', '4.5'];

/** Jedna kostka. Číslo má po celou úlohu, takže žádná nepřibude ani nezmizí. */
export interface Die { id: number; part: 0 | 1; /** hromádka na vozíku, -1 = v díře ležela od začátku */ pile: number }

export interface Hole {
  /** kolik kostek se do ní vejde, 0 = ještě nevykopaná */
  depth: number;
  goal: number;
  /** kope ji dítě */
  own: boolean;
  /** odspodu nahoru, co je nad hloubkou, trčí nad trávu */
  dice: Die[];
}

export interface Road {
  holes: Hole[];
  /** hromádky na vozíku */
  piles: Die[][];
  /** kolik kostek je v hromádce vedle sebe */
  cols: number;
  /** dítě nekope, ale vybírá jednu hromádku, která díru přesně doplní */
  pick: boolean;
}

/** tight = málo místa, něco zbylo venku; loose = moc místa, díra není plná */
export type Verdict = 'tight' | 'loose' | 'fits';
export type From = { pile: number } | { hole: number };

export const over = (h: Hole): number => Math.max(0, h.dice.length - h.depth);
export const room = (h: Hole): number => Math.max(0, h.depth - h.dice.length);

/**
 * Hromádky na výběr: jedna správná a dvě blízké, nejraději i stejná jako to, co už v díře leží.
 * Správná je střídavě nejmenší, prostřední i největší, aby nešlo klepat pořád na stejnou.
 */
export function choices(gap: number, inside: number, rng: Rng): number[] {
  const near = (ns: number[]) => [...new Set(ns)].filter((n) => n > 0 && n <= ROCK).slice(0, 2);
  const less = near([gap - 1, ...(inside < gap ? [inside] : []), gap - 2]);
  const more = near([gap + 1, ...(inside > gap ? [inside] : []), gap + 2]);
  const ways = [more, [...less.slice(0, 1), ...more.slice(0, 1)], less].filter((w) => w.length === 2);
  const out = [gap, ...pick(rng, ways)];
  for (let i = out.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [out[i], out[j]] = [out[j], out[i]]; }
  return out;
}

/** Celá díra a co v ní leží, když se vybírá. */
const wanted = (t: Task): [number, number] => (t.mode === 'missing' ? [t.n[0], t.n[1]] : [ROCK, t.n[0]]);

/** Úloha z lekce s cestou: nic se nepíše, odpovědí je hloubka díry nebo velikost hromádky. Příběhem je cesta sama. */
export function onRoad(t: Task, rng: Rng): Task {
  if (!ROADS.includes(t.lesson)) return t;
  const task: Task = { ...t, input: 'road', story: false };
  if (t.mode === 'missing' || t.mode === 'pair10') { const [whole, inside] = wanted(t); task.piles = choices(whole - inside, inside, rng); }
  const r = startRoad(task);
  return { ...task, answer: [r.pick ? room(r.holes[0]) : r.holes.find((h) => h.own)!.goal] };
}

export function startRoad(t: Task): Road {
  const [a, b] = t.n;
  let id = 0;
  const dice = (n: number, part: 0 | 1, pile: number): Die[] => Array.from({ length: n }, () => ({ id: id++, part, pile }));
  const done = (depth: number, inside: Die[] = []): Hole => ({ depth, goal: depth, own: false, dice: inside });
  const own = (goal: number): Hole => ({ depth: 0, goal, own: true, dice: [] });
  switch (t.mode) {
    case 'join': return { holes: [own(a + b)], piles: [dice(a, 0, 0), dice(b, 1, 1)], cols: 1, pick: false };
    case 'take': return { holes: [done(b), own(a - b)], piles: [dice(a, 0, 0)], cols: 1, pick: false };
    case 'minus10': return { holes: [done(b), own(a - b)], piles: [dice(ROCK, 0, 0), dice(a - ROCK, 0, 1)], cols: 1, pick: false };
    case 'teen': return { holes: [done(ROCK), own(a)], piles: [dice(ROCK + a, 0, 0)], cols: 2, pick: false };
    case 'bridge': return { holes: [done(ROCK, dice(a, 0, -1)), own(a + b - ROCK)], piles: [dice(b, 1, 0)], cols: 1, pick: false };
    case 'missing': case 'pair10': {
      const [whole, inside] = wanted(t);
      return { holes: [done(whole, dice(inside, 0, -1))], piles: (t.piles ?? [whole - inside]).map((n, i) => dice(n, 1, i)), cols: 2, pick: true };
    }
    default: throw new Error('Úloha ' + t.mode + ' nemá cestu');
  }
}

/** Už se sypalo, nějaká kostka opustila vozík. */
export const poured = (r: Road): boolean => r.holes.some((h) => h.dice.some((d) => d.pile >= 0));
/** Kope se jen do prázdné díry. */
export const canDig = (r: Road): boolean => r.holes.some((h) => h.own) && !poured(r);
/** Dokud dítě nekopalo, stojí rýč vozíku v cestě. */
export const ready = (r: Road): boolean => r.holes.every((h) => h.depth > 0);

export function dig(r: Road, depth: number): Road {
  const to = Math.max(0, Math.min(ROCK, Math.round(depth)));
  if (!canDig(r) || r.holes.every((h) => !h.own || h.depth === to)) return r;
  return { ...r, holes: r.holes.map((h) => (h.own ? { ...h, depth: to } : h)) };
}

/** Klepnutí na kostky, na vozíku i na ty, co trčí: jdou do první díry, kde je místo. Co se nevejde, trčí. */
export function send(r: Road, from: From): Road {
  const to = r.holes.findIndex((h) => room(h) > 0);
  const moving = 'pile' in from ? r.piles[from.pile] ?? [] : r.holes[from.hole].dice.slice(r.holes[from.hole].depth);
  if (!ready(r) || after(r) || to < 0 || !moving.length) return r;
  // vrchní kostka padá první
  const falling = [...moving].reverse();
  return {
    ...r,
    piles: r.piles.map((p, i) => ('pile' in from && i === from.pile ? [] : p)),
    holes: r.holes.map((h, i) => {
      const dice = 'hole' in from && i === from.hole ? h.dice.slice(0, h.depth) : h.dice;
      return i === to ? { ...h, dice: [...dice, ...falling] } : { ...h, dice };
    }),
  };
}

/** Na co jde klepnout. */
export const moves = (r: Road): From[] => (after(r) || !ready(r) ? [] : [
  ...r.holes.flatMap((h, hole): From[] => (over(h) ? [{ hole }] : [])),
  ...r.piles.flatMap((p, pile): From[] => (p.length ? [{ pile }] : [])),
]);

/** Když už žádná kostka nemá kam jít, zvířátko vyjede a dopadne to takhle. null = čeká se na dítě. */
export function after(r: Road): Verdict | null {
  if (!poured(r)) return null;
  const sticks = r.holes.some((h) => over(h) > 0);
  const space = r.holes.some((h) => room(h) > 0);
  // vybraná hromádka se neláme: buď sedne celá, nebo ne
  if (r.pick) return sticks ? 'tight' : space ? 'loose' : 'fits';
  const left = sticks || r.piles.some((p) => p.length > 0);
  return left && space ? null : left ? 'tight' : space ? 'loose' : 'fits';
}

/** Díra, u které se zvířátko zastaví, -1 = cesta je rovná, jen na vozíku něco zbylo. */
export const trouble = (r: Road): number => r.holes.findIndex((h) => over(h) > 0 || room(h) > 0);

/** Po nezdaru jdou kostky zpátky na vozík, díra zůstane a dítě ji upraví. */
export function refill(r: Road): Road {
  const all = [...r.piles.flat(), ...r.holes.flatMap((h) => h.dice)].filter((d) => d.pile >= 0).sort((x, y) => x.id - y.id);
  return {
    ...r,
    piles: r.piles.map((_, i) => all.filter((d) => d.pile === i)),
    holes: r.holes.map((h) => ({ ...h, dice: h.dice.filter((d) => d.pile < 0) })),
  };
}

/** Společné dokončení: správná hloubka a každá kostka na svém místě. */
export function solve(r: Road): Road {
  let s = refill(r);
  if (s.pick) return send(s, { pile: s.piles.findIndex((p) => p.length === room(s.holes[0])) });
  s = { ...s, holes: s.holes.map((h) => ({ ...h, depth: h.goal })) };
  while (!after(s)) s = send(s, moves(s)[0]);
  return s;
}
