import { describe, expect, it } from 'vitest';
import { plan } from '../src/games/Bridge';
import { cubesView, factTask, keyOf, makeFact, nearMisses, parseFact, pickFacts, TOPICS, topicOf, valueOf, type Topic } from '../src/games/facts';
import { GAMES } from '../src/games/games';
import { makeRecipe, makeRecipes, MAX_ITEMS, type PotionTopic } from '../src/games/recipes';
import { answer, judge, MAX_TRIES, ratio, settle, startRound } from '../src/games/round';
import { strategy } from '../src/model/eq';
import { initView, maxV } from '../src/model/tasks';
import { learnTough, MAX_TOUGH, newProfile, parseSave } from '../src/model/profile';
import { extentOf, fit } from '../src/stage/fit';
import { layout } from '../src/stage/layout';
import { seeded } from './util';

const ALL = Object.keys(TOPICS) as Topic[];
const facts = (topic: Topic, n = 800) => { const rng = seeded(11); return Array.from({ length: n }, () => makeFact(topic, rng)); };

describe('kostky vedle děje', () => {
  // plochy naměřené v minihrách: tablet, telefon nastojato a na šířku, s postupem i bez
  const PANELS = [[452, 423], [452, 352], [594, 168], [594, 120], [736, 263], [353, 173], [353, 134], [320, 121], [320, 86], [195, 229], [195, 162], [143, 264], [245, 206], [205, 176]];
  it('každý příklad se na malou plochu vejde celý, i s tlačítky', () => {
    const bad = new Set<string>();
    for (const topic of ALL) for (const f of facts(topic, 120)) {
      const t = factTask(f);
      const own = Array.from({ length: maxV(t) + 1 }, (_, v) => ({ ...initView(t), v })).filter((v) => t.mode !== 'times' || v.v > 0);
      const plans = strategy(t).map((_, i) => cubesView(t, i + 1));
      for (const [w, h] of PANELS) for (const v of [...own, ...plans]) {
        const live = v.plan === 0;
        if (live && h < 100) continue;
        const s = fit(t, v, w, h, 'large', live);
        const b = extentOf(s.sc)!;
        const at = t.mode + ' ' + w + '×' + h;
        if (b.x0 * s.k + s.tx < 0 || b.y0 * s.k + s.ty < 0 || b.x1 * s.k + s.tx > w + 0.5 || b.y1 * s.k + s.ty > h + 0.5) bad.add(at + ' přes okraj');
        if (s.docked.some((d) => d.x < 0 || d.y < 0 || d.x + d.w > w || d.y + d.h > h)) bad.add(at + ' tlačítko přes okraj');
        if (s.docked.some((d) => d.x < b.x1 * s.k + s.tx && d.x + d.w > b.x0 * s.k + s.tx && d.y < b.y1 * s.k + s.ty && d.y + d.h > b.y0 * s.k + s.ty)) bad.add(at + ' pod tlačítkem');
        if (Math.min(...s.sc.cubes.map((c) => c.s)) * s.k < 5) bad.add(at + ' drobné kostky');
      }
    }
    expect([...bad]).toEqual([]);
  });
});

describe('příklady do miniher', () => {
  it('mají celý kladný výsledek a drží se vybraného oboru', () => {
    const top: Record<Topic, number> = { do10: 10, do20: 20, do100: 100, krat: 100, deleno: 100 };
    for (const topic of ALL) for (const f of facts(topic)) {
      const v = valueOf(f);
      expect(Number.isInteger(v) && v >= 1, keyOf(f)).toBe(true);
      expect(Math.max(f.a, f.b, v), keyOf(f)).toBeLessThanOrEqual(top[topic]);
      expect(topicOf(f), keyOf(f)).toBe(topic);
      expect(parseFact(keyOf(f))).toEqual(f);
    }
  });
  it('do 20 vždycky přechází přes desítku', () => {
    for (const f of facts('do20')) expect(f.op === '+' ? valueOf(f) > 10 : f.a > 10 && valueOf(f) < 10, keyOf(f)).toBe(true);
  });
  it('v kole se nic neopakuje a sousední výsledky se liší', () => {
    for (const topic of ALL) for (let s = 0; s < 60; s++) {
      const round = pickFacts(topic, 6, seeded(s));
      expect(new Set(round.map(keyOf)).size).toBe(6);
      for (let i = 1; i < 6; i++) expect(valueOf(round[i])).not.toBe(valueOf(round[i - 1]));
    }
  });
  it('vrací, co minule nevyšlo, ale jen ze stejného oboru', () => {
    for (let s = 0; s < 40; s++) {
      const keys = pickFacts('krat', 6, seeded(s), ['7 · 8', '15 − 8', 'nesmysl', '6 · 9']).map(keyOf);
      expect(keys).toContain('7 · 8');
      expect(keys).toContain('6 · 9');
      expect(keys).not.toContain('15 − 8');
    }
  });
  it('nesmyslný uložený příklad se zahodí', () => {
    for (const k of ['', '7*8', '3 − 9', '7 : 2', '99 · 99', '4 : 0']) expect(parseFact(k), k).toBeNull();
  });
  it('drak nabízí tři různé chybné výsledky, menší i větší, když to jde', () => {
    const rng = seeded(3);
    for (const topic of ALL) for (const f of facts(topic, 400)) {
      const v = valueOf(f);
      const wrong = nearMisses(f, rng);
      expect(new Set([v, ...wrong]).size, keyOf(f)).toBe(4);
      for (const w of wrong) expect(w, keyOf(f)).toBeGreaterThan(0);
      expect(wrong.some((w) => w > v), keyOf(f)).toBe(true);
      if (v > 1) expect(wrong.some((w) => w < v), keyOf(f)).toBe(true);
    }
  });
  it('každý příklad jde ukázat na kostkách a kostky dávají stejný výsledek', () => {
    for (const topic of ALL) for (const f of facts(topic, 300)) {
      const t = factTask(f);
      expect(t.answer, keyOf(f)).toEqual([valueOf(f)]);
      const steps = strategy(t);
      for (let p = 1; p <= steps.length; p++) { const sc = layout(t, cubesView(t, p)); expect(sc.cubes.length + sc.bars.length, keyOf(f)).toBeGreaterThan(0); }
      // strategie výsledek neprozradí
      expect(steps[steps.length - 1].some((x) => x === '?') || t.mode === 'join' || t.mode === 'side', keyOf(f)).toBe(true);
    }
  });
});

describe('průběh kola', () => {
  it('správná odpověď vede dál a poslední kolo ukončí', () => {
    let r = startRound(2);
    r = settle(answer(r, 5, 5), 5);
    expect(r).toMatchObject({ at: 1, phase: 'ask', tries: 0, given: null });
    r = settle(answer(r, 7, 7), 7);
    expect(r).toMatchObject({ at: 2, phase: 'end' });
  });
  it('málo a moc jsou dva různé děje a odpověď zůstane vidět', () => {
    expect(judge(3, 5)).toBe('low');
    expect(judge(9, 5)).toBe('high');
    const r = settle(answer(startRound(3), 3, 5), 5);
    expect(r).toMatchObject({ at: 0, phase: 'ask', tries: 1, given: 3, verdict: 'low' });
  });
  it('po třetí chybě se příklad dořeší společně', () => {
    let r = startRound(3);
    for (let i = 0; i < MAX_TRIES; i++) r = settle(answer(r, 1, 5), 5);
    expect(r).toMatchObject({ at: 0, phase: 'act', verdict: 'ok', given: 5, together: true });
    expect(settle(r, 5)).toMatchObject({ at: 1, phase: 'ask', together: false });
  });
  it('během děje další odpověď neplatí', () => {
    const r = answer(startRound(3), 3, 5);
    expect(answer(r, 5, 5)).toBe(r);
  });
  it('poměr odpovědi se vždycky vejde na plochu a chyba o jednu je vidět', () => {
    for (const [given, value] of [[0, 1], [0, 90], [999, 1], [999, 100], [71, 72], [73, 72]]) {
      const q = ratio(given, value, 0.1, 1.5);
      expect(q).toBeGreaterThanOrEqual(0.1);
      expect(q).toBeLessThanOrEqual(1.5);
      expect(Math.abs(q - 1)).toBeGreaterThanOrEqual(0.12 - 1e-9);
      expect(q < 1).toBe(given < value);
    }
    expect(ratio(8, 8, 0.1, 1.5)).toBe(1);
  });
});

describe('lektvar', () => {
  const TOPIC: PotionTopic[] = ['do10', 'do20', 'do100', 'krat'];
  it('recept má řešení aspoň ze dvou surovin a vejde se do kotlíku', () => {
    for (const topic of TOPIC) for (let s = 0; s < 300; s++) {
      const r = makeRecipe(topic, seeded(s));
      expect(r.items).toHaveLength(4);
      expect(new Set(r.items.map((x) => x.value)).size).toBe(4);
      expect(r.solution.length).toBeGreaterThanOrEqual(2);
      expect(r.solution.length).toBeLessThanOrEqual(MAX_ITEMS);
      expect(r.solution.reduce((sum, i) => sum + r.items[i].value, 0)).toBe(r.target);
      expect(r.items.some((x) => x.value === r.target)).toBe(false);
      expect(r.target).toBeLessThanOrEqual(topic === 'do10' ? 10 : topic === 'do20' ? 20 : 100);
    }
  });
  it('v jednom kole jsou různá množství', () => {
    for (const topic of TOPIC) for (let s = 0; s < 40; s++) expect(new Set(makeRecipes(topic, 4, seeded(s)).map((r) => r.target)).size).toBe(4);
  });
});

describe('most', () => {
  it('správná odpověď přesně vyplní propast', () => {
    for (const topic of ALL) for (const f of facts(topic, 200)) {
      const p = plan(f);
      expect(p.laid + valueOf(f) * p.piece, keyOf(f)).toBe(p.width);
      expect(p.see.length, keyOf(f)).toBeLessThanOrEqual(90);
    }
  });
});

describe('minihry a profil', () => {
  it('jsou čtyři a každá nabízí aspoň čtyři obory', () => {
    expect(GAMES.map((g) => g.id)).toEqual(['raketa', 'drak', 'most', 'lektvar']);
    for (const g of GAMES) expect(g.topics.length).toBeGreaterThanOrEqual(4);
  });
  it('pamatují si, co nevyšlo, a zapomenou to, jakmile to vyjde', () => {
    let p = newProfile('a', 'Ema', 'liska');
    p = learnTough(learnTough(p, '7 · 8', false), '6 · 9', false);
    expect(p.tough).toEqual(['6 · 9', '7 · 8']);
    p = learnTough(p, '7 · 8', false);
    expect(p.tough).toEqual(['7 · 8', '6 · 9']);
    expect(learnTough(p, '7 · 8', true).tough).toEqual(['6 · 9']);
    expect(learnTough(p, '2 · 2', true)).toBe(p);
    for (let i = 0; i < 40; i++) p = learnTough(p, '1 + ' + i, false);
    expect(p.tough).toHaveLength(MAX_TOUGH);
  });
  it('starý postup bez miniher se načte a nový přežije zálohu', () => {
    const { games: _g, gameTopic: _t, tough: _h, ...old } = newProfile('a', 'Ema', 'liska');
    expect(parseSave(JSON.stringify({ version: 1, profiles: [old], current: 'a' }))!.profiles[0]).toMatchObject({ games: {}, gameTopic: null, tough: [] });
    const now = { ...newProfile('a', 'Ema', 'liska'), games: { drak: 3 }, gameTopic: 'krat', tough: ['7 · 8'] };
    expect(parseSave(JSON.stringify({ version: 1, profiles: [now], current: 'a' }))!.profiles[0]).toEqual(now);
  });
});
