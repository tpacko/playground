import { strategy } from '../model/eq';
import { initView, maxV, solvedView } from '../model/tasks';
import type { Task, View } from '../model/types';
import { intro, layout, type Look } from './layout';
import { H, W, type Knob, type Scene, type Tap } from './scene';

/** Velikost kostek zvolená pro tohle zařízení. */
export type Size = 'small' | 'medium' | 'large';
export interface Box { x0: number; y0: number; x1: number; y1: number }

/** Úloha usazená na displeji. Souřadnice kostek se násobí k a posunou o tx, ty; tlačítka v docked jsou už v bodech displeje. hand je zvětšení ukazující ruky. */
export interface Fitted { sc: Scene; docked: Tap[]; view: string; k: number; tx: number; ty: number; hand: number }

const EDGE = 6;
/** Kostka větší než tohle už nic nepřidá a úlohy by se od sebe velikostí moc lišily. */
const MAX_CUBE = 88;

const KNOB: Record<Knob['kind'], [number, number, number, number]> = {
  knife: [-46, -78, 46, 124], knifeH: [-30, -46, 58, 46], figure: [-24, -82, 24, 4], flag: [-10, -106, 60, 10], corner: [-26, -26, 28, 28],
};

/** Obdélník, do kterého se vejde všechno z plochy kromě tlačítek mimo kostky. */
export function extentOf(sc: Scene, taps = true): Box | null {
  const b: Box = { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity };
  const add = (x: number, y: number, w: number, h: number) => { b.x0 = Math.min(b.x0, x); b.y0 = Math.min(b.y0, y); b.x1 = Math.max(b.x1, x + w); b.y1 = Math.max(b.y1, y + h); };
  for (const c of sc.cubes) add(c.x, c.y, c.s, c.s);
  for (const r of [...sc.bars, ...sc.slots]) add(r.x, r.y, r.w, r.h);
  for (const l of sc.lids) add(l.x - 8, l.y, l.w + 16, l.h);
  for (const h of sc.hands) add(h.x, h.y + 10, 208, 220);
  for (const l of sc.labels) {
    const size = l.size ?? 34;
    const w = l.text.length * size * 0.6;
    add(l.x - (l.anchor === 'start' ? 0 : l.anchor === 'end' ? w : w / 2), l.y - size * 0.78, w, size * 0.82);
  }
  for (const a of sc.arcs) {
    const same = a.x1 === a.x2;
    const up = same ? 0 : Math.min(90, 26 + Math.abs(a.x2 - a.x1) * 0.35) * 0.75;
    add(Math.min(a.x1, a.x2) - 12, a.y - up - (a.text ? 44 : 4), Math.abs(a.x2 - a.x1) + 24, up + (a.text ? 44 : 4) + (same ? 96 : 4));
  }
  if (sc.line) add(sc.line.x0 - 24, sc.line.y - 14, sc.line.x1 - sc.line.x0 + 48, sc.line.labels.length ? 62 : 28);
  if (sc.knob) { const [l, t, r, u] = KNOB[sc.knob.kind]; add(sc.knob.x + l, sc.knob.y + t, r - l, u - t); }
  if (taps) for (const t of sc.taps) add(t.x, t.y, t.w, t.h);
  return b.x1 >= b.x0 ? b : null;
}

const union = (a: Box | null, b: Box | null): Box | null => (a && b
  ? { x0: Math.min(a.x0, b.x0), y0: Math.min(a.y0, b.y0), x1: Math.max(a.x1, b.x1), y1: Math.max(a.y1, b.y1) } : a ?? b);

/** Tlačítka u jednotlivých sloupců patří ke kostkám a zůstávají u nich. */
const loose = (t: Tap) => !/^[+-]/.test(t.id);

/** Všechno, co dítě během úlohy uvidí. Plocha se podle toho nastaví jednou a při hraní neposkakuje. */
function looks(t: Task, plan: boolean): View[] {
  const v = initView(t);
  const end = intro(t).length;
  const ready = { ...v, step: end };
  if (plan) return strategy(t).map((_, i) => ({ ...ready, plan: i + 1 }));
  const out: View[] = [{ ...v, step: -1 }, { ...ready, help: true }, solvedView(t, ready)];
  for (let i = 0; i <= end; i++) out.push({ ...v, step: i });
  // u chybějící části a strany je celek vidět, víc kostek než chybí je už přesah a plocha se kvůli němu oddálí
  const top = t.mode === 'missing' || t.mode === 'side' ? t.answer[0] : maxV(t);
  if (t.level === 1 || t.input === 'stage') for (let i = 0; i <= top; i += Math.max(1, Math.floor(top / 20))) out.push({ ...ready, v: i, w: t.mode === 'grid' ? i : t.mode === 'read' ? 9 : ready.w });
  if (t.input === 'stage') out.push({ ...ready, v: top, w: t.mode === 'grid' ? 10 : ready.w, given: [top] });
  return out;
}

const rooms = new WeakMap<Task, Map<string, { box: Box; taps: Tap[]; cube: number }>>();

function roomOf(t: Task, plan: boolean, look: Look) {
  const known = rooms.get(t) ?? rooms.set(t, new Map()).get(t)!;
  const key = plan + '/' + look.tall;
  let room = known.get(key);
  if (!room) {
    let box: Box | null = null;
    let taps: Tap[] = [];
    let cube = 1;
    for (const v of looks(t, plan)) {
      const sc = layout(t, v, look);
      cube = Math.max(cube, ...sc.cubes.map((c) => c.s));
      const own = sc.taps.filter(loose);
      if (own.length) taps = own;
      box = union(box, extentOf({ ...sc, taps: sc.taps.filter((x) => !loose(x)) }));
    }
    room = { box: box ?? { x0: 0, y0: 0, x1: W, y1: H }, taps, cube };
    known.set(key, room);
  }
  return room;
}

/** Tlačítka mimo kostky: na vysoké ploše řada dole, na široké sloupec vlevo. Velikost je v bodech displeje, aby se do nich trefil prst. */
function dock(taps: Tap[], w: number, h: number, tall: boolean): { taps: Tap[]; row: number; col: number } {
  if (!taps.length) return { taps, row: 0, col: 0 };
  const big = Math.max(64, Math.min(104, Math.min(w, h) * 0.19));
  const small = Math.max(58, big * 0.8);
  const size = (t: Tap) => (/^sub/.test(t.id) ? small : big);
  const gap = 12;
  if (tall) {
    let x = (w - taps.reduce((s, t) => s + size(t) + gap, -gap)) / 2;
    return { row: big + 8, col: 0, taps: taps.map((t) => { const z = size(t); const at = { ...t, x, y: h - big / 2 - z / 2 - 2, w: z, h: z }; x += z + gap; return at; }) };
  }
  // čtyři tlačítka (desítky a jednotky) stojí ve dvou sloupcích; na nízké ploše u minihry se pod sebe nevejdou ani dvě
  const rows = taps.length > 1 && h >= big + gap + small ? 2 : 1;
  const cols = Math.ceil(taps.length / rows);
  const y = (h - (rows > 1 ? big + gap + small : big)) / 2;
  return { row: 0, col: cols * (big + gap), taps: taps.map((t, i) => { const z = size(t); return { ...t, x: 2 + Math.floor(i / rows) * (big + gap) + (big - z) / 2, y: rows > 1 ? (i % 2 ? y + big + gap : y) : (h - z) / 2, w: z, h: z }; }) };
}

/** Usadí úlohu na plochu w × h bodů. Bez rozměrů vrátí základní plochu W × H. Kde se jen kouká, tlačítka místo nezabírají (buttons = false). */
export function fit(t: Task, v: View, w: number, h: number, size: Size, buttons = true): Fitted {
  const tall = w > 0 && w / h < 1.5;
  // na šířku tabletu a počítače zůstává základní plocha, telefon na šířku je na ni moc malý
  if (!w || !h || (!tall && size !== 'large' && w >= 800)) {
    // nejmenší tlačítko má 70 dílků a na displeji nesmí klesnout pod 56 bodů
    const m = size === 'small' && w > 0 ? Math.max(1, Math.min(1.33, Math.min(w / W, h / H) / 0.8)) : 1;
    return { sc: layout(t, v), docked: [], view: [(W - W * m) / 2, (H - H * m) / 2, W * m, H * m].join(' '), k: 1, tx: 0, ty: 0, hand: 1 };
  }
  const look = { tall, docked: true };
  const sc = layout(t, v, look);
  const room = roomOf(t, v.plan > 0, look);
  // chybná odpověď může být delší než úloha, pak se plocha oddálí
  const box = union(room.box, extentOf({ ...sc, taps: sc.taps.filter((x) => !loose(x)) }))!;
  const side = dock(buttons ? room.taps : [], w, h, tall);
  const aw = w - side.col - 2 * EDGE;
  const ah = h - side.row - 2 * EDGE;
  const full = Math.min(aw / (box.x1 - box.x0), ah / (box.y1 - box.y0));
  const own = sc.taps.filter(loose);
  // tlačítka u sloupců se zmenšují s kostkami, ale jen dokud se do nich trefí prst
  const finger = Math.max(0, ...sc.taps.filter((x) => !loose(x)).map((x) => 56 / Math.min(x.w, x.h)));
  const k = Math.min(full, Math.max(finger, Math.min(full * (size === 'large' ? 1 : size === 'medium' ? 0.82 : 0.66), MAX_CUBE / room.cube, 2)));
  return {
    sc: { ...sc, taps: sc.taps.filter((x) => !loose(x)) }, view: [0, 0, w, h].join(' '), k,
    docked: own.length ? side.taps : [],
    // ruka má na displeji pořád stejnou velikost, jinak by zakryla, co ukazuje
    hand: own.length ? 0.6 : Math.min(1.2, 0.7 / k),
    tx: side.col + EDGE + aw / 2 - ((box.x0 + box.x1) / 2) * k,
    ty: EDGE + ah / 2 - ((box.y0 + box.y1) / 2) * k,
  };
}
