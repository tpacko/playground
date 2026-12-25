import { describe, expect, it } from 'vitest';
import { discovered } from '../src/content/album';
import { lessonById } from '../src/content/chapters';
import { roadPrompt, roadSum, roadWhy } from '../src/content/road';
import { newProfile, practise } from '../src/model/profile';
import { after, canDig, dig, moves, over, poured, ready, refill, ROADS, ROCK, room, send, solve, startRoad, type Road } from '../src/model/road';
import { advance, startSession } from '../src/model/session';
import type { Task } from '../src/model/types';
import { inHole, inPile, place, stickTouch, type Box } from '../src/road/place';
import { seeded } from './util';

const D = 20000;
const fresh = () => newProfile('p', 'Test', 'liska');

/** Úlohy přesně tak, jak je dítě v lekci dostane. */
function tasksOf(id: string, seed: number): Task[] {
  const rng = seeded(seed);
  const p = fresh();
  const out: Task[] = [];
  for (let s = startSession(lessonById(id)!, p, D, rng); s.task && out.length < 20; s = advance(s, 'clean', p, rng)) out.push(s.task);
  return out;
}
const byLesson = ROADS.map((id) => ({ id, tasks: [...new Map(Array.from({ length: 40 }, (_, i) => tasksOf(id, i + 1)).flat().map((t) => [t.n.join() + '|' + t.piles + '|' + t.free, t])).values()] }));
const all = byLesson.flatMap((l) => l.tasks);
const where = (t: Task) => t.lesson + ' ' + t.mode + ' ' + t.n.join(',') + (t.piles ? ' z ' + t.piles : '');

const allDice = (r: Road): number[] => [...r.piles.flat(), ...r.holes.flatMap((h) => h.dice)].map((d) => d.id).sort((x, y) => x - y);

/** Všechny konce, ke kterým dojde klepání v libovolném pořadí. */
function ends(r: Road, steps = 0): { r: Road; steps: number }[] {
  const next = moves(r);
  return next.length ? next.flatMap((m) => ends(send(r, m), steps + 1)) : [{ r, steps }];
}

describe('cesta s dírami', () => {
  it('celá lekce se hraje na cestě: hraní, 5 úloh, žádný příběh ani „ukaž to“', () => {
    for (const id of ROADS) for (let seed = 1; seed < 9; seed++) {
      const tasks = tasksOf(id, seed);
      expect(tasks.map((t) => t.free), id).toEqual([true, false, false, false, false, false]);
      expect(tasks.every((t) => t.input === 'road' && !t.story && t.level === 1), id).toBe(true);
      // hraní neprozradí řešení úlohy, která přijde po něm
      expect(tasks.slice(1).some((t) => t.n.join() === tasks[0].n.join()), id).toBe(false);
    }
  });
  it('výzva bez kostek zůstává na staré ploše, i když kostky po chybách vrátí', () => {
    for (const id of ROADS) {
      const rng = seeded(4);
      const p = fresh();
      for (let s = startSession(lessonById(id)!, p, D, rng, true), i = 0; s.task && i < 20; s = advance(s, 'miss', p, rng), i++) expect(s.task.input, id).not.toBe('road');
    }
  });
  it('v jiné lekci se zopakuje jako cesta, ostatní opakování zůstane na ploše', () => {
    let p = practise(fresh(), 'pres10', '4.2', 1, 'clean', D - 9, false);
    p = practise(p, 'osa', '3.1', 1, 'clean', D - 9, false);
    const rng = seeded(2);
    const reviews: Task[] = [];
    for (let s = startSession(lessonById('7.1')!, p, D, rng); s.task; s = advance(s, 'clean', p, rng)) if (s.task.review) reviews.push(s.task);
    expect(Object.fromEntries(reviews.map((t) => [t.lesson, t.input === 'road']))).toEqual({ '4.2': true, '3.1': false });
  });
  it('nezvládnutá úloha se vrátí se stejnými čísly i hromádkami', () => {
    const rng = seeded(6);
    const p = fresh();
    let s = advance(startSession(lessonById('4.1')!, p, D, rng), 'helped', p, rng);
    const first = s.task!;
    s = advance(s, 'miss', p, rng);
    const rest: Task[] = [];
    while (s.task) { rest.push(s.task); s = advance(s, 'clean', p, rng); }
    expect(rest.filter((t) => t.n.join() === first.n.join()).map((t) => t.piles)).toEqual([first.piles]);
  });

  it('správná hloubka projde při každém pořadí klepání, žádná jiná ne', () => {
    const bad = new Set<string>();
    for (const t of all.filter((x) => !x.piles)) for (let depth = 1; depth <= ROCK; depth++) for (const { r, steps } of ends(dig(startRoad(t), depth))) {
      if ((after(r) === 'fits') !== (depth === t.answer[0])) bad.add(where(t) + ' hloubka ' + depth + ': ' + after(r));
      if (after(r) === null || steps > 4) bad.add(where(t) + ' hloubka ' + depth + ' neskončí');
      if (depth < t.answer[0] && after(r) !== 'tight') bad.add(where(t) + ' mělká díra není málo místa');
      if (depth > t.answer[0] && after(r) !== 'loose') bad.add(where(t) + ' hluboká díra není moc místa');
    }
    expect([...bad]).toEqual([]);
  });
  it('na výběr jsou tři různé hromádky a díru doplní právě jedna', () => {
    for (const t of all.filter((x) => x.piles)) {
      const r = startRoad(t);
      expect(new Set(t.piles).size, where(t)).toBe(3);
      expect(t.piles!.every((n) => n > 0 && n <= ROCK), where(t)).toBe(true);
      expect(t.piles!.filter((_, pile) => after(send(r, { pile })) === 'fits'), where(t)).toEqual(t.answer);
    }
  });
  it('kostka nepřibude ani nezmizí a po nezdaru je všechno zpátky na vozíku', () => {
    for (const t of all) for (const depth of t.piles ? [0] : [1, t.answer[0], ROCK]) {
      const start = dig(startRoad(t), depth);
      const ids = allDice(start);
      expect(new Set(ids).size).toBe(ids.length);
      for (const { r } of ends(start)) {
        expect(allDice(r), where(t)).toEqual(ids);
        expect(refill(r), where(t)).toEqual(start);
      }
    }
  });
  it('dokud není vykopáno, nejde sypat, a když se sype, nejde kopat', () => {
    for (const t of all.filter((x) => !x.piles)) {
      const r = startRoad(t);
      expect(ready(r)).toBe(false);
      expect(send(r, { pile: 0 })).toBe(r);
      const s = send(dig(r, 3), { pile: 0 });
      expect(poured(s) && !canDig(s)).toBe(true);
      expect(dig(s, 5)).toBe(s);
      expect(dig(r, 40).holes.find((h) => h.own)!.depth).toBe(ROCK);
      expect(dig(dig(r, 3), -2).holes.find((h) => h.own)!.depth).toBe(0);
    }
  });
  it('společné dokončení vždycky vyjde', () => {
    for (const t of all) {
      const r = solve(dig(startRoad(t), 1));
      expect(after(r), where(t)).toBe('fits');
      expect(r.holes.every((h) => !over(h) && !room(h)), where(t)).toBe(true);
    }
  });
  it('hráč, který nepočítá, napoprvé většinou neuspěje', () => {
    // opíše číslo, které vidí, kope vždycky stejně, nebo bere vždycky tu samou hromádku
    const robots: [string, (t: Task) => number][] = [
      ['po skálu', () => ROCK], ['jednu vrstvu', () => 1], ['opíše první číslo', (t) => t.n[0]], ['opíše druhé číslo', (t) => t.n[1] ?? t.n[0] + ROCK],
      ['opíše hromádku', (t) => startRoad(t).piles[0].length], ['opíše první díru', (t) => startRoad(t).holes[0].depth],
      ['největší hromádka', (t) => Math.max(...(t.piles ?? [0]))], ['nejmenší hromádka', (t) => Math.min(...(t.piles ?? [0]))], ['prostřední hromádka', (t) => [...(t.piles ?? [0, 0])].sort((x, y) => x - y)[1]],
    ];
    for (const { id, tasks } of byLesson) for (const [name, guess] of robots) {
      // v 3.2 zadání žádné číslo neříká, opsat ho nejde
      if (id === '3.2' && name === 'opíše první číslo') continue;
      const hit = tasks.filter((t) => Math.min(ROCK, guess(t)) === t.answer[0]).length / tasks.length;
      expect(hit, id + ' ' + name).toBeLessThan(0.55);
    }
  });

  it('zadání má dva krátké řádky, závěr je celá věta a příklad počítá správně', () => {
    const bad = new Set<string>();
    for (const t of all) {
      const lines = roadPrompt(t).split('\n');
      if (lines.length !== 2 || lines.some((x) => x.length > 95 || !/^[A-ZÁ-Ž].*[.?]$/.test(x) || /undefined|NaN/.test(x))) bad.add(where(t) + ' ' + lines.join(' / '));
      if (!/přesně/.test(lines[1])) bad.add(where(t) + ' neříká přesně');
      if (/\b(jsou|Jsou v ní) (1|[5-9]|1\d)\b|\bje (v ní )?[2-4] |\b1 (kostky|kostek|modré|modrých|žluté|žlutých)\b|\b[2-4] (kostka|kostek|modrá|modrých|žlutá|žlutých)\b|\b([5-9]|1\d) (kostka|kostky|modrá|modré|žlutá|žluté)\b/.test(roadPrompt(t))) bad.add(where(t) + ' tvar: ' + lines[0]);
      if (!/^[A-Z0-9].*\.$/.test(roadWhy(t)) || roadWhy(t).length > 60) bad.add(roadWhy(t));
      const parts = roadSum(t).join(' ').split(' = ').map((s) => s.split(' ').reduce((sum, x, i, a) => (/\d/.test(x) ? sum + (a[i - 1] === '−' ? -x : +x) : sum), 0));
      if (parts.length < 2 || new Set(parts).size !== 1) bad.add(where(t) + ' ' + roadSum(t).join(' '));
      // rozpis v příkladu je to, co je opravdu v dírách
      if (t.mode === 'bridge' && !roadSum(t).join(' ').includes(solve(startRoad(t)).holes.map((h) => h.dice.length).join(' + '))) bad.add(where(t) + ' rozpis');
    }
    expect([...bad]).toEqual([]);
  });
  it('objev „Most přes desítku“ přijde i za čistě zahranou cestu', () => {
    const t = all.find((x) => x.mode === 'bridge' && !x.free)!;
    expect(discovered(fresh(), { task: t, outcome: 'clean', attempts: 1 })).toContain('most');
    expect(discovered(fresh(), { task: t, outcome: 'miss', attempts: 3 })).not.toContain('most');
  });

  it('na každém displeji se všechno vejde, prst se trefí a plochy se nepřekrývají', () => {
    const bad = new Set<string>();
    const inside = (b: Box, w: number, h: number) => b.x >= -0.5 && b.y >= -0.5 && b.x + b.w <= w + 0.5 && b.y + b.h <= h + 0.5;
    const apart = (a: Box, b: Box) => a.x + a.w <= b.x + 0.5 || b.x + b.w <= a.x + 0.5 || a.y + a.h <= b.y + 0.5 || b.y + b.h <= a.y + 0.5;
    // telefon nastojato, malý telefon, telefon naležato, tablet na šířku i na výšku, počítač
    for (const [w, h, least] of [[304, 420, 13.5], [377, 530, 18], [344, 440, 18], [465, 316, 12], [523, 316, 12], [1140, 600, 24], [780, 860, 24], [1400, 680, 24]]) for (const t of all) {
      const start = startRoad(t);
      const p = place(start, w, h);
      const at = where(t) + ' ' + w + '×' + h;
      if (p.cell < least) bad.add(at + ' kostka jen ' + p.cell.toFixed(1));
      const finger = w < 340 ? 47.9 : 55.9;
      const touch = [...p.pileTouch, ...p.holeTouch.filter((_, i) => start.holes[i].own)];
      for (const b of touch) if (b.w < finger || b.h < finger || !inside(b, w, h)) bad.add(at + ' dotyk ' + JSON.stringify(b));
      if (touch.some((a, i) => touch.some((b, k) => k > i && !apart(a, b)))) bad.add(at + ' překryv');
      if (!inside(p.house, w, h) || !inside(p.figure, w, h) || !inside(p.cart, w, h)) bad.add(at + ' dům, zvířátko nebo vozík přes okraj');
      for (const depth of t.piles ? [0] : [1, t.answer[0], ROCK]) {
        const see = (r: Road) => {
          const cubes = [...r.piles.flatMap((q, i) => q.map((_, k) => inPile(p, r, i, k))), ...r.holes.flatMap((x, i) => x.dice.map((_, k) => inHole(p, r, i, k)))];
          if (!cubes.every((c) => inside({ ...c, w: p.cell, h: p.cell }, w, h))) bad.add(at + ' kostky přes okraj při hloubce ' + depth);
          const boxes = moves(r).map((m) => ('pile' in m ? p.pileTouch[m.pile] : stickTouch(p, r, m.hole)));
          if (boxes.some((b, i) => b.w < finger || b.h < finger || !inside(b, w, h) || boxes.some((o, k) => k > i && !apart(b, o)))) bad.add(at + ' trčící kostky');
          for (const m of moves(r)) see(send(r, m));
        };
        see(dig(start, depth));
      }
    }
    expect([...bad].slice(0, 12)).toEqual([]);
  });
});
