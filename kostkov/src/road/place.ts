import { over, ROCK, room, type Road } from '../model/road';

export interface Box { x: number; y: number; w: number; h: number }

/** Rozvržení cesty v bodech displeje. */
export interface Place {
  w: number;
  h: number;
  /** velikost kostky a zároveň vrstvy hlíny */
  cell: number;
  /** výška trávy */
  ground: number;
  /** levý okraj každé díry */
  holes: number[];
  /** levý okraj spodní řady každé hromádky a na čem stojí */
  piles: number[];
  bed: number;
  cart: Box;
  figure: Box;
  house: Box;
  /** dotykové plochy, vždy aspoň 56 × 56 */
  pileTouch: Box[];
  holeTouch: Box[];
}

/** Na nejužších displejích (pod 340 bodů) by se vedle sebe nevešly ani zmenšené kostky. */
const touch = (w: number) => (w < 340 ? 48 : 56);
/** Rýč od špičky k držadlu a poloměr držadla. */
export const spadeLong = (cell: number) => Math.max(54, cell * 3);
export const spadeGrip = (cell: number) => Math.max(12, Math.min(20, cell * 0.5));
const GAP = 4;
/** vozík pod hromádkami, v kostkách */
const BED = 1.15;

/** Nejvyšší sloupec nad trávou, který v úloze může vzniknout. Během úlohy se nemění, plocha proto neposkakuje. */
function tallest(r: Road): number {
  const most = Math.max(...r.piles.map((p) => p.length));
  const stack = Math.ceil(most / r.cols);
  const sticks = Math.max(...r.holes.map((h) => (h.own ? 0 : most - room(h))));
  return Math.max(stack, sticks, 5);
}

/** start = cesta na začátku úlohy, podle ní se měří. */
export function place(start: Road, w: number, h: number): Place {
  const TOUCH = touch(w);
  const up = tallest(start) + BED + (start.pick ? 1.2 : 0.35);
  const { cols } = start;
  const of = (cell: number) => {
    const pile = Math.max(TOUCH + GAP, cols * cell + 12);
    const hole = Math.max(TOUCH + GAP, 2.3 * cell);
    const fixed = start.piles.length * pile + start.holes.length * hole + 8;
    // na úzkém displeji se nejdřív zmenší dům a zvířátko, až potom kostky
    const spare = Math.min(1, Math.max(0, (w - fixed) / (6 * cell)));
    const figure = Math.max(40, Math.min(96, 2.6 * cell * spare));
    const house = Math.max(46, Math.min(150, 3.4 * cell * spare));
    return { pile, hole, figure, house, need: fixed + figure + house };
  };
  let cell = Math.min(46, (h - 6) / (up + ROCK + 0.55));
  while (cell > 9 && of(cell).need > w + 0.1) cell -= 0.5;
  const { pile, hole, figure, house, need } = of(cell);
  const ground = Math.round(h - (ROCK + 0.55) * cell);
  // volné místo se rozdělí mezi vozík, zvířátko, díry a dům, zbytek je louka po stranách
  const gap = Math.max(0, Math.min(1.8 * cell, (w - need) / 3));
  const x0 = (w - need - 3 * gap) / 2 + 4;
  const cartW = start.piles.length * pile;
  const bed = ground - BED * cell;
  const fx = x0 + cartW + gap;
  const hx = fx + figure + gap;
  const box = (mid: number, width: number, top: number): Box => ({ x: mid - (width - GAP) / 2, y: Math.min(top, ground - TOUCH), w: width - GAP, h: ground - Math.min(top, ground - TOUCH) });
  return {
    w, h, cell, ground, bed,
    holes: start.holes.map((_, i) => hx + (i + 0.5) * hole - cell / 2),
    piles: start.piles.map((_, i) => x0 + (i + 0.5) * pile - (cols * cell) / 2),
    cart: { x: x0, y: bed, w: cartW, h: BED * cell },
    figure: { x: fx, y: ground - figure, w: figure, h: figure },
    house: { x: hx + start.holes.length * hole + gap, y: ground - house, w: house, h: house },
    pileTouch: start.piles.map((p, i) => box(x0 + (i + 0.5) * pile, pile, bed - Math.ceil(p.length / cols) * cell)),
    // rýč jde chytit i nahoře za držadlo
    holeTouch: start.holes.map((_, i) => { const top = Math.max(0, ground - spadeLong(cell) - spadeGrip(cell)); return { x: hx + i * hole + GAP / 2, y: top, w: hole - GAP, h: h - top }; }),
  };
}

/** Levý horní roh kostky, která v díře leží i-tá odspodu. */
export const inHole = (p: Place, r: Road, hole: number, i: number) => ({ x: p.holes[hole], y: p.ground + (r.holes[hole].depth - 1 - i) * p.cell });
/** Levý horní roh i-té kostky v hromádce. */
export const inPile = (p: Place, r: Road, pile: number, i: number) => ({ x: p.piles[pile] + (i % r.cols) * p.cell, y: p.bed - (Math.floor(i / r.cols) + 1) * p.cell });
/** Dotyková plocha kostek, které trčí z díry. */
export function stickTouch(p: Place, r: Road, hole: number): Box {
  const t = p.holeTouch[hole];
  const top = Math.min(p.ground - over(r.holes[hole]) * p.cell, p.ground - touch(p.w));
  return { x: t.x, y: top, w: t.w, h: p.ground - top };
}
