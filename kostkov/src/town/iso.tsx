import type { JSX } from 'preact';

export type VoxelColor = 'a' | 'b' | 'roof' | 'white' | 'wood' | 'glass' | 'leaf' | 'stone';

/** Kostka 1×1×1. x míří doprava dolů, y doleva dolů, z nahoru. */
export interface Voxel { x: number; y: number; z: number; c: VoxelColor }

interface Shade { top: string; left: string; right: string; seam: string }

/** Světlo jde shora zleva: horní stěna je nejsvětlejší, pravá nejtmavší. */
const SHADES: Record<VoxelColor, Shade> = {
  a: { top: 'var(--a-light)', left: 'var(--a)', right: 'var(--a-dark)', seam: '#17337a' },
  b: { top: 'var(--b-light)', left: 'var(--b)', right: 'var(--b-dark)', seam: '#a66a00' },
  roof: { top: '#f58a7b', left: '#e25645', right: '#b83c2f', seam: '#8f2b20' },
  white: { top: '#ffffff', left: '#e8eef7', right: '#c6d2e4', seam: '#8fa1bd' },
  wood: { top: '#dcab74', left: '#bf8950', right: '#966636', seam: '#6f4923' },
  glass: { top: '#d5f4f8', left: '#9fdfe9', right: '#6fc0cf', seam: '#3f93a3' },
  leaf: { top: '#9adb8f', left: 'var(--grass-dark)', right: 'var(--grass-deep)', seam: '#1f4b27' },
  stone: { top: '#c9d3e1', left: 'var(--whole)', right: '#7b8eaa', seam: '#5b6d89' },
};

const COS30 = Math.sqrt(3) / 2;
const round = (n: number) => Math.round(n * 100) / 100;

export function isoPoint(x: number, y: number, z: number, size: number): { x: number; y: number } {
  return { x: round((x - y) * COS30 * size), y: round(((x + y) / 2 - z) * size) };
}

export type Point3 = readonly [x: number, y: number, z: number];

/** Uzavřený mnohoúhelník v prostoru jako atribut d. */
export function isoPath(points: readonly Point3[], size: number): string {
  return `M${points.map(([x, y, z]) => { const p = isoPoint(x, y, z, size); return `${p.x} ${p.y}`; }).join('L')}Z`;
}

const key = (x: number, y: number, z: number) => `${x},${y},${z}`;

/** Kostky odzadu dopředu; ox a oy posunou celou stavbu v jednotkách SVG. */
export function Voxels({ voxels, size, ox = 0, oy = 0 }: { voxels: Voxel[]; size: number; ox?: number; oy?: number }): JSX.Element {
  const taken = new Set(voxels.map((v) => key(v.x, v.y, v.z)));
  const top = voxels.reduce((m, v) => Math.max(m, v.z), 0);
  // Kostka posunutá o (k, k, k) se promítá na totéž místo, takže tu za sebou úplně zakryje.
  const covered = (v: Voxel) => {
    for (let k = 1; v.z + k <= top; k++) if (taken.has(key(v.x + k, v.y + k, v.z + k))) return true;
    return false;
  };
  const faces: JSX.Element[] = [];
  const face = (points: Point3[], fill: string, seam: string) => {
    faces.push(<path key={faces.length} d={isoPath(points, size)} fill={fill} stroke={seam} />);
  };
  for (const v of [...voxels].sort((p, q) => p.x + p.y + p.z - (q.x + q.y + q.z))) {
    if (covered(v)) continue;
    const { x, y, z } = v;
    const s = SHADES[v.c];
    if (!taken.has(key(x, y + 1, z))) face([[x, y + 1, z], [x + 1, y + 1, z], [x + 1, y + 1, z + 1], [x, y + 1, z + 1]], s.left, s.seam);
    if (!taken.has(key(x + 1, y, z))) face([[x + 1, y, z], [x + 1, y + 1, z], [x + 1, y + 1, z + 1], [x + 1, y, z + 1]], s.right, s.seam);
    if (!taken.has(key(x, y, z + 1))) face([[x, y, z + 1], [x + 1, y, z + 1], [x + 1, y + 1, z + 1], [x, y + 1, z + 1]], s.top, s.seam);
  }
  return (
    <g transform={`translate(${round(ox)} ${round(oy)})`} stroke-width={round(size * 0.05)} stroke-opacity={0.45} stroke-linejoin="round">
      {faces}
    </g>
  );
}
