import type { JSX } from 'preact';
import { building } from './buildings';
import { isoPath, isoPoint, Voxels, type Point3, type Voxel } from './iso';
import './town.css';

export interface Plot { id: string; built: boolean; green: boolean }

type Cell = readonly [i: number, j: number];

/** Strana jednoho dílu trávníku v kostkách; parcela 3 × 3 leží uprostřed. */
const CELL = 5.5;
const LIP = 0.45;
const SLAB = 0.22;
/** Hloubka hlíny pod okrajem po šestinách dílu; kraje jsou stejné, aby roh navazoval. */
const SOIL = [0.7, 0.7, 1.2, 1.2, 0.7, 0.7];
const SOIL_MAX = 1.2;

const height = (voxels: Voxel[]) => voxels.reduce((m, v) => Math.max(m, v.z + 1), 0);

interface Layout { plots: readonly Cell[]; pond?: Cell }

/** Parcely v pořadí lekcí. Sousední lekce leží vedle sebe a nízké první stavby stojí před vysokými. */
function layoutFor(count: number, tall: boolean): Layout {
  // Dvě řady vystřídaně zleva doprava: žádná stavba nezakryje jinou, ani desetipatrová věž.
  if (count === 5) return { plots: [[0, 2], [1, 2], [1, 1], [2, 1], [2, 0]] };
  if (count === 6 && tall) return { plots: [[0, 2], [1, 2], [1, 1], [2, 1], [2, 0], [3, 0]] };
  // Kruh od předního levého dílu proti směru hodin, uprostřed rybník nebo sedmá stavba.
  if (count === 6) return { plots: [[1, 2], [2, 1], [2, 0], [1, 0], [0, 1], [0, 2]], pond: [1, 1] };
  if (count === 7) return { plots: [[1, 2], [2, 1], [2, 0], [1, 0], [0, 1], [0, 2], [1, 1]] };
  const side = Math.max(1, Math.ceil(Math.sqrt(count)));
  return { plots: Array.from({ length: count }, (_, n): Cell => [n % side, Math.floor(n / side)]) };
}

const byDepth = (p: Cell, q: Cell) => p[0] + p[1] - (q[0] + q[1]);

const rect = (x0: number, y0: number, x1: number, y1: number, z = 0): Point3[] => [[x0, y0, z], [x1, y0, z], [x1, y1, z], [x0, y1, z]];

/** Plovoucí trávník složený z dílů 6 × 6. */
function Ground({ cells, s }: { cells: readonly Cell[]; s: number }): JSX.Element {
  const has = (i: number, j: number) => cells.some((c) => c[0] === i && c[1] === j);
  const u = CELL / SOIL.length;
  return (
    <g>
      {[...cells].sort(byDepth).map(([i, j]) => {
        const x = i * CELL, y = j * CELL, X = x + CELL, Y = y + CELL;
        const left = !has(i, j + 1), right = !has(i + 1, j);
        return (
          <g key={`${i}.${j}`}>
            {left && <path fill="#b27c48" d={SOIL.map((h, k) => isoPath([[x + k * u, Y, 0], [x + (k + 1) * u, Y, 0], [x + (k + 1) * u, Y, -LIP - h], [x + k * u, Y, -LIP - h]], s)).join('')} />}
            {right && <path fill="#8a5c31" d={SOIL.map((h, k) => isoPath([[X, y + k * u, 0], [X, y + (k + 1) * u, 0], [X, y + (k + 1) * u, -LIP - h], [X, y + k * u, -LIP - h]], s)).join('')} />}
            {left && <path fill="var(--grass-dark)" d={isoPath([[x, Y, 0], [X, Y, 0], [X, Y, -LIP], [x, Y, -LIP]], s)} />}
            {right && <path fill="var(--grass-deep)" d={isoPath([[X, y, 0], [X, Y, 0], [X, Y, -LIP], [X, y, -LIP]], s)} />}
            <path fill={(i + j) % 2 ? 'var(--grass)' : '#8bd084'} d={isoPath(rect(x, y, X, Y), s)} />
          </g>
        );
      })}
    </g>
  );
}

function Pond({ s }: { s: number }): JSX.Element {
  return (
    <g>
      <path fill="#c9d3e1" d={isoPath(rect(0.6, 0.6, CELL - 0.6, CELL - 0.6), s)} />
      <path fill="#7b8eaa" d={isoPath(rect(1, 1, CELL - 1, CELL - 1), s)} />
      <path fill="var(--sky-deep)" d={isoPath(rect(1.3, 1.3, CELL - 1, CELL - 1), s)} />
      <path fill="var(--plate)" fill-opacity={0.7} d={isoPath(rect(1.8, 2.3, 3.2, 2.55), s) + isoPath(rect(2.6, 3.4, 4, 3.65), s)} />
    </g>
  );
}

const TREES: Voxel[][] = [
  // košatý strom
  [
    { x: 0.5, y: 0.5, z: 0, c: 'wood' },
    ...[1, 2].flatMap((z) => [0, 1].flatMap((x) => [0, 1].map((y): Voxel => ({ x, y, z, c: 'leaf' })))),
    { x: 0.5, y: 0.5, z: 3, c: 'leaf' },
  ],
  // topol
  [{ x: 0, y: 0, z: 0, c: 'wood' }, { x: 0, y: 0, z: 1, c: 'leaf' }, { x: 0, y: 0, z: 2, c: 'leaf' }, { x: 0, y: 0, z: 3, c: 'leaf' }],
  // nízký živý plot, aby nezakryl spodní kostky stavby
  [{ x: 0, y: 0, z: 0, c: 'leaf' }, { x: 1, y: 0, z: 0, c: 'leaf' }],
];

function Tree({ kind, x, y, s }: { kind: number; x: number; y: number; s: number }): JSX.Element {
  const p = isoPoint(x, y, 0, s);
  return <Voxels voxels={TREES[kind]} size={s * 0.56} ox={p.x} oy={p.y} />;
}

/** Jedna parcela; počátek je zadní roh dílu trávníku. */
function PlotArt({ id, built, green, ring, drop, s, variant }: { id: string; built: boolean; green: boolean; ring: boolean; drop: boolean; s: number; variant: number }): JSX.Element {
  const voxels = building(id);
  const w = voxels.reduce((m, v) => Math.max(m, v.x + 1), 0), d = voxels.reduce((m, v) => Math.max(m, v.y + 1), 0);
  const x0 = voxels.reduce((m, v) => Math.min(m, v.x), 3), y0 = voxels.reduce((m, v) => Math.min(m, v.y), 3);
  const at = isoPoint(CELL / 2 - (x0 + w) / 2, CELL / 2 - (y0 + d) / 2, SLAB, s);
  const lo = CELL / 2 - 1.8, hi = CELL / 2 + 1.8;
  const mirror = variant % 2 === 1;
  return (
    <g data-plot={id}>
      <path fill="var(--whole)" d={isoPath([[lo, hi, 0], [hi, hi, 0], [hi, hi, SLAB], [lo, hi, SLAB]], s)} />
      <path fill="#7b8eaa" d={isoPath([[hi, lo, 0], [hi, hi, 0], [hi, hi, SLAB], [hi, lo, SLAB]], s)} />
      <path fill="#dbe3ee" d={isoPath(rect(lo, lo, hi, hi, SLAB), s)} />
      {!built && <path fill="var(--grass-dark)" d={isoPath(rect(lo + 0.5, lo + 0.5, hi - 0.5, hi - 0.5, SLAB), s)} />}
      {ring && <path class="town-ring" d={isoPath(rect(lo - 0.35, lo - 0.35, hi + 0.35, hi + 0.35), s)} />}
      {built && <g class={drop ? 'town-drop' : undefined}><Voxels voxels={voxels} size={s} ox={at.x} oy={at.y} /></g>}
      {green && (
        <>
          <Tree kind={mirror ? 1 : 0} x={0.15} y={mirror ? 4.65 : 4.25} s={s} />
          <Tree kind={mirror ? 0 : 1} x={mirror ? 4.25 : 4.65} y={0.15} s={s} />
          <Tree kind={2} x={3.3} y={4.75} s={s} />
        </>
      )}
    </g>
  );
}

/** Největší kostka a posun, se kterými se výjev i s nejvyšší stavbou vejde do plátna. */
function fit(cells: readonly Cell[], heights: number[], width: number, high: number, pad: number, max: number) {
  const base = cells.map(([i, j]) => ({ x: (i - j) * CELL * (Math.sqrt(3) / 2), y: ((i + j) * CELL) / 2 }));
  const half = CELL * (Math.sqrt(3) / 2);
  const left = Math.min(...base.map((p) => p.x)) - half, right = Math.max(...base.map((p) => p.x)) + half;
  const bottom = Math.max(...base.map((p) => p.y)) + CELL + LIP + SOIL_MAX;
  const top = Math.min(...base.map((p, n) => Math.min(p.y, p.y + CELL / 2 - 1.5 - (heights[n] ?? 0) - SLAB)));
  const s = Math.min(max, (width - 2 * pad) / (right - left), (high - 2 * pad) / (bottom - top));
  return { s, ox: width / 2 - ((left + right) / 2) * s, oy: high / 2 - ((top + bottom) / 2) * s };
}

const move = (x: number, y: number) => `translate(${x.toFixed(2)} ${y.toFixed(2)})`;

export function Island({ plots, highlight, fresh, title }: { plots: Plot[]; highlight?: string; fresh?: string; title: string }): JSX.Element {
  // Rozvržení počítá i s nepostavenými domy, aby se ostrov během stavění neposouval.
  const heights = plots.map((p) => height(building(p.id)));
  const { plots: cells, pond } = layoutFor(plots.length, heights.some((h) => h > 6));
  const ground = pond ? [...cells, pond] : cells;
  const { s, ox, oy } = fit(ground, heights, 360, 260, 6, 15);
  const spot = ([i, j]: Cell) => { const p = isoPoint(i * CELL, j * CELL, 0, s); return move(p.x, p.y); };
  return (
    <svg class="town-island" viewBox="0 0 360 260" role="img" aria-label={title}>
      <g transform={move(ox, oy)}>
        <Ground cells={ground} s={s} />
        {pond && <g transform={spot(pond)}><Pond s={s} /></g>}
        {plots.map((p, n) => ({ p, n, cell: cells[n] })).sort((p, q) => byDepth(p.cell, q.cell)).map(({ p, n, cell }) => (
          <g key={p.id} transform={spot(cell)}>
            <PlotArt id={p.id} built={p.built || p.id === fresh} green={p.green} ring={p.id === highlight} drop={p.id === fresh} s={s} variant={n} />
          </g>
        ))}
      </g>
    </svg>
  );
}

export function SingleBuilding({ id, green = false, drop = false }: { id: string; green?: boolean; drop?: boolean }): JSX.Element {
  const cells: Cell[] = [[0, 0]];
  const { s, ox, oy } = fit(cells, [height(building(id))], 220, 220, 6, 21);
  return (
    <svg class="town-single" viewBox="0 0 220 220" aria-hidden="true">
      <g transform={move(ox, oy)}>
        <Ground cells={cells} s={s} />
        <PlotArt id={id} built green={green} ring={false} drop={drop} s={s} variant={0} />
      </g>
    </svg>
  );
}
