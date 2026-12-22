import { describe, expect, it } from 'vitest';
import { discovered, DISCOVERIES } from '../src/content/album';
import { LESSONS, lessonById, SKILL_NAMES } from '../src/content/chapters';
import { nextLevel, startLevel } from '../src/model/levels';
import { dayOf, dueSkills, emptySave, newProfile, parseSave, practise, type Profile } from '../src/model/profile';
import { advance, MAIN, progress, startSession, suggestion } from '../src/model/session';
import { makeTask } from '../src/model/tasks';
import { seeded } from './util';

const D = 20000;
const fresh = () => newProfile('p', 'Test', 'liska');

describe('úrovně', () => {
  it('dvě čisté odpovědi zvednou, dvě chyby sníží', () => {
    let s = startLevel();
    s = nextLevel(nextLevel(s, 'clean'), 'clean');
    expect(s.level).toBe(2);
    s = nextLevel(nextLevel(s, 'miss'), 'miss');
    expect(s.level).toBe(1);
  });
  it('pomoc přeruší řadu a meze platí', () => {
    let s = nextLevel(nextLevel(nextLevel(startLevel(), 'clean'), 'helped'), 'clean');
    expect(s.level).toBe(1);
    for (let i = 0; i < 9; i++) s = nextLevel(s, 'clean');
    expect(s.level).toBe(3);
    for (let i = 0; i < 9; i++) s = nextLevel(s, 'miss');
    expect(s.level).toBe(1);
  });
});

describe('opakování a zvládnutí', () => {
  it('odstupy rostou 1, 3, 7, 16, 30 a chyba vrátí dovednost na zítřek', () => {
    let p = practise(fresh(), 'pres10', '4.2', 1, 'clean', D, false);
    expect(p.skills.pres10!.due).toBe(D + 1);
    let day = D;
    for (const gap of [3, 7, 16, 30, 30]) {
      day = p.skills.pres10!.due;
      p = practise(p, 'pres10', '4.2', 2, 'clean', day, true);
      expect(p.skills.pres10!.due - day).toBe(gap);
    }
    day = p.skills.pres10!.due;
    p = practise(p, 'pres10', '4.2', 2, 'miss', day, true);
    expect(p.skills.pres10!.due - day).toBe(1);
    p = practise(p, 'pres10', '4.2', 2, 'clean', day + 1, true);
    expect(p.skills.pres10!.due - day - 1).toBe(30);
  });
  it('chyba po dobrém začátku dne vrátí úlohu na zítřek a krabičku sníží jen jednou', () => {
    let p = practise(fresh(), 'pres10', '4.2', 1, 'clean', D, false);
    p = practise(p, 'pres10', '4.2', 2, 'clean', D + 1, true);
    expect(p.skills.pres10!.due).toBe(D + 4);
    for (let i = 0; i < 3; i++) p = practise(p, 'pres10', '4.2', 2, 'miss', D + 1, false);
    expect(p.skills.pres10!.due).toBe(D + 2);
    expect(p.skills.pres10!.box).toBe(0);
  });
  it('zvládnuto platí až jiný den a bez viditelných kostek', () => {
    let p = practise(fresh(), 'otoc', '7.1', 3, 'clean', D, false);
    expect(p.skills.otoc!.mastered).toBeNull();
    p = practise(p, 'otoc', '7.1', 1, 'clean', D + 1, false);
    expect(p.skills.otoc!.mastered).toBeNull();
    p = practise(p, 'otoc', '7.1', 2, 'helped', D + 1, false);
    expect(p.skills.otoc!.mastered).toBeNull();
    p = practise(p, 'otoc', '7.1', 2, 'clean', D + 2, false);
    expect(p.skills.otoc!.mastered).toBe(D + 2);
  });
  it('nabídne nejdéle čekající, jen hrané, bez právě cvičené', () => {
    let p = fresh();
    expect(dueSkills(p, D, 'osa')).toEqual([]);
    p = practise(p, 'do10', '4.1', 1, 'clean', D, false);
    p = practise(p, 'osa', '3.1', 1, 'clean', D + 1, false);
    p = practise(p, 'skok', '3.3', 1, 'clean', D + 2, false);
    p = practise(p, 'otoc', '7.1', 1, 'clean', D + 3, false);
    expect(dueSkills(p, D + 9, 'osa')).toEqual(['do10', 'skok']);
  });
  it('den se mění o místní půlnoci', () => {
    expect(dayOf(new Date(2026, 0, 2, 0, 1)) - dayOf(new Date(2026, 0, 1, 23, 59))).toBe(1);
  });
});

describe('lekce', () => {
  const play = (p: Profile, id: string, outcome: 'clean' | 'miss' | 'helped', seed = 3) => {
    const rng = seeded(seed);
    let s = startSession(lessonById(id)!, p, D, rng);
    const tasks = [];
    while (s.task && tasks.length < 40) { tasks.push(s.task); s = advance(s, s.task.free ? 'helped' : outcome, p, rng); }
    return { tasks, end: s };
  };
  it('všech 44 lekcí doběhne při každém průběhu', () => {
    for (const l of LESSONS) for (const o of ['clean', 'miss', 'helped'] as const) {
      const { tasks, end } = play(fresh(), l.id, o);
      expect(end.task, l.id).toBeNull();
      expect(tasks.length, l.id).toBeLessThanOrEqual(12);
      expect(tasks.filter((t) => !t.free && t.mode !== 'cutShow' && t.mode !== 'gridShow').length, l.id).toBeGreaterThanOrEqual(MAIN);
    }
  });
  it('volné hraní je jen u jedné lekce v kapitole a jen napoprvé', () => {
    expect(play(fresh(), '4.2', 'clean').tasks[0].free).toBe(true);
    expect(play(fresh(), '4.3', 'clean').tasks[0].free).toBe(false);
    expect(play({ ...fresh(), explored: [4] }, '4.2', 'clean').tasks[0].free).toBe(false);
  });
  it('čistý průchod projde všemi úrovněmi a ukáže řez', () => {
    const { tasks } = play({ ...fresh(), explored: [4] }, '4.3', 'clean');
    expect(tasks.map((t) => t.level)).toEqual([1, 1, 2, 2, 3, 1, 3, 1]);
    expect(tasks[5].mode).toBe('cutShow');
    expect(tasks.filter((t) => t.story)).toHaveLength(1);
  });
  it('kapitola 7 jde spustit hned s novým profilem', () => {
    expect(play(fresh(), '7.4', 'clean').tasks.length).toBeGreaterThan(MAIN);
  });
  it('přidá nejvýš dvě úlohy na zopakování', () => {
    let p = { ...fresh(), explored: [7] };
    for (const [skill, lesson] of [['do10', '4.1'], ['osa', '3.1'], ['skok', '3.3']] as const) p = practise(p, skill, lesson, 1, 'clean', D - 5, false);
    expect(play(p, '7.1', 'clean').tasks.filter((t) => t.review)).toHaveLength(2);
  });
  it('po dvou nezvládnutých úlohách nabídne starší lekci', () => {
    const rng = seeded(1);
    const p = { ...fresh(), explored: [4] };
    let s = startSession(lessonById('4.2')!, p, D, rng);
    s = advance(s, 'miss', p, rng);
    expect(suggestion(s)).toBeNull();
    s = advance(s, 'miss', p, rng);
    expect(suggestion(s)).toBe('4.1');
  });
  it('v lekci se úlohy neopakují zbytečně', () => {
    const { tasks } = play({ ...fresh(), explored: [7] }, '7.4', 'clean');
    const keys = tasks.filter((t) => t.mode === 'gridcut').map((t) => t.n.join());
    expect(new Set(keys).size).toBe(keys.length);
  });
  it('postup v lekci roste až do konce', () => {
    const p = { ...fresh(), explored: [2] };
    const rng = seeded(5);
    let s = startSession(lessonById('2.3')!, p, D, rng);
    let last = -1;
    while (s.task) { const q = progress(s).done; expect(q).toBeGreaterThan(last); last = q; s = advance(s, 'clean', p, rng); }
    expect(progress(s).done).toBe(progress(s).total);
  });
});

describe('album', () => {
  it('má 16 objevů a každý dovednostem odpovídající název', () => {
    expect(DISCOVERIES).toHaveLength(16);
    expect(Object.keys(SKILL_NAMES)).toHaveLength(18);
  });
  it('odmění opravenou chybu, ne rychlost, a každý objev jen jednou', () => {
    const t = makeTask({ mode: 'bridge', n: [8, 5] }, 1, 'pres10', '4.3');
    expect(discovered(fresh(), { task: t, outcome: 'helped', attempts: 2 })).toEqual(['oprava']);
    expect(discovered({ ...fresh(), album: { oprava: D } }, { task: t, outcome: 'helped', attempts: 2 })).toEqual([]);
  });
  it('řez obdélníku přidá objev', () => {
    const t = makeTask({ mode: 'gridShow', n: [7, 6, 5] }, 1, 'x6789', '7.4');
    expect(discovered(fresh(), { task: t, outcome: 'clean', attempts: 1 })).toContain('rez');
  });
});

describe('uložení', () => {
  it('záloha se obnoví beze změny', () => {
    let p = practise(fresh(), 'otoc', '7.1', 2, 'clean', D, false);
    p = { ...p, lessons: { '7.1': 2 }, album: { rez: D }, explored: [7], modes: ['grid'] };
    const save = { ...emptySave(), profiles: [p], current: 'p' };
    expect(parseSave(JSON.stringify(save))).toEqual(save);
  });
  it('poškozená data nespadnou', () => {
    for (const x of [null, '', '{', '[]', '{"version":1}', '{"version":99,"profiles":[]}', '"text"']) expect(parseSave(x)).toBeNull();
    const bad = parseSave(JSON.stringify({ version: 1, current: 'x', profiles: [{ id: 'a', name: 'A', skills: { osa: { due: 'zítra' } }, lessons: { '1.1': 'dva' } }, 5, null] }));
    expect(bad!.profiles).toHaveLength(1);
    expect(bad!.profiles[0].skills).toEqual({});
    expect(bad!.profiles[0].lessons).toEqual({});
    expect(bad!.current).toBeNull();
  });
});
