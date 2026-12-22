import { describe, expect, it } from 'vitest';
import { CHAPTERS, LESSONS, lessonById } from '../src/content/chapters';
import { GUIDES } from '../src/content/guides';
import { because, consequence, count, prompt, startText, story, strategyText } from '../src/content/texts';
import { aside, equation, strategy } from '../src/model/eq';
import { act, check, initView, makeTask, maxV, showSpec, solvedView, stageValue } from '../src/model/tasks';
import type { Level, Task, View } from '../src/model/types';
import { intro, layout } from '../src/stage/layout';
import { H, W, type Scene } from '../src/stage/scene';
import { seeded } from './util';

/** Vzorek úloh ze všech lekcí a úrovní, včetně úloh „ukaž to“. */
function sample(perCell = 60): Task[] {
  const rng = seeded(7);
  const out: Task[] = [];
  for (const l of LESSONS) for (const level of [1, 2, 3] as Level[]) for (let i = 0; i < perCell; i++) {
    const t = makeTask(l.gen(rng, level, i % 6), level, l.skill, l.id);
    out.push(t);
    const s = showSpec(t);
    if (s && level === 3) out.push(makeTask(s, 1, l.skill, l.id));
  }
  return out;
}
const TASKS = sample();
const where = (t: Task) => t.lesson + ' ' + t.mode + ' ' + t.n.join(',') + ' L' + t.level;

const RANGE: Record<number, number> = { 1: 10, 2: 10, 3: 20, 4: 20, 5: 100, 6: 100, 7: 100, 8: 100 };

describe('obsah', () => {
  it('má 8 kapitol a 44 lekcí s jedinečným označením', () => {
    expect(CHAPTERS).toHaveLength(8);
    expect(LESSONS).toHaveLength(44);
    expect(new Set(LESSONS.map((l) => l.id)).size).toBe(44);
  });
  it('pomocná lekce existuje a je dřív', () => {
    for (const l of LESSONS) if (l.helper) {
      expect(lessonById(l.helper), l.id).toBeDefined();
      expect(LESSONS.findIndex((x) => x.id === l.helper)).toBeLessThan(LESSONS.indexOf(l));
    }
  });
  it('česky skloňuje počty', () => {
    expect(count(1, 'kostka', 'kostky', 'kostek')).toBe('1 kostka');
    expect(count(3, 'kostka', 'kostky', 'kostek')).toBe('3 kostky');
    expect(count(0, 'kostka', 'kostky', 'kostek')).toBe('0 kostek');
    expect(count(22, 'kostka', 'kostky', 'kostek')).toBe('22 kostek');
  });
});

describe('generátory', () => {
  it('odpovědi jsou celá nezáporná čísla v oboru kapitoly', () => {
    for (const t of TASKS) {
      const top = RANGE[Number(t.lesson[0])];
      for (const a of t.answer) {
        expect(Number.isInteger(a) && a >= 0, where(t)).toBe(true);
        expect(a, where(t)).toBeLessThanOrEqual(top);
      }
      for (const n of t.n) expect(Number.isInteger(n), where(t)).toBe(true);
    }
  });
  it('přechod přes desítku opravdu přechází a jednotky ne', () => {
    for (const t of TASKS) {
      const [a, b] = t.n;
      if (t.mode === 'bridge') expect(a + b, where(t)).toBeGreaterThan(10);
      if (t.mode === 'minus10') { expect(b, where(t)).toBeGreaterThan(a - 10); expect(a - b, where(t)).toBeLessThan(10); }
      if (t.mode === 'cross') expect(Math.floor((a + b) / 10), where(t)).not.toBe(Math.floor(a / 10));
      if (t.mode === 'ones') expect(Math.floor((a + b) / 10), where(t)).toBe(Math.floor(a / 10));
      if (t.mode === 'tens') expect((a + b) % 10, where(t)).toBe(a % 10);
      if (t.mode === 'rest') { expect(t.answer[1], where(t)).toBeGreaterThan(0); expect(t.answer[1]).toBeLessThan(b); }
    }
  });
  it('správná odpověď projde a sousední neprojde', () => {
    for (const t of TASKS) {
      expect(check(t, t.answer), where(t)).toBe(true);
      const mirror = (t.mode === 'cutShow' || t.mode === 'gridShow') && t.answer[0] + 1 === t.n[0] - t.answer[0];
      if (t.mode !== 'place' && !mirror) expect(check(t, t.answer.map((a) => a + 1)), where(t)).toBe(false);
    }
  });
  it('úlohu na ploše jde opravdu postavit', () => {
    for (const t of TASKS) if (t.input === 'stage') {
      const v = solvedView(t, initView(t));
      expect(check(t, stageValue(t, v)), where(t)).toBe(true);
      if (t.mode !== 'equalize' && t.mode !== 'ways') expect(v.v, where(t)).toBeLessThanOrEqual(maxV(t));
      expect(check(t, stageValue(t, initView(t))), where(t) + ' nesmí být hotová hned').toBe(false);
    }
  });
});

const boxes = (sc: Scene) => [
  ...sc.cubes.map((c) => ({ id: 'cube ' + c.id, x: c.x, y: c.y, w: c.s, h: c.s })),
  ...sc.bars.map((c) => ({ id: 'bar ' + c.id, x: c.x, y: c.y, w: c.w, h: c.h })),
  ...sc.lids.map((c) => ({ id: 'lid ' + c.id, x: c.x, y: c.y, w: c.w, h: c.h })),
  ...sc.taps.map((c) => ({ id: 'tap ' + c.id, x: c.x, y: c.y, w: c.w, h: c.h })),
  ...sc.hot.map((c) => ({ id: 'hot ' + c.act, x: c.x, y: c.y, w: c.w, h: c.h })),
  ...sc.labels.map((c) => ({ id: 'label ' + c.id, x: c.x, y: c.y - 20, w: 1, h: 20 })),
];

function views(t: Task): [string, View][] {
  const v = initView(t);
  const end = intro(t).length;
  const wrong = t.answer[0] + (t.answer[0] > 3 ? -2 : 2);
  const out: [string, View][] = [];
  for (let i = 0; i <= end; i++) out.push(['krok ' + i, { ...v, step: i }]);
  let moved = { ...v, step: end };
  for (let i = 0; i < 30; i++) moved = act(t, moved, 'add');
  out.push(['plno', moved]);
  out.push(['chyba', { ...v, step: end, given: t.answer.length > 1 ? [wrong, 1] : [wrong], v: t.input === 'stage' ? Math.min(maxV(t), Math.max(0, wrong)) : v.v }]);
  if (t.input === 'pad') out.push(['velká chyba', { ...v, step: end, given: t.answer.length > 1 ? [999, 1] : [999] }]);
  strategy(t).forEach((_, i) => out.push(['strategie ' + (i + 1), { ...v, step: end, plan: i + 1 }]));
  out.push(['pomoc', { ...v, step: end, help: true }]);
  out.push(['hotovo', { ...solvedView(t, { ...v, step: end }) }]);
  return out;
}

describe('plocha', () => {
  it('nic nepřeteče přes okraj a nic nemá stejné id', () => {
    const out = new Map<string, string>();
    for (const t of TASKS) for (const [name, v] of views(t)) {
      const sc = layout(t, v);
      const label = where(t) + ' / ' + name;
      for (const b of boxes(sc)) {
        expect(Number.isFinite(b.x + b.y + b.w + b.h), label + ' ' + b.id).toBe(true);
        if (b.x < -1 || b.y < -1 || b.x + b.w > W + 1 || b.y + b.h > H + 1) {
          const k = t.mode + ' ' + name + ' ' + b.id.replace(/[0-9-]+$/, '');
          if (!out.has(k)) out.set(k, label + ' ' + JSON.stringify(b));
        }
      }
      const ids = sc.cubes.map((c) => c.id);
      expect(new Set(ids).size, label).toBe(ids.length);
    }
    expect([...out.values()]).toEqual([]);
  });
  it('po chybě se výsledek neobjeví jako číslo', () => {
    const leaks = new Set<string>();
    for (const t of TASKS) {
      if (t.input === 'choice' || t.mode === 'equalize' || t.mode === 'ways' || (t.mode === 'grid' && t.input === 'stage')) continue;
      const v = views(t).find(([n]) => n === 'chyba')![1];
      const ans = String(t.answer[0]);
      // délku vlastního skoku dítě vidět smí, i když se náhodou rovná výsledku
      const known = [...t.n.map((x) => Math.abs(x)), Math.abs(v.given![0] - t.n[0])].map(String);
      const sc = layout(t, v);
      const texts = [...sc.labels.map((l) => l.text), ...sc.bars.map((b) => b.text ?? ''), ...sc.arcs.map((a) => a.text ?? ''), consequence(t, v.given!)];
      if (known.includes(ans)) continue;
      for (const x of texts) if (x.split(/[^0-9]+/).includes(ans)) leaks.add(where(t) + ' „' + x + '“');
    }
    expect([...leaks]).toEqual([]);
  });
  it('strategie nechá poslední krok na dítěti', () => {
    for (const t of TASKS) {
      if (t.input !== 'pad') continue;
      const last = strategy(t).at(-1)!;
      const eq = last.lastIndexOf('=');
      if (eq >= 0 && last[eq + 1] !== '?' && !t.n.includes(last[eq + 1] as number)) {
        expect(last[eq + 1], where(t)).not.toBe(t.answer[0]);
      }
    }
  });
  it('správné řešení ukáže správný počet kostek', () => {
    for (const t of TASKS) {
      const v = solvedView(t, { ...initView(t), step: 9 });
      const sc = layout(t, v);
      const [a, b] = t.n;
      const total: Partial<Record<Task['mode'], number>> = {
        join: a + b, bridge: a + b, doubles: 2 * a + b, times: a * b, turn: a * b, gridcut: a * b, grid: a * b, teen: 10 + a,
        tens: b > 0 ? a + b : a, ones: b > 0 ? a + b : a, cross: b > 0 ? a + b : a, bundle: a, read: a, deal: a, chunk: a, rest: a, pair10: 10,
      };
      const want = total[t.mode];
      if (want !== undefined) expect(sc.cubes.length, where(t)).toBe(want);
    }
  });
});

describe('texty', () => {
  it('každá úloha má pokyn, zápis i příběh bez chyb', () => {
    for (const t of TASKS) {
      const texts = [prompt(t), story(t)?.text ?? '', consequence(t, t.answer.length > 1 ? [1, 1] : [1]), strategyText(t), because(t), startText(t, false), JSON.stringify(equation(t, initView(t))), JSON.stringify(aside(t, initView(t)))];
      for (const x of texts) expect(x, where(t)).not.toMatch(/undefined|NaN|null/);
      expect(prompt(t).length, where(t)).toBeGreaterThan(5);
    }
  });
  it('zadání říká, co je vidět, a pak co zjistit, každé nejvýš dvěma krátkými větami', () => {
    const bad = new Set<string>();
    for (const t of TASKS) for (const text of [prompt(t), story(t)?.text]) {
      if (!text) continue;
      const parts = text.split('\n');
      if (parts.length !== 2 || parts.some((p) => p.length < 5 || p.length > 95 || !/[.?]$/.test(p))) bad.add(where(t) + ' ' + JSON.stringify(text));
      if (!/^(Kolik|Které|Kterých|Kde|Ve které|Na kter|Na kolik|O kolik|Postav|Přidej|Dej|Odřízni|Odeber|Najdi|Dojdi|Skoč|Vyplň|Klepej|Obdélník se|Klepáním|Posouvej|Nožem|Uprav|Srovnej|Otoč|Rozřízni|Rozdej|Táhni|Ukaž)/.test(parts[1] ?? '')) bad.add(where(t) + ' neříká co dělat: ' + parts[1]);
    }
    expect([...bad].slice(0, 10)).toEqual([]);
  });
  it('vysvětlení po odpovědi počítá správně', () => {
    for (const t of TASKS) {
      const text = because(t);
      for (const [, a, op, b, c] of text.matchAll(/(\d+) ([+−]) (\d+) = (\d+)/g)) expect(op === '+' ? +a + +b : +a - +b, where(t) + ' ' + text).toBe(+c);
      for (const [, a, b, c] of text.matchAll(/(\d+)krát (\d+) je (\d+)/g)) expect(+a * +b, where(t) + ' ' + text).toBe(+c);
      for (const [, a, b, c] of text.matchAll(/^(\d+) a (\d+) je (\d+)\./g)) expect(+a + +b, where(t) + ' ' + text).toBe(+c);
    }
  });
});

describe('ukázky před lekcí', () => {
  const NUM: Record<string, (a: number, b: number) => number> = { '+': (a, b) => a + b, '−': (a, b) => a - b, '·': (a, b) => a * b, ':': (a, b) => Math.floor(a / b) };
  it('má ji každá lekce, s cílem a závěrem, a učí to, co se pak cvičí', () => {
    expect(Object.keys(GUIDES).sort()).toEqual(LESSONS.map((l) => l.id).sort());
    for (const l of LESSONS) {
      const g = GUIDES[l.id];
      expect(g.goal, l.id).toMatch(/^[a-zá-ž].*[^.]$/);
      expect(g.learned, l.id).toMatch(/^[A-ZÁ-Ž].*\.$/);
      expect(g.frames, l.id).toHaveLength(3);
      const modes = new Set(Array.from({ length: 12 }, (_, i) => l.gen(seeded(i), 1, i % 6).mode));
      expect(modes, l.id).toContain(g.spec.mode);
    }
  });
  it('zápis v ukázce platí a obrázek se vejde na plochu', () => {
    for (const l of LESSONS) {
      const g = GUIDES[l.id];
      const t = makeTask(g.spec, g.level ?? 1, l.skill, l.id);
      for (const f of g.frames) {
        const e = f.eq ?? [];
        const at = e.indexOf('=');
        if (at >= 0 && !e.includes('?')) {
          const value = (side: typeof e) => (side.length === 1 ? side[0] : NUM[side[1] as string](side[0] as number, side[2] as number));
          expect(value(e.slice(0, at)), l.id + ' ' + e.join(' ')).toBe(value(e.slice(at + 1).filter((_, i, s) => s[1] !== '(zb.' || i === 0)));
        }
        for (const b of boxes(layout(t, { ...initView(t), ...f.look }))) {
          expect(b.x >= -1 && b.y >= -1 && b.x + b.w <= W + 1 && b.y + b.h <= H + 1, l.id + ' ' + b.id).toBe(true);
        }
      }
    }
  });
});
