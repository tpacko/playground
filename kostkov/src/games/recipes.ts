import { int, pick } from '../model/tasks';
import type { Rng } from '../model/types';
import type { Topic } from './facts';

export interface Item { label: string; value: number }
/** Kolik má v kotlíku být, z čeho se míchá a jedno z řešení (pořadí surovin). */
export interface Recipe { target: number; items: Item[]; solution: number[] }

export const MAX_ITEMS = 8;
export type PotionTopic = Exclude<Topic, 'deleno'>;

const shuffle = <T>(rng: Rng, xs: T[]): T[] => {
  const out = [...xs];
  for (let i = out.length - 1; i > 0; i--) { const j = int(rng, 0, i); [out[i], out[j]] = [out[j], out[i]]; }
  return out;
};
const plain = (value: number): Item => ({ label: String(value), value });

function several(rng: Rng, lo: number, hi: number, n: number, not: number[] = []): number[] {
  return shuffle(rng, Array.from({ length: hi - lo + 1 }, (_, i) => lo + i).filter((x) => !not.includes(x))).slice(0, n);
}

/** Vždycky jsou potřeba aspoň dvě suroviny a cest k cíli bývá víc. */
export function makeRecipe(topic: PotionTopic, rng: Rng, k = int(rng, 3, 9)): Recipe {
  for (;;) {
    let items: Item[];
    let used: number[];
    if (topic === 'krat') {
      items = [1, 2, 5, 10].map((m) => ({ label: m + ' · ' + k, value: m * k }));
      used = pick(rng, [[0, 1], [1, 1], [0, 2], [1, 2], [0, 1, 2], [1, 1, 2]]);
    } else if (topic === 'do100') {
      const values = [int(rng, 2, 5) * 10, int(rng, 1, 2) * 10 + int(rng, 1, 9), ...several(rng, 2, 9, 2)];
      items = values.map(plain);
      used = pick(rng, [[0, 1], [0, 2], [1, 2], [0, 1, 2], [0, 2, 3], [1, 2, 3], [0, 0, 1]]);
    } else {
      const small = topic === 'do10';
      items = several(rng, small ? 1 : 2, small ? 6 : 9, 4).map(plain);
      used = Array.from({ length: small ? 2 : int(rng, 2, 3) }, () => int(rng, 0, 3));
    }
    const target = used.reduce((s, i) => s + items[i].value, 0);
    const [lo, hi] = topic === 'do10' ? [5, 10] : topic === 'do20' ? [11, 20] : topic === 'do100' ? [21, 100] : [6, 90];
    if (target < lo || target > hi || items.some((x) => x.value === target)) continue;
    const order = shuffle(rng, items);
    return { target, items: order, solution: used.map((i) => order.indexOf(items[i])) };
  }
}

export function makeRecipes(topic: PotionTopic, n: number, rng: Rng): Recipe[] {
  const ks = several(rng, 3, 9, n);
  const out: Recipe[] = [];
  while (out.length < n) {
    const r = makeRecipe(topic, rng, ks[out.length]);
    if (!out.some((x) => x.target === r.target)) out.push(r);
  }
  return out;
}
