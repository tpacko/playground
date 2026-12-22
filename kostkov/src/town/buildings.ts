import type { Voxel, VoxelColor } from './iso';

const CODES: Record<string, VoxelColor> = { a: 'a', b: 'b', r: 'roof', w: 'white', o: 'wood', g: 'glass', l: 'leaf', s: 'stone' };

/** Kvádr od rohu (x, y, z). */
const box = (x: number, y: number, z: number, w: number, d: number, h: number, c: VoxelColor): Voxel[] => {
  const out: Voxel[] = [];
  for (let k = 0; k < h; k++) for (let j = 0; j < d; j++) for (let i = 0; i < w; i++) out.push({ x: x + i, y: y + j, z: z + k, c });
  return out;
};

/** Sloupek odspodu nahoru, každý znak je jedna kostka: 'aab'. */
const col = (x: number, y: number, codes: string, z = 0): Voxel[] =>
  [...codes].flatMap((ch, k) => (ch === '.' ? [] : [{ x, y, z: z + k, c: CODES[ch] }]));

/** Stěna otočená doleva (podél x). Řádky shora dolů, tečka je díra. */
const wallL = (y: number, rows: string[], x = 0): Voxel[] =>
  rows.flatMap((row, r) => [...row].flatMap((ch, i) => (ch === '.' ? [] : [{ x: x + i, y, z: rows.length - 1 - r, c: CODES[ch] }])));

/** Stěna otočená doprava (podél y). Řádky se čtou zleva doprava tak, jak je dítě vidí. */
const wallR = (x: number, rows: string[], y = 2): Voxel[] =>
  rows.flatMap((row, r) => [...row].flatMap((ch, i) => (ch === '.' ? [] : [{ x, y: y - i, z: rows.length - 1 - r, c: CODES[ch] }])));

/** Desítkové pole 2 × 5 nastojato: nejdřív levá pětka, pak pravá. */
const frame = (codes: string): string[] => [4, 3, 2, 1, 0].map((z) => codes[z] + codes[z + 5]);

/** Dlouhá věc na malé parcele: pět míst do L kolem předního rohu, zleva doprava. */
const BEND: readonly [number, number][] = [[0, 2], [1, 2], [2, 2], [2, 1], [2, 0]];
const bend = (codes: string[]): Voxel[] => codes.flatMap((c, i) => col(BEND[i][0], BEND[i][1], c));

const at = (places: [number, number][], codes: string): Voxel[] => places.flatMap(([x, y]) => col(x, y, codes));

const DESIGNS: Record<string, () => Voxel[]> = {
  // 1. Kolik jich vidíš: 5, 10, 7, 10 a 8 kostek a každá je vidět
  '1.1': () => wallL(1, ['.r.', '.w.', 'bob']),
  '1.2': () => bend(['b', 'ba', 'baa', 'ba', 'ba']),
  '1.3': () => wallL(1, ['a.', 'a.', 'a.', 'ab', 'ab']),
  '1.4': () => [...col(0, 2, 'aaaa'), ...col(1, 1, 'bb'), ...col(2, 0, 'aaaa')],
  '1.5': () => wallL(1, ['r.r', 'wgw', 'wow']),

  // 2. Části a celek: modrá a žlutá část dávají jednu věž
  '2.1': () => [...box(0, 0, 0, 2, 2, 4, 'a'), ...box(0, 0, 4, 2, 2, 2, 'b')],
  '2.2': () => wallL(1, ['bbb', 'abb', 'aab', 'aaa', 'aaa']),
  '2.3': () => [...box(0, 0, 0, 1, 2, 3, 'a'), ...box(1, 0, 0, 2, 2, 3, 'b'), ...box(0, 0, 3, 3, 2, 1, 'roof')],
  '2.4': () => [...box(0, 0, 0, 1, 2, 5, 'a'), ...box(1, 0, 0, 1, 2, 2, 'b'), ...box(1, 0, 2, 1, 2, 3, 'glass')],
  '2.5': () => [...box(0, 0, 0, 2, 2, 3, 'a'), ...box(0, 0, 3, 2, 1, 1, 'b'), ...col(0, 2, 'b'), ...col(2, 2, 'b')],

  // 3. Cesta po ose: řada domků, zeď, schody, sešup, most a maják
  '3.1': () => bend(['a', 'w', 'a', 'wbr', 'a']),
  '3.2': () => bend(['aab', 'aab', 'aab', 'aa', 'aa']),
  '3.3': () => [...box(0, 0, 0, 1, 2, 1, 'b'), ...box(1, 0, 0, 1, 2, 1, 'stone'), ...box(1, 0, 1, 1, 2, 1, 'b'), ...box(2, 0, 0, 1, 2, 2, 'stone'), ...box(2, 0, 2, 1, 2, 1, 'b')],
  '3.4': () => bend(['r', 'wr', 'wwr', 'wwwr', 'wwwwr']),
  '3.5': () => bend(['sowr', 'go', 'so', 'go', 'sowr']),
  '3.6': () => [...box(0, 0, 0, 3, 3, 1, 'stone'), ...col(1, 1, 'wrwgr', 1)],

  // 4. Přes desítku: průčelí je desítkové pole, kostky navíc stojí vedle
  '4.1': () => [...box(0, 1, 0, 2, 1, 5, 'white'), ...wallL(2, frame('aaaaaaabbb')), ...box(0, 1, 5, 2, 2, 1, 'roof')],
  '4.2': () => [...box(0, 1, 0, 2, 1, 5, 'white'), ...wallL(2, frame('aaaaaaaaab')), ...box(0, 1, 5, 2, 1, 1, 'roof'), ...col(2, 0, 'bbb')],
  '4.3': () => [...box(0, 0, 0, 2, 2, 5, 'white'), ...wallL(2, frame('aaaaaaaabb')), ...box(0, 0, 5, 2, 2, 1, 'wood'), ...box(2, 0, 0, 1, 3, 1, 'b')],
  '4.4': () => [0, 2].flatMap((x) => [...col(x, 1, 'wwwwwr'), ...col(x, 2, 'aaaaar')]),
  '4.5': () => [...box(1, 1, 0, 1, 2, 5, 'white'), ...wallR(2, frame('aaaaaaaggg')), ...box(1, 1, 5, 2, 2, 1, 'wood')],

  // 5. Desítky a jednotky: 13, 24, 30, 16, 22 a cesta 2, 4, 6, 8, 10
  '5.1': () => [...col(1, 0, 'aaaaaaaaaa'), ...at([[0, 2], [2, 2], [2, 1]], 'b')],
  '5.2': () => [...at([[0, 1], [1, 0]], 'aaaaaaaaaa'), ...at([[0, 2], [1, 2], [2, 2], [2, 1]], 'b')],
  '5.3': () => [...col(0, 2, 'aaaaaaaaaa'), ...col(1, 1, 'bbbbbbbbbb'), ...col(2, 0, 'aaaaaaaaaa')],
  '5.4': () => [...col(0, 0, 'wwwwwwwwww'), ...bend(['b', 'b', 'bb', 'b', 'b'])],
  '5.5': () => [...col(0, 1, 'aaaaaaaaaa'), ...col(1, 0, 'aaaaaaabbb'), ...at([[1, 2], [2, 1]], 'b')],
  '5.6': () => bend(['aa', 'bbbb', 'aaaaaa', 'bbbbbbbb', 'aaaaaaaaar']),

  // 6. Stejné skupiny: 3 × 3, 4 × 3, 5 × 2, 3 × 5 a 2 × 10
  '6.1': () => at([[0, 2], [1, 1], [2, 0]], 'aar'),
  '6.2': () => at([[0, 0], [2, 0], [0, 2], [2, 2]], 'bbb'),
  '6.3': () => at([[0, 0], [2, 0], [1, 1], [0, 2], [2, 2]], 'wr'),
  '6.4': () => at([[0, 2], [1, 1], [2, 0]], 'aaaab'),
  '6.5': () => at([[0, 2], [1, 2], [2, 1], [2, 0]], 'bbbbbr'),

  // 7. Obdélníky: 2 × 3, 2 × 3 otočené na 3 × 2, 4 × 3, 6 × 3 s řezem u pětky, 2 × (4 × 2), 5 × 3 bez sloupce, 3 × 3
  '7.1': () => [...box(0, 1, 0, 3, 1, 2, 'white'), ...wallL(2, ['bbb', 'bbb']), ...box(0, 1, 2, 3, 1, 1, 'roof')],
  '7.2': () => [...wallL(2, ['aaa', 'aaa']), ...wallR(2, ['bb', 'bb', 'bb'], 1)],
  '7.3': () => [...box(0, 1, 0, 3, 1, 4, 'white'), ...wallL(2, ['aaa', 'aaa', 'aaa', 'aaa']), ...box(0, 1, 4, 3, 1, 1, 'roof')],
  '7.4': () => [...box(0, 1, 0, 3, 1, 6, 'white'), ...wallL(2, ['bbb', 'aaa', 'aaa', 'aaa', 'aaa', 'aaa'])],
  '7.5': () => [...box(0, 0, 0, 2, 2, 4, 'white'), ...wallL(2, ['aa', 'aa', 'aa', 'aa']), ...wallR(2, ['bb', 'bb', 'bb', 'bb'], 1), ...box(0, 0, 4, 2, 2, 1, 'roof')],
  '7.6': () => [...box(0, 1, 0, 3, 1, 5, 'white'), ...wallL(2, ['aa', 'aa', 'aa', 'aa', 'aa']), ...box(0, 1, 5, 3, 2, 1, 'wood')],
  '7.7': () => box(0, 0, 0, 3, 3, 3, 'b'),

  // 8. Rozděl to: jeden celek rozdělený na stejné díly
  '8.1': () => [...box(0, 0, 0, 1, 3, 3, 'a'), ...box(2, 0, 0, 1, 3, 3, 'b')],
  '8.2': () => [...box(0, 0, 0, 3, 2, 1, 'a'), ...box(0, 0, 1, 3, 2, 1, 'b'), ...box(0, 0, 2, 3, 2, 1, 'a'), ...box(0, 0, 3, 3, 2, 1, 'b')],
  '8.3': () => [...box(0, 1, 0, 3, 1, 4, 'white'), ...wallL(2, ['aga', 'aga', 'aga', 'aga']), ...box(0, 1, 4, 3, 1, 1, 'roof')],
  '8.4': () => [0, 1, 2, 3].flatMap((i) => [0, 2].flatMap((z) => box(i % 2, i >> 1, z, 1, 1, 2, ((i % 2) + (i >> 1) + z / 2) % 2 ? 'b' : 'a'))),
  '8.5': () => [...box(0, 0, 0, 1, 2, 3, 'a'), ...box(1, 0, 0, 1, 2, 3, 'white'), ...box(2, 0, 0, 1, 2, 3, 'a'), ...col(1, 2, 'b')],
};

export const LESSON_IDS: string[] = Object.keys(DESIGNS);

const cache = new Map<string, Voxel[]>();

/** Stavba k lekci. Neznámé id nemá stavbu, vrátí se prázdná parcela. */
export function building(lessonId: string): Voxel[] {
  let voxels = cache.get(lessonId);
  if (!voxels) {
    voxels = DESIGNS[lessonId]?.() ?? [];
    cache.set(lessonId, voxels);
  }
  return voxels;
}
