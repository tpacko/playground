import { maxV, mostOf } from '../model/tasks';
import type { Mode, Task, View } from '../model/types';
import {
  arrange, emptyScene, extent, framePos, frames, rod, upright, H, W, type Cube, type Part, type Scene,
} from './scene';

interface Flags {
  /** krabice je zavřená */
  lid: boolean;
  /** dítě teď vidí svou chybnou odpověď */
  given: number | null;
  /** řešení je odhalené nebo se ukazuje strategie */
  shown: boolean;
  /** vysoká plocha: co jinak leží vedle sebe, skládá se pod sebe. Meze W × H tu neplatí, stage/fit.ts výsledek zmenší na displej */
  tall: boolean;
  /** tlačítka leží mimo kostky, popisky k nim patří ke kostkám */
  docked: boolean;
}

/** Tvar plochy. Prázdný znamená plochu W × H s tlačítky vlevo. */
export interface Look { tall?: boolean; docked?: boolean }

type Layout = (sc: Scene, t: Task, v: View, f: Flags) => void;

const mid = (w: number) => (W - w) / 2;
const cap = (n: number, top: number) => Math.max(0, Math.min(top, n));

/** Odpověď dítěte jako tyč, rozdíl proti úloze je vidět, číslo řešení ne. */
function givenRod(sc: Scene, x: number, y: number, s: number, given: number, top = 20) {
  const n = cap(given, Math.min(top, Math.floor((W - x - 70) / s)));
  rod(sc, 'g', x, y, s, n, 2);
  sc.labels.push({ id: 'g', x: x + n * s + 14, y: y + s * 0.72, text: String(given), size: 30, part: 2, anchor: 'start' });
}

/** Odpověď dítěte jako stejné řady, u zbytku i s kostkami navíc. */
function ownRows(sc: Scene, g: number, k: number, extra: number, x: number, w: number, y = 36, h = 330) {
  const n = cap(g, 12);
  const s = Math.min(26, w / k, h / (n + (extra > 0 ? 1 : 0) || 1) - 3);
  for (let i = 0; i < n; i++) rod(sc, 'g' + i + '-', x, y + i * (s + 3), s, k, 2);
  if (extra > 0) rod(sc, 'gx', x, y + n * (s + 3) + 6, s, cap(extra, Math.floor(w / s)), 2);
}

/** Odpověď dítěte v rámečcích pod úlohou, na vysoké ploše menší, aby se vešla na šířku. */
function ownFrames(sc: Scene, given: number, top: number, x: number, y: number, s: number, tall: boolean) {
  const g = cap(given, top);
  const z = tall ? Math.min(34, 440 / (5.6 * Math.ceil(Math.max(1, g) / 10))) : s;
  const x0 = tall ? mid(z * (5.6 * Math.ceil(Math.max(1, g) / 10) - 0.6)) : x;
  for (let i = 0; i < g; i++) sc.cubes.push({ id: 'g' + i, ...framePos(i, x0, y, z), s: z, part: 2 });
}

function pile(sc: Scene, y = 140, what: 'cube' | 'rod' = 'cube', name = 'Přidat kostku', back = true, part: Part = 1, n?: number) {
  sc.taps.push({ id: 'add', x: 24, y, w: 104, h: 104, icon: what, name, part, n });
  if (back) sc.taps.push({ id: 'sub', x: 40, y: y + 120, w: 72, h: 72, icon: 'minus', name: 'Vrátit kostku' });
}

/** Dlouhá množství v měřítku: skupiny nahoře, odpověď dítěte pod nimi. */
function scaled(sc: Scene, groups: number[], given: number | null, y: number, texts: string[] = [], tall = false) {
  const total = groups.reduce((p, q) => p + q, 0);
  const long = tall ? 480 : 880;
  const u = long / Math.max(total, given === null ? 0 : Math.min(given, total * 1.5), 1);
  const x0 = mid(long);
  let x = x0;
  groups.forEach((g, i) => {
    sc.bars.push({ id: 'm' + i, x: x + 1.5, y, w: g * u - 3, h: 54, part: i % 2 ? 1 : 0, text: texts[i] });
    x += g * u;
  });
  if (given !== null) {
    const w = Math.min(given * u, long + 40);
    sc.bars.push({ id: 'g', x: x0 + 1.5, y: y + 70, w: Math.max(2, w - 3), h: 54, part: 2, text: String(given) });
  }
}

/** Osa. Vrací převod čísla na souřadnici a velikost jednotky. */
function axis(sc: Scene, max: number, y: number, labels: number[], tick: number, tall = false) {
  // kratší osa na vysoké ploše vyjde na displeji stejně dlouhá, jen s většími čísly a figurkou
  const len = tall ? Math.min(500, max * 50) : Math.min(900, max * 60);
  const x0 = mid(len);
  const u = len / max;
  sc.line = { x0, x1: x0 + len, y, max, tick, labels };
  return { u, px: (n: number) => x0 + n * u };
}

const tenGap = (s: number) => (s < 20 ? 3 : 7);

const every = (step: number, max: number) => Array.from({ length: Math.floor(max / step) + 1 }, (_, i) => i * step);

/** Místo j-té kostky, když je t celých desítek svázaných do svislých tyčí. */
function tenPos(j: number, tens: number, x: number, y: number, s: number) {
  if (j < tens * 10) return { x: x + Math.floor(j / 10) * (s + tenGap(s)), y: y + (9 - (j % 10)) * s };
  const i = j - tens * 10;
  const col = Math.floor(i / 5);
  return { x: x + tens * (s + tenGap(s)) + s * 0.8 + col * s + Math.floor(i / 10) * 12, y: y + (9 - (i % 5)) * s };
}

function base10(sc: Scene, id: string, n: number, x: number, y: number, s: number, part: (j: number) => Part, tens = Math.floor(n / 10)) {
  for (let j = 0; j < n; j++) sc.cubes.push({ id: id + j, ...tenPos(j, tens, x, y, s), s, part: part(j) });
}

const widthOf10 = (n: number, s: number) => Math.floor(n / 10) * (s + 7) + 22 + 2 * s;

const LAYOUT: Record<Mode, Layout> = {
  flash(sc, t, v, f) {
    const [c, arr] = t.n;
    if (f.given !== null) givenRod(sc, f.tall ? 240 : 200, 322, f.tall ? Math.min(44, 480 / cap(f.given, 12)) : 44, f.given, 12);
    const [lx, lw] = f.tall ? [265, 470] : [240, 520];
    if (arr === 2 && v.plan === 0) {
      const closed = !f.shown && v.step >= 1;
      const two = c > 5;
      const first = Math.min(5, c);
      sc.hands.push({ id: 'h0', x: two ? 270 : 390, y: 40, up: first });
      if (two) sc.hands.push({ id: 'h1', x: 520, y: 40, up: c - 5 });
      if (t.level > 1) sc.lids.push({ id: 'l', x: 240, y: 20, w: 520, h: 270, closed });
      return;
    }
    if (v.plan > 0) {
      const s = 60;
      const x = mid(5 * s);
      for (let i = 0; i < c; i++) sc.cubes.push({ id: 'c' + i, ...framePos(i, x, 90, s), s, part: i < 5 ? 0 : 1 });
      sc.labels.push({ id: 'p5', x: x - 20, y: 132, text: String(Math.min(5, c)), size: 40, part: 0, anchor: 'end' });
      if (c > 5) sc.labels.push({ id: 'pr', x: x - 20, y: 192, text: String(c - 5), size: 40, part: 1, anchor: 'end' });
      return;
    }
    const s = arr === 1 ? 62 : 54;
    const ps = arrange(c, arr);
    const { w, h } = extent(ps);
    const x = mid(w * s);
    const y = 150 - (h * s) / 2;
    const split = c > 5 ? 5 : Math.ceil(c / 2);
    // co je nad pět, je žluté, ať je „pět a kousek“ vidět na první pohled
    const two = t.level === 3 || (t.level === 1 && arr === 1);
    ps.forEach(([px, py], i) => {
      const late = t.level === 3 && i >= split && v.step < 2 && !f.shown;
      if (!late) sc.cubes.push({ id: 'c' + i, x: x + px * s, y: y + py * s, s, part: two && i >= split ? 1 : 0 });
    });
    const closed = !f.shown && (t.level === 3 ? v.step === 1 || v.step >= 3 : v.step >= 1);
    if (t.level > 1) sc.lids.push({ id: 'l', x: lx, y: 20, w: lw, h: 270, closed });
  },

  compare(sc, t, v, f) {
    const [a, b] = t.n;
    const s = 48;
    if (f.shown || f.given !== null) {
      const x = mid(Math.max(a, b) * s);
      rod(sc, 'a', x, 110, s, a, 0);
      rod(sc, 'b', x, 200, s, b, 1);
      if (v.plan > 0) {
        const m = Math.min(a, b);
        if (a !== b) sc.slots.push({ id: 'd', x: x + m * s - 4, y: a > b ? 106 : 196, w: Math.abs(a - b) * s + 8, h: s + 8, glow: true });
      }
      return;
    }
    const closed = f.lid && v.step >= 1;
    ([[a, 'a', 0, 90, 0], [b, 'b', 1, 540, 1]] as const).forEach(([n, id, part, x0, arr]) => {
      // otázka zní „vlevo, nebo vpravo“, proto zůstávají vedle sebe a otočí se jen uspořádání
      const ps = f.tall ? upright(arrange(n, arr)) : arrange(n, arr);
      const { w, h } = extent(ps);
      const z = arr === 0 ? (f.tall ? 40 : 44) : f.tall ? 56 : 60;
      const [x, bw, bh] = f.tall ? [part ? 514 : 256, 230, 310] : [x0, 370, 280];
      ps.forEach(([px, py], i) => sc.cubes.push({ id: id + i, x: x + bw / 2 - (w * z) / 2 + px * z, y: 50 + bh / 2 - (h * z) / 2 + py * z, s: z, part }));
      sc.lids.push({ id: 'l' + id, x, y: 50, w: bw, h: bh, closed });
    });
  },

  build(sc, t, v, f) {
    const [c, arr] = t.n;
    const s = 56;
    const memory = t.level > 1 && !t.free;
    const x = memory && !f.tall ? 620 : mid(5 * s);
    // vzor je na vysoké ploše nad rámečkem
    const [mx, my, mh] = f.tall ? [500, 12, 190] : [370, 195, 250];
    frames(sc, 'f', x, 140, s, 1);
    if (memory) {
      const ps = arrange(c, arr);
      const z = 40;
      const { w, h } = extent(ps);
      ps.forEach(([px, py], i) => sc.cubes.push({ id: 'm' + i, x: mx - (w * z) / 2 + px * z, y: my - (h * z) / 2 + py * z, s: z, part: 3 }));
      sc.lids.push({ id: 'l', x: mx - 180, y: my - mh / 2, w: 360, h: mh, closed: !f.shown && v.step >= 1 });
    }
    for (let i = 0; i < v.v; i++) sc.cubes.push({ id: 'c' + i, ...framePos(i, x, 140, s), s, part: 0 });
    if (v.plan > 0 && !v.open) {
      for (let i = 0; i < c; i++) { const p = framePos(i, x, 140, s); sc.slots.push({ id: 'q' + i, x: p.x, y: p.y, w: s, h: s, glow: true }); }
    }
    if (f.given !== null) sc.labels.push({ id: 'g', x: x + 2.5 * s, y: 310, text: String(f.given), size: 40, part: 2 });
    pile(sc, 140, 'cube', 'Přidat kostku', true, 0);
  },

  ways(sc, t, v, f) {
    const [w] = t.n;
    const s = Math.min(56, 420 / w);
    const x = f.tall ? mid(w * s) : 60;
    const y = f.tall ? 0 : 90;
    rod(sc, 'a', x, y, s, v.v, 0);
    rod(sc, 'a', x + v.v * s + (v.v > 0 && v.v < w ? 16 : 0), y, s, w - v.v, 1, v.v);
    sc.knob = { kind: 'knife', x: x + v.v * s + (v.v > 0 && v.v < w ? 8 : 0), y: y + s / 2, x0: x, ux: s, y0: 0, uy: 0, minV: 0, maxV: w, minW: 0, maxW: 0, name: 'Nůž' };
    const z = f.tall ? Math.min(32, 270 / (w - 1) - 5) : Math.min(32, 330 / (w - 1));
    const sx = f.tall ? mid(w * z) : 610;
    for (let c = 1; c < w; c++) {
      const yy = (f.tall ? 172 : 30) + (c - 1) * (z + 5);
      sc.slots.push({ id: 's' + c, x: sx, y: yy, w: w * z, h: z });
      if (v.found.includes(c)) {
        rod(sc, 'f' + c + '-', sx, yy, z, c, 0);
        rod(sc, 'f' + c + '-', sx + c * z, yy, z, w - c, 1, c);
      }
    }
  },

  cut(sc, t, v, f) {
    const [w, a] = t.n;
    const s = 60;
    const x = mid(w * s);
    if (t.input === 'stage') {
      const y = 170;
      const gap = v.v > 0 && v.v < w ? 18 : 0;
      rod(sc, 'a', x, y, s, v.v, 0);
      rod(sc, 'a', x + v.v * s + gap, y, s, w - v.v, 1, v.v);
      sc.knob = { kind: 'knife', x: x + v.v * s + gap / 2, y: y + s / 2, x0: x, ux: s, y0: 0, uy: 0, minV: 0, maxV: w, minW: 0, maxW: 0, name: 'Nůž' };
      if (f.given !== null && f.given > 0) sc.labels.push({ id: 'g', x: x + (f.given * s) / 2, y: y - 22, text: String(f.given), size: 40, part: 2 });
      if (v.plan > 0 && !v.open) { sc.slots.push({ id: 'q', x: x - 5, y: y - 5, w: a * s + 10, h: s + 10, glow: true }); }
      return;
    }
    rod(sc, 'a', x, 200, s, a, 0);
    rod(sc, 'a', x + a * s, 200, s, w - a, 1, a);
    if (t.level === 2 || f.shown) sc.bars.push({ id: 'w', x, y: 110, w: w * s, h: 44, part: 3, text: String(w) });
    if (t.level === 2) sc.lids.push({ id: 'l', x: x + a * s, y: 184, w: (w - a) * s + 8, h: 92, closed: f.lid && v.step >= 1 });
    if (t.level === 3 && f.given !== null) {
      sc.cubes = [];
      sc.bars.push({ id: 'w', x, y: 110, w: w * s, h: 44, part: 3, text: String(w) });
      rod(sc, 'a', x, 200, s, a, 0);
      givenRod(sc, x + a * s, 200, s, f.given, 14 - a);
    }
  },

  join(sc, t, v, f) {
    const [a, b] = t.n;
    const s = 58;
    if (v.plan > 0) {
      const x = mid(5 * s);
      frames(sc, 'f', x, 120, s, 1);
      for (let i = 0; i < a + b; i++) sc.cubes.push({ id: i < a ? 'a' + i : 'b' + (i - a), ...framePos(i, x, 120, s), s, part: i < a ? 0 : 1 });
      return;
    }
    const total = (a + b) * s;
    const x = mid(total);
    if (t.level === 2 && !v.open && !v.help) {
      const inA = v.step >= 1;
      const inB = v.step >= 2;
      const [left, right] = f.docked ? [x, x + total] : [60, 960];
      rod(sc, 'a', inA ? x : left, inA ? 170 : 60, inA ? s : 40, a, 0);
      rod(sc, 'b', inB ? x + a * s : right - b * 40, inB ? 170 : 60, inB ? s : 40, b, 1);
      sc.lids.push({ id: 'l', x: x - 30, y: 146, w: total + 60, h: 108, closed: v.step >= 1 });
      return;
    }
    // žluté se přidávají k modrým po jedné, mezera ukazuje, které ještě čekají
    const near = v.open || f.given !== null ? b : t.level === 1 ? v.v : 0;
    const gap = near === b ? 0 : 44;
    rod(sc, 'a', x - gap / 2, 150, s, a, 0);
    for (let i = 0; i < b; i++) sc.cubes.push({ id: 'b' + i, x: x + (a + i) * s + (i < near ? -gap : gap) / 2, y: 150, s, part: 1, wait: i >= near });
    if (f.given !== null) givenRod(sc, x, 230, s, f.given, 14);
    if (t.level === 1) pile(sc, 90, 'cube', 'Dát žlutou k modrým');
  },

  missing(sc, t, v, f) {
    const [w, a] = t.n;
    const s = 60;
    const x = mid(w * s);
    sc.bars.push({ id: 'w', x, y: 110, w: w * s, h: s, part: 3, text: String(w) });
    rod(sc, 'a', x, 200, s, a, 0);
    if (t.input === 'stage') {
      rod(sc, 'b', x + a * s, 200, s, v.v, 1);
      if (v.plan > 0 && !v.open) sc.slots.push({ id: 'q', x: x + a * s, y: 200, w: (w - a) * s, h: s, glow: true });
      if (f.given !== null) sc.labels.push({ id: 'g', x: x + (a + f.given / 2) * s, y: 300, text: String(f.given), size: 40, part: 2 });
      pile(sc);
      return;
    }
    if (f.given !== null && t.level === 3) { givenRod(sc, x + a * s, 200, s, f.given, 14 - a); return; }
    rod(sc, 'b', x + a * s, 200, s, w - a, 1);
    if (t.level === 2) sc.lids.push({ id: 'l', x: x + a * s, y: 184, w: (w - a) * s + 8, h: 92, closed: f.lid });
    if (f.given !== null) givenRod(sc, x + a * s, 300, s, f.given, 14 - a);
  },

  take(sc, t, v, f) {
    const [w, k] = t.n;
    const s = 54;
    const r = w - k;
    const x = t.level === 1 ? 190 : 90;
    const moved = v.step >= 2 || f.shown || t.level === 3;
    if (v.plan > 0) {
      for (let i = 0; i < r; i++) sc.cubes.push({ id: 'a' + i, ...framePos(i, 220, 130, s), s, part: 0 });
      const [ox, oy] = f.tall ? [220, 130 + Math.ceil(r / 5) * s + 34] : [600, 130];
      for (let i = 0; i < k; i++) sc.cubes.push({ id: 'a' + (r + i), x: ox + (i % 5) * s, y: oy + Math.floor(i / 5) * s, s, part: 1 });
      return;
    }
    if (t.level === 1) {
      const gone = f.shown || f.given !== null ? k : v.v;
      for (let i = 0; i < w; i++) {
        const out = i >= w - gone;
        sc.cubes.push({ id: 'a' + i, x: x + i * s + (out ? (f.tall ? 34 : 110) : 0), y: out ? (f.tall ? 50 : 80) : 150, s, part: out ? 1 : 0, wait: !out && gone < maxV(t) });
      }
      if (f.given !== null) givenRod(sc, x, 236, s, f.given, 16);
      sc.taps.push({ id: 'add', x: 24, y: 90, w: 104, h: 104, icon: 'minus', name: 'Odebrat kostku' }, { id: 'sub', x: 40, y: 210, w: 72, h: 72, icon: 'plus', name: 'Vrátit kostku' });
      return;
    }
    rod(sc, 'a', x, 150, s, r, 0);
    rod(sc, 'a', x + r * s + (moved ? (f.tall ? 34 : 130) : 0), moved ? (f.tall ? 50 : 90) : 150, s, k, moved ? 1 : 0, r);
    if (t.level === 2) sc.lids.push({ id: 'l', x: x - 20, y: 128, w: r * s + 50 + (moved ? 0 : k * s), h: 100, closed: f.lid && v.step >= 1 });
    if (f.given !== null && t.level !== 2) givenRod(sc, x, 236, s, f.given, 16);
  },

  where(sc, t, v, f) {
    const [n, max] = t.n;
    const labels = t.level === 1 ? every(5, max) : t.level === 2 ? [0, max] : [0];
    const { u, px } = axis(sc, max, 270, labels, 1, f.tall);
    if (v.plan > 0) {
      rod(sc, 'h', px(0), 270 - u, u, Math.min(5, n), 0);
      if (n > 5) rod(sc, 'h', px(5), 270 - u, u, n - 5, 1, 5);
    }
    if (f.given !== null || v.open) sc.labels.push({ id: 'g', x: px(v.v), y: 168, text: String(v.v), size: 44, part: v.open ? 0 : 2 });
    sc.knob = { kind: 'figure', x: px(v.v), y: v.plan > 0 ? 270 - u : 270, x0: px(0), ux: u, y0: 0, uy: 0, minV: 0, maxV: max, minW: 0, maxW: 0, name: 'Figurka' };
  },

  teen(sc, t, v, f) {
    const [u] = t.n;
    // s kostkami je to totéž co přechod přes desítku, jen je první rámeček plný od začátku
    if (t.level === 1) { LAYOUT.bridge(sc, { ...t, n: [10, u] }, v.plan > 0 ? { ...v, plan: 2 } : v, f); return; }
    const s = 50;
    const x = mid(s * (f.tall ? 5 : 10.6));
    frames(sc, 'f', x, 90, s, 2, 99, f.tall);
    for (let i = 0; i < 10 + u; i++) sc.cubes.push({ id: 'c' + i, ...framePos(i, x, 90, s, f.tall), s, part: i < 10 ? 0 : 1 });
    if (t.level === 2) sc.lids.push({ id: 'l', x: x - 20, y: 70, w: s * (f.tall ? 5 : 10.6) + 40, h: s * (f.tall ? 4.5 : 2) + 40, closed: f.lid && v.step >= 1 });
    if (v.plan > 0 && f.tall) {
      sc.labels.push({ id: 'p10', x: x - 20, y: 90 + s + 14, text: '10', size: 40, part: 0, anchor: 'end' });
      sc.labels.push({ id: 'pu', x: x - 20, y: 90 + 3.5 * s + 14, text: String(u), size: 40, part: 1, anchor: 'end' });
    } else if (v.plan > 0) {
      sc.labels.push({ id: 'p10', x: x + 2.5 * s, y: 66, text: '10', size: 40, part: 0 });
      sc.labels.push({ id: 'pu', x: x + 8.1 * s, y: 66, text: String(u), size: 40, part: 1 });
    }
    if (f.given !== null && t.level !== 2) ownFrames(sc, f.given, 20, x, f.tall ? 340 : 240, s, f.tall);
  },

  fwd(sc, t, v, f) { jump(sc, t, v, f, 1); },
  back(sc, t, v, f) { jump(sc, t, v, f, -1); },

  dist(sc, t, v, f) {
    const [a, b] = t.n;
    const { u, px } = axis(sc, 20, 270, t.level === 1 ? [0, 5, 10, 15, 20] : [0, 20], t.level === 1 ? 1 : 0, f.tall);
    // blízká čísla by se na krátké ose překryla
    const apart = Math.max(0, 62 - (b - a) * u) / 2;
    sc.labels.push({ id: 'la', x: px(a) - apart, y: 142, text: String(a), size: 44, part: 0 }, { id: 'lb', x: px(b) + apart, y: 142, text: String(b), size: 44, part: 1 });
    sc.slots.push({ id: 'pa', x: px(a) - 3, y: 150, w: 6, h: 120 }, { id: 'pb', x: px(b) - 3, y: 150, w: 6, h: 120 });
    const n = t.input === 'stage' ? v.v : f.shown ? b - a : f.given !== null ? cap(f.given, 20 - a) : 0;
    rod(sc, 'c', px(a), 270 - u, u, n, f.given !== null ? 2 : 1);
    if (f.given !== null) sc.labels.push({ id: 'g', x: px(a) + (n * u) / 2, y: 270 - u - 16, text: String(f.given), size: 36, part: 2 });
    if (v.plan > 0 && a < 10 && b > 10) {
      sc.arcs.push({ id: 'p1', x1: px(a), x2: px(10), y: 220, part: 0, text: String(10 - a) }, { id: 'p2', x1: px(10), x2: px(b), y: 220, part: 1, text: String(b - 10) });
    } else if (v.plan > 0) {
      for (let i = a; i < b; i++) sc.arcs.push({ id: 'p' + i, x1: px(i), x2: px(i + 1), y: 220, part: 1 });
    }
    if (t.input === 'stage') pile(sc, 20, 'cube', 'Přidat kostku', false);
    if (t.input === 'stage') sc.taps.push({ id: 'sub', x: 144, y: 36, w: 72, h: 72, icon: 'minus', name: 'Vrátit kostku' });
  },

  place(sc, t, v, f) {
    const [n, max] = t.n;
    const half = max / 2;
    const labels = v.plan > 0 ? every(max / (max === 100 ? 10 : 4), max).filter((x) => Number.isInteger(x) && x !== n) : t.level === 1 ? [0, half, max] : [0, max];
    const { u, px } = axis(sc, max, 270, v.open ? every(half, max) : labels, v.plan > 0 || v.open ? (max === 100 ? 10 : 1) : t.level === 1 ? half : 0, f.tall);
    const near = v.open && v.v !== n;
    if (f.given !== null || v.open) sc.labels.push({ id: 'g', x: px(v.v), y: 130, text: String(v.v), size: 44, part: v.open && !near ? 0 : 2 });
    if (near) {
      // uznaný odhad vedle: kde číslo opravdu bydlí
      sc.slots.push({ id: 'ok', x: px(n) - 5, y: 236, w: 10, h: 82, glow: true });
      sc.labels.push({ id: 'n', x: px(n), y: 362, text: String(n), size: 44, part: 0 });
    }
    sc.knob = { kind: 'flag', x: px(v.v), y: 270, x0: px(0), ux: u, y0: 0, uy: 0, minV: 0, maxV: max, minW: 0, maxW: 0, name: 'Vlaječka' };
  },

  pair10(sc, t, v, f) {
    const [a] = t.n;
    const s = 72;
    const x = mid(5 * s);
    const closed = f.lid && v.step >= 1;
    frames(sc, 'f', x, 110, s, 1, v.plan > 0 ? a : 99);
    for (let i = 0; i < a; i++) sc.cubes.push({ id: 'a' + i, ...framePos(i, x, 110, s), s, part: 0 });
    const extra = t.input === 'stage' ? v.v : v.open ? 10 - a : f.given !== null && t.level === 3 ? cap(f.given, 16 - a) : 0;
    for (let i = 0; i < extra; i++) {
      const at = a + i;
      const p = at < 10 ? framePos(at, x, 110, s) : f.tall ? { x: x + (at - 10) * s * 0.6, y: 124 + 2 * s } : { x: x + 5 * s + 24 + (at - 10) * s * 0.6, y: 124 };
      sc.cubes.push({ id: 'b' + i, ...p, s: at < 10 ? s : s * 0.6, part: f.given !== null ? 2 : 1 });
    }
    if (f.given !== null && t.level !== 2) sc.labels.push({ id: 'g', x: x + (f.tall ? 4.2 : 2.5) * s, y: 312, text: String(f.given), size: 40, part: 2 });
    if (t.level === 2) sc.lids.push({ id: 'l', x: x - 20, y: 90, w: 5 * s + 40, h: 2 * s + 40, closed });
    if (t.input === 'stage') pile(sc);
  },

  bridge(sc, t, v, f) {
    const [a, b] = t.n;
    const s = 48;
    const x = f.tall ? mid(7.6 * s) : 210;
    const y = t.level === 2 ? 112 : 66;
    const need = 10 - a;
    const lidOn = t.level === 2 && f.lid;
    const moved = v.open ? b : v.plan === 1 ? Math.min(need, b) : v.plan >= 2 ? b : lidOn ? (v.step >= 2 ? b : 0) : v.v;
    frames(sc, 'f', x, y, s, 2, v.plan === 1 ? a : 99, f.tall);
    for (let i = 0; i < a; i++) sc.cubes.push({ id: 'a' + i, ...framePos(i, x, y, s, f.tall), s, part: 0 });
    for (let i = 0; i < b; i++) {
      const inFrame = i < moved;
      // čekající kostky leží pod rámečky, na vysoké ploše vedle nich
      const j = i - moved;
      const p = inFrame ? framePos(a + i, x, y, s, f.tall) : f.tall ? { x: x + (5.6 + Math.floor(j / 5)) * s, y: y + (j % 5) * s } : { x: x + j * s, y: y + 140 };
      sc.cubes.push({ id: 'b' + i, ...p, s, part: 1 });
    }
    if (t.level === 2) sc.lids.push({ id: 'l', x: x - 20, y: y - 20, w: s * (f.tall ? 5 : 10.6) + 40, h: (f.tall ? 4.5 : 2) * s + 40, closed: lidOn && v.step >= 1 });
    if (v.plan > 0 && f.tall) {
      sc.labels.push({ id: 'p1', x: x - 14, y: y + s + 11, text: '10', size: 32, part: 0, anchor: 'end' });
      if (b > need) sc.labels.push(v.plan >= 2
        ? { id: 'p2', x: x - 14, y: y + 3.5 * s + 11, text: String(b - need), size: 32, part: 1, anchor: 'end' }
        : { id: 'p2', x: x + 6.1 * s, y: y - 12, text: String(b - need), size: 32, part: 1 });
    } else if (v.plan > 0) {
      sc.labels.push({ id: 'p1', x: x + 2.5 * s, y: y - 14, text: '10', size: 32, part: 0 });
      if (b > need) sc.labels.push({ id: 'p2', x: x + 8.1 * s, y: v.plan >= 2 ? y - 14 : y + 134, text: String(b - need), size: 32, part: 1 });
    }
    if (f.given !== null && t.level !== 2) ownFrames(sc, f.given, 30, x, f.tall ? y + 5 * s + 16 : 290, s, f.tall);
    if (t.level === 1 || v.help) sc.taps.push({ id: 'add', x: 30, y: 62, w: 104, h: 104, icon: 'cube', name: 'Přesunout kostku do rámečku' }, { id: 'sub', x: 46, y: 182, w: 72, h: 72, icon: 'minus', name: 'Vrátit kostku' });
  },

  doubles(sc, t, v, f) {
    const [a, d] = t.n;
    const s = 56;
    const x = mid((a + d) * s);
    rod(sc, 'a', x, 90, s, a, 0);
    const set = t.level > 1 || f.shown || f.given !== null ? a + d : v.v;
    for (let i = 0; i < a + d; i++) sc.cubes.push({ id: 'b' + i, x: x + i * s + (i === a && v.plan > 1 ? 14 : 0), y: i < set ? 90 + s + 10 : 262, s, part: 1, wait: i >= set });
    if (t.level === 1) pile(sc, 90, 'cube', 'Dát žlutou pod modré');
    if (v.plan > 0) sc.slots.push({ id: 'q', x: x - 6, y: 84, w: (d ? a : Math.min(5, a)) * s + 12, h: 2 * s + 22, glow: true });
    if (t.level === 2) sc.lids.push({ id: 'l', x: x - 16, y: 90 + s + 2, w: (a + d) * s + 32, h: s + 24, closed: f.lid });
    if (f.given !== null) {
      const g = cap(f.given, 20);
      const half = Math.ceil(g / 2);
      for (let i = 0; i < g; i++) sc.cubes.push({ id: 'g' + i, x: x + (i % half) * s, y: 244 + Math.floor(i / half) * (s + 4), s, part: 2 });
    }
  },

  minus10(sc, t, v, f) {
    const [n, k] = t.n;
    const s = 48;
    const x = f.tall ? mid(7.6 * s) : 210;
    const y = t.level === 2 ? 112 : 66;
    const first = n - 10;
    // odebrané kostky na vysoké ploše vpravo po dvou: nejdřív ty nad desítku, pod nimi zbytek
    const aside = (out: number) => {
      const j = out < first ? out : out - first;
      return { x: x + (5.6 + (j % 2)) * s, y: y + Math.floor(j / 2) * s + (out < first ? 0 : Math.ceil(first / 2) * s + 14) };
    };
    const lidOn = t.level === 2 && f.lid;
    const gone = v.open ? k : v.plan === 1 ? first : v.plan >= 2 ? k : lidOn ? (v.step >= 2 ? k : 0) : v.v;
    frames(sc, 'f', x, y, s, 2, 99, f.tall);
    for (let i = 0; i < n; i++) {
      const out = n - 1 - i;
      const taken = out < gone;
      const p = taken ? (f.tall ? aside(out) : { x: x + (out % 10) * s, y: y + 146 }) : framePos(i, x, y, s, f.tall);
      sc.cubes.push({ id: 'c' + i, ...p, s, part: taken ? 1 : 0 });
    }
    if (t.level === 2) sc.lids.push({ id: 'l', x: x - 20, y: y - 20, w: s * (f.tall ? 5 : 10.6) + 40, h: (f.tall ? 4.5 : 2) * s + 40, closed: lidOn && v.step >= 1 });
    if (f.tall && v.plan > 0) {
      sc.labels.push({ id: 'p1', x: x + 7.8 * s, y: y + (Math.ceil(first / 2) * s) / 2 + 11, text: String(first), size: 32, part: 1, anchor: 'start' });
      if (v.plan > 1) sc.labels.push({ id: 'p2', x: x + 7.8 * s, y: y + Math.ceil(first / 2) * s + 14 + (Math.ceil((k - first) / 2) * s) / 2 + 11, text: String(k - first), size: 32, part: 1, anchor: 'start' });
    }
    if (v.plan > 0 && !f.tall) sc.labels.push({ id: 'p1', x: x + first * s * 0.5, y: y + 230, text: String(first), size: 32, part: 1 });
    if (v.plan > 1 && !f.tall) sc.labels.push({ id: 'p2', x: x + (first + (k - first) / 2) * s, y: y + 230, text: String(k - first), size: 32, part: 1 });
    if (f.given !== null && t.level !== 2) ownFrames(sc, f.given, 20, x, f.tall ? y + 5.5 * s + 26 : 296, s, f.tall);
    if (t.level === 1 || v.help) sc.taps.push({ id: 'add', x: 30, y: 62, w: 104, h: 104, icon: 'minus', name: 'Odebrat kostku' }, { id: 'sub', x: 46, y: 182, w: 72, h: 72, icon: 'plus', name: 'Vrátit kostku' });
  },

  bundle(sc, t, v, f) {
    const [n] = t.n;
    const s = 26;
    const tens = Math.floor(n / 10);
    const done = f.shown || t.level > 1 ? tens : v.v;
    const x = f.tall ? 250 : 220;
    // na vysoké ploše leží volné kostky těsněji a hned za místem pro tyče
    const heap = f.tall ? { x: x + tens * (s + 7) + 22, cols: 6, dx: 34, dy: 35 } : { x: 440, cols: 8, dx: 42, dy: 46 };
    for (let j = 0; j < n; j++) {
      if (j < done * 10) { sc.cubes.push({ id: 'c' + j, ...tenPos(j, done, x, 70, s), s, part: 0 }); continue; }
      if (f.shown || t.level > 1) { sc.cubes.push({ id: 'c' + j, ...tenPos(j, tens, x, 70, s), s, part: 1 }); continue; }
      const i = j - done * 10;
      const jx = ((j * 37) % 11) - 5;
      const jy = ((j * 53) % 13) - 6;
      sc.cubes.push({ id: 'c' + j, x: heap.x + (i % heap.cols) * heap.dx + jx, y: 50 + Math.floor(i / heap.cols) * heap.dy + jy, s, part: 1 });
    }
    if (t.level === 2) sc.lids.push({ id: 'l', x: x - 20, y: 50, w: widthOf10(n, s) + 50, h: 300, closed: f.lid && v.step >= 1 });
    if (f.given !== null && t.level !== 2) {
      const g = cap(f.given, 99);
      if (f.tall) base10(sc, 'g', g, x, Math.max(70 + 10 * s, 50 + Math.ceil(n / heap.cols) * heap.dy) + 24, 15, () => 2);
      else base10(sc, 'g', g, t.level === 1 ? 800 : 560, t.level === 1 ? 200 : 70, t.level === 1 ? 13 : s, () => 2);
    }
    if (t.level === 1 && !f.shown) sc.taps.push({ id: 'add', x: 40, y: 90, w: 120, h: 120, icon: 'ten', name: 'Svázat deset kostek' }, { id: 'sub', x: 64, y: 230, w: 72, h: 72, icon: 'minus', name: 'Rozvázat tyč' });
  },

  read(sc, t, v, f) {
    const [n] = t.n;
    const s = 28;
    if (t.input === 'stage') {
      const x = f.docked ? 310 : 330;
      // kolik kterých přidat, stojí nad tlačítky, a když jsou tlačítka jinde, nad kostkami
      const [tx, ux] = f.docked ? [430, 570] : [74, 204];
      for (let i = 0; i < v.v * 10; i++) sc.cubes.push({ id: 't' + i, ...tenPos(i, v.v, x, 60, s), s, part: 0 });
      for (let i = 0; i < v.w; i++) sc.cubes.push({ id: 'u' + i, ...tenPos(v.v * 10 + i, v.v, x, 60, s), s, part: 1 });
      if (f.given !== null) sc.labels.push({ id: 'g', x: x + (v.v * (s + 7) + 60) / 2, y: 384, text: String(f.given), size: 40, part: 2 });
      if (v.plan > 0 && !v.open) {
        sc.labels.push({ id: 'pt', x: tx, y: 46, text: String(Math.floor(n / 10)), size: 38, part: 0 }, { id: 'pu', x: ux, y: 46, text: String(n % 10), size: 38, part: 1 });
      }
      sc.taps.push(
        { id: 'add10', x: 22, y: 64, w: 104, h: 104, icon: 'ten', name: 'Přidat desítku' }, { id: 'sub10', x: 38, y: 184, w: 72, h: 72, icon: 'minus', name: 'Ubrat desítku' },
        { id: 'add', x: 152, y: 64, w: 104, h: 104, icon: 'cube', name: 'Přidat kostku' }, { id: 'sub', x: 168, y: 184, w: 72, h: 72, icon: 'minus', name: 'Ubrat kostku' },
      );
      return;
    }
    const x = f.tall ? mid(widthOf10(n, s)) : 120;
    base10(sc, 'c', n, x, 60, s, (j) => (j < Math.floor(n / 10) * 10 ? 0 : 1));
    if (t.level === 2) sc.lids.push({ id: 'l', x: x - 20, y: 40, w: widthOf10(n, s) + 50, h: 320, closed: f.lid && v.step >= 1 });
    if (f.given !== null && t.level === 3) base10(sc, 'g', cap(f.given, 99), f.tall ? x : 560, f.tall ? 60 + 10 * s + 40 : 60, f.tall ? 18 : s, () => 2);
  },

  tens(sc, t, v, f) { hundred(sc, t, v, f); },
  ones(sc, t, v, f) { hundred(sc, t, v, f); },
  cross(sc, t, v, f) { hundred(sc, t, v, f); },

  equalize(sc, t, v, f) {
    const [k, size] = t.n;
    // na vysoké ploše jsou tlačítka pod sebou, aby zůstala dost velká na prst
    const most = Math.max(size, t.n[3] + 1);
    // pět dvojic tlačítek se na šířku telefonu vedle sebe nevejde
    const five = f.docked && !f.tall && k > 4;
    const s = f.tall ? Math.min(44, 300 / most) : five ? Math.min(44, 190 / most) : f.docked ? Math.min(44, 220 / most) : Math.min(30, 230 / mostOf(t));
    const long = f.tall ? 500 : five ? k * 124 : f.docked ? k * 184 : 900;
    const step = long / k;
    v.arr.forEach((n, i) => {
      const x = mid(long) + step * i + step / 2;
      for (let j = 0; j < n; j++) sc.cubes.push({ id: 'r' + i + '-' + j, x: x - s / 2, y: 230 - (j + 1) * s, s, part: i % 2 ? 1 : 0 });
      const plate = Math.min(124, step - 16);
      sc.slots.push({ id: 'p' + i, x: x - plate / 2, y: 232, w: plate, h: 10 });
      const z = Math.min(100, step - 12);
      if (f.tall) sc.taps.push({ id: '+' + i, x: x - z / 2, y: 258, w: z, h: 90, icon: 'plus', name: 'Přidat do skupiny ' + (i + 1) }, { id: '-' + i, x: x - z / 2, y: 356, w: z, h: 90, icon: 'minus', name: 'Ubrat ze skupiny ' + (i + 1) });
      else if (five) sc.taps.push({ id: '+' + i, x: x - 54, y: 250, w: 108, h: 104, icon: 'plus', name: 'Přidat do skupiny ' + (i + 1) }, { id: '-' + i, x: x - 54, y: 358, w: 108, h: 104, icon: 'minus', name: 'Ubrat ze skupiny ' + (i + 1) });
      else if (f.docked) sc.taps.push({ id: '-' + i, x: x - 90, y: 258, w: 88, h: 88, icon: 'minus', name: 'Ubrat ze skupiny ' + (i + 1) }, { id: '+' + i, x: x + 2, y: 258, w: 88, h: 88, icon: 'plus', name: 'Přidat do skupiny ' + (i + 1) });
      else sc.taps.push({ id: '-' + i, x: x - 80, y: 262, w: 74, h: 74, icon: 'minus', name: 'Ubrat ze skupiny ' + (i + 1) }, { id: '+' + i, x: x + 6, y: 262, w: 74, h: 74, icon: 'plus', name: 'Přidat do skupiny ' + (i + 1) });
    });
    if (f.given !== null || v.plan > 0) sc.slots.push({ id: 'q', x: mid(long), y: 230 - (v.plan > 0 ? size : Math.max(...v.arr)) * s - 3, w: long, h: 5, glow: true });
  },

  times(sc, t, v, f) {
    const [k, m] = t.n;
    const s = Math.min(34, 340 / k);
    if (f.given !== null && t.level !== 2) { scaled(sc, Array.from({ length: k }, () => m), f.given, 110, [], f.tall); return; }
    if (v.plan > 0) { scaled(sc, Array.from({ length: k }, () => m), null, 150, cumul(k, m), f.tall); return; }
    const x = mid(m * s) + (f.docked ? 0 : 60);
    const y = (H - k * (s + 3)) / 2;
    const lidOn = f.lid;
    const count = v.open || t.level === 3 || v.help ? k : t.level === 2 ? (v.step >= 2 ? k : 1) : v.v;
    for (let i = 0; i < count; i++) rod(sc, 'r' + i + '-', x, y + i * (s + 3), s, m, i % 2 ? 1 : 0);
    if (t.level === 2) {
      sc.lids.push({ id: 'l', x: x - 24, y: y - 14, w: m * s + 48, h: k * (s + 3) + 28, closed: lidOn && v.step >= 1 });
      if (v.step >= 2) sc.labels.push(f.tall ? { id: 'k', x: W / 2, y: y - 30, text: k + 'krát', size: 46 } : { id: 'k', x: x - 44, y: H / 2 + 16, text: k + 'krát', size: 46, anchor: 'end' });
    }
    if (t.level === 1) pile(sc, 110, 'rod', 'Přidat tyč', true, 0, m);
  },

  skip(sc, t, v, f) {
    const [k, m] = t.n;
    const max = m === 2 ? 20 : m === 5 ? 50 : 100;
    const labels = v.plan > 0 ? every(m, max).filter((x) => x < k * m) : v.open ? every(m, max) : [0];
    const { u, px } = axis(sc, max, 280, labels, m, f.tall);
    const hops = v.open || t.level > 1 ? k : v.plan > 0 ? k - 1 : v.v;
    for (let i = 0; i < hops; i++) {
      sc.arcs.push({ id: 'h' + i, x1: px(i * m), x2: px((i + 1) * m), y: 220, part: i % 2 ? 1 : 0, text: i === 0 ? String(m) : undefined });
      sc.bars.push({ id: 'r' + i, x: px(i * m) + 1, y: 250, w: m * u - 2, h: 26, part: i % 2 ? 1 : 0 });
    }
    if (f.given !== null) { const g = Math.min(f.given, max); sc.arcs.push({ id: 'g', x1: px(g), x2: px(g), y: 150, part: 2, text: String(f.given) }); }
    if (t.level === 1) { sc.taps.push({ id: 'add', x: 24, y: 24, w: 104, h: 104, icon: 'rod', n: m, name: 'Skočit' }, { id: 'sub', x: 144, y: 40, w: 72, h: 72, icon: 'minus', name: 'Vrátit skok' }); }
  },

  grid(sc, t, v, f) {
    const [r, c] = t.n;
    if (t.input === 'stage') {
      const s = 31;
      const x = 345;
      const y = 44;
      frames100(sc, x, y, s);
      for (let i = 0; i < v.v; i++) for (let j = 0; j < v.w; j++) sc.cubes.push({ id: 'c' + i + '-' + j, x: x + j * s, y: y + i * s, s, part: 0 });
      sc.labels.push({ id: 'er', x: x - 18, y: y + (v.v * s) / 2 + 13, text: String(v.v), size: 38, part: f.given !== null && v.v !== r ? 2 : 0, anchor: 'end' });
      sc.labels.push({ id: 'ec', x: x + (v.w * s) / 2, y: y - 12, text: String(v.w), size: 38, part: f.given !== null && v.w !== c ? 2 : 1 });
      if (v.plan > 0 && !v.open) sc.slots.push({ id: 'q', x: x - 4, y: y - 4, w: c * s + 8, h: r * s + 8, glow: true });
      sc.knob = { kind: 'corner', x: x + v.w * s + 14, y: y + v.v * s + 14, x0: x + 14, ux: s, y0: y + 14, uy: s, minV: 1, maxV: 10, minW: 1, maxW: 10, name: 'Roh obdélníku' };
      return;
    }
    rect(sc, r, c, v, f, t, Math.ceil(r / 2));
  },

  turn(sc, t, v, f) {
    const [r, c] = t.n;
    const s = 38;
    const flip = v.v === 1 || v.open || v.plan > 0 || (t.level === 2 && v.step >= 2);
    const [rr, cc] = flip ? [c, r] : [r, c];
    const x = mid(cc * s);
    const y = (H - rr * s) / 2;
    for (let i = 0; i < r; i++) for (let j = 0; j < c; j++) {
      const [a, b] = flip ? [j, i] : [i, j];
      sc.cubes.push({ id: 'c' + i + '-' + j, x: x + b * s, y: y + a * s, s, part: i % 2 ? 1 : 0 });
    }
    sc.labels.push({ id: 'er', x: x - 40, y: H / 2 + 13, text: String(rr), size: 38, anchor: 'end' }, { id: 'ec', x: W / 2, y: y - 26, text: String(cc), size: 38 });
    if (t.level === 2) sc.lids.push({ id: 'l', x: x - 14, y: y - 14, w: cc * s + 28, h: rr * s + 28, closed: f.lid && v.step >= 1 });
    if (t.level === 1) sc.taps.push({ id: 'turn', x: 60, y: 140, w: 120, h: 120, icon: 'turn', name: 'Otočit obdélník' });
    if (f.given !== null && t.level !== 2) sc.labels.push({ id: 'g', x: f.tall ? W / 2 : 860, y: f.tall ? H / 2 + (Math.max(r, c) * s) / 2 + 46 : H / 2 + 13, text: String(f.given), size: 40, part: 2 });
  },

  gridcut(sc, t, v, f) {
    const [r, c, at] = t.n;
    rect(sc, r, c, v, f, t, at);
  },

  gridShow(sc, t, v, f) {
    const [r, c, at] = t.n;
    rect(sc, r, c, v, f, t, at);
  },

  cutShow(sc, t, v, f) {
    const [n, at] = t.n;
    const s = 60;
    const x = mid(n * s);
    const gap = v.v > 0 && v.v < n ? 18 : 0;
    rod(sc, 'a', x, 170, s, v.v, 0);
    rod(sc, 'a', x + v.v * s + gap, 170, s, n - v.v, 1, v.v);
    if (f.given !== null && f.given > 0) sc.labels.push({ id: 'g', x: x + (f.given * s) / 2, y: 148, text: String(f.given), size: 40, part: 2 });
    if (v.plan > 0 && !v.open) sc.slots.push({ id: 'q', x: x - 5, y: 165, w: at * s + 10, h: s + 10, glow: true });
    sc.knob = { kind: 'knife', x: x + v.v * s + gap / 2, y: 200, x0: x, ux: s, y0: 0, uy: 0, minV: 0, maxV: n, minW: 0, maxW: 0, name: 'Nůž' };
  },

  deal(sc, t, v, f) {
    const [n, k] = t.n;
    const q = n / k;
    const s = 28;
    // na malém displeji jsou talíře užší a kostky na nich ve více řadách
    const perRow = f.docked ? (k < 3 ? 5 : k < 4 ? 3 : 2) : 5;
    const step = f.docked ? perRow * s + 24 : 860 / k;
    const x0 = f.docked ? mid(step * k) : 90;
    const y = f.docked ? 146 + Math.ceil(q / perRow) * s : 292;
    const wide = f.docked ? step - 8 : 160;
    const h = f.docked ? Math.ceil(q / perRow) * s + 22 : 98;
    const each = v.open || v.plan > 0 ? q : f.given !== null && t.level !== 2 ? f.given : t.level === 1 ? v.v : v.step >= 2 ? q : 0;
    const placed = Math.min(n, each * k);
    const seat = (at: number, plate: number) => ({ x: x0 + step * plate + step / 2 - (perRow * s) / 2 + (at % perRow) * s, y: y - Math.floor(at / perRow) * s });
    for (let j = 0; j < n; j++) {
      if (j < placed) {
        sc.cubes.push({ id: 'c' + j, ...seat(Math.floor(j / k), j % k), s, part: 0 });
      } else {
        const i = j - placed;
        sc.cubes.push({ id: 'c' + j, x: (f.docked ? 323 : 300) + (i % 10) * (s + 6) + (i % 10 > 4 ? 14 : 0), y: 30 + Math.floor(i / 10) * (s + 6), s, part: 1 });
      }
    }
    if (f.given !== null && t.level !== 2 && each * k > n) {
      for (let j = n; j < Math.min(each * k, n + 40); j++) {
        const at = Math.floor(j / k);
        if (at < 10) sc.slots.push({ id: 'x' + j, ...seat(at, j % k), w: s, h: s, glow: true });
      }
    }
    for (let i = 0; i < k; i++) {
      const cx = x0 + step * i + step / 2;
      sc.slots.push({ id: 'p' + i, x: cx - wide / 2, y: y + 32, w: wide, h: 12 });
      if (t.level === 2) sc.lids.push({ id: 'l' + i, x: cx - wide / 2, y: y + 32 - h, w: wide, h, closed: f.lid && v.step >= 1 });
    }
    if (t.level === 1) sc.taps.push({ id: 'add', x: 30, y: 24, w: 104, h: 104, icon: 'plate', name: 'Dát každému jednu' }, { id: 'sub', x: 150, y: 40, w: 72, h: 72, icon: 'minus', name: 'Vzít zpátky' });
  },

  chunk(sc, t, v, f) { chunks(sc, t, v, f); },
  rest(sc, t, v, f) { chunks(sc, t, v, f); },

  side(sc, t, v, f) {
    const [n, k] = t.n;
    const q = n / k;
    const s = 31;
    const x = f.tall ? mid(k * s) : 420;
    const y = 54;
    // nepoužité kostky leží vlevo, na vysoké ploše pod obdélníkem
    const [hx, hy] = f.tall ? [mid(300), y + q * s + 40] : [50, 120];
    const rows = t.input === 'stage' ? v.v : f.given !== null && t.level === 3 ? cap(f.given, 10) : q;
    const total = rows * k;
    for (let j = 0; j < Math.max(n, 0); j++) {
      if (j < total) sc.cubes.push({ id: 'c' + j, x: x + (j % k) * s, y: y + Math.floor(j / k) * s, s: s, part: Math.floor(j / k) < 5 ? 0 : 1 });
      else { const i = j - total; sc.cubes.push({ id: 'c' + j, x: hx + (i % 10) * 30 + (i % 10 > 4 ? 8 : 0), y: hy + Math.floor(i / 10) * 30, s: 26, part: 3 }); }
    }
    for (let j = n; j < Math.min(total, 100); j++) sc.slots.push({ id: 'x' + j, x: x + (j % k) * s, y: y + Math.floor(j / k) * s, w: s, h: s, glow: true });
    sc.labels.push({ id: 'ek', x: x + (k * s) / 2, y: 40, text: String(k), size: 38 });
    if (f.given !== null && t.level !== 2) sc.labels.push({ id: 'g', x: x - 24, y: y + (rows * s) / 2 + 13, text: String(f.given), size: 40, part: 2, anchor: 'end' });
    if (t.level === 2) {
      sc.lids.push({ id: 'l', x: x - 12, y: y - 6, w: k * s + 20, h: 320, closed: f.lid, text: String(n) });
      if (f.lid) sc.labels.push({ id: 'n', x: x - 34, y: 220, text: '?', size: 46, anchor: 'end' });
      if (f.given !== null) { if (f.tall) ownRows(sc, f.given, k, 0, x, k * s, y + 330, 200); else ownRows(sc, f.given, k, 0, 40, 280); }
    }
    if (v.plan > 0 && !v.open && q > 5) sc.slots.push({ id: 'q', x: x - 6, y: y - 5, w: k * s + 6, h: 5 * s + 8, glow: true });
    if (t.input === 'stage') sc.knob = { kind: 'knifeH', x: x + k * s + 34, y: y + v.v * s, x0: 0, ux: 0, y0: y, uy: s, minV: 1, maxV: 10, minW: 0, maxW: 0, name: 'Spodní hrana', pull: true };
  },

  family(sc, t, v, f) {
    const [r, c, which] = t.n;
    const s = Math.min(38, 340 / r);
    const x = mid(c * s);
    const y = (H - r * s) / 2 + 14;
    const hideR = which === 3 && !v.open;
    const hideC = which === 2 && !v.open;
    for (let i = 0; i < r; i++) for (let j = 0; j < c; j++) sc.cubes.push({ id: 'c' + i + '-' + j, x: x + j * s, y: y + i * s, s, part: (v.w === 1 && i === 0) || (v.w === 2 && j === 0) ? 1 : 0 });
    sc.labels.push({ id: 'er', x: x - 20, y: H / 2 + 26, text: hideR ? '?' : String(r), size: 40, anchor: 'end' }, { id: 'ec', x: W / 2, y: y - 12, text: hideC ? '?' : String(c), size: 40 });
    if (t.level === 2) sc.lids.push({ id: 'l', x: x - 8, y: y - 6, w: c * s + 16, h: r * s + 14, closed: f.lid && v.step >= 1, text: which === 2 || which === 3 ? String(r * c) : '?' });
    if (f.given !== null && t.level !== 2) sc.labels.push({ id: 'g', x: f.tall ? W / 2 : 880, y: f.tall ? y + r * s + 48 : H / 2 + 20, text: String(f.given), size: 40, part: 2 });
  },
};

/** Po kolika to je u každé skupiny, poslední zůstává otázkou. */
const cumul = (k: number, m: number) => Array.from({ length: k }, (_, i) => (i === k - 1 ? '?' : String((i + 1) * m)));

function frames100(sc: Scene, x: number, y: number, s: number) {
  for (let i = 0; i < 10; i++) for (let j = 0; j < 10; j++) sc.slots.push({ id: 'k' + i + '-' + j, x: x + j * s, y: y + i * s, w: s, h: s });
}

function jump(sc: Scene, t: Task, v: View, f: Flags, dir: 1 | -1) {
  const [a, b] = t.n;
  const goal = a + dir * b;
  const labels = t.level === 1 ? every(5, 20) : [0, 20];
  const { u, px } = axis(sc, 20, 280, labels, t.level === 1 ? 1 : 0, f.tall);
  const left = f.tall ? 250 : 60;
  const z = f.docked ? Math.max(34, u) : 34;
  const at = t.input === 'stage' ? v.v : v.open ? goal : f.given !== null ? cap(f.given, 20) : a;
  const via = dir > 0 ? (a < 10 && goal > 10 ? 10 : null) : a > 10 && goal < 10 ? 10 : null;
  const laid = v.open || v.plan > 1 || (v.plan === 1 && via === null) ? b : v.plan === 1 ? Math.abs(via! - a) : 0;
  for (let i = 0; i < a; i++) sc.cubes.push({ id: 'a' + i, x: px(i), y: 280 - u, s: u, part: dir < 0 && i >= a - laid ? 1 : 0 });
  if (!t.free) sc.labels.push({ id: 'la', x: px(a), y: 364, text: String(a), size: 40, part: 0 });
  if (v.plan > 0) {
    const stop = via ?? goal;
    sc.arcs.push({ id: 'p1', x1: px(a), x2: px(stop), y: 200, part: 1, text: String(Math.abs(stop - a)) });
    if (via !== null && v.plan > 1) sc.arcs.push({ id: 'p2', x1: px(via), x2: px(goal), y: 200, part: 1, text: String(Math.abs(goal - via)) });
  } else if (at !== a) {
    sc.arcs.push({ id: 'j', x1: px(a), x2: px(at), y: 200, part: f.given !== null ? 2 : 1, text: f.given !== null || t.free ? String(Math.abs(at - a)) : v.open ? (dir > 0 ? '+ ' : '− ') + b : undefined });
  }
  if (!t.free) {
    for (let i = 0; i < b; i++) {
      if (dir > 0 && i < laid) sc.cubes.push({ id: 'b' + i, x: px(a + i), y: 280 - u, s: u, part: 1 });
      else if (dir > 0 || laid === 0) sc.cubes.push({ id: 'b' + i, x: left + i * z, y: 30, s: z, part: 1 });
    }
    if (laid === 0 || (dir > 0 && laid < b)) sc.labels.push({ id: 'lb', x: left + b * z + 14, y: 30 + z / 2 + 11, text: (dir > 0 ? '+ ' : '− ') + b, size: 36, part: 1, anchor: 'start' });
  }
  if (v.open) sc.labels.push({ id: 'lg', x: px(goal), y: 364, text: String(goal), size: 40, part: 1 });
  if (t.input === 'stage') sc.knob = { kind: 'figure', x: px(v.v), y: 280 - ((v.v <= a && v.v > 0) || (laid > 0 && dir > 0 && v.v <= a + laid) ? u : 0), x0: px(0), ux: u, y0: 0, uy: 0, minV: 0, maxV: 20, minW: 0, maxW: 0, name: 'Figurka' };
}

function hundred(sc: Scene, t: Task, v: View, f: Flags) {
  const [n, d] = t.n;
  const s = 28;
  const hands = t.level === 1;
  const x = f.tall ? 250 : hands ? 190 : 90;
  const y = 70;
  const goal = n + d;
  // přidané nebo odebrané kostky leží hned vedle, vpravo zbývá místo na odpověď dítěte
  const out = x + (t.level === 2 ? Math.max(widthOf10(n, s), widthOf10(goal, s)) + (f.tall ? 52 : 70) : widthOf10(n, s) + (f.tall ? 16 : 40));
  // jednotky navíc leží v řadách po pěti, na vysoké ploše ve sloupcích po pěti
  const loose = (i: number) => (f.tall ? { x: out + Math.floor(i / 5) * s, y: y + (9 - (i % 5)) * s } : { x: out + (i % 5) * s, y: y + (8 + Math.floor(i / 5)) * s });
  const u = n % 10;
  const k = Math.abs(d);
  const cross = t.mode === 'cross';
  const lidOn = t.level === 2 && f.lid;
  const done = v.open || v.plan >= 2 || (v.plan === 1 && !cross) || (lidOn && v.step >= 2);
  const half = v.plan === 1 && cross;
  /** kolik kostek už dítě přesunulo, celé desítky po tyčích */
  const own = hands && f.given === null ? Math.min(k, v.v * (t.mode === 'tens' ? 10 : 1)) : 0;
  if (d > 0) {
    const arrived = done ? k : half ? 10 - u : own;
    // desítka se sváže, až když je plná
    const tens = Math.floor((n + arrived) / 10);
    // při přičítání celých desítek zůstávají jednotky na konci řady
    const shift = t.mode === 'tens' ? arrived : 0;
    const base = n - u;
    for (let j = 0; j < n; j++) sc.cubes.push({ id: 'a' + j, ...tenPos(j < base ? j : j + shift, tens, x, y, s), s, part: 0 });
    for (let j = 0; j < k; j++) {
      const inside = j < arrived;
      const slot = t.mode === 'tens' ? base + j : n + j;
      const i = j - arrived;
      const p = inside ? tenPos(slot, tens, x, y, s)
        : t.mode === 'tens' ? { x: out + Math.floor(j / 10) * (s + 7), y: y + (9 - (j % 10)) * s }
          : loose(i);
      sc.cubes.push({ id: 'b' + j, ...p, s, part: 1, wait: hands && !inside });
    }
  } else {
    const gone = done ? k : half ? u : own;
    // když jednotky dojdou, jedna tyč se rozváže
    const tens = Math.floor((n - gone) / 10);
    for (let j = 0; j < n; j++) {
      // odebírá se od konce, u celých desítek z tyčí
      const order = t.mode === 'tens' ? (j < n - u ? n - u - 1 - j : 999) : n - 1 - j;
      const taken = order < gone;
      const place = t.mode === 'tens' && j >= n - u ? j - gone : j;
      const p = taken
        ? t.mode === 'tens' ? { x: out + Math.floor(order / 10) * (s + 7), y: y + (order % 10) * s } : loose(order)
        : tenPos(place, tens, x, y, s);
      const next = !taken && order < k;
      sc.cubes.push({ id: 'a' + j, ...p, s, part: taken || (next && !lidOn && t.level !== 2) ? 1 : 0, wait: hands && next });
    }
  }
  if (t.level === 2) sc.lids.push({ id: 'l', x: x - 20, y: y - 20, w: Math.max(widthOf10(n, s), widthOf10(goal, s)) + 60, h: 320, closed: lidOn && v.step >= 1 });
  if (f.given !== null && t.level !== 2) {
    const [gx, gy] = f.tall ? [x + 74, y + 10 * s + 30] : [hands ? 775 : 730, 190];
    base10(sc, 'g', cap(f.given, 99), gx, gy, 16, () => 2);
    sc.labels.push({ id: 'g', x: f.tall ? gx - 14 : gx, y: f.tall ? gy + 92 : 170, text: String(f.given), size: 32, part: 2, anchor: f.tall ? 'end' : 'start' });
  }
  if (hands) {
    const what = t.mode === 'tens' ? 'tyč' : 'kostku';
    sc.taps.push(d > 0
      ? { id: 'add', x: 24, y: 90, w: 104, h: 104, icon: t.mode === 'tens' ? 'ten' : 'cube', part: 1, name: 'Přidat ' + what }
      : { id: 'add', x: 24, y: 90, w: 104, h: 104, icon: 'minus', name: 'Odebrat ' + what });
    sc.taps.push({ id: 'sub', x: 40, y: 210, w: 72, h: 72, icon: d > 0 ? 'minus' : 'plus', name: 'Vrátit ' + what });
  }
}

/** Obdélník s řezem. at = doporučený řez, -1 znamená „deset řad bez jedné“. */
function rect(sc: Scene, r: number, c: number, v: View, f: Flags, t: Task, at: number) {
  const nine = at === -1;
  const own = f.given !== null && t.level !== 2 && t.mode !== 'gridShow';
  // u devíti řad je desátá naznačená od začátku, dokud dítě pracuje s kostkami
  const ten = nine && !v.open && !own && (v.plan > 0 || t.level === 1);
  const rows = ten ? 10 : r;
  const s = Math.min(38, 312 / rows, 360 / c);
  const free = t.mode === 'gridcut' || t.mode === 'gridShow';
  const cut = own ? 0 : ten ? r : v.plan > 0 && t.mode !== 'gridShow' ? at : free && !nine ? v.v : 0;
  const gap = cut > 0 && cut < rows ? 14 : 0;
  const x = mid(c * s);
  const y = (H - rows * s - gap) / 2 + 16;
  const yy = (i: number) => y + i * s + (i >= cut && cut > 0 ? gap : 0);
  if (own) {
    const g = cap(f.given!, 120);
    for (let i = 0; i < r * c; i++) sc.slots.push({ id: 'k' + i, x: x + (i % c) * s, y: y + Math.floor(i / c) * s, w: s, h: s, glow: i >= g });
    for (let i = 0; i < g; i++) {
      const over = i - r * c;
      const p = over < 0 ? { x: x + (i % c) * s, y: y + Math.floor(i / c) * s } : f.tall ? { x: W / 2 - 200 + (over % 20) * 20, y: y + r * s + 30 + Math.floor(over / 20) * 20 } : { x: x + c * s + 110 + (over % 10) * 20, y: 60 + Math.floor(over / 10) * 20 };
      sc.cubes.push({ id: 'g' + i, ...p, s: over < 0 ? s : 18, part: 2 });
    }
  } else {
    for (let i = 0; i < rows; i++) for (let j = 0; j < c; j++) {
      if (i >= r) sc.slots.push({ id: 'n' + j, x: x + j * s, y: yy(i), w: s, h: s, glow: true });
      else sc.cubes.push({ id: 'c' + i + '-' + j, x: x + j * s, y: yy(i), s, part: cut > 0 && i >= cut ? 1 : 0 });
    }
  }
  sc.labels.push({ id: 'ec', x: W / 2, y: y - 12, text: String(c), size: 36 });
  if (cut > 0 && cut < rows) {
    sc.labels.push(
      { id: 'e1', x: x - 22, y: y + (cut * s) / 2 + 12, text: String(cut), size: 36, part: 0, anchor: 'end' },
      { id: 'e2', x: x - 22, y: yy(cut) + ((rows - cut) * s) / 2 + 12, text: String(rows - cut), size: 36, part: 1, anchor: 'end' },
    );
    if (v.plan > 0 && !nine && t.mode !== 'gridShow') {
      sc.labels.push({ id: 'm1', x: x + c * s + 24, y: y + (cut * s) / 2 + 12, text: String(cut * c), size: 36, part: 0, anchor: 'start' });
      if (v.plan > 1) sc.labels.push({ id: 'm2', x: x + c * s + 24, y: yy(cut) + ((rows - cut) * s) / 2 + 12, text: String((rows - cut) * c), size: 36, part: 1, anchor: 'start' });
    }
  } else sc.labels.push({ id: 'e1', x: x - 22, y: H / 2 + 12, text: String(r), size: 36, anchor: 'end' });
  if (t.level === 2 && t.mode !== 'gridShow') {
    const closed = f.lid && v.step >= 1;
    const h1 = (cut > 0 ? cut : rows) * s;
    sc.lids.push({ id: 'l1', x: x - 4, y: y - 4, w: c * s + 8, h: h1 + 8, closed });
    if (cut > 0 && cut < rows) sc.lids.push({ id: 'l2', x: x - 4, y: yy(cut) - 4, w: c * s + 8, h: (rows - cut) * s + 8, closed });
  }
  if (v.plan > 0 && t.mode === 'gridShow' && !v.open) sc.slots.push({ id: 'q', x: x - 5, y: y - 5, w: c * s + 10, h: at * s + 10, glow: true });
  // nůž zůstává i po chybě, jeho pohyb ji smaže
  if (free && !nine && (t.mode === 'gridShow' || (v.plan === 0 && !v.open && (f.given === null || t.level < 3 || v.help)))) {
    sc.knob = { kind: 'knifeH', x: x + c * s + 34, y: y + v.v * s + gap / 2, x0: 0, ux: 0, y0: y, uy: s, minV: 0, maxV: maxV(t), minW: 0, maxW: 0, name: 'Nůž' };
  }}

function chunks(sc: Scene, t: Task, v: View, f: Flags) {
  const [n, k] = t.n;
  const q = Math.floor(n / k);
  if (f.given !== null && t.level !== 2) {
    const g = cap(f.given, 20);
    const long = f.tall ? 480 : 880;
    const u = long / Math.max(n, g * k);
    sc.bars.push({ id: 'w', x: mid(long), y: 110, w: n * u, h: 54, part: 3, text: String(n) });
    for (let i = 0; i < g; i++) sc.bars.push({ id: 'm' + i, x: mid(long) + 1 + i * k * u, y: 180, w: k * u - 2, h: 54, part: 2 });
    return;
  }
  const cut = v.open || v.plan > 0 || t.level > 1 ? q : v.v;
  const heap = n > 50 || !f.tall ? 10 : 5;
  const s = Math.min(34, 330 / Math.max(q, 1) - 3, (f.tall ? 270 : 330) / k);
  const x = f.tall ? 250 + heap * 32 + (heap > 5 ? 8 : 0) + 48 : 560;
  const y = Math.max(40, (H - q * (s + 4)) / 2);
  // zbytek patří k odpovědi, proto se zavřenou krabicí není vidět
  const secret = t.level === 2 && f.lid;
  for (let j = 0; j < n; j++) {
    const g = Math.floor(j / k);
    if (g < cut) sc.cubes.push({ id: 'c' + j, x: x + (j % k) * s, y: y + g * (s + 4), s, part: g % 2 ? 1 : 0 });
    else if (!secret) {
      const i = j - cut * k;
      sc.cubes.push({ id: 'c' + j, x: (f.tall ? 250 : 190) + (i % heap) * 32 + (i % heap > 4 ? 8 : 0), y: y + Math.floor(i / heap) * (f.tall ? 32 : 36), s: 28, part: 3 });
    }
  }
  if (v.plan > 0) for (let i = 0; i < q; i++) sc.labels.push({ id: 'm' + i, x: x - 20, y: y + i * (s + 4) + s * 0.8, text: String((i + 1) * k), size: Math.min(28, s), part: i % 2 ? 1 : 0, anchor: 'end' });
  if (t.level === 2) {
    sc.lids.push({ id: 'l', x: x - 14, y: y - 14, w: k * s + 28, h: q * (s + 4) + 26, closed: f.lid });
    if (f.given !== null) { if (f.tall) ownRows(sc, f.given, k, v.given?.[1] ?? 0, x, k * s, y + q * (s + 4) + 34, 200); else ownRows(sc, f.given, k, v.given?.[1] ?? 0, 50, 280); }
    const size = f.given === null && !f.tall ? 48 : 36;
    if (f.lid) {
      sc.labels.push({ id: 'n', x: x - 34, y: 160, text: n + (n < 5 ? ' kostky' : ' kostek'), size, anchor: 'end' }, { id: 'k', x: x - 34, y: 212, text: 'jedna tyč:', size: 28, anchor: 'end' });
      rod(sc, 'vzor', x - 34 - k * 20, 226, 20, k, 0);
    }
  }
  if (t.level === 1) sc.taps.push({ id: 'add', x: 24, y: 40, w: 104, h: 104, icon: 'rod', n: k, name: 'Oddělit tyč' }, { id: 'sub', x: 40, y: 160, w: 72, h: 72, icon: 'minus', name: 'Vrátit tyč' });
}

/** Které kostky čekají na klepnutí. Dítě sahá spíš na ně než na tlačítko. */
const WAITING: Partial<Record<Mode, (c: Cube, tall: boolean) => boolean>> = {
  bridge: (c, tall) => c.part === 1 && (tall ? c.x > W / 2 + 60 : c.y > 180), minus10: (c) => c.part === 0, bundle: (c) => c.part === 1,
  deal: (c) => c.part === 1, chunk: (c) => c.part === 3, turn: () => true,
};

function hotspot(sc: Scene, t: Task, tall: boolean) {
  const wait = WAITING[t.mode === 'teen' ? 'bridge' : t.mode];
  const cubes = sc.taps.length ? sc.cubes.filter((c) => (wait ? wait(c, tall) : c.wait)) : [];
  if (!cubes.length) return;
  const pad = 14;
  const x = Math.min(...cubes.map((c) => c.x)) - pad;
  const y = Math.min(...cubes.map((c) => c.y)) - pad;
  sc.hot.push({ act: sc.taps[0].id, x, y, w: Math.max(...cubes.map((c) => c.x + c.s)) + pad - x, h: Math.max(...cubes.map((c) => c.y + c.s)) + pad - y });
}

/** Na třetí úrovni zůstává jen zápis, dokud si dítě kostky nepřivolá. */
export const isBare = (t: Task, v: View) =>
  t.level === 3 && t.input !== 'stage' && t.mode !== 'flash' && !v.help && v.given === null && v.plan === 0 && !v.open;

export function layout(t: Task, v: View, look: Look = {}): Scene {
  const sc = emptyScene();
  if (isBare(t, v)) return sc;
  const shown = v.open || v.plan > 0 || v.help;
  LAYOUT[t.mode](sc, t, v, { lid: t.level === 2 && !shown, given: v.given === null ? null : t.mode === 'grid' && t.input === 'stage' ? 0 : v.given[0], shown, tall: look.tall ?? false, docked: (look.docked || look.tall) ?? false });
  hotspot(sc, t, look.tall ?? false);
  // při strategii plochu vede hra, tlačítka by jen cvakala
  if (v.plan > 0 && t.input !== 'stage') sc.taps = sc.hot = [];
  // dokud si dítě ukázku nepustí, je krabice zavřená a má čas číst
  if (v.step < 0) for (const l of sc.lids) l.closed = true;
  return sc;
}

/** Kroky úvodní animace v milisekundách. Po nich dítě odpovídá. */
export function intro(t: Task): number[] {
  if (t.free) return [];
  const l2: Partial<Record<Mode, number[]>> = {
    compare: [1800], cut: [1500], join: [1400, 1100], take: [1500, 900], teen: [1800], pair10: [1700],
    bridge: [1700, 1100], minus10: [1700, 1000], bundle: [2400], read: [2400],
    tens: [2200, 1000], ones: [2200, 1000], cross: [2200, 1000],
    times: [1500, 900], grid: [1900], turn: [1600, 1000], gridcut: [1700], deal: [1200, 900], family: [1500],
  };
  if (t.mode === 'flash') return t.level === 1 ? [] : t.level === 2 ? [1300] : [1300, 700, 1300];
  if (t.mode === 'build') return t.level === 1 ? [] : [t.level === 2 ? 2200 : 1300];
  return t.level === 2 ? l2[t.mode] ?? [] : [];
}
