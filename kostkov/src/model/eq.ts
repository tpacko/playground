import type { Task, View } from './types';

const form = (n: number, one: string, few: string, many: string) => (n === 1 ? one : n >= 2 && n <= 4 ? few : many);
const left = (n: number): Tok[] => [form(n, 'zbývá', 'zbývají', 'zbývá'), n];

/** Číslo, znaménko, nebo okénko pro odpověď. ask = otazník, který se vyplní až po vyřešení. */
export type Tok = number | string | { slot: number } | { ask: number };

const S0: Tok = { slot: 0 };

/** Zápis při hraní nanečisto: říká, co právě leží na ploše, a mění se s každým tahem. */
function live(t: Task, v: View): Tok[] {
  const [a, b] = t.n;
  const plus = (x: number, y: number): Tok[] => [x, '+', y, '=', x + y];
  const minus = (x: number, y: number): Tok[] => [x, '−', y, '=', x - y];
  switch (t.mode) {
    case 'build': case 'where': return [v.v];
    case 'cut': case 'ways': return v.v > 0 && v.v < a ? [a, '=', v.v, '+', a - v.v] : [a];
    case 'join': case 'bridge': case 'pair10': case 'dist': case 'doubles': return plus(a, v.v);
    case 'teen': return plus(10, v.v);
    case 'missing': return plus(b, v.v);
    case 'take': case 'minus10': return minus(a, v.v);
    case 'fwd': return v.v === a ? [a] : v.v > a ? plus(a, v.v - a) : minus(a, a - v.v);
    case 'bundle': return plus(v.v * 10, a - v.v * 10);
    case 'read': return plus(v.v * 10, v.w);
    case 'tens': return plus(a, v.v * 10);
    case 'ones': case 'cross': return plus(a, v.v);
    case 'equalize': return a === 2 ? [v.arr[0], v.arr[0] < v.arr[1] ? '<' : v.arr[0] > v.arr[1] ? '>' : '=', v.arr[1]] : [];
    case 'times': case 'skip': case 'chunk': case 'rest': case 'side': return [v.v, '·', b, '=', v.v * b];
    case 'grid': return [v.v, '·', v.w, '=', v.v * v.w];
    case 'turn': return v.v ? [b, '·', a, '=', a * b] : [a, '·', b, '=', a * b];
    case 'gridcut': return v.v > 0 && v.v < a ? [v.v, '·', b, '+', a - v.v, '·', b] : [a, '·', b];
    case 'deal': return [a, ':', b];
    // na ose by číslo prozradilo, co má dítě odhadnout
    default: return [];
  }
}

/** Zápis úlohy. */
export function equation(t: Task, v: View): Tok[] {
  if (t.free) return live(t, v);
  const [a, b, c] = t.n;
  const ans = t.answer[0];
  const out: Tok = t.input === 'pad' ? S0 : { ask: ans };
  switch (t.mode) {
    case 'flash': return [b === 2 ? 'Počet prstů:' : t.story ? 'Počet jablek:' : 'Počet kostek:', S0];
    case 'compare': return t.level === 3 || v.open ? [a, { ask: -1 }, b] : [];
    case 'build': return t.level === 1 || v.open ? [a] : [];
    case 'ways': return v.v > 0 && v.v < a ? [a, '=', v.v, '+', a - v.v] : [a];
    case 'cut': return [a, '=', b, '+', t.input === 'pad' ? S0 : { ask: a - b }];
    case 'join': return [a, '+', b, '=', S0];
    case 'missing': return [b, '+', out, '=', a];
    case 'take': case 'minus10': return [a, '−', b, '=', S0];
    case 'where': case 'place': return [a];
    case 'teen': return [10, '+', a, '=', S0];
    case 'fwd': return [a, '+', b, '=', out];
    case 'back': return [a, '−', b, '=', out];
    case 'dist': return [b, '−', a, '=', out];
    case 'pair10': return [a, '+', out, '=', 10];
    case 'bridge': return [a, '+', b, '=', S0];
    case 'doubles': return [a, '+', a + b, '=', S0];
    case 'bundle': return t.level === 3 ? [a - (a % 10), '+', a % 10, '=', S0] : [t.story && t.level === 2 ? 'Počet korun:' : 'Počet kostek:', S0];
    case 'read':
      return t.level === 1 ? [a] : t.level === 3 ? [a - (a % 10), '+', a % 10, '=', S0] : [t.story ? 'Počet korun:' : 'Počet kostek:', S0];
    case 'tens': case 'ones': case 'cross': return [a, b > 0 ? '+' : '−', Math.abs(b), '=', S0];
    case 'equalize': return [];
    case 'times': case 'skip': return [a, '·', b, '=', S0];
    case 'grid':
      if (t.input === 'pad') return [a, '·', b, '=', S0];
      return [v.v, '·', v.w, ...(v.open ? ['=', v.v * v.w] : [])];
    case 'turn': return [b, '·', a, '=', S0];
    case 'gridcut': return [a, '·', b, '=', S0];
    case 'gridShow': return [a, '·', b, '=', c, '·', b, '+', a - c, '·', b];
    case 'cutShow': return c > 0 ? [c, '+', a, '=', c, '+', b, '+', a - b] : [-c, '−', a, '=', -c, '−', b, '−', a - b];
    case 'deal': return [a, ':', b, '=', S0];
    case 'chunk': return [a, ':', b, '=', S0];
    case 'side': return [out, '·', b, '=', a];
    case 'family': {
      const N = a * b;
      if (c === 0) return [a, '·', b, '=', S0];
      if (c === 1) return [b, '·', a, '=', S0];
      return c === 2 ? [N, ':', a, '=', S0] : [N, ':', b, '=', S0];
    }
    case 'rest': return [a, ':', b, '=', S0, '(zb.', { slot: 1 }, ')'];
  }
}

/** Druhý řádek: jak se úloha právě rozpadá na jednodušší. */
export function aside(t: Task, v: View): Tok[] {
  const [a, b] = t.n;
  if (v.plan > 0 || t.level === 3 && !v.help) return [];
  if (t.free) return t.mode === 'deal' ? ['každý má', v.v, ', zbytek', a - v.v * b] : [];
  if (t.mode === 'turn') return [a, '·', b, '=', a * b];
  if (t.mode === 'gridcut' && v.v > 0 && v.v < a && v.given === null) return [v.v, '·', b, '+', a - v.v, '·', b];
  if (t.mode === 'bridge' && v.v > 0 && !v.open) {
    const need = 10 - a;
    if (v.v < need) return [a + v.v];
    return v.v === need ? [10] : [10, '+', v.v - need];
  }
  if (t.mode === 'minus10' && v.v > 0 && !v.open) {
    return v.v < a - 10 ? [a - v.v] : v.v === a - 10 ? [10] : [10, '−', v.v - (a - 10)];
  }
  // zastávka na celé desítce i u velkých čísel
  if (t.mode === 'cross' && t.level === 1 && v.v > 0 && !v.open) {
    const u = a % 10;
    const need = b > 0 ? 10 - u : u;
    const ten = b > 0 ? a + need : a - u;
    return v.v < need ? [b > 0 ? a + v.v : a - v.v] : v.v === need ? [ten] : [ten, b > 0 ? '+' : '−', v.v - need];
  }
  return [];
}

/** Strategie krok za krokem, poslední výsledek zůstává otazníkem. */
export function strategy(t: Task): Tok[][] {
  const [a, b, c] = t.n;
  switch (t.mode) {
    case 'flash': return a > 5 ? [[5, 'a', a - 5]] : a > 1 ? [[Math.ceil(a / 2), 'a', Math.floor(a / 2)]] : [[]];
    case 'compare': case 'build': case 'where': case 'place': case 'ways': case 'equalize': case 'cutShow': case 'gridShow': return [[]];
    case 'cut': return [[a, 'je', b, 'a', '?']];
    case 'missing': return [[a, 'je', b, 'a', '?']];
    case 'join': return [[a, 'a', b]];
    case 'take': return [[a, 'je', b, 'a', '?']];
    case 'teen': return [[10, 'a', a]];
    case 'fwd': return a < 10 && a + b > 10 ? [[a, '+', 10 - a, '=', 10], [10, '+', a + b - 10, '=', '?']] : [[a, '+', b, '=', '?']];
    case 'back': return a > 10 && a - b < 10 ? [[a, '−', a - 10, '=', 10], [10, '−', b - (a - 10), '=', '?']] : [[a, '−', b, '=', '?']];
    case 'dist': return a < 10 && b > 10 ? [[10 - a, '+', b - 10, '=', '?']] : [[a, '+', '?', '=', b]];
    case 'pair10': return [[a, '+', '?', '=', 10]];
    case 'bridge': return [[a, '+', 10 - a, '=', 10], ...(b > 10 - a ? [[10, '+', b - (10 - a), '=', '?'] as Tok[]] : [])];
    case 'doubles': {
      if (b) return [[a, '+', a, '=', 2 * a], [2 * a, '+', 1, '=', '?']];
      return a > 5 ? [[5, '+', 5, '=', 10], [10, '+', a - 5, '+', a - 5, '=', '?']] : [[a, 'a', a]];
    }
    case 'minus10': return [[a, '−', a - 10, '=', 10], [10, '−', b - (a - 10), '=', '?']];
    case 'bundle': case 'read': {
      const d = Math.floor(a / 10);
      const u = a % 10;
      const tens = form(d, 'desítka', 'desítky', 'desítek');
      return [u ? [d, tens + ' a', u, form(u, 'jednotka', 'jednotky', 'jednotek')] : [d, tens]];
    }
    case 'tens': {
      const u = a % 10;
      const sum: Tok[] = [a - u, b > 0 ? '+' : '−', Math.abs(b), '='];
      return u ? [[...sum, a - u + b], [a - u + b, '+', u, '=', '?']] : [[...sum, '?']];
    }
    case 'ones': {
      const u = a % 10;
      return [[u, b > 0 ? '+' : '−', Math.abs(b), '=', u + b], [a - u, '+', u + b, '=', '?']];
    }
    case 'cross': {
      const u = a % 10;
      return b > 0
        ? [[a, '+', 10 - u, '=', a + 10 - u], [a + 10 - u, '+', b - (10 - u), '=', '?']]
        : [[a, '−', u, '=', a - u], [a - u, '−', -b - u, '=', '?']];
    }
    case 'times': case 'skip': return [[...Array.from({ length: a - 1 }, (_, i): Tok => (i + 1) * b), '?'].flatMap((x, i): Tok[] => (i ? [',', x] : [x]))];
    case 'grid': case 'turn': {
      if (t.mode === 'turn') return [[b, '·', a, 'je totéž jako', a, '·', b]];
      if (t.input === 'stage') return [[]];
      const at = Math.ceil(a / 2);
      if (a === at) return [[a, '·', b, '=', '?']];
      return [[at, '·', b, '=', at * b], [a - at, '·', b, '=', (a - at) * b], [at * b, '+', (a - at) * b, '=', '?']];
    }
    case 'gridcut': return c === -1
      ? [[10, '·', b, '=', 10 * b], [10 * b, '−', b, '=', '?']]
      : [[c, '·', b, '=', c * b], [a - c, '·', b, '=', (a - c) * b], [c * b, '+', (a - c) * b, '=', '?']];
    // rozdávání: talíře krát kolik je na každém; skládání a obdélník: kolik řad krát kolik v řadě
    case 'deal': return a / b > 5 ? [[b, '·', 5, '=', 5 * b], left(a - 5 * b)] : [[b, '·', '?', '=', a]];
    case 'chunk': case 'side': return a / b > 5 ? [[5, '·', b, '=', 5 * b], left(a - 5 * b)] : [['?', '·', b, '=', a]];
    case 'family': return c < 2 ? [[a, '·', b, 'je totéž jako', b, '·', a]] : [c === 2 ? [a, '·', '?', '=', a * b] : ['?', '·', b, '=', a * b]];
    case 'rest': return [Array.from({ length: Math.floor(a / b) + 1 }, (_, i) => (i + 1) * b).flatMap((x, i): Tok[] => (i ? [',', x] : [x]))];
  }
}
