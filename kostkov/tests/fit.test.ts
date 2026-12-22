import { describe, expect, it } from 'vitest';
import { LESSONS } from '../src/content/chapters';
import { strategy } from '../src/model/eq';
import { initView, makeTask, maxV, solvedView } from '../src/model/tasks';
import type { Level, Task, View } from '../src/model/types';
import { extentOf, fit, type Fitted, type Size } from '../src/stage/fit';
import { intro, layout } from '../src/stage/layout';
import { seeded } from './util';

const rng = seeded(11);
const TASKS: Task[] = LESSONS.flatMap((l) => ([1, 2, 3] as Level[]).flatMap((level) => Array.from({ length: 12 }, (_, i) => makeTask(l.gen(rng, level, i % 6), level, l.skill, l.id))));
const where = (t: Task) => t.lesson + ' ' + t.mode + ' ' + t.n.join(',') + ' L' + t.level;

/** Pracovní plochy telefonu nastojato a na šířku a tabletu nastojato. */
const TALL = [[377, 467], [377, 384], [344, 300], [780, 640]];
const WIDE = [[503, 249], [503, 217], [400, 240]];
const ROOMS = [...TALL, ...WIDE];

/** Stavy, které dítě uvidí, když nedělá chyby. */
function calm(t: Task): View[] {
  const v = initView(t);
  const end = intro(t).length;
  const ready = { ...v, step: end };
  return [...Array.from({ length: end + 1 }, (_, i) => ({ ...v, step: i })), { ...ready, help: true }, solvedView(t, ready)];
}
const wrong = (t: Task): View[] => {
  const v = { ...initView(t), step: intro(t).length };
  const out: View[] = [];
  if (t.input === 'pad') out.push({ ...v, given: t.answer.length > 1 ? [t.answer[0] + 3, 1] : [t.answer[0] + 3] }, { ...v, given: t.answer.length > 1 ? [99, 1] : [99] });
  if (t.input === 'stage') out.push({ ...v, v: maxV(t), given: [maxV(t)] });
  return out;
};
const plans = (t: Task): View[] => strategy(t).map((_, i) => ({ ...initView(t), step: intro(t).length, plan: i + 1 }));

const place = (f: Fitted) => {
  const b = extentOf(f.sc);
  return b && { x0: b.x0 * f.k + f.tx, y0: b.y0 * f.k + f.ty, x1: b.x1 * f.k + f.tx, y1: b.y1 * f.k + f.ty };
};
const fitted = (f: Fitted, w: number, h: number) => f.view === [0, 0, w, h].join(' ');

describe('plocha podle displeje', () => {
  it('všechno je vidět celé a nic neleží pod tlačítky', () => {
    const bad = new Map<string, string>();
    for (const [w, h] of ROOMS) for (const size of ['large', 'medium', 'small'] as Size[]) for (const t of TASKS) for (const v of [...calm(t), ...wrong(t), ...plans(t)]) {
      const f = fit(t, v, w, h, size);
      if (!fitted(f, w, h)) continue;
      const b = place(f);
      if (!b) continue;
      const at = where(t) + ' ' + w + '×' + h;
      if (!Number.isFinite(b.x0 + b.y0 + b.x1 + b.y1)) bad.set(t.mode + ' číslo', at);
      if (b.x0 < 0 || b.y0 < 0 || b.x1 > w + 0.5 || b.y1 > h + 0.5) bad.set(t.mode + ' přes okraj', at);
      for (const d of f.docked) {
        if (d.x < 0 || d.y < 0 || d.x + d.w > w || d.y + d.h > h) bad.set(t.mode + ' tlačítko přes okraj', at);
        if (d.x < b.x1 && d.x + d.w > b.x0 && d.y < b.y1 && d.y + d.h > b.y0) bad.set(t.mode + ' pod tlačítkem', at);
      }
    }
    expect([...bad]).toEqual([]);
  });

  it('tlačítka mimo kostky mají aspoň 56 bodů a nepřekrývají se', () => {
    for (const [w, h] of ROOMS) for (const t of TASKS) {
      const { docked } = fit(t, { ...initView(t), step: intro(t).length }, w, h, 'large');
      for (const [i, a] of docked.entries()) {
        expect(Math.min(a.w, a.h), where(t)).toBeGreaterThanOrEqual(56);
        for (const b of docked.slice(i + 1)) expect(a.x + a.w <= b.x || b.x + b.w <= a.x || a.y + a.h <= b.y || b.y + b.h <= a.y, where(t)).toBe(true);
      }
    }
  });

  it('do tlačítek se prst trefí při každé velikosti kostek', () => {
    const bad = new Map<string, string>();
    for (const [w, h] of [[377, 467], [377, 384], [344, 379], [503, 249], [780, 858], [984, 407], [1140, 459]]) for (const size of ['small', 'medium', 'large'] as Size[]) for (const t of TASKS) {
      const f = fit(t, { ...initView(t), step: intro(t).length }, w, h, size);
      const [, , vw, vh] = f.view.split(' ').map(Number);
      const px = Math.min(w / vw, h / vh);
      const least = Math.min(...f.docked.map((x) => Math.min(x.w, x.h)), ...f.sc.taps.map((x) => Math.min(x.w, x.h) * f.k * px));
      if (least < 55.5) bad.set(t.mode + ' ' + size + ' ' + w + '×' + h, least.toFixed(1));
    }
    expect([...bad]).toEqual([]);
  });

  it('dokud dítě nechybuje, plocha se nepřibližuje ani neposouvá', () => {
    for (const [w, h] of ROOMS) for (const t of TASKS) {
      const seen = new Set(calm(t).map((v) => { const f = fit(t, v, w, h, 'large'); return [f.k, f.tx, f.ty].map((n) => n.toFixed(3)).join(); }));
      expect(seen.size, where(t) + ' ' + w + '×' + h).toBe(1);
    }
  });

  it('kostky na telefonu nejsou malinkaté', () => {
    const least = new Map<string, number>();
    for (const [w, h] of [[377, 384], [503, 217]]) for (const t of TASKS) {
      const f = fit(t, solvedView(t, { ...initView(t), step: intro(t).length }), w, h, 'large');
      for (const c of f.sc.cubes) least.set(w + ' ' + t.mode, Math.min(least.get(w + ' ' + t.mode) ?? Infinity, c.s * f.k));
    }
    const small = [...least].filter(([, px]) => px < 12).map(([k, px]) => k + ' ' + px.toFixed(1));
    expect(small).toEqual([]);
  });

  it('volba velikosti kostky opravdu mění', () => {
    const t = TASKS.find((x) => x.mode === 'bridge' && x.level === 1)!;
    const px = (w: number, h: number) => (['small', 'medium', 'large'] as Size[]).map((size) => {
      const f = fit(t, initView(t), w, h, size);
      const [, , vw, vh] = f.view.split(' ').map(Number);
      return f.sc.cubes[0].s * f.k * Math.min(w / vw, h / vh);
    });
    for (const [w, h] of [[377, 467], [503, 249], [1140, 430]]) {
      const [s, m, l] = px(w, h);
      expect(s, w + '×' + h).toBeLessThan(m);
      expect(m, w + '×' + h).toBeLessThan(l);
    }
  });

  it('tablet na šířku kreslí při střední velikosti základní plochu beze změny', () => {
    for (const t of TASKS) for (const v of calm(t)) {
      const f = fit(t, v, 1140, 430, 'medium');
      expect(f.view).toBe('0 0 1000 400');
      expect(f.sc).toEqual(layout(t, v));
    }
  });
});
