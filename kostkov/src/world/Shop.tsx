import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks';
import * as sound from '../audio/sound';
import { hasVoice, hush, onVoices, speak } from '../audio/speech';
import { count, tie } from '../content/texts';
import type { Profile } from '../model/profile';
import { Eq } from '../screens/Eq';
import { Icon } from '../screens/icons';
import { Pic, Room } from './goods';
import './shop.css';
import {
  advice, breakTen, canBreak, canTie, cancel, choose, enter, exact, give, GOOD_IDS, GOODS, makeVisit, MANY, meets, pay, refund, takeBack, tieTen, worth,
  type GoodId, type Order, type Piece, type Shop,
} from './trade';

const CELL = 10;

/** Jedna kostka. Modrá je v peněžence, žlutá na pultu: stejně jako v lekcích žlutá ubývá z celku. */
function Cube({ x, y, till, loose }: { x: number; y: number; till: boolean; loose: boolean }) {
  const c = till ? 'b' : 'a';
  const gap = loose ? 0.9 : 0.25;
  const w = CELL - 2 * gap;
  return (
    <g>
      <rect x={x + gap} y={y + gap} width={w} height={w} rx={1.7} fill={'var(--' + c + '-dark)'} />
      <rect x={x + gap} y={y + gap} width={w} height={w * 0.88} rx={1.7} fill={'var(--' + c + ')'} />
      {till ? <rect x={x + 3} y={y + 2.6} width={4} height={4} rx={0.6} fill="none" stroke="var(--b-dark)" stroke-width={0.9} /> : <circle cx={x + 5} cy={y + 4.6} r={1.9} fill="var(--a-light)" />}
    </g>
  );
}

/** Hromádka desítek nebo jednotek. Sloupec jednotek je stejně vysoký jako tyč, takže je vidět, kolik jich do desítky chybí. */
function Pile({ piece, n, till }: { piece: Piece; n: number; till: boolean }) {
  const tens = piece === 'tens';
  const cols = Math.max(1, tens ? n : Math.ceil(n / 10));
  const wide = cols * (CELL + 3) - 3;
  return (
    <svg class="pile" viewBox={'0 0 ' + wide + ' 100'} style={{ aspectRatio: wide + ' / 100' }} aria-hidden="true">
      {(n === 0 || !tens) && <rect x={0.6} y={0.6} width={CELL - 1.2} height={98.8} rx={2} class="empty" />}
      {tens
        ? Array.from({ length: n }, (_, c) => <g key={c} class="drop">{Array.from({ length: 10 }, (_, i) => <Cube key={i} x={c * (CELL + 3)} y={i * CELL} till={till} loose={false} />)}</g>)
        : Array.from({ length: n }, (_, i) => <g key={i} class="drop" style={{ animationDelay: (i % 10) * 25 + 'ms' }}><Cube x={Math.floor(i / 10) * (CELL + 3)} y={90 - (i % 10) * CELL} till={till} loose /></g>)}
    </svg>
  );
}

const PIECE: Record<Piece, [string, string, string]> = { tens: ['desítka', 'desítky', 'desítek'], ones: ['jednotka', 'jednotky', 'jednotek'] };
const has = (n: number) => 'V peněžence máš ' + n + '.';
const wishText = (o: Order, now: number) => {
  switch (o.wish.kind) {
    case 'one': return has(now) + '\nKup si jednu věc, kterou chceš.';
    case 'many': return has(now) + '\nKup si tři věci. Vyber je tak, aby na ně peníze stačily.';
    case 'spend': return has(now) + '\nNakup tak, aby ti nezbylo vůbec nic.';
    case 'keep': return has(now) + '\nNakup tak, aby ti zbylo přesně ' + o.wish.left + '.';
  }
};

interface VisitProps { orders: Order[]; voice: boolean; onWish: (ids: GoodId[], last: boolean) => void; onLeave: () => void; onEnd: () => void }

/** Jedna návštěva obchodu: tři přání za sebou. */
function Visit({ orders, voice, onWish, onLeave, onEnd }: VisitProps) {
  const [at, setAt] = useState(0);
  const order = orders[at];
  const [shop, setShop] = useState<Shop>(() => enter(order));
  const [note, setNote] = useState('');
  /** na co ukazuje rada: věc na regálu, nebo tlačítko u peněženky */
  const [hint, setHint] = useState<number | 'break' | null>(null);
  const [won, setWon] = useState(false);
  const [speaks, setSpeaks] = useState(hasVoice);
  const dry = useRef(0);
  const nextBtn = useRef<HTMLButtonElement>(null);
  const [calm, setCalm] = useState(true);
  const { purse, till, picked, bag, receipt } = shop;
  const good = picked === null ? null : order.goods[picked];
  const paid = exact(order, shop);
  const text = won ? '' : good ? GOODS[good.id] + ' stojí ' + good.price + '.\nDej na pult přesně tolik.' : wishText(order, worth(purse));
  const [see, todo] = text.split('\n');

  useEffect(() => onVoices(() => setSpeaks(hasVoice())), []);
  useEffect(() => () => hush(), []);
  // čte se to nové: po nákupu hláška, jinak zadání
  useEffect(() => { if (voice && (note || text)) speak(note || text.replace('\n', ' ')); }, [text, note]);
  // dvojklik na peněženku nesmí stisknout Dál, které se pod prstem objeví
  useLayoutEffect(() => {
    setCalm(true);
    const id = setTimeout(() => setCalm(false), 450);
    return () => clearTimeout(id);
  }, [at, picked, won]);
  useEffect(() => { if (won) nextBtn.current?.focus(); }, [won]);

  // přesná částka se zaplatí sama, chvilku ale zůstane vidět na pultu
  useEffect(() => {
    if (!paid) return;
    const id = setTimeout(() => {
      const next = pay(order, shop);
      const done = meets(order, next.bag);
      const left = worth(next.purse);
      const broke = next.receipt!.broke ? 'Jedna desítka se rozlomila na 10 jednotek. ' : '';
      const cheapest = Math.min(...order.goods.filter((_, i) => !next.bag.includes(i)).map((g) => g.price));
      const more = order.wish.kind === 'many' ? (next.bag.length < MANY ? 'Ještě ' + count(MANY - next.bag.length, 'věc', 'věci', 'věcí') + '.' : '')
        : order.wish.kind === 'keep' ? 'Zbylo ti ' + left + ', má zbýt ' + order.wish.left + '.' : 'Ještě ti zbylo ' + left + '.';
      setShop(next);
      setHint(null);
      setNote(done ? 'Povedlo se! ' + broke : broke + more + (left < cheapest ? ' Něco vrať a zkus to jinak.' : ''));
      if (done) { sound.right(); setWon(true); onWish(next.bag.map((i) => order.goods[i].id), at + 1 === orders.length); } else sound.tap(8);
    }, 900);
    return () => clearTimeout(id);
  }, [paid, shop]);

  const go = () => {
    if (calm) return;
    if (at + 1 === orders.length) { sound.built(); onEnd(); return; }
    setAt(at + 1);
    setShop(enter(orders[at + 1]));
    setNote('');
    setHint(null);
    setWon(false);
  };
  const look = (i: number) => {
    if (won || calm) return;
    setHint(null);
    if (bag.includes(i)) {
      const next = refund(order, shop, i);
      sound.tap(3);
      setShop(next);
      setNote(canTie(next) ? 'Jednotek máš teď ' + next.purse.ones + '. Deset z nich jde svázat do desítky.' : '');
      return;
    }
    const price = order.goods[i].price;
    if (price > worth(purse)) { sound.notYet(); setNote(GOODS[order.goods[i].id] + ' stojí ' + price + ' a tolik už nemáš. Něco můžeš vrátit.'); return; }
    sound.tap(5);
    dry.current = 0;
    setNote('');
    setShop(choose(order, shop, i));
  };
  const put = (k: Piece) => {
    if (won || paid) return;
    if (!good) { setNote('Nejdřív si vyber něco z regálu.'); return; }
    if (!purse[k]) {
      sound.notYet();
      if (k === 'tens') { setNote('Desítky už nemáš.'); return; }
      // poprvé jen otázka, ať na to dítě přijde samo
      const again = dry.current++ > 0;
      setNote(again ? 'Zkus rozlomit jednu desítku.' : 'Jednotky došly. Kde vezmeš další?');
      if (again) setHint('break');
      return;
    }
    const next = give(shop, k);
    const over = worth(next.till) - good.price;
    sound.tap(k === 'tens' ? 9 : next.till.ones % 10);
    setShop(next);
    setNote(over > 0 ? 'To je o ' + over + ' víc. Prodavač nemá drobné, něco si vezmi zpátky.' : '');
  };
  const back = (k: Piece) => {
    if (paid) return;
    const next = takeBack(shop, k);
    if (next === shop) return;
    sound.tap(1);
    setShop(next);
    const over = good ? worth(next.till) - good.price : 0;
    setNote(over > 0 ? 'Pořád je to o ' + over + ' víc.' : '');
  };
  const help = () => {
    if (won || paid) return;
    if (good) {
      const missing = good.price - worth(till);
      if (missing < 0) setNote('Na pultu je o ' + -missing + ' víc. Klepni na žluté kostky, ať se vrátí.');
      else if (purse.ones < missing % 10) { setHint('break'); setNote('Jednotek je málo. Zkus rozlomit jednu desítku.'); }
      else setNote('Na pultu je ' + worth(till) + ', ještě chybí ' + missing + '.');
      return;
    }
    const a = advice(order, bag);
    if (!a) return;
    setHint('add' in a ? a.add : a.back);
    setNote('add' in a ? 'Zkus třeba tohle: ' + GOODS[order.goods[a.add].id].toLowerCase() + '.' : 'S touhle věcí to nevyjde, zkus ji vrátit: ' + GOODS[order.goods[a.back].id].toLowerCase() + '.');
  };
  const tieable = canTie(shop);

  return (
    <main class="lesson shop" data-at={at} data-wish={order.wish.kind} data-money={order.money} data-left={worth(purse)} data-picked={picked ?? ''} data-won={won} data-ready={!calm && !paid}>
      <header class="top">
        <button type="button" class="round" onClick={onLeave} aria-label="Zpátky do pokoje"><Icon id="back" /></button>
        <div class="track" role="progressbar" aria-valuemin={0} aria-valuemax={orders.length} aria-valuenow={at} aria-label="Kolikáté přání">
          {orders.map((_, i) => <i key={i} class={i < at || (won && i === at) ? 'on' : i === at ? 'now' : ''} />)}
        </div>
        {!won && <button type="button" class="tool aid" onClick={help}><Icon id="help" size={26} />Poradit</button>}
      </header>

      <section class="ask" aria-live="polite">
        <div class="task">{won ? <p class="do">Přání splněno!</p> : <><p class="see">{tie(see)}</p><p class="do">{tie(todo)}</p></>}</div>
        {speaks && !won && <button type="button" class="round" onClick={() => speak(text.replace('\n', ' '))} aria-label="Přečíst nahlas"><Icon id="sound" /></button>}
      </section>

      <section class="work">
        {good ? (
          <div class="counter">
            <div class="buying"><Pic id={good.id} /><b class="price">{good.price}</b></div>
            <div class="till">
              {(['tens', 'ones'] as Piece[]).map((k) => (
                <button type="button" key={k} class="heap" data-back={k} disabled={!till[k]} onClick={() => back(k)} aria-label={'Na pultu ' + count(till[k], ...PIECE[k]) + ', vzít jednu zpátky'}><Pile piece={k} n={till[k]} till /></button>
              ))}
            </div>
            <button type="button" class="tool other" onClick={() => { if (!paid) { sound.tap(0); setNote(''); setHint(null); setShop(cancel(shop)); } }}>Vybrat něco jiného</button>
          </div>
        ) : (
          <div class={'rack n' + order.goods.length}>
            {order.goods.map((g, i) => {
              const mine = bag.includes(i);
              return (
                <button type="button" key={g.id} class={'good' + (mine ? ' mine' : '') + (hint === i ? ' hint-on' : '')} data-good={i} data-price={g.price} disabled={won} onClick={() => look(i)} aria-label={mine ? 'Vrátit: ' + GOODS[g.id] : GOODS[g.id] + ' za ' + g.price}>
                  <Pic id={g.id} /><b class="price">{g.price}</b>{mine && <span class="tag">{won ? 'Koupeno' : 'Vrátit'}</span>}
                </button>
              );
            })}
          </div>
        )}
      </section>

      <section class="write" aria-live="polite">
        <div class="sum">{receipt && !good && <Eq toks={[receipt.from, receipt.op, receipt.price, '=', receipt.op === '−' ? receipt.from - receipt.price : receipt.from + receipt.price]} />}</div>
        {note && <p class={won ? 'message right' : 'message'}>{tie(note)}</p>}
      </section>

      <footer class="dock">
        {won ? <button type="button" class="big go" ref={nextBtn} aria-disabled={calm} onClick={go}>{at + 1 === orders.length ? 'Domů do pokoje' : 'Další přání'}<Icon id="next" /></button> : (
          <div class="purse" role="group" aria-label="Peněženka">
            {(['tens', 'ones'] as Piece[]).map((k) => (
              <button type="button" key={k} class="heap" data-give={k} onClick={() => put(k)} aria-label={'V peněžence ' + count(purse[k], ...PIECE[k]) + (good ? ', dát jednu na pult' : '')}><Pile piece={k} n={purse[k]} till={false} /></button>
            ))}
            {tieable
              ? <button type="button" class="tool swap" data-swap="tie" disabled={paid} onClick={() => { sound.tap(9); setNote('Z deseti jednotek je zase jedna desítka.'); setShop(tieTen(shop)); }}>Svázat deset</button>
              : <button type="button" class={hint === 'break' ? 'tool swap hint-on' : 'tool swap'} data-swap="break" disabled={paid || !canBreak(shop)} onClick={() => { sound.tooLittle(); setHint(null); setNote(''); setShop(breakTen(shop)); }}>Rozlomit desítku</button>}
          </div>
        )}
      </footer>
    </main>
  );
}

interface Props { profile: Profile; update: (fn: (p: Profile) => Profile) => void; go: (path: string, replace?: boolean) => void }

/** Pokoj a obchod. Do lekcí, opakování ani do příkladů z miniher nezasahuje. */
export function ShopScreen({ profile, update, go }: Props) {
  const [visit, setVisit] = useState<{ nth: number; orders: Order[] } | null>(null);
  const [fresh, setFresh] = useState<string[]>([]);
  const have = useMemo(() => GOOD_IDS.filter((g) => profile.room[g]), [profile.room]);
  const enterShop = () => {
    const nth = profile.games.obchod ?? 0;
    setFresh([]);
    setVisit({ nth, orders: makeVisit(nth, have, Math.random) });
  };
  if (visit) {
    return (
      <Visit orders={visit.orders} voice={profile.voice} onLeave={() => setVisit(null)} onEnd={() => setVisit(null)}
        onWish={(ids, last) => {
          setFresh((f) => [...f, ...ids.filter((g) => !profile.room[g])]);
          update((p) => ({
            ...p,
            room: { ...p.room, ...Object.fromEntries(ids.map((g) => [g, (p.room[g] ?? 0) + 1])) },
            games: last ? { ...p.games, obchod: (p.games.obchod ?? 0) + 1 } : p.games,
          }));
        }} />
    );
  }
  return (
    <main class="page room">
      <header class="top">
        <button type="button" class="round" onClick={() => go('mesto', true)} aria-label="Zpátky do města"><Icon id="back" /></button>
        <h1>Tvůj pokoj</h1>
      </header>
      <Room have={have} fresh={fresh} />
      <div class="room-text">
        <p>{!have.length ? 'Pokoj je zatím prázdný. V obchodě vybereš, co v něm bude.' : have.length === GOOD_IDS.length ? 'Pokoj je zařízený. Nakupovat můžeš dál, pokaždé s jiným přáním.' : 'V pokoji ' + (have.length === 1 ? 'je ' : have.length < 5 ? 'jsou ' : 'je ') + count(have.length, 'věc', 'věci', 'věcí') + ' z ' + GOOD_IDS.length + '.'}</p>
        <button type="button" class="big go" onClick={enterShop}>Do obchodu<Icon id="next" /></button>
      </div>
    </main>
  );
}
