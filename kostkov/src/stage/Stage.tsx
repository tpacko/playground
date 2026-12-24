import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import type { Task, View } from '../model/types';
import { fit as fitTo, type Size } from './fit';
import type { Cube, Knob, Tap } from './scene';
import { cubeSize } from './size';
import './stage.css';

const FILL = ['var(--a)', 'var(--b)', '#fff', 'var(--whole)'];
const DARK = ['var(--a-dark)', 'var(--b-dark)', 'var(--ink)', '#7f93ae'];
const LIGHT = ['var(--a-light)', 'var(--b-light)', '#fff', '#c3cfdf'];
const TEXT = ['var(--a)', '#8a5a00', 'var(--ink)', 'var(--ink)'];

function Block({ c }: { c: Cube }) {
  const s = c.s;
  const r = s * 0.16;
  const own = c.part === 2;
  return (
    <g class="cube" style={{ transform: 'translate(' + c.x + 'px,' + c.y + 'px)' }}>
      <rect x={0.8} y={0.8} width={s - 1.6} height={s - 1.6} rx={r} fill={own ? '#fff' : DARK[c.part]} stroke={own ? 'var(--ink)' : 'none'} stroke-width={own ? Math.max(1.5, s * 0.06) : 0} stroke-dasharray={own ? s * 0.16 + ' ' + s * 0.1 : undefined} />
      {!own && <rect x={0.8} y={0.8} width={s - 1.6} height={(s - 1.6) * 0.88} rx={r} fill={FILL[c.part]} />}
      {c.part === 0 && s > 11 && <circle cx={s / 2} cy={s * 0.45} r={s * 0.2} fill={LIGHT[0]} />}
      {c.part === 1 && s > 11 && <rect x={s * 0.28} y={s * 0.24} width={s * 0.44} height={s * 0.44} rx={s * 0.06} fill="none" stroke={DARK[1]} stroke-width={s * 0.09} />}
    </g>
  );
}

function Hand({ x, y, up }: { x: number; y: number; up: number }) {
  const heights = [118, 138, 128, 104];
  return (
    <g style={{ transform: 'translate(' + x + 'px,' + y + 'px)' }} class="hand">
      {heights.map((h, i) => {
        const on = i < up;
        const hh = on ? h : 34;
        return <rect key={i} x={i * 46} y={150 - hh} width={40} height={hh + 30} rx={20} fill={on ? '#f3b48b' : '#d9966c'} />;
      })}
      <rect x={0} y={132} width={178} height={96} rx={34} fill="#f3b48b" />
      {up === 5
        ? <rect x={168} y={108} width={40} height={96} rx={20} fill="#f3b48b" transform="rotate(38 172 190)" />
        : <rect x={92} y={158} width={84} height={34} rx={17} fill="#d9966c" />}
    </g>
  );
}

function TapIcon({ t }: { t: Tap }) {
  const cx = t.x + t.w / 2;
  const cy = t.y + t.h / 2;
  const u = Math.min(t.w, t.h);
  if (t.icon === 'minus' || t.icon === 'plus') {
    return (
      <g fill="var(--ink)">
        <rect x={cx - u * 0.22} y={cy - u * 0.05} width={u * 0.44} height={u * 0.1} rx={u * 0.05} />
        {t.icon === 'plus' && <rect x={cx - u * 0.05} y={cy - u * 0.22} width={u * 0.1} height={u * 0.44} rx={u * 0.05} />}
      </g>
    );
  }
  if (t.icon === 'cube') return <Block c={{ id: 'i', x: cx - u * 0.25, y: cy - u * 0.25, s: u * 0.5, part: t.part ?? 1 }} />;
  if (t.icon === 'rod' || t.icon === 'ten') {
    const n = t.n ?? 10;
    const a = Math.min(u * 0.22, (u * 0.8) / n);
    return <g>{Array.from({ length: n }, (_, i) => {
      const along = (i - n / 2) * a;
      return <Block key={i} c={{ id: 'i' + i, x: t.icon === 'ten' ? cx - a / 2 : cx + along, y: t.icon === 'ten' ? cy - 3 + along : cy - 3 - a / 2, s: a, part: t.part ?? 0 }} />;
    })}</g>;
  }
  if (t.icon === 'plate') {
    return (
      <g>
        <Block c={{ id: 'p', x: cx - u * 0.14, y: cy - u * 0.28, s: u * 0.28, part: 0 }} />
        <rect x={cx - u * 0.34} y={cy + u * 0.12} width={u * 0.68} height={u * 0.1} rx={u * 0.05} fill="var(--ink)" />
      </g>
    );
  }
  const r = u * 0.24;
  const top = cy - r;
  return (
    <g>
      <path d={'M' + (cx + r) + ' ' + cy + ' A' + r + ' ' + r + ' 0 1 1 ' + cx + ' ' + top} fill="none" stroke="var(--ink)" stroke-width={u * 0.08} stroke-linecap="round" />
      <path d={'M' + cx + ' ' + (top - u * 0.13) + ' L' + (cx + u * 0.19) + ' ' + top + ' L' + cx + ' ' + (top + u * 0.13) + ' Z'} fill="var(--ink)" />
    </g>
  );
}

/** Nůž v kolečku, šipky vedle říkají, kam jde posunout. */
const Knife = () => (
  <g>
    <circle r={30} fill="var(--ink)" />
    <g transform="rotate(20)">
      <path d="M-7 5 V-22 Q8 -17 8 5 Z" fill="#fff" />
      <rect x={-7} y={4} width={10} height={19} rx={4} fill="var(--b)" />
    </g>
    <path d="M-40 -9 l-9 9 l9 9 M40 -9 l9 9 l-9 9" stroke="var(--ink)" stroke-width={5} stroke-linecap="round" stroke-linejoin="round" fill="none" />
  </g>
);

function KnobPic({ k }: { k: Knob }) {
  switch (k.kind) {
    case 'knife': return (
      <g>
        <path d="M0 -78 V78" stroke="var(--ink)" stroke-width={5} stroke-linecap="round" stroke-dasharray="2 12" />
        <g transform="translate(0 92)"><Knife /></g>
      </g>
    );
    case 'knifeH': return (
      <g>
        {k.pull
          ? <><circle cx={26} r={30} fill="var(--ink)" /><path d="M26 -15 v30 M26 -15 l-7 7 M26 -15 l7 7 M26 15 l-7 -7 M26 15 l7 -7" stroke="#fff" stroke-width={4.5} stroke-linecap="round" fill="none" /></>
          : <g transform="translate(26 0) rotate(-90)"><Knife /></g>}
        <path d="M-6 0 H-28" stroke="var(--ink)" stroke-width={5} stroke-linecap="round" />
      </g>
    );
    case 'figure': return (
      <g>
        <ellipse cy={-3} rx={24} ry={6} fill="rgb(23 38 77 / 0.2)" />
        <path d="M-20 -4 L-13 -46 H13 L20 -4 Z" fill="var(--rose)" />
        <circle cy={-60} r={20} fill="var(--rose)" />
        <circle cx={-7} cy={-62} r={3.4} fill="#fff" /><circle cx={7} cy={-62} r={3.4} fill="#fff" />
      </g>
    );
    case 'flag': return (
      <g>
        <path d="M0 0 V-104" stroke="var(--ink)" stroke-width={7} stroke-linecap="round" />
        <path d="M2 -104 L58 -84 L2 -62 Z" fill="var(--rose)" />
        <circle r={9} fill="var(--ink)" />
      </g>
    );
    case 'corner': return (
      <g>
        <circle r={26} fill="var(--ink)" />
        <path d="M-10 -10 L10 10 M10 10 h-10 M10 10 v-10 M-10 -10 h10 M-10 -10 v10" stroke="#fff" stroke-width={4.5} stroke-linecap="round" fill="none" />
      </g>
    );
  }
}

interface Props {
  task: Task;
  view: View;
  /** dítě může hrát */
  live: boolean;
  /** ukázat ruku, která předvede tah */
  demo: boolean;
  onTap?: (id: string) => void;
  onMove?: (v: number, w: number) => void;
  onRelease?: () => void;
  label?: string;
  /** vyplnit místo, které na displeji zbývá; jinak se kreslí celá základní plocha */
  fit?: boolean;
  size?: Size;
}

const clamp = (n: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, n));

/** Střídání barev jde poznat i podle tvaru uvnitř kostky, ne jen podle barvy. */
export function Stage({ task, view, live, demo, onTap, onMove, onRelease, label, fit = false, size }: Props) {
  const svg = useRef<SVGSVGElement>(null);
  const world = useRef<SVGGElement>(null);
  const [room, setRoom] = useState<{ w: number; h: number } | null>(null);
  // jen prst, který tažení začal; dlaň na kraji plochy nesmí nic posunout
  const drag = useRef<number | null>(null);
  const { sc, docked, view: box, k: zoom, tx, ty, hand } = fitTo(task, view, room?.w ?? 0, room?.h ?? 0, size ?? cubeSize(), live || !!onTap);
  const k = sc.knob;

  // rozměr se zjistí ještě před prvním vykreslením, kostky proto nepřilétají z jiného uspořádání
  useLayoutEffect(() => {
    const e = svg.current;
    if (!fit || !e) return;
    const read = () => {
      const w = Math.round(e.clientWidth || e.getBoundingClientRect().width);
      const h = Math.round(e.clientHeight || e.getBoundingClientRect().height);
      setRoom((r) => (r && r.w === w && r.h === h ? r : { w, h }));
    };
    read();
    const watch = new ResizeObserver(read);
    watch.observe(e);
    return () => watch.disconnect();
  }, [fit]);

  useEffect(() => { drag.current = null; }, [task]);

  const move = (e: PointerEvent) => {
    if (!k || !world.current) return;
    const m = world.current.getScreenCTM();
    if (!m) return;
    const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(m.inverse());
    const byX = k.ux ? Math.round((p.x - k.x0) / k.ux) : 0;
    const byY = k.uy ? Math.round((p.y - k.y0) / k.uy) : 0;
    if (k.kind === 'corner') onMove?.(clamp(byY, k.minV, k.maxV), clamp(byX, k.minW, k.maxW));
    else onMove?.(clamp(k.ux ? byX : byY, k.minV, k.maxV), 0);
  };
  const keys = (e: KeyboardEvent) => {
    if (!live || !k) return;
    const dx = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
    const dy = e.key === 'ArrowDown' ? 1 : e.key === 'ArrowUp' ? -1 : 0;
    if (!dx && !dy) return;
    e.preventDefault();
    if (k.kind === 'corner') onMove?.(clamp(view.v + dy, k.minV, k.maxV), clamp(view.w + dx, k.minW, k.maxW));
    else onMove?.(clamp(view.v + (dx || dy), k.minV, k.maxV), 0);
    onRelease?.();
  };

  const first = docked[0] ?? sc.taps[0];
  const knobY = k ? (k.kind === 'knife' ? 92 : k.kind === 'figure' ? -34 : k.kind === 'flag' ? -84 : 0) : 0;

  const tap = (t: Tap) => (
    <g key={t.id} class="tap" role="button" tabindex={0} aria-label={t.name} data-tap={t.id}
      onPointerDown={(e) => { e.preventDefault(); onTap?.(t.id); }}
      onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onTap?.(t.id); } }}>
      <rect class="tap-side" x={t.x} y={t.y + 5} width={t.w} height={t.h - 5} rx={t.w * 0.22} />
      <g class="tap-top"><rect x={t.x} y={t.y} width={t.w} height={t.h - 6} rx={t.w * 0.22} /><TapIcon t={t} /></g>
    </g>
  );
  // ruka, která předvádí tah, je u tlačítka mimo kostky v bodech displeje, jinak mezi kostkami
  const finger = demo && live && (k || first) && (
    <g class={k ? (k.uy && !k.ux ? 'finger down' : 'finger along') : 'finger press'}
      style={{ '--fx': (k ? k.x + (k.kind === 'knifeH' ? 26 : 0) : first.x + first.w / 2) + 'px', '--fy': (k ? k.y + knobY : first.y + first.h / 2) + 'px' }}>
      <path transform={'scale(' + hand + ')'} d="M0 0 C-7 -2 -10 6 -6 12 L8 44 L-2 40 C-10 38 -14 46 -8 51 L14 72 C20 77 40 76 46 66 C52 54 48 40 44 28 C41 20 32 20 31 27 C28 20 20 20 20 27 L10 4 C8 0 4 -1 0 0 Z" fill="#fff" stroke="var(--ink)" stroke-width={4} stroke-linejoin="round" />
    </g>
  );

  if (fit && !room) return <svg ref={svg} class="stage" />;
  return (
    <svg ref={svg} class="stage" viewBox={box} role="group" aria-label={label ?? 'Pracovní plocha'}
      onPointerMove={(e) => { if (drag.current === e.pointerId) move(e); }}
      onPointerUp={(e) => { if (drag.current === e.pointerId) { drag.current = null; onRelease?.(); } }}
      onPointerCancel={(e) => { if (drag.current === e.pointerId) drag.current = null; }}>
      <g ref={world} class="world" style={{ transform: 'translate(' + tx + 'px,' + ty + 'px) scale(' + zoom + ')' }}>
        {sc.slots.map((s) => <rect key={s.id} class={s.glow ? 'slot glow' : 'slot'} x={s.x + 1} y={s.y + 1} width={Math.max(1, s.w - 2)} height={Math.max(1, s.h - 2)} rx={Math.min(8, s.w * 0.14, s.h * 0.4)} />)}
        {sc.line && (
          <g class="axis">
            <path d={'M' + (sc.line.x0 - 14) + ' ' + sc.line.y + ' H' + (sc.line.x1 + 14)} />
            {sc.line.tick > 0 && Array.from({ length: Math.floor(sc.line.max / sc.line.tick) + 1 }, (_, i) => {
              const l = sc.line!;
              const x = l.x0 + ((l.x1 - l.x0) * i * l.tick) / l.max;
              const big = (i * l.tick) % 5 === 0;
              return <path key={i} d={'M' + x + ' ' + (l.y - (big ? 14 : 8)) + ' V' + (l.y + (big ? 14 : 8))} />;
            })}
            {sc.line.labels.map((n) => {
              const l = sc.line!;
              const x = l.x0 + ((l.x1 - l.x0) * n) / l.max;
              return <g key={'n' + n}><path d={'M' + x + ' ' + (l.y - 14) + ' V' + (l.y + 14)} /><text x={x} y={l.y + 44} class="num axis-num" text-anchor="middle">{n}</text></g>;
            })}
          </g>
        )}
        {sc.bars.map((b) => (
          <g key={b.id} class="bar">
            <rect x={b.x} y={b.y} width={b.w} height={b.h} rx={Math.min(10, b.w / 3)} fill={FILL[b.part]} stroke={b.part === 2 ? 'var(--ink)' : 'none'} stroke-width={b.part === 2 ? 3 : 0} stroke-dasharray={b.part === 2 ? '9 6' : undefined} />
            {b.text && <text x={b.x + b.w / 2} y={b.y + b.h / 2 + 10} class="num" text-anchor="middle" font-size={Math.min(30, b.w * 0.6)} fill={b.part === 0 ? '#fff' : 'var(--ink)'}>{b.text}</text>}
          </g>
        ))}
        {sc.hands.map((h) => <Hand key={h.id} {...h} />)}
        {sc.cubes.map((c) => <Block key={c.id} c={c} />)}
        {sc.arcs.map((a) => {
          const same = a.x1 === a.x2;
          const h = same ? 0 : Math.min(90, 26 + Math.abs(a.x2 - a.x1) * 0.35);
          const mx = (a.x1 + a.x2) / 2;
          const color = a.part === 2 ? 'var(--ink)' : a.part === 0 ? 'var(--a)' : 'var(--b-dark)';
          return (
            <g key={a.id}>
              {same
                ? <path d={'M' + a.x1 + ' ' + a.y + ' V' + (a.y + 96) + ' m-9 -12 l9 12 l9 -12'} stroke={color} class="arc" />
                : <path d={'M' + a.x1 + ' ' + a.y + ' Q' + mx + ' ' + (a.y - h * 1.5) + ' ' + a.x2 + ' ' + a.y + ' m' + (a.x2 > a.x1 ? '-12 -9' : '12 -9') + ' L' + a.x2 + ' ' + a.y + ' l' + (a.x2 > a.x1 ? '3 -15' : '-3 -15')} stroke={color} class="arc" />}
              {a.text && <text x={mx} y={a.y - (same ? 14 : h * 0.75 + 14)} class="num" text-anchor="middle" font-size={34} fill={color}>{a.text}</text>}
            </g>
          );
        })}
        {sc.lids.map((l) => (
          <g key={l.id} class={l.closed ? 'lid closed' : 'lid'} aria-hidden={!l.closed}>
            <rect x={l.x} y={l.y} width={l.w} height={l.h} rx={14} fill="var(--box)" />
            <rect x={l.x - 8} y={l.y} width={l.w + 16} height={Math.min(26, l.h * 0.28)} rx={10} fill="var(--box-dark)" />
            <text x={l.x + l.w / 2} y={l.y + l.h / 2 + Math.min(60, l.h * 0.5) * 0.45} class="num" text-anchor="middle" font-size={Math.min(60, l.h * 0.5, l.w * 0.6)} fill="#fff">{l.text ?? '?'}</text>
          </g>
        ))}
        {sc.labels.map((l) => <text key={l.id} x={l.x} y={l.y} class="num" font-size={l.size ?? 34} text-anchor={l.anchor ?? 'middle'} fill={TEXT[l.part ?? 3]}>{l.text}</text>)}
        {live && sc.hot.map((z) => <rect key={z.act} class="hot" data-hot={z.act} x={z.x} y={z.y} width={z.w} height={z.h} fill="transparent" onPointerDown={(e) => { e.preventDefault(); onTap?.(z.act); }} />)}
        {live && sc.taps.map(tap)}
        {k && !live && (k.kind === 'figure' || k.kind === 'flag') && <g style={{ transform: 'translate(' + k.x + 'px,' + k.y + 'px)' }}><KnobPic k={k} /></g>}
        {k && live && (
          <g class={'knob ' + k.kind} role="slider" tabindex={0} aria-label={k.name} aria-valuemin={k.minV} aria-valuemax={k.maxV} aria-valuenow={view.v}
            style={{ transform: 'translate(' + k.x + 'px,' + k.y + 'px)' }} data-knob={k.kind}
            onKeyDown={keys}
            onPointerDown={(e) => {
              e.preventDefault();
              if (drag.current !== null) return;
              drag.current = e.pointerId;
              try { svg.current?.setPointerCapture(e.pointerId); } catch { /* ukazatel už skončil */ }
            }}>
            <circle cx={k.kind === 'knifeH' ? 26 : 0} cy={knobY} r={Math.max(52, 30 / zoom)} fill="transparent" />
            <KnobPic k={k} />
          </g>
        )}
        {(k || !docked.length) && finger}
      </g>
      {live && docked.map(tap)}
      {!k && docked.length > 0 && finger}
    </svg>
  );
}
