import { describe, expect, it } from 'vitest';
import {
  advice, breakTen, canBreak, canTie, cancel, choose, enter, exact, give, GOOD_IDS, makeVisit, MAX_ONES, meets, pay, refund, solutions, sound, takeBack, tieTen, worth,
  type Order, type Shop,
} from '../src/world/trade';
import { merge } from '../src/model/merge';
import { newProfile, parseSave } from '../src/model/profile';
import { seeded } from './util';

const VISITS = Array.from({ length: 60 }, (_, i) => ({ nth: i % 8, orders: makeVisit(i % 8, GOOD_IDS.slice(0, i % 13), seeded(i + 1)) }));
const ORDERS = VISITS.flatMap((v) => v.orders);
const where = (o: Order) => o.wish.kind + ' ' + o.money + ': ' + o.goods.map((g) => g.price).join(', ');
/** Všechny peníze v obchodě: v peněžence, na pultu a ve věcech. */
const everything = (o: Order, s: Shop) => worth(s.purse) + worth(s.till) + s.bag.reduce((sum, i) => sum + o.goods[i].price, 0);

/** Zaplatí jako dítě, které na rozlomení desítky už přišlo. */
function buy(o: Order, s: Shop, i: number): Shop {
  s = choose(o, s, i);
  for (let k = 0; k < 40 && !exact(o, s); k++) {
    const left = o.goods[i].price - worth(s.till);
    s = left >= 10 && s.purse.tens ? give(s, 'tens') : s.purse.ones ? give(s, 'ones') : breakTen(s);
  }
  return pay(o, s);
}

describe('obchod', () => {
  it('každá návštěva má tři přání, čísla do 100 a na regálu nic dvakrát', () => {
    for (const { nth, orders } of VISITS) {
      expect(orders).toHaveLength(3);
      for (const o of orders) {
        expect(o.goods).toHaveLength(nth < 3 ? 4 : 6);
        expect(new Set(o.goods.map((g) => g.id)).size).toBe(o.goods.length);
        expect(o.money).toBeLessThan(100);
        expect(sound(o), where(o)).toBe(true);
      }
    }
  });
  it('každé přání jde splnit placením a pokaždé se při něm rozlomí desítka', () => {
    for (const o of ORDERS) for (const way of solutions(o)) {
      let s = enter(o);
      let broke = false;
      for (const i of way) { expect(meets(o, s.bag), where(o)).toBe(false); s = buy(o, s, i); broke ||= s.receipt!.broke; }
      expect(s.bag, where(o)).toEqual(way);
      expect(meets(o, s.bag), where(o)).toBe(true);
      expect(broke, where(o)).toBe(true);
    }
  });
  it('desítka se sama nerozlomí: bez jednotek zaplatit nejde', () => {
    const o: Order = { money: 50, wish: { kind: 'one' }, goods: [{ id: 'mic', price: 17 }] };
    let s = give(choose(o, enter(o), 0), 'tens');
    expect(give(s, 'ones')).toBe(s);
    expect(s.purse).toEqual({ tens: 4, ones: 0 });
    s = breakTen(s);
    expect(s.purse).toEqual({ tens: 3, ones: 10 });
    for (let i = 0; i < 7; i++) s = give(s, 'ones');
    expect(pay(o, s).receipt).toEqual({ from: 50, op: '−', price: 17, broke: true });
  });
  it('rozlomená a zase svázaná desítka se v hlášce neobjeví', () => {
    const o: Order = { money: 52, wish: { kind: 'one' }, goods: [{ id: 'mic', price: 12 }] };
    const s = give(tieTen(breakTen(choose(o, enter(o), 0))), 'tens');
    expect(pay(o, give(give(s, 'ones'), 'ones')).receipt).toEqual({ from: 52, op: '−', price: 12, broke: false });
  });
  it('při žádném tahu se peníze neztratí ani nepřibudou', () => {
    for (const [n, o] of ORDERS.entries()) {
      const rng = seeded(n + 500);
      let s = enter(o);
      for (let k = 0; k < 120; k++) {
        const i = Math.floor(rng() * o.goods.length);
        const moves = [() => choose(o, s, i), () => cancel(s), () => give(s, 'tens'), () => give(s, 'ones'), () => give(s, 'ones'), () => takeBack(s, 'tens'), () => takeBack(s, 'ones'), () => breakTen(s), () => tieTen(s), () => pay(o, s), () => refund(o, s, i), () => (canBreak(s) ? buy(o, s, i) : s)];
        s = moves[Math.floor(rng() * moves.length)]();
        expect(everything(o, s), where(o)).toBe(o.money);
        expect(Math.min(s.purse.tens, s.purse.ones, s.till.tens, s.till.ones)).toBeGreaterThanOrEqual(0);
        expect(Math.max(s.purse.ones, s.till.ones)).toBeLessThanOrEqual(MAX_ONES);
      }
    }
  });
  it('vrácená věc vrátí peníze a deset jednotek jde svázat', () => {
    const o: Order = { money: 52, wish: { kind: 'spend' }, goods: [{ id: 'mic', price: 17 }, { id: 'auto', price: 35 }] };
    let s = refund(o, buy(o, enter(o), 0), 0);
    expect(s.receipt).toEqual({ from: 35, op: '+', price: 17, broke: false });
    expect(s.purse).toEqual({ tens: 4, ones: 12 });
    expect(canTie(s)).toBe(true);
    s = tieTen(s);
    expect(s.purse).toEqual({ tens: 5, ones: 2 });
  });
  it('pokoj přežije zálohu, starý postup i hraní na dvou zařízeních', () => {
    const p = { ...newProfile('a', 'Ema', 'liska'), room: { lampa: 2, robot: 1 } };
    const { room: _r, ...old } = p;
    const load = (x: unknown) => parseSave(JSON.stringify({ version: 1, profiles: [x], current: 'a' }))!.profiles[0];
    expect(load(p)).toEqual(p);
    expect(load(old).room).toEqual({});
    expect(merge(p, { ...p, room: { lampa: 1, mic: 1 } }).room).toEqual({ lampa: 2, robot: 1, mic: 1 });
  });
  it('rada vede ke splněnému přání z každého nákupu', () => {
    for (const o of ORDERS) for (let mask = 0; mask < 1 << o.goods.length; mask++) {
      let bag = o.goods.map((_, i) => i).filter((i) => mask & (1 << i));
      if (bag.reduce((sum, i) => sum + o.goods[i].price, 0) > o.money) continue;
      for (let k = 0; k < 12 && !meets(o, bag); k++) {
        const a = advice(o, bag)!;
        expect(a, where(o)).not.toBeNull();
        bag = 'add' in a ? [...bag, a.add] : bag.filter((i) => i !== a.back);
      }
      expect(meets(o, bag), where(o)).toBe(true);
    }
  });
});
