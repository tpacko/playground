import { useMemo, useRef, useState } from 'preact/hooks';
import * as sound from '../audio/sound';
import { Eq } from '../screens/Eq';
import { At, Burst, Dragon, FOODS, Hero, Tag } from './art';
import { nearMisses, pickFacts, valueOf } from './facts';
import { GameFrame, Scene, useRound, useTall, type GameProps } from './play';

const PLACES = [[112, 214], [300, 214], [112, 324], [300, 324]] as const;
/** Nastojato leží deka s jídlem pod drakem. */
const BELOW = [370, 214] as const;
const MOUTH = [652, 172] as const;
/** Kratší tah je klepnutí, i to jídlo hodí. */
const TAP = 14;

interface Meal { value: number; food: number }

const Meadow = () => (
  <g>
    <rect x={-1000} y={-600} width={3000} height={1000} fill="#fdebc8" />
    <circle cx={60} cy={70} r={44} fill="#ffc94d" />
    <path d="M-1000 260Q-500 150 -100 230Q200 130 520 220Q800 120 1100 210Q1500 130 2000 250V1100H-1000Z" fill="#b6dfa0" />
    <rect x={-1000} y={262} width={3000} height={800} fill="#8fce86" />
  </g>
);

export function DragonGame(p: GameProps) {
  const facts = useMemo(() => pickFacts(p.topic, 6, Math.random, p.tough), []);
  const meals = useMemo(() => facts.map((f, i): Meal[] => {
    const all = [valueOf(f), ...nearMisses(f, Math.random)];
    for (let k = all.length - 1; k > 0; k--) { const j = Math.floor(Math.random() * (k + 1)); [all[k], all[j]] = [all[j], all[k]]; }
    return all.map((value, k) => ({ value, food: (i * 3 + k) % FOODS.length }));
  }), []);
  const values = facts.map(valueOf);
  const play = useRound(values, (i, clean) => p.onSolved(facts[i], clean), p.onEnd);
  const { round, value } = play;
  const i = Math.min(round.at, facts.length - 1);
  const fact = facts[i];
  /** co už drak v téhle otázce snědl */
  const [eaten, setEaten] = useState<{ at: number; ids: number[] }>({ at: 0, ids: [] });
  const gone = eaten.at === round.at ? eaten.ids : [];
  const [held, setHeld] = useState<{ id: number; x: number; y: number; px: number; py: number } | null>(null);
  const [toss, setToss] = useState<{ id: number; x: number; y: number } | null>(null);
  const [threw, setThrew] = useState(false);
  const svg = useRef<SVGSVGElement>(null);
  const live = round.phase === 'ask';
  const tall = useTall();
  const [ox, oy] = tall ? BELOW : [0, 0];
  const places = PLACES.map(([x, y]) => [x + ox, y + oy] as const);

  const point = (e: PointerEvent) => {
    const m = svg.current?.getScreenCTM()?.inverse();
    return m ? { x: m.a * e.clientX + m.c * e.clientY + m.e, y: m.b * e.clientX + m.d * e.clientY + m.f } : { x: 0, y: 0 };
  };
  const hurl = (id: number, x: number, y: number) => {
    if (!play.submit(meals[i][id].value)) return;
    setToss({ id, x, y });
    setEaten({ at: round.at, ids: [...gone, id] });
    setThrew(true);
  };
  const down = (id: number) => (e: PointerEvent) => {
    if (!live || play.calm || held) return;
    e.preventDefault();
    (e.currentTarget as Element).setPointerCapture(e.pointerId);
    const q = point(e);
    sound.tap(2);
    setHeld({ id, x: 0, y: 0, px: q.x, py: q.y });
  };
  const move = (e: PointerEvent) => { if (held) { const q = point(e); setHeld({ ...held, x: q.x - held.px, y: q.y - held.py }); } };
  const up = () => {
    if (!held) return;
    const [x, y] = places[held.id];
    const far = Math.hypot(held.x, held.y);
    // tah od draka pryč jídlo zase položí; nastojato je drak nahoře
    if (far < TAP || (!tall && held.x > 40) || held.y < -60) hurl(held.id, x + held.x, y + held.y);
    setHeld(null);
  };

  const act = round.phase === 'act' ? round.verdict : null;
  // po třetí chybě drak dostane správné jídlo od hry
  const right = meals[i].findIndex((m) => m.value === value);
  const fly = act ? (round.together ? { id: right, x: places[right][0], y: places[right][1] } : toss) : null;
  const message = round.verdict === 'ok' ? (round.together ? 'Chtěl ' + value + '. Mňam!' : 'Mňam! Přesně ' + value + '.')
    : round.verdict === 'low' ? round.given + ' je málo. Drakovi pořád kručí v břiše.'
    : round.verdict === 'high' ? round.given + ' je moc. Drak se nafoukl jako balón!' : '';

  const scene = round.phase === 'end' ? (
    <Scene crop="240 -90 620 560">
      <rect x={-1000} y={-600} width={3000} height={1600} fill="#bfe5f5" />
      {[[120, 90, 1], [860, 70, 0.8], [300, 330, 1.2], [780, 320, 1]].map(([x, y, s]) => <g key={x} transform={'translate(' + x + ' ' + y + ') scale(' + s + ')'} fill="#fff"><circle cx={-34} r={22} /><circle cy={-12} r={31} /><circle cx={36} r={24} /><rect x={-56} y={0} width={116} height={24} rx={12} /></g>)}
      <g class="soar"><At x={540} y={330} s={0.82} r={-8}><At x={76} y={-184} r={6}><Hero id={p.figure} size={104} /></At><Dragon mood="happy flying" /></At></g>
    </Scene>
  ) : (
    <Scene svg={svg} crop="350 -10 540 640">
      <Meadow />
      <g transform={'translate(' + ox + ' ' + oy + ')'}><path d="M24 176H392L412 396H2Z" fill="#fff" /><path d="M24 176H392L394 198H22ZM18 242H398L400 270H16ZM12 316H405L408 346H8Z" fill="#f6b8c6" opacity={0.7} /><path d="M96 176H140L132 396H80ZM228 176H272L280 396H228Z" fill="#f6b8c6" opacity={0.7} /></g>
      <g class={'bubble ' + (act ?? '')}>
        <circle cx={612} cy={92} r={7} fill="#fff" /><circle cx={594} cy={78} r={11} fill="#fff" />
        <rect x={356} y={10} width={228} height={92} rx={40} fill="#fff" />
        <text class="num" x={470} y={74} text-anchor="middle" font-size={52} fill="var(--ink)">{fact.a} {fact.op} {fact.b}</text>
      </g>
      <At x={770} y={374} s={0.94 + Math.min(round.at, 6) * 0.012}><Dragon key={round.at + '-' + round.tries + round.together} mood={act ? 'eats ' + act : round.verdict ? 'hungry' : ''} /></At>
      {act === 'low' && <g class="late-pop"><text class="num" x={560} y={306} font-size={38} fill="var(--ink)" transform="rotate(-8 560 306)">Krrr…</text></g>}
      {act === 'high' && <g class="burp"><text class="num" x={496} y={186} font-size={52} fill="#b3261e" transform="rotate(-8 496 186)">Krk!</text></g>}
      {act === 'ok' && <><At x={606} y={176}><g class="puff"><path d="M0 0Q-50 -44 -124 -26Q-96 -12 -138 6Q-96 12 -118 36Q-50 40 0 0Z" fill="#ff8a2b" /><path d="M-8 0Q-40 -22 -80 -10Q-64 0 -80 14Q-40 22 -8 0Z" fill="#ffe27a" /></g></At><Burst x={700} y={190} /></>}
      {meals[i].map((m, id) => {
        if (gone.includes(id) || (round.together && id === right)) return null;
        const [x, y] = places[id];
        const h = held?.id === id ? held : null;
        return (
          <g key={round.at + '-' + id} class={'food' + (h ? ' held' : '')} data-food={m.value} role="button" tabIndex={live ? 0 : -1} aria-label={'Hodit ' + m.value} transform={'translate(' + (x + (h?.x ?? 0)) + ' ' + (y + (h?.y ?? 0)) + ')'}
            onPointerDown={down(id)} onPointerMove={move} onPointerUp={up} onPointerCancel={() => setHeld(null)}
            onKeyDown={(e) => { if ((e.key === 'Enter' || e.key === ' ') && !e.repeat) { e.preventDefault(); hurl(id, x, y); } }}>
            <rect x={-84} y={-40} width={168} height={110} rx={20} fill="transparent" />
            {/* poprvé poskočí všechna jídla: jde je vzít a žádné z nich to nenapovídá */}
            <g class={!threw && live ? 'invite' : ''} style={{ animationDelay: 0.9 + id * 0.14 + 's' }}><g transform="translate(-36 14) scale(1.15)">{FOODS[m.food]()}</g></g>
            <Tag x={34} y={16} text={String(m.value)} size={34} />
          </g>
        );
      })}
      {fly && (
        <g key={'fly' + round.tries + round.together} transform={'translate(' + fly.x + ' ' + fly.y + ')'}>
          <g class="toss-x" style={{ '--tx': MOUTH[0] - fly.x + 'px' }}><g class="toss-y" style={{ '--ty': MOUTH[1] - fly.y + 'px' }}><g transform="scale(1.15)">{FOODS[meals[i][fly.id].food]()}</g></g></g>
        </g>
      )}
    </Scene>
  );

  return (
    <GameFrame id="drak" round={round} value={value} calm={play.calm} voice={p.voice}
      see="Drak myslí na příklad. Chce jídlo, na kterém je výsledek." todo="Vypočítej příklad a hoď mu správné jídlo." message={message}
      fact={fact} help={play.help} onHelp={play.toggleHelp} onLeave={p.onLeave} onAgain={p.onAgain}
      scene={scene}
      write={<Eq toks={[fact.a, fact.op, fact.b, '=', { ask: value }]} answer={round.verdict === 'ok' ? [value] : null} />}
      dock={null}
      end={{ title: 'Drak je najedený!', text: 'Teď tě za odměnu proletí nad Kostkovem.' }} />
  );
}
