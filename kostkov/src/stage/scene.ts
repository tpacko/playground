/** Popis toho, co je na ploše vidět. Souřadnice jsou v jednotkách plochy W × H. */
export const W = 1000;
export const H = 400;

/** 0 modrá část, 1 žlutá část, 2 odpověď dítěte, 3 celek */
export type Part = 0 | 1 | 2 | 3;

export interface Cube { id: string; x: number; y: number; s: number; part: Part; ghost?: boolean; /** čeká, až na ni dítě klepne */ wait?: boolean }
export interface Bar { id: string; x: number; y: number; w: number; h: number; part: Part; text?: string }
export interface Slot { id: string; x: number; y: number; w: number; h: number; glow?: boolean }
export interface Lid { id: string; x: number; y: number; w: number; h: number; closed: boolean; text?: string }
export interface Label { id: string; x: number; y: number; text: string; size?: number; part?: Part; anchor?: 'start' | 'middle' | 'end' }
export interface Arc { id: string; x1: number; x2: number; y: number; part: Part; text?: string }
export interface Line { x0: number; x1: number; y: number; max: number; tick: number; labels: number[] }
export interface Tap { id: string; x: number; y: number; w: number; h: number; icon: 'cube' | 'rod' | 'ten' | 'minus' | 'plus' | 'turn' | 'plate'; name: string; part?: Part; n?: number }
export interface Knob {
  kind: 'knife' | 'knifeH' | 'figure' | 'flag' | 'corner';
  x: number; y: number;
  /** převod polohy ukazatele na hodnotu */
  x0: number; ux: number; y0: number; uy: number;
  minV: number; maxV: number; minW: number; maxW: number;
  name: string;
  /** táhne se za okraj, neřeže se */
  pull?: boolean;
}
/** Klepnutí přímo na kostky udělá totéž co tlačítko vedle nich. */
export interface Hot { act: string; x: number; y: number; w: number; h: number }
export interface HandPic { id: string; x: number; y: number; up: number }

export interface Scene {
  cubes: Cube[]; bars: Bar[]; slots: Slot[]; lids: Lid[]; labels: Label[]; arcs: Arc[];
  taps: Tap[]; hot: Hot[]; hands: HandPic[]; line: Line | null; knob: Knob | null;
}

export const emptyScene = (): Scene => ({
  cubes: [], bars: [], slots: [], lids: [], labels: [], arcs: [], taps: [], hot: [], hands: [], line: null, knob: null,
});

/** Vodorovná tyč z n kostek. */
export function rod(sc: Scene, id: string, x: number, y: number, s: number, n: number, part: Part, from = 0) {
  for (let i = 0; i < n; i++) sc.cubes.push({ id: id + (from + i), x: x + i * s, y, s, part });
}

/** Místo i-té kostky v rámečcích 5 × 2. Stojí vedle sebe, na vysoké ploše pod sebou. */
export function framePos(i: number, x: number, y: number, s: number, tall = false) {
  const f = Math.floor(i / 10);
  const j = i % 10;
  return { x: x + (tall ? 0 : f * s * 5.6) + (j % 5) * s, y: y + (tall ? f * s * 2.5 : 0) + Math.floor(j / 5) * s };
}

export function frames(sc: Scene, id: string, x: number, y: number, s: number, count: number, glowFrom = 99, tall = false) {
  for (let i = 0; i < count * 10; i++) {
    const p = framePos(i, x, y, s, tall);
    sc.slots.push({ id: id + i, x: p.x, y: p.y, w: s, h: s, glow: i >= glowFrom && i < 10 });
  }
}

const DICE: Record<number, [number, number][]> = {
  1: [[1, 1]], 2: [[0, 0], [2, 2]], 3: [[0, 0], [1, 1], [2, 2]],
  4: [[0, 0], [2, 0], [0, 2], [2, 2]], 5: [[0, 0], [2, 0], [1, 1], [0, 2], [2, 2]],
};

/** Uspořádání množství: 0 kostka, 1 pět a zbytek, 3 dvojice. Vrací pozice v násobcích s, na střed. */
export function arrange(n: number, kind: number): [number, number][] {
  if (kind === 1) return Array.from({ length: n }, (_, i) => [i % 5, Math.floor(i / 5) * 1.25]);
  if (kind === 3) return Array.from({ length: n }, (_, i) => [Math.floor(i / 2) * 1.25, (i % 2) * 1.25]);
  const one = DICE[Math.min(5, n)] ?? [];
  const two = n > 5 ? DICE[n - 5] : [];
  return [...one, ...two.map(([x, y]): [number, number] => [x + 4.2, y])];
}

/** Totéž nastojato: řady a sloupce prohozené, na telefonu se tak vejdou dvě množství vedle sebe. */
export const upright = (ps: [number, number][]): [number, number][] => ps.map(([x, y]) => [y, x]);

export const extent = (ps: [number, number][]) => ({
  w: Math.max(...ps.map((p) => p[0])) + 1,
  h: Math.max(...ps.map((p) => p[1])) + 1,
});
