import type { Level } from './types';

export interface LevelState { level: Level; ok: number; miss: number }

export const startLevel = (level: Level = 1): LevelState => ({ level, ok: 0, miss: 0 });

/** clean = napoprvé a bez pomoci, helped = správně, ale s pomocí nebo na více pokusů */
export type Outcome = 'clean' | 'helped' | 'miss';

/** Dvě čisté odpovědi po sobě = výš, dvě nezvládnuté po sobě = níž. */
export function nextLevel(s: LevelState, o: Outcome): LevelState {
  if (o === 'clean') {
    const ok = s.ok + 1;
    return ok >= 2 && s.level < 3
      ? { level: (s.level + 1) as Level, ok: 0, miss: 0 }
      : { ...s, ok, miss: 0 };
  }
  if (o === 'miss') {
    const miss = s.miss + 1;
    return miss >= 2 && s.level > 1
      ? { level: (s.level - 1) as Level, ok: 0, miss: 0 }
      : { ...s, ok: 0, miss };
  }
  return { ...s, ok: 0, miss: 0 };
}
