import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { canDig, moves, over, poured, ROCK, room, trouble, type Die, type From, type Road } from '../model/road';
import { FigureBody, type FigureId } from '../town/Figure';
import { inHole, inPile, place, spadeGrip, spadeLong, stickTouch, type Box } from './place';
import './road.css';

/** Co dělá zvířátko: čeká, drcne do toho, co trčí, vrtí hlavou nad vozíkem, spadne do díry, nebo projede. */
export type Ride = 'wait' | 'bump' | 'shake' | 'fall' | 'pass';
/** Jak dlouho to trvá, než se kostky vrátí na vozík. */
export const RIDE_MS: Record<Ride, number> = { wait: 0, bump: 1900, shake: 1700, fall: 2800, pass: 0 };
/** Než poslední kostka dopadne. */
export const settle = (r: Road): number => 520 + 35 * Math.max(...r.holes.map((h) => h.dice.length));

const FILL = ['var(--a)', 'var(--b)'];
const DARK = ['var(--a-dark)', 'var(--b-dark)'];

/** Kostkáč: modrý má kulaté oči, žlutý hranaté, takže jdou rozeznat i bez barev. */
function Dice({ d, x, y, s, wait, hop, dim }: { d: Die; x: number; y: number; s: number; wait: number; hop: boolean; dim: boolean }) {
  const r = s * 0.16;
  const e = s * 0.13;
  return (
    <g class={dim ? 'die-x dim' : 'die-x'} style={{ transform: 'translateX(' + x + 'px)', transitionDelay: wait + 'ms' }}>
      <g class="die-y" style={{ transform: 'translateY(' + y + 'px)', transitionDelay: wait + 'ms' }}>
        <g class={hop ? 'cube hop' : 'cube'} style={{ '--d': (d.id % 5) * 70 + 'ms' }}>
          <rect x={0.6} y={0.6} width={s - 1.2} height={s - 1.2} rx={r} fill={DARK[d.part]} />
          <rect x={0.6} y={0.6} width={s - 1.2} height={(s - 1.2) * 0.88} rx={r} fill={FILL[d.part]} />
          {[0.31, 0.69].map((k) => (d.part === 0
            ? <g key={k}><circle cx={s * k} cy={s * 0.42} r={e} fill="#fff" /><circle cx={s * k + e * 0.25} cy={s * 0.45} r={e * 0.55} fill="var(--ink)" /></g>
            : <g key={k}><rect x={s * k - e} y={s * 0.42 - e} width={e * 2} height={e * 2} rx={e * 0.3} fill="#fff" /><rect x={s * k - e * 0.3} y={s * 0.42 - e * 0.3} width={e * 1.1} height={e * 1.1} fill="var(--ink)" /></g>))}
        </g>
      </g>
    </g>
  );
}

/** Domek, který se staví: hotová část roste odspodu s každou úlohou. */
function House({ b, built }: { b: Box; built: number }) {
  const art = (
    <g transform={'translate(' + b.x + ' ' + b.y + ') scale(' + b.w / 100 + ')'}>
      <rect x={14} y={42} width={72} height={58} rx={5} fill="#f3e3c8" />
      <path d="M50 4 L95 44 H5 Z" fill="var(--rose)" stroke="var(--rose)" stroke-width={6} stroke-linejoin="round" />
      <rect x={42} y={66} width={18} height={34} rx={4} fill="#9a5b2c" />
      <rect x={22} y={54} width={15} height={15} rx={3} fill="var(--sky-deep)" /><rect x={65} y={54} width={15} height={15} rx={3} fill="var(--sky-deep)" />
    </g>
  );
  return (
    <g aria-hidden="true">
      <clipPath id="house-built"><rect class="house-part" x={b.x - 4} y={b.y - 4} width={b.w + 8} height={b.h + 4} style={{ transform: 'translateY(' + (1 - built) * (b.h + 4) + 'px)' }} /></clipPath>
      <g opacity={0.22}>{art}</g>
      <g clip-path="url(#house-built)">{art}</g>
    </g>
  );
}

const FINGER = 'M0 0 C-7 -2 -10 6 -6 12 L8 44 L-2 40 C-10 38 -14 46 -8 51 L14 72 C20 77 40 76 46 66 C52 54 48 40 44 28 C41 20 32 20 31 27 C28 20 20 20 20 27 L10 4 C8 0 4 -1 0 0 Z';

interface Props {
  /** cesta na začátku úlohy, určuje rozměry */
  start: Road;
  road: Road;
  figure: FigureId;
  ride: Ride;
  /** dítě může hrát */
  live: boolean;
  /** po žuchnutí do díry klepnutí na rýč zasypává; do hlíny pod ním kope vždycky */
  up: boolean;
  /** co má ruka předvést */
  hint: 'dig' | 'lift' | 'pour' | null;
  /** druhý nezdar: správná hloubka nebo hromádka svítí */
  glow: boolean;
  /** hromádky, které už do díry nesedly, zešednou */
  failed: number[];
  /** kolikáté marné klepnutí na vozík, rýč při něm zamává */
  nudge: number;
  /** u děr je napsáno, kolik v nich je */
  counted: boolean;
  /** jaká část domu stojí, 0 až 1 */
  built: number;
  onDig: (depth: number) => void;
  onSend: (from: From) => void;
}

export function RoadPlay({ start, road, figure, ride, live, up: filling, hint, glow, failed, nudge, counted, built, onDig, onSend }: Props) {
  const svg = useRef<SVGSVGElement>(null);
  const [size, setSize] = useState<{ w: number; h: number } | null>(null);
  // jen prst, který kopat začal; hloubka při doteku a o kolik vrstev se od něj posunul
  const drag = useRef<{ id: number; y: number; depth: number; by: number | null } | null>(null);
  // kdo hraje klávesnicí, tomu se po nasypání a po nezdaru vrátí výběr na cestu
  const keyed = useRef(false);
  useEffect(() => {
    if (live && keyed.current && document.activeElement === document.body) svg.current?.querySelector<SVGElement>('.touch')?.focus();
  }, [live, road]);

  useLayoutEffect(() => {
    const e = svg.current;
    if (!e) return;
    const read = () => {
      const w = Math.round(e.getBoundingClientRect().width);
      const h = Math.round(e.getBoundingClientRect().height);
      setSize((s) => (s && s.w === w && s.h === h ? s : { w, h }));
    };
    read();
    const watch = new ResizeObserver(read);
    watch.observe(e);
    return () => watch.disconnect();
  }, []);

  if (!size || size.w < 40 || size.h < 40) return <svg ref={svg} class="road-scene" />;
  const p = place(start, size.w, size.h);
  const c = p.cell;
  const own = road.holes.findIndex((h) => h.own);
  const digging = live && canDig(road);
  // když se mezitím začne sypat, plocha rýče zmizí a zvednutí prstu už nikdo neohlásí
  if (!digging) drag.current = null;
  const at = trouble(road);
  const free = live ? moves(road) : [];
  const waiting = ride === 'bump' || ride === 'shake';

  const down = (e: PointerEvent) => {
    e.preventDefault();
    if (drag.current) return;
    (e.currentTarget as Element).setPointerCapture?.(e.pointerId);
    drag.current = { id: e.pointerId, y: e.clientY, depth: road.holes[own].depth, by: null };
  };
  const slide = (e: PointerEvent) => {
    const d = drag.current;
    if (!d || d.id !== e.pointerId) return;
    const by = Math.round((e.clientY - d.y) / c);
    // prst při klepnutí kousek ujede, to ještě není tah
    if (d.by === null && (!by || Math.abs(e.clientY - d.y) < 12) || d.by === by) return;
    d.by = by;
    onDig(d.depth + by);
  };
  const lift = (e: PointerEvent) => {
    const d = drag.current;
    if (!d || d.id !== e.pointerId) return;
    drag.current = null;
    // pouhé klepnutí je jedna vrstva
    if (d.by !== null) return;
    const soil = e.clientY - svg.current!.getBoundingClientRect().top > p.ground + d.depth * c;
    onDig(d.depth + (filling && !soil ? -1 : 1));
  };
  const keys = (e: KeyboardEvent) => {
    const by = e.key === 'ArrowDown' || e.key === 'ArrowRight' ? 1 : e.key === 'ArrowUp' || e.key === 'ArrowLeft' ? -1 : (e.key === 'Enter' || e.key === ' ') && !e.repeat ? (filling ? -1 : 1) : 0;
    if (!by) return;
    e.preventDefault();
    onDig(road.holes[own].depth + by);
  };
  const touch = (b: Box, name: string, id: string, from: From) => (
    <rect key={id} class="touch" x={b.x} y={b.y} width={b.w} height={b.h} rx={10} role="button" tabindex={0} aria-label={name} data-tap={id}
      onPointerDown={(e) => { e.preventDefault(); onSend(from); }}
      onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); if (!e.repeat) onSend(from); } }} />
  );

  // kudy zvířátko jede, v bodech od místa, kde čeká
  const f = p.figure;
  const mid = f.x + f.w / 2;
  const hx = at < 0 ? mid : p.holes[at] + c / 2;
  const path = {
    '--c': f.w / 2 + 'px',
    '--bump': hx - c / 2 - f.w * 0.42 - mid + 'px',
    '--fall-x': hx - mid + 'px',
    '--fall-y': (at < 0 ? 0 : room(road.holes[at]) * c - c / 2 + f.w / 2) + 'px',
    '--thin': (c * 0.94) / f.w,
    '--home': p.house.x + p.house.w - f.w * 0.95 - f.x + 'px',
  };

  const dice = [
    ...road.piles.flatMap((q, i) => q.map((d, k) => ({ d, k, dim: failed.includes(i), hop: waiting || (!live ? false : road.pick && hint === 'pour'), ...inPile(p, road, i, k) }))),
    ...road.holes.flatMap((h, i) => h.dice.map((d, k) => ({ d, dim: false, k: d.pile < 0 ? 0 : k, hop: waiting && k >= h.depth, ...inHole(p, road, i, k) }))),
  ].sort((x, y) => x.d.id - y.d.id);

  const spade = own < 0 ? null : { x: p.holes[own] + c / 2, y: p.ground + road.holes[own].depth * c };
  const first = free[0];
  const target = !hint ? null
    : hint === 'pour' ? (first && !road.pick ? ('pile' in first ? p.pileTouch[first.pile] : stickTouch(p, road, first.hole)) : null)
    : spade && digging ? { x: spade.x + c * 0.1, y: spade.y - c * 1.6, w: 0, h: 0 } : null;
  const hand = Math.max(0.55, Math.min(0.9, c / 32));
  const long = spadeLong(c);
  const grip = spadeGrip(c);

  return (
    <svg ref={svg} class="road-scene" viewBox={'0 0 ' + p.w + ' ' + p.h} role="group" aria-label="Cesta s dírami" onKeyDown={() => { keyed.current = true; }} onPointerDown={() => { keyed.current = false; }} style={{ '--cell': c + 'px' }}>
      {/* hlína po vrstvách, silnější čára je po pěti, dole skála */}
      <rect x={0} y={p.ground} width={p.w} height={p.h - p.ground} fill="var(--soil)" />
      {Array.from({ length: ROCK - 1 }, (_, i) => <path key={i} class={i === 4 ? 'layer five' : 'layer'} d={'M0 ' + (p.ground + (i + 1) * c) + ' H' + p.w} />)}
      <rect x={0} y={p.ground + ROCK * c} width={p.w} height={p.h - p.ground - ROCK * c} fill="var(--rock)" />
      <rect x={0} y={p.ground - 3} width={p.w} height={c * 0.36 + 3} fill="var(--grass)" />
      <House b={p.house} built={built} />

      {road.holes.map((h, i) => {
        const x = p.holes[i];
        const full = h.depth === ROCK && h.dice.length >= ROCK;
        return (
          <g key={i} class="hole">
            <clipPath id={'hole-' + i}><rect x={x - 2} y={p.ground - 4} width={c + 4} height={ROCK * c + 4} /></clipPath>
            <g clip-path={'url(#hole-' + i + ')'}>
              <rect x={x - 2} y={p.ground - 4} width={c + 4} height={(h.own ? ROCK : h.depth) * c + 4} fill="var(--pit)" />
              {Array.from({ length: h.depth }, (_, k) => <rect key={k} class="bay" x={x + 1.5} y={p.ground + k * c + 1.5} width={c - 3} height={c - 3} rx={c * 0.14} />)}
              {h.own && <g class="plug" style={{ transform: 'translateY(' + h.depth * c + 'px)' }}>
                <rect x={x - 2} y={p.ground} width={c + 4} height={ROCK * c + 4} fill="var(--bare)" />
                {Array.from({ length: ROCK }, (_, k) => <path key={k} class="layer" d={'M' + (x - 2) + ' ' + (p.ground + k * c) + ' h' + (c + 4)} />)}
              </g>}
            </g>
            {glow && h.own && <rect class="glow" x={x - 1} y={p.ground} width={c + 2} height={h.goal * c} rx={4} />}
            {full && <rect class="ten" x={x - 2} y={p.ground - 1} width={c + 4} height={ROCK * c + 2} rx={c * 0.2} />}
          </g>
        );
      })}

      {/* vozík */}
      <g class="cart">
        <rect x={p.cart.x + 2} y={p.bed} width={p.cart.w - 4} height={c * 0.42} rx={c * 0.16} fill="#9a5b2c" />
        <path d={'M' + (p.cart.x + p.cart.w - 4) + ' ' + (p.bed + c * 0.2) + ' h' + c * 0.7} stroke="#9a5b2c" stroke-width={c * 0.16} stroke-linecap="round" />
        {[0.2, 0.8].map((k) => <g key={k}><circle cx={p.cart.x + p.cart.w * k} cy={p.ground - c * 0.4} r={c * 0.4} fill="var(--ink)" /><circle cx={p.cart.x + p.cart.w * k} cy={p.ground - c * 0.4} r={c * 0.14} fill="#f3e3c8" /></g>)}
      </g>
      {glow && road.pick && road.piles.map((q, i) => q.length === room(road.holes[0]) && !poured(road) && (
        <rect key={i} class="glow" x={p.pileTouch[i].x + 1} y={p.bed - Math.ceil(q.length / road.cols) * c - 5} width={p.pileTouch[i].w - 2} height={Math.ceil(q.length / road.cols) * c + 5} rx={8} />
      ))}

      {spade && (
        <g class={'spade' + (canDig(road) ? '' : ' away')} style={{ transform: 'translate(' + spade.x + 'px,' + spade.y + 'px)' }}>
          <g key={nudge} class={nudge ? 'wave' : undefined}>
            <rect x={-long * 0.045} y={-long} width={long * 0.09} height={long * 0.7} rx={2} fill="#b9793a" />
            <g transform={'translate(0 ' + -long + ') scale(' + grip / 26 + ')'}>
              <circle r={26} fill="var(--ink)" />
              <path d="M0 -15 v30 M0 -15 l-7 7 M0 -15 l7 7 M0 15 l-7 -7 M0 15 l7 -7" stroke="#fff" stroke-width={4.5} stroke-linecap="round" fill="none" />
            </g>
            <path d={'M' + -c * 0.38 + ' ' + -long * 0.36 + ' h' + c * 0.76 + ' v' + long * 0.16 + ' Q' + c * 0.38 + ' ' + -long * 0.05 + ' 0 0 Q' + -c * 0.38 + ' ' + -long * 0.05 + ' ' + -c * 0.38 + ' ' + -long * 0.2 + ' Z'} fill="#8fa3bd" stroke="#5f738f" stroke-width={1.5} />
          </g>
        </g>
      )}

      {/* celá desítka na vozíku má stejný rám jako plná díra */}
      {road.cols === 1 && road.piles.map((q, i) => q.length === ROCK && <rect key={i} class="ten still" x={p.piles[i] - 2} y={p.bed - ROCK * c - 1} width={c + 4} height={ROCK * c + 2} rx={c * 0.2} />)}
      {road.pick && road.piles.map((q, i) => q.length > 0 && <text key={i} class="tally still" x={p.piles[i] + (Math.min(q.length, road.cols) * c) / 2} y={p.bed - Math.ceil(q.length / road.cols) * c - c * 0.25} text-anchor="middle" font-size={Math.max(18, c * 0.9)}>{q.length}</text>)}

      {dice.map(({ d, x, y, k, hop, dim }) => <Dice key={d.id} d={d} x={x} y={y} s={c} wait={k * 35} hop={hop && !dim} dim={dim} />)}

      <g style={{ transform: 'translate(' + f.x + 'px,' + f.y + 'px)' }}>
        <g class={'ride ' + ride} style={path}>
          <g transform={'scale(' + f.w / 100 + ')'}><FigureBody id={figure} /></g>
        </g>
      </g>

      {counted && road.holes.map((h, i) => <text key={i} class="tally" x={p.holes[i] + c / 2} y={p.ground - c * 0.45} text-anchor="middle" font-size={Math.max(20, c * 1.1)}>{h.dice.length}</text>)}

      {digging && (
        <rect class="touch dig" x={p.holeTouch[own].x} y={p.holeTouch[own].y} width={p.holeTouch[own].w} height={p.holeTouch[own].h} rx={10}
          role="slider" tabindex={0} aria-label="Rýč: hloubka díry" aria-orientation="vertical" aria-valuemin={0} aria-valuemax={ROCK} aria-valuenow={road.holes[own].depth} data-knob="spade"
          onPointerDown={down} onPointerMove={slide} onPointerUp={lift} onPointerCancel={() => { drag.current = null; }} onKeyDown={keys} />
      )}
      {live && !poured(road) && road.piles.map((q, i) => q.length > 0 && touch(p.pileTouch[i], 'Hromádka na vozíku: ' + q.length, 'pile' + i, { pile: i }))}
      {live && poured(road) && free.map((m) => ('pile' in m
        ? touch(p.pileTouch[m.pile], 'Hromádka na vozíku: ' + road.piles[m.pile].length, 'pile' + m.pile, m)
        : touch(stickTouch(p, road, m.hole), 'Kostky, které trčí: ' + over(road.holes[m.hole]), 'stick' + m.hole, m)))}

      {live && target && (
        <g class={'pointer ' + hint} style={{ '--fx': target.x + target.w / 2 + 'px', '--fy': target.y + target.h / 2 + 'px' }}>
          <path transform={'scale(' + hand + ')'} d={FINGER} fill="#fff" stroke="var(--ink)" stroke-width={4} stroke-linejoin="round" />
        </g>
      )}
    </svg>
  );
}
