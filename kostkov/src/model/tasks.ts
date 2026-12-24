import type { Input, Level, Mode, Rng, SkillId, Task, View } from './types';

export const int = (rng: Rng, lo: number, hi: number) => lo + Math.floor(rng() * (hi - lo + 1));
export const pick = <T>(rng: Rng, items: readonly T[]): T => items[Math.floor(rng() * items.length)];

/** Druh úlohy podle zadání, jeden druh má více podob. */
export const KIND: Record<Mode, string> = {
  flash: 'see', compare: 'see', build: 'build',
  ways: 'split', cut: 'split', join: 'split', missing: 'split', take: 'split', cutShow: 'split',
  pair10: 'fill', bridge: 'fill', doubles: 'fill', minus10: 'fill', teen: 'fill',
  fwd: 'jump', back: 'jump', dist: 'jump', skip: 'jump',
  where: 'place', place: 'place',
  bundle: 'groups', read: 'build', tens: 'groups', ones: 'groups', cross: 'groups',
  equalize: 'groups', times: 'groups',
  grid: 'array', turn: 'array', gridcut: 'array', gridShow: 'array', family: 'array',
  deal: 'share', chunk: 'share', side: 'share', rest: 'share',
};

/**
 * Význam čísel n:
 * flash [počet, uspořádání]   compare [vlevo, vpravo]       build [cíl, uspořádání]
 * ways [celek]                cut/missing [celek, část]     take [celek, ubrat]
 * join/fwd/back/bridge [a, b] dist [od, do]                 where/place [číslo, konec osy]
 * teen [jednotky]             pair10 [a]                    doubles [a, o kolik víc]
 * minus10 [celek, ubrat]      bundle/read [číslo]           tens/ones/cross [číslo, změna]
 * equalize [skupin, velikost, která, kolik v ní je]
 * times/skip [kolikrát, po kolika]                          grid/turn [řady, sloupce]
 * gridcut [řady, sloupce, řez] (řez -1 = deset řad bez jedné)
 * deal/chunk/side/rest [celkem, dělitel]                    family [řady, sloupce, který příklad 0-3]
 * cutShow [tyč, kde říznout, k čemu]                        gridShow [řady, sloupce, řez]
 */
export function answerOf(mode: Mode, n: number[], level: Level): number[] {
  const [a, b, c] = n;
  switch (mode) {
    case 'flash': case 'build': case 'where': case 'place': case 'bundle': case 'read': return [a];
    case 'compare': return [a > b ? 0 : a === b ? 1 : 2];
    case 'ways': return [a - 1];
    case 'cut': return level === 1 ? [b] : [a - b];
    case 'missing': case 'take': case 'back': case 'minus10': return [a - b];
    case 'join': case 'fwd': case 'bridge': case 'tens': case 'ones': case 'cross': return [a + b];
    case 'dist': return [b - a];
    case 'teen': return [10 + a];
    case 'pair10': return [10 - a];
    case 'doubles': return [2 * a + b];
    case 'equalize': return [1];
    case 'times': case 'skip': case 'turn': case 'gridcut': return [a * b];
    case 'grid': return level === 1 ? [a, b] : [a * b];
    case 'deal': case 'chunk': case 'side': return [a / b];
    case 'family': return [c === 0 || c === 1 ? a * b : c === 2 ? b : a];
    case 'rest': return [Math.floor(a / b), a % b];
    case 'cutShow': return [b];
    case 'gridShow': return [c];
  }
}

const STAGE_ALWAYS: Mode[] = ['build', 'ways', 'where', 'place', 'equalize', 'cutShow', 'gridShow'];
const STAGE_L1: Mode[] = ['cut', 'missing', 'fwd', 'back', 'dist', 'pair10', 'grid', 'side'];

export function inputOf(mode: Mode, level: Level): Input {
  if (mode === 'compare') return 'choice';
  if (STAGE_ALWAYS.includes(mode)) return 'stage';
  if (mode === 'read') return level === 1 ? 'stage' : 'pad';
  if (level === 1 && STAGE_L1.includes(mode)) return 'stage';
  return 'pad';
}

export interface TaskSpec { mode: Mode; n: number[] }

export function makeTask(
  spec: TaskSpec, level: Level, skill: SkillId, lesson: string,
  extra: Partial<Pick<Task, 'story' | 'review' | 'free'>> = {},
): Task {
  return {
    mode: spec.mode, n: spec.n, level, skill, lesson,
    answer: answerOf(spec.mode, spec.n, level),
    input: inputOf(spec.mode, level),
    story: false, review: false, free: false, ...extra,
  };
}

/** Odhad na ose snese nepřesnost, s úrovní menší. */
export function tolerance(t: Task): number {
  if (t.mode !== 'place') return 0;
  const max = t.n[1];
  if (max <= 10) return 1;
  if (max <= 20) return t.level === 1 ? 2 : 1;
  return t.level === 1 ? 10 : t.level === 2 ? 7 : 5;
}

/** Odpověď přečtená z plochy. */
export function stageValue(t: Task, v: View): number[] {
  switch (t.mode) {
    case 'ways': return [v.found.length];
    case 'equalize': return [v.arr.every((x) => x === v.arr[0]) && v.arr[0] > 0 ? 1 : 0];
    case 'read': return [v.v * 10 + v.w];
    case 'grid': return [v.v, v.w];
    default: return [v.v];
  }
}

export function check(t: Task, given: number[]): boolean {
  const tol = tolerance(t);
  // řez ukazuje stejný rozklad z obou konců: 1 a 2 je totéž jako 2 a 1
  if ((t.mode === 'cutShow' || t.mode === 'gridShow') && given[0] === t.n[0] - t.answer[0]) return true;
  return given.length === t.answer.length && given.every((g, i) => Math.abs(g - t.answer[i]) <= tol);
}

export function initView(t: Task): View {
  const [a, b, c, d] = t.n;
  const v: View = { step: 0, open: false, v: 0, w: 0, arr: [], found: [], given: null, plan: 0, help: false };
  if (t.mode === 'fwd' || t.mode === 'back') v.v = a;
  if (t.mode === 'grid') { v.v = 1; v.w = 1; }
  if (t.mode === 'side') v.v = 1;
  if (t.mode === 'equalize') v.arr = Array.from({ length: a }, (_, i) => (i === c ? d : b));
  return v;
}

/** Největší hodnota, kterou jde na ploše postavit. */
export function maxV(t: Task): number {
  const [a, b] = t.n;
  switch (t.mode) {
    case 'build': return 10;
    case 'ways': case 'cutShow': return a;
    case 'cut': return a;
    case 'missing': return Math.min(12, a - b + 3);
    case 'where': case 'place': return b;
    case 'fwd': case 'back': return 20;
    case 'dist': return Math.min(20 - a, b - a + 4);
    case 'pair10': return 10 - a + 3;
    case 'bridge': case 'join': return b;
    // při hraní nanečisto jde ubrat i moc a vrátit se
    case 'take': case 'minus10': return t.free ? a : b;
    case 'teen': return a;
    case 'doubles': return a + b;
    case 'tens': return Math.abs(b) / 10;
    case 'ones': case 'cross': return Math.abs(b);
    case 'bundle': return Math.floor(a / 10);
    case 'read': return 9;
    case 'times': case 'skip': return a;
    case 'grid': return 10;
    case 'gridcut': case 'gridShow': return a;
    case 'turn': return 1;
    case 'deal': case 'chunk': case 'rest': return Math.floor(a / b);
    case 'side': return 10;
    default: return 0;
  }
}

/** Nejvyšší sloupec při rovnání: o jednu víc, než je kde na začátku, výš se plocha nedívá. */
export const mostOf = (t: Task): number => Math.min(10, Math.max(t.n[1], t.n[3]) + 1);

/** Klepnutí na plochu. Vrací nový stav, nebo stejný, když tah nejde. */
export function act(t: Task, view: View, id: string): View {
  const v: View = { ...view, given: null };
  const top = maxV(t);
  if (id === 'add') { if (t.mode === 'read') { v.w = Math.min(9, v.w + 1); } else v.v = Math.min(top, v.v + 1); }
  else if (id === 'sub') { if (t.mode === 'read') v.w = Math.max(0, v.w - 1); else v.v = Math.max(0, v.v - 1); }
  else if (id === 'add10') v.v = Math.min(9, v.v + 1);
  else if (id === 'sub10') v.v = Math.max(0, v.v - 1);
  else if (id === 'turn') v.v = v.v ? 0 : 1;
  else if (id[0] === '+' || id[0] === '-') {
    const i = Number(id.slice(1));
    v.arr = v.arr.map((x, j) => (j === i ? Math.max(0, Math.min(mostOf(t), x + (id[0] === '+' ? 1 : -1))) : x));
  }
  return v;
}

/** Po puštění nože si úloha „všechny cesty“ řez zapamatuje. */
export function release(t: Task, v: View): View {
  if (t.mode === 'ways' && v.v > 0 && v.v < t.n[0] && !v.found.includes(v.v)) {
    return { ...v, found: [...v.found, v.v] };
  }
  return v;
}

/** Stav plochy se správným řešením, pro společné dokončení. */
export function solvedView(t: Task, view: View): View {
  const v: View = { ...view, given: null, open: true };
  if (t.input !== 'stage') return v;
  switch (t.mode) {
    case 'read': return { ...v, v: Math.floor(t.n[0] / 10), w: t.n[0] % 10 };
    case 'grid': return { ...v, v: t.n[0], w: t.n[1] };
    case 'equalize': return { ...v, arr: v.arr.map(() => t.n[1]) };
    case 'ways': return { ...v, found: Array.from({ length: t.n[0] - 1 }, (_, i) => i + 1) };
    default: return { ...v, v: t.answer[0] };
  }
}

/** „Ukaž to“: řez, který odpovídá právě vyřešenému zápisu. */
export function showSpec(t: Task): TaskSpec | null {
  const [a, b, c] = t.n;
  if (t.mode === 'bridge') return { mode: 'cutShow', n: [b, 10 - a, a] };
  if (t.mode === 'minus10') return { mode: 'cutShow', n: [b, a - 10, -a] };
  if (t.mode === 'gridcut' && c > 0) return { mode: 'gridShow', n: [a, b, c] };
  return null;
}
