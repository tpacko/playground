import { describe, expect, it } from 'vitest';
import { LESSONS } from '../src/content/chapters';
import { TOYS } from '../src/content/toys';
import { ROADS } from '../src/model/road';
import { act, initView, makeTask } from '../src/model/tasks';
import type { Task, View } from '../src/model/types';
import { extentOf, fit, type Size } from '../src/stage/fit';
import { layout } from '../src/stage/layout';
import { H, W } from '../src/stage/scene';
import { seeded } from './util';

/** Všechny stavy, do kterých se dítě dostane tlačítky a úchytem na ploše. */
function reach(t: Task): View[] {
  const start = initView(t);
  const seen = new Map([[JSON.stringify(start), start]]);
  for (const v of seen.values()) {
    if (seen.size > 600) break;
    const sc = layout(t, v);
    const next = sc.taps.map((x) => act(t, v, x.id));
    if (sc.knob) {
      const k = sc.knob;
      for (let a = k.minV; a <= k.maxV; a++) for (let b = k.kind === 'corner' ? k.minW : v.w; b <= (k.kind === 'corner' ? k.maxW : v.w); b++) next.push({ ...v, v: a, w: b });
    }
    for (const n of next) seen.set(JSON.stringify(n), seen.get(JSON.stringify(n)) ?? n);
  }
  return [...seen.values()];
}

// lekce s cestou si hrají na cestě, hlídá je road.test.ts
const WITH_TOY = LESSONS.filter((l) => !ROADS.includes(l.id));
const toys = WITH_TOY.flatMap((l) => Array.from({ length: 12 }, (_, i) => {
  const spec = TOYS[l.id].spec(seeded(i + 1));
  return { l, toy: TOYS[l.id], t: makeTask(spec, 1, l.skill, l.id, { free: true }) };
}));
const where = (t: Task) => t.lesson + ' ' + t.mode + ' ' + t.n.join(',');

describe('hraní před lekcí', () => {
  it('má ho každá lekce, která nemá cestu', () => {
    expect(Object.keys(TOYS).sort()).toEqual(WITH_TOY.map((l) => l.id).sort());
  });
  it('cíl není splněný od začátku a dá se k němu dojít', () => {
    for (const { toy, t } of toys) {
      expect(toy.hit(t.n, initView(t)), where(t)).toBeNull();
      const keys = new Set(reach(t).map((v) => toy.hit(t.n, v)).filter((k) => k !== null));
      expect(keys.size, where(t)).toBeGreaterThanOrEqual(toy.need ?? 1);
    }
  });
  it('zadání má dva krátké řádky a závěr je celá věta', () => {
    const bad = new Set<string>();
    for (const { toy, t } of toys) {
      const lines = toy.ask(t.n).split('\n');
      if (lines.length !== 2 || lines.some((x) => x.length < 5 || x.length > 95 || !/[.?]$/.test(x))) bad.add(where(t) + ' ' + lines.join(' / '));
      for (const v of reach(t).filter((x) => toy.hit(t.n, x) !== null).slice(0, 20)) {
        const said = toy.aha(t.n, v);
        if (/undefined|NaN|null/.test(said) || !/^[A-ZÁ-Ž0-9].*[.!]$/.test(said) || said.length > 120) bad.add(where(t) + ' ' + said);
        for (const [, a, op, b, c] of said.matchAll(/(\d+) ([+−·:]) (\d+) = (\d+)/g)) {
          if ({ '+': +a + +b, '−': +a - +b, '·': +a * +b, ':': +a / +b }[op] !== +c) bad.add(where(t) + ' počítá špatně: ' + said);
        }
      }
    }
    expect([...bad]).toEqual([]);
  });
  it('kostky se při hraní vejdou na každý displej', () => {
    const bad = new Set<string>();
    for (const { t } of toys) for (const v of reach(t).slice(0, 120)) {
      // úchyt na konci dráhy smí přečnívat, kostky jen o okraj plochy
      const flat = extentOf({ ...layout(t, v), knob: null });
      if (flat && (flat.x0 < -12 || flat.y0 < -12 || flat.x1 > W + 12 || flat.y1 > H + 30)) bad.add(t.lesson + ' ' + t.mode + ' základní plocha');
      for (const [w, h] of [[377, 467], [377, 384], [780, 640], [503, 249], [503, 217]]) for (const size of ['large', 'small'] as Size[]) {
        const f = fit(t, v, w, h, size);
        if (f.view !== [0, 0, w, h].join(' ')) continue;
        const b = extentOf(f.sc);
        if (b && (b.x0 * f.k + f.tx < 0 || b.y0 * f.k + f.ty < 0 || b.x1 * f.k + f.tx > w + 0.5 || b.y1 * f.k + f.ty > h + 0.5)) bad.add(t.lesson + ' ' + t.mode + ' ' + w + '×' + h);
      }
    }
    expect([...bad]).toEqual([]);
  });
});
