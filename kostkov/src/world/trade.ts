import { int, pick } from '../model/tasks';
import type { Rng } from '../model/types';

/**
 * Obchod do 100. Dítě platí desítkami a jednotkami z peněženky, přesně a rukou.
 * Desítka se nikdy nerozlomí sama: přijít na to je smysl celé hry. Bez DOM a bez času.
 */
export type GoodId = 'lampa' | 'kytka' | 'hodiny' | 'obraz' | 'medved' | 'mic' | 'kytara' | 'buben' | 'akvarium' | 'drak' | 'auto' | 'robot';
export const GOODS: Record<GoodId, string> = {
  lampa: 'Lampa', kytka: 'Kytka', hodiny: 'Hodiny', obraz: 'Obraz', medved: 'Medvídek', mic: 'Míč',
  kytara: 'Kytara', buben: 'Buben', akvarium: 'Akvárium', drak: 'Papírový drak', auto: 'Autíčko', robot: 'Robot',
};
export const GOOD_IDS = Object.keys(GOODS) as GoodId[];

export interface Purse { tens: number; ones: number }
export interface Good { id: GoodId; price: number }
/** one = jednu věc podle chuti, many = tři věci, spend = utratit všechno, keep = ať zbude přesně tolik */
export type Wish = { kind: 'one' } | { kind: 'many' } | { kind: 'spend' } | { kind: 'keep'; left: number };
export interface Order { money: number; goods: Good[]; wish: Wish }

/** Poslední změna v peněžence, aby šla napsat jako příklad. */
export interface Receipt { from: number; op: '−' | '+'; price: number; broke: boolean }
export interface Shop {
  purse: Purse;
  till: Purse;
  /** věc, která se právě platí */
  picked: number | null;
  bag: number[];
  /** při tomhle placení se rozlomila desítka */
  broke: boolean;
  receipt: Receipt | null;
}

export const MANY = 3;
/** Víc volných jednotek se do peněženky nevejde. */
export const MAX_ONES = 20;

export const split = (n: number): Purse => ({ tens: Math.floor(n / 10), ones: n % 10 });
export const worth = (p: Purse) => p.tens * 10 + p.ones;
const none: Purse = { tens: 0, ones: 0 };
/** Co se do peněženky nevejde, sváže se samo. Do té doby je to na dítěti. */
function tidy(p: Purse): Purse {
  while (p.ones > MAX_ONES) p = { tens: p.tens + 1, ones: p.ones - 10 };
  return p;
}

export const enter = (o: Order): Shop => ({ purse: split(o.money), till: none, picked: null, bag: [], broke: false, receipt: null });

export function choose(o: Order, s: Shop, i: number): Shop {
  if (s.picked !== null || s.bag.includes(i) || o.goods[i].price > worth(s.purse)) return s;
  return { ...s, picked: i, till: none, broke: false, receipt: null };
}
/** Vybrat si něco jiného: peníze z pultu jdou zpátky. */
export function cancel(s: Shop): Shop {
  return s.picked === null ? s : { ...s, picked: null, till: none, purse: tidy({ tens: s.purse.tens + s.till.tens, ones: s.purse.ones + s.till.ones }) };
}
export type Piece = keyof Purse;
const move = (from: Purse, to: Purse, k: Piece): [Purse, Purse] => [{ ...from, [k]: from[k] - 1 }, { ...to, [k]: to[k] + 1 }];
export function give(s: Shop, k: Piece): Shop {
  if (s.picked === null || !s.purse[k] || s.till.ones + (k === 'ones' ? 1 : 0) > MAX_ONES) return s;
  const [purse, till] = move(s.purse, s.till, k);
  return { ...s, purse, till };
}
export function takeBack(s: Shop, k: Piece): Shop {
  if (s.picked === null || !s.till[k]) return s;
  const [till, purse] = move(s.till, s.purse, k);
  return { ...s, purse: tidy(purse), till };
}
export const canBreak = (s: Shop) => s.purse.tens > 0 && s.purse.ones < 10;
export const canTie = (s: Shop) => s.purse.ones >= 10;
export const breakTen = (s: Shop): Shop => (canBreak(s) ? { ...s, broke: s.picked !== null, purse: { tens: s.purse.tens - 1, ones: s.purse.ones + 10 } } : s);
export const tieTen = (s: Shop): Shop => (canTie(s) ? { ...s, broke: false, purse: { tens: s.purse.tens + 1, ones: s.purse.ones - 10 } } : s);

export const exact = (o: Order, s: Shop) => s.picked !== null && worth(s.till) === o.goods[s.picked].price;
export function pay(o: Order, s: Shop): Shop {
  if (s.picked === null || !exact(o, s)) return s;
  const price = o.goods[s.picked].price;
  return { ...s, till: none, picked: null, bag: [...s.bag, s.picked], receipt: { from: worth(s.purse) + price, op: '−', price, broke: s.broke } };
}
/** Vrátit koupenou věc. Jednotek pak může být víc než deset, svázat je smí dítě samo. */
export function refund(o: Order, s: Shop, i: number): Shop {
  if (s.picked !== null || !s.bag.includes(i)) return s;
  const price = o.goods[i].price;
  const back = split(price);
  const purse = tidy({ tens: s.purse.tens + back.tens, ones: s.purse.ones + back.ones });
  return { ...s, purse, bag: s.bag.filter((x) => x !== i), receipt: { from: worth(s.purse), op: '+', price, broke: false } };
}

const total = (o: Order, bag: number[]) => bag.reduce((sum, i) => sum + o.goods[i].price, 0);

export function meets(o: Order, bag: number[]): boolean {
  const left = o.money - total(o, bag);
  if (left < 0) return false;
  switch (o.wish.kind) {
    case 'one': return bag.length === 1;
    case 'many': return bag.length === MANY;
    case 'spend': return left === 0;
    case 'keep': return left === o.wish.left;
  }
}

/** Všechny nákupy, které přání splní. */
export function solutions(o: Order): number[][] {
  const all: number[][] = [];
  for (let mask = 1; mask < 1 << o.goods.length; mask++) {
    const bag = o.goods.map((_, i) => i).filter((i) => mask & (1 << i));
    if (meets(o, bag)) all.push(bag);
  }
  return all;
}

/** Rada: co přikoupit, nebo co vrátit, aby se přání ještě dalo splnit. */
export function advice(o: Order, bag: number[]): { add: number } | { back: number } | null {
  const ways = solutions(o);
  const fits = ways.find((w) => bag.every((i) => w.includes(i)));
  if (fits) { const add = fits.find((i) => !bag.includes(i)); return add === undefined ? null : { add }; }
  const best = [...ways].sort((x, y) => y.filter((i) => bag.includes(i)).length - x.filter((i) => bag.includes(i)).length)[0];
  const back = bag.find((i) => !best.includes(i));
  return back === undefined ? null : { back };
}

const MIN = 6;
const MAX = 69;

function shuffle<T>(rng: Rng, xs: T[]): T[] {
  const out = [...xs];
  for (let i = out.length - 1; i > 0; i--) { const j = int(rng, 0, i); [out[i], out[j]] = [out[j], out[i]]; }
  return out;
}

/** Rozdělí součet na n cen. */
function parts(rng: Rng, sum: number, n: number): number[] {
  if (n === 1) return [sum];
  const first = int(rng, MIN, Math.max(MIN, sum - MIN * (n - 1)));
  return [first, ...parts(rng, sum - first, n - 1)];
}

/** Přání jde splnit, ale nikdy bez rozlomené desítky; kde jde o součet, nestačí k němu jedna věc. */
export function sound(o: Order): boolean {
  const prices = o.goods.map((g) => g.price);
  if (new Set(prices).size < prices.length || prices.some((p) => p < MIN || p > MAX || p > o.money)) return false;
  const ways = solutions(o);
  if (!ways.length) return false;
  if (!ways.every((w) => w.reduce((s, i) => s + prices[i] % 10, 0) > o.money % 10)) return false;
  if (o.wish.kind === 'spend' || o.wish.kind === 'keep') return ways.length <= 3 && ways.every((w) => w.length > 1);
  // tři nejdražší věci se do peněženky nevejdou, vybírat je potřeba s rozmyslem
  if (o.wish.kind === 'many') return total(o, prices.map((_, i) => i).sort((x, y) => prices[y] - prices[x]).slice(0, MANY)) > o.money;
  return true;
}

export function makeOrder(kind: Wish['kind'], big: boolean, ids: GoodId[], rng: Rng): Order {
  for (;;) {
    const money = (big ? int(rng, 6, 9) : int(rng, 3, 5)) * 10 + int(rng, 0, 6);
    const wish: Wish = kind === 'keep' ? { kind, left: pick(rng, big ? [10, 20, 30] : [10, 20]) } : { kind };
    const prices: number[] = [];
    if (wish.kind === 'spend' || wish.kind === 'keep') prices.push(...parts(rng, money - (wish.kind === 'keep' ? wish.left : 0), big && int(rng, 0, 1) ? 3 : 2));
    while (prices.length < ids.length) prices.push(int(rng, MIN, Math.min(MAX, kind === 'many' ? Math.floor(money * 0.6) : money)));
    const order: Order = { money, wish, goods: shuffle(rng, prices).map((price, i) => ({ id: ids[i], price })) };
    if (sound(order)) return order;
  }
}

/** Tři přání na jednu návštěvu. Od čtvrté návštěvy je víc peněz i věcí na výběr. */
const PLANS: Wish['kind'][][] = [['one', 'spend', 'keep'], ['many', 'keep', 'spend'], ['spend', 'many', 'keep']];
export function makeVisit(nth: number, owned: GoodId[], rng: Rng): Order[] {
  const big = nth >= PLANS.length;
  const size = big ? 6 : 4;
  // napřed věci, které v pokoji ještě nejsou
  const ids = [...shuffle(rng, GOOD_IDS.filter((g) => !owned.includes(g))), ...shuffle(rng, GOOD_IDS.filter((g) => owned.includes(g)))];
  return PLANS[nth % PLANS.length].map((kind, i) => makeOrder(kind, big, Array.from({ length: size }, (_, k) => ids[(i * size + k) % ids.length]), rng));
}
