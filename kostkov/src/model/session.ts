import { chapterOf, lessonById, type Lesson } from '../content/chapters';
import { GUIDES } from '../content/guides';
import { nextLevel, startLevel, type LevelState, type Outcome } from './levels';
import { dueSkills, type Profile } from './profile';
import { int, makeTask, showSpec, type TaskSpec } from './tasks';
import type { Rng, SkillId, Task } from './types';

type Slot =
  | { kind: 'explore' }
  | { kind: 'main'; story: boolean }
  | { kind: 'review'; skill: SkillId }
  | { kind: 'fixed'; task: Task };

export interface Session {
  lesson: Lesson;
  level: LevelState;
  task: Task | null;
  slots: Slot[];
  done: number;
  mains: number;
  seen: string[];
  shows: number;
  repeats: number;
  stuck: number;
}

export const MAIN = 6;
const STORY_AT = 3;

const key = (s: TaskSpec) => s.mode + ':' + s.n.join(',');

function generate(rng: Rng, lesson: Lesson, level: Task['level'], i: number, seen: string[], allowWays = true): TaskSpec {
  let spec = lesson.gen(rng, level, i);
  for (let k = 0; k < 20 && (seen.includes(key(spec)) || (!allowWays && spec.mode === 'ways')); k++) {
    spec = lesson.gen(rng, level, allowWays ? i : i + 1);
  }
  return spec;
}

function take(s: Session, p: Profile, rng: Rng): Session {
  const [slot, ...slots] = s.slots;
  if (!slot) return { ...s, slots, task: null };
  const id = s.lesson.id;
  if (slot.kind === 'explore') {
    return { ...s, slots, task: makeTask(chapterOf(id).explore.spec, 1, s.lesson.skill, id, { free: true }) };
  }
  if (slot.kind === 'fixed') return { ...s, slots, task: slot.task };
  if (slot.kind === 'review') {
    const known = p.skills[slot.skill];
    const from = known && lessonById(known.lesson);
    if (!from || !known) return take({ ...s, slots }, p, rng);
    const spec = generate(rng, from, known.level, int(rng, 0, 5), s.seen, false);
    return { ...s, slots, seen: [...s.seen, key(spec)], task: makeTask(spec, known.level, slot.skill, from.id, { review: true }) };
  }
  const spec = generate(rng, s.lesson, s.level.level, s.mains, s.seen);
  return {
    ...s, slots, mains: s.mains + 1, seen: [...s.seen, key(spec)],
    task: makeTask(spec, s.level.level, s.lesson.skill, id, { story: slot.story }),
  };
}

/** Lekce: u jedné v kapitole napoprvé volné hraní, 6 úloh (jedna s příběhem), nejvýš 2 na zopakování. */
export function startSession(lesson: Lesson, p: Profile, today: number, rng: Rng): Session {
  const chapter = chapterOf(lesson.id);
  const slots: Slot[] = [
    ...(chapter.explore.lesson !== lesson.id || p.explored.includes(chapter.id) ? [] : [{ kind: 'explore' } as Slot]),
    ...Array.from({ length: MAIN }, (_, i): Slot => ({ kind: 'main', story: i === STORY_AT })),
    ...dueSkills(p, today, lesson.skill).map((skill): Slot => ({ kind: 'review', skill })),
  ];
  // novou lekci dítě vždy začíná s viditelnými kostkami
  const level = p.lessons[lesson.id] ? p.skills[lesson.skill]?.level ?? 1 : 1;
  return take({ lesson, level: startLevel(level), task: null, slots, done: 0, mains: 0, seen: [key(GUIDES[lesson.id].spec)], shows: 0, repeats: 0, stuck: 0 }, p, rng);
}

/** Po vyřešení úlohy připraví další. */
export function advance(s: Session, outcome: Outcome, p: Profile, rng: Rng): Session {
  const t = s.task;
  if (!t) return s;
  let next: Session = { ...s, done: s.done + 1 };
  const show = t.mode === 'cutShow' || t.mode === 'gridShow';
  if (!t.free && !t.review && !show) {
    next.level = nextLevel(s.level, outcome);
    next.stuck = outcome === 'miss' ? s.stuck + 1 : 0;
    if (outcome === 'miss' && s.repeats < 2) {
      next.repeats++;
      next.slots = [...next.slots, { kind: 'fixed', task: { ...t, level: t.level, story: false } }];
    }
    const spec = outcome === 'clean' && t.level === 3 && s.shows < 2 ? showSpec(t) : null;
    if (spec) {
      next.shows++;
      next.slots = [{ kind: 'fixed', task: makeTask(spec, 1, t.skill, t.lesson) }, ...next.slots];
    }
  }
  next = take(next, p, rng);
  return next;
}

/** Dítě se zaseklo: dvě nezvládnuté úlohy po sobě a existuje lekce, která pomůže. */
export const suggestion = (s: Session): string | null => (s.stuck >= 2 ? s.lesson.helper ?? null : null);

export const progress = (s: Session) => {
  const left = s.slots.length + (s.task ? 1 : 0);
  return { done: s.done, total: s.done + left };
};
