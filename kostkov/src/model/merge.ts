import type { Profile, SkillState } from './profile';

type Counts = Record<string, number>;

function join(a: Counts, b: Counts, pick: (x: number, y: number) => number): Counts {
  const out = { ...a };
  for (const [k, n] of Object.entries(b)) out[k] = k in out ? pick(out[k], n) : n;
  return out;
}

const all = <T,>(a: T[], b: T[]) => [...new Set([...a, ...b])];

function joinSkill(a: SkillState, b: SkillState): SkillState {
  const later = b.last > a.last || (b.last === a.last && b.clean + b.miss >= a.clean + a.miss) ? b : a;
  const mastered = [a.mastered, b.mastered].filter((d) => d !== null);
  return {
    ...later,
    first: Math.min(a.first, b.first), clean: Math.max(a.clean, b.clean), miss: Math.max(a.miss, b.miss),
    mastered: mastered.length ? Math.min(...mastered) : null,
  };
}

/**
 * Spojí postup téhož dítěte ze dvou zařízení, aby se nic neztratilo.
 * Co nejde spojit (figurka, zvuky, naposledy hrané), platí podle next. Jméno a id drží base.
 */
export function merge(base: Profile, next: Profile): Profile {
  const skills = { ...base.skills };
  for (const [id, s] of Object.entries(next.skills) as [keyof typeof skills, SkillState][]) {
    const old = skills[id];
    skills[id] = old ? joinSkill(old, s) : s;
  }
  return {
    ...next, id: base.id, name: base.name, skills,
    lessons: join(base.lessons, next.lessons, Math.max),
    games: join(base.games, next.games, Math.max),
    album: join(base.album, next.album, Math.min),
    explored: all(base.explored, next.explored),
    guided: all(base.guided, next.guided),
    modes: all(base.modes, next.modes),
    homeCard: Math.max(base.homeCard, next.homeCard),
  };
}
