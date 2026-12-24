import { useMemo } from 'preact/hooks';
import { count } from '../content/texts';
import { Eq } from '../screens/Eq';
import { Pad } from '../screens/Pad';
import { FIGURES, type FigureId } from '../town/Figure';
import { At, Burst, Hero, HULL, PLANETS, Rocket, Tag } from './art';
import { pickFacts, valueOf } from './facts';
import { GameFrame, Scene, useRound, useTyping, type GameProps } from './play';
import { ratio, type Round } from './round';

/** Každý let má tři výpočty. Velikost odpovědi vždycky řídí to, co se s raketou stane. */
const STEPS = [
  {
    see: 'Raketa musí být tak velká, aby se do ní všichni vešli.', todo: 'Vypočítej, kolik má mít sedadel.',
    low: (n: number) => count(n, 'sedadlo', 'sedadla', 'sedadel') + ' je málo. Nikdo se dovnitř nevejde!',
    high: (n: number) => count(n, 'sedadlo', 'sedadla', 'sedadel') + ' je moc. Raketa prorazila střechu!',
    ok: () => 'Všichni sedí uvnitř.',
  },
  {
    see: 'Raketa musí být tak silná, aby vyletěla až do vesmíru.', todo: 'Vypočítej, jakou sílu má mít motor.',
    low: (n: number) => 'Síla ' + n + ' je málo. Raketa jen poskočila!',
    high: (n: number) => 'Síla ' + n + ' je moc. Raketa se převrátila a zapíchla se do země!',
    ok: () => 'Raketa letí do vesmíru.',
  },
  {
    see: 'Raketa musí doletět přesně k planetě.', todo: 'Vypočítej, jak daleko má letět.',
    low: (n: number) => 'Doletěla jen na ' + n + '. Planeta je ještě dál.',
    high: (n: number) => 'Doletěla až na ' + n + '. Planetu minula!',
    ok: (planet: string) => 'Přistáli jste ' + planet + '!',
  },
];

const STARS = Array.from({ length: 46 }, (_, i) => ({ x: (i * 397) % 1700 - 350, y: (i * 211) % 620 - 110, r: 1.4 + (i % 4) * 0.7 }));
const Stars = () => <g>{STARS.map((s, i) => <circle key={i} cx={s.x} cy={s.y} r={s.r} fill="#fff" opacity={0.5 + (i % 3) * 0.25} />)}</g>;
const Night = () => <><rect x={-1000} y={-600} width={3000} height={1600} fill="#1d2550" /><Stars /></>;
const Ground = () => <><rect x={-1000} y={348} width={3000} height={700} fill="var(--grass)" /><rect x={-1000} y={348} width={3000} height={12} fill="#93d68d" /></>;
const Cloud = ({ x, y, s = 1 }: { x: number; y: number; s?: number }) => <g transform={'translate(' + x + ' ' + y + ') scale(' + s + ')'} fill="#fff"><circle cx={-34} r={22} /><circle cy={-12} r={31} /><circle cx={36} r={24} /><rect x={-56} y={0} width={116} height={24} rx={12} /></g>;

function Hangar({ round, value, figure }: { round: Round; value: number; figure: FigureId }) {
  const act = round.phase === 'act' ? round.verdict : null;
  const s = act ? ratio(round.given!, value, 0.3, 1.9, 0.34) : 1;
  const seat = act === 'low' ? -196 * s : -92 * s;
  const friends = FIGURES.filter((f) => f !== figure).slice(0, 2);
  return (
    <g class={'hangar ' + (act ?? '')}>
      <rect x={-1000} y={-600} width={3000} height={1000} fill="#c5e8f7" />
      <Cloud x={120} y={90} /><Cloud x={880} y={60} s={0.8} />
      <Ground />
      <path d="M372 112L500 62L628 112V350H372Z" fill="#5a6c92" />
      {[0, 1, 2, 3].map((i) => <rect key={i} x={384 + i * 60} y={110} width={52} height={238} fill="#677aa2" />)}
      <rect x={352} y={92} width={24} height={258} fill="#3f4f74" /><rect x={624} y={92} width={24} height={258} fill="#3f4f74" />
      <g class="roof left"><path d="M336 98L500 40V66L336 122Z" fill="var(--rose)" /></g>
      <g class="roof right"><path d="M664 98L500 40V66L664 122Z" fill="#b83c5c" /></g>
      <At x={500} y={346}>
        {!act && <><path d={HULL + 'M-40 -66L-72 -18V14L-40 -4M40 -66L72 -18V14L40 -4M-30 -146H30'} fill="rgb(255 255 255 / .16)" stroke="#fff" stroke-width={4} stroke-dasharray="12 9" /><text class="num" y={-66} text-anchor="middle" font-size={64} fill="#fff">?</text></>}
        {act && <g class="grow" style={{ '--s': String(s) }}><Rocket rider={act === 'low' ? undefined : figure} /></g>}
      </At>
      {friends.map((f, i) => <At key={f} x={90 + i * 92} y={350}><g class={'hopper friend' + i} style={{ '--hx': 410 - i * 92 + 'px', '--hy': seat + 'px' }}><Hero id={f} size={72} /></g></At>)}
      <At x={276} y={350}><g class="hopper" style={{ '--hx': '224px', '--hy': seat + 'px' }}><Hero id={figure} size={92} /></g></At>
      {act === 'high' && <g class="late-pop"><At x={206} y={84}><text class="num" font-size={44} fill="var(--ink)" transform="rotate(-10)">Křach!</text></At></g>}
      {act === 'ok' && <Burst x={500} y={220} />}
    </g>
  );
}

function Launch({ round, value, figure }: { round: Round; value: number; figure: FigureId }) {
  const act = round.phase === 'act' ? round.verdict : null;
  const up = act === 'low' ? Math.round(150 * ratio(round.given!, value, 0.14, 0.86, 0.14)) : 0;
  return (
    <g class={'launch ' + (act ?? '')}>
      <rect x={-1000} y={-600} width={3000} height={1000} fill="#c5e8f7" />
      <Cloud x={230} y={150} /><Cloud x={790} y={180} s={0.9} />
      <g class="night"><Night /></g>
      <path d="M-1000 44H2000" stroke="var(--a)" stroke-width={4} stroke-dasharray="14 12" opacity={0.55} />
      <Tag x={250} y={44} text="vesmír" size={24} />
      <Ground />
      <rect x={410} y={338} width={180} height={18} rx={6} fill="#6b7a96" />
      <At x={500} y={326}>
        {act && <g class="smoke">{[-70, -36, 0, 36, 70].map((x, i) => <circle key={x} cx={x} cy={20} r={20 + (i % 2) * 9} fill="#fff" />)}</g>}
        <g class="lift" style={{ '--up': -up + 'px' }}>
          {act === 'low' && <g class="chute"><path d="M-70 -188Q-64 -246 0 -246Q64 -246 70 -188Q52 -199 35 -188Q18 -199 0 -188Q-18 -199 -35 -188Q-52 -199 -70 -188Z" fill="var(--b)" /><path d="M-68 -188L-11 -116M0 -188V-122M68 -188L11 -116" stroke="var(--ink)" stroke-width={3} /></g>}
          <g transform="scale(.62)"><Rocket rider={figure} flame={act !== null} /></g>
        </g>
      </At>
      {act === 'ok' && <Burst x={500} y={120} />}
    </g>
  );
}

const FROM = 170;
const TO = 740;
const LINE = 236;

function Flight({ round, value, figure, planet }: { round: Round; value: number; figure: FigureId; planet: number }) {
  const act = round.phase === 'act' ? round.verdict : null;
  const at = (given: number) => FROM + (TO - FROM) * ratio(given, value, 0.04, 1.36, 0.16);
  const missed = round.phase === 'ask' && round.given !== null ? at(round.given) : null;
  const d = act ? Math.round(at(round.given!) - FROM) : 0;
  return (
    <g class={'flight ' + (act ?? '')}>
      <Night />
      <At x={20} y={LINE + 10}><circle r={104} fill="#2f6fc0" /><path d="M-40 -84Q10 -96 50 -70Q58 -40 20 -30Q-10 -34 -20 -6Q-60 -20 -40 -84ZM30 20Q70 10 84 40Q60 84 20 88Q0 50 30 20Z" fill="#5cb86a" /></At>
      <path d={'M' + FROM + ' ' + LINE + 'H' + TO} stroke="#8ea2e0" stroke-width={5} stroke-dasharray="3 17" stroke-linecap="round" />
      <At x={TO} y={LINE}><g class="planet">{PLANETS[planet].body()}</g></At>
      <Tag x={TO} y={LINE + 98} text={act === 'ok' ? String(value) : '?'} />
      {missed !== null && <g><path d={'M' + missed + ' ' + LINE + 'v-58'} stroke="#fff" stroke-width={4} /><Tag x={missed} y={LINE - 76} text={String(round.given)} tone="var(--b-light)" /></g>}
      <At x={FROM} y={LINE}>
        <g class="fly" style={{ '--d': d + 'px' }}>
          <g class="steer"><g transform="rotate(90) scale(.46) translate(0 100)"><Rocket rider={figure} flame={act !== null} /></g></g>
        </g>
      </At>
      {act && act !== 'ok' && <g class="late-pop"><Tag x={FROM + d} y={LINE - 76} text={String(round.given)} tone="var(--b-light)" /></g>}
      {act === 'ok' && <Burst x={TO} y={LINE - 60} />}
    </g>
  );
}

function Landed({ planets, figure }: { planets: number[]; figure: FigureId }) {
  return (
    <g>
      <Night />
      {planets.map((p, i) => <At key={i} x={270 + i * 460} y={300} s={2.1}>{PLANETS[p].body()}</At>)}
      <At x={270} y={172}><Hero id={figure} size={96} /></At>
      <At x={345} y={184}><path d="M0 0V-120" stroke="#fff" stroke-width={6} stroke-linecap="round" /><path class="wave" d="M3 -118H72L54 -96L72 -74H3Z" fill="var(--rose)" /></At>
      <At x={730} y={178} s={0.8}><Rocket /></At>
      <Burst x={500} y={130} />
    </g>
  );
}

/** Výřez každého obrazu, aby se vedle něj vešly kostky. */
const CROPS = ['40 10 640 400', '180 0 600 400', '-40 40 880 400'];

export function RocketGame(p: GameProps) {
  const facts = useMemo(() => pickFacts(p.topic, 6, Math.random, p.tough), []);
  const values = facts.map(valueOf);
  const play = useRound(values, (i, clean) => p.onSolved(facts[i], clean), p.onEnd);
  const { round, value } = play;
  const typing = useTyping(round.phase === 'ask', play.submit);
  const planets = [0, 1].map((i) => (p.nth * 2 + i) % PLANETS.length);
  const i = Math.min(round.at, facts.length - 1);
  const fact = facts[i];
  const planet = planets[Math.floor(i / 3)];
  const step = STEPS[i % 3];
  const View = [Hangar, Launch, Flight][i % 3];
  const message = round.verdict === 'ok' ? (round.together ? 'Takhle to vyjde: ' + value + '. ' : 'Přesně! ') + step.ok(PLANETS[planet].on) : round.verdict ? step[round.verdict](round.given!) : '';
  return (
    <GameFrame id="raketa" round={round} value={value} calm={play.calm} voice={p.voice} see={step.see} todo={step.todo} message={message}
      fact={fact} help={play.help} onHelp={play.toggleHelp} onLeave={p.onLeave} onAgain={p.onAgain}
      scene={<Scene crop={round.phase === 'end' ? '100 -140 800 700' : CROPS[i % 3]} wide={round.phase === 'end' ? undefined : CROPS[i % 3]}>{round.phase === 'end' ? <Landed planets={planets} figure={p.figure} /> : <View key={round.at} round={round} value={value} figure={p.figure} planet={planet} />}</Scene>}
      write={<Eq toks={[fact.a, fact.op, fact.b, '=', { slot: 0 }]} typed={[round.phase === 'act' ? String(round.given) : typing.typed]} active={round.phase === 'ask' ? 0 : -1} answer={round.verdict === 'ok' ? [value] : null} />}
      dock={<Pad off={round.phase !== 'ask'} empty={typing.typed === ''} calm={play.calm} onKey={typing.key} />}
      end={{ title: 'Dva lety, dvě planety!', text: 'Přistáli jste ' + PLANETS[planets[0]].on + ' a ' + PLANETS[planets[1]].on + '.' }} />
  );
}
