import { useMemo } from 'preact/hooks';
import { count } from '../content/texts';
import { Eq } from '../screens/Eq';
import { Pad } from '../screens/Pad';
import type { FigureId } from '../town/Figure';
import { At, Burst, Duck, Hero, Princess, Tag, Tower } from './art';
import { pickFacts, valueOf, type Fact } from './facts';
import { GameFrame, Scene, useRound, useTyping, type GameProps } from './play';
import { ratio, type Round } from './round';

const LEFT = 270;
const GAP = 400;
const DECK = 262;

/** Jak se příklad promění v most: šířka propasti, co už leží a jak velký je jeden dodaný díl. */
export function plan(f: Fact): { width: number; laid: number; piece: number; see: string; todo: string } {
  const { op, a, b } = f;
  const cubes = (n: number) => count(n, 'kostka', 'kostky', 'kostek');
  if (op === '+') return { width: a + b, laid: 0, piece: 1, see: 'Přes vodu vede most ze dvou částí. Jedna má ' + count(a, 'kostku', 'kostky', 'kostek') + ', druhá ' + b + '.', todo: 'Kolik kostek na most potřebuješ?' };
  if (op === '−') return { width: a, laid: b, piece: 1, see: 'Přes vodu patří ' + cubes(a) + '. ' + b + ' už tam leží.', todo: 'Kolik kostek ještě chybí?' };
  if (op === '·') return { width: a * b, laid: 0, piece: 1, see: 'Most má ' + count(a, 'díl', 'díly', 'dílů') + ' a každý díl má ' + count(b, 'kostku', 'kostky', 'kostek') + '.', todo: 'Kolik kostek na most potřebuješ?' };
  return { width: a, laid: 0, piece: b, see: 'Přes vodu patří ' + cubes(a) + '. Jeden díl mostu má ' + count(b, 'kostku', 'kostky', 'kostek') + '.', todo: 'Kolik dílů potřebuješ?' };
}

/** Kostky vedle sebe. Když jsou moc drobné, kreslí se po desítkách. */
function Deck({ from, units, u, part, unit }: { from: number; units: number; u: number; part: 'a' | 'b'; unit: number }) {
  const step = unit > 1 ? unit : u >= 9 ? 1 : 10;
  const n = Math.ceil(units / step);
  return (
    <g>
      {Array.from({ length: n }, (_, i) => {
        const w = Math.min(step, units - i * step) * u;
        return (
          <g key={i} class={part === 'b' ? 'lay' : ''} style={part === 'b' ? { animationDelay: Math.round((i / n) * 700) + 'ms' } : undefined}>
            <rect x={from + i * step * u + 0.6} y={DECK + 5} width={Math.max(1, w - 1.2)} height={24} rx={Math.min(5, w / 4)} fill={'var(--' + part + '-dark)'} />
            <rect x={from + i * step * u + 0.6} y={DECK} width={Math.max(1, w - 1.2)} height={24} rx={Math.min(5, w / 4)} fill={'var(--' + part + ')'} />
          </g>
        );
      })}
    </g>
  );
}

/** Most delší než propast se mezi břehy vyboulí. Vrátí výšku oblouku pro danou délku. */
function bulge(long: number): number {
  let h = 0;
  // délka paraboly nad tětivou GAP, stačí hrubé hledání po dvou bodech
  const len = (y: number) => { let s = 0; let px = 0; let py = 0; for (let i = 1; i <= 24; i++) { const t = i / 24; const x = GAP * t; const yy = 4 * y * t * (1 - t); s += Math.hypot(x - px, yy - py); px = x; py = yy; } return s; };
  while (len(h) < GAP * long && h < 190) h += 2;
  return h;
}

function Water({ front }: { front?: boolean }) {
  return front
    ? <path class="waves" d={'M-1000 352' + 'q25 -14 50 0t50 0'.repeat(30) + 'V1100H-1000Z'} fill="#4fa9cf" opacity={0.85} />
    : <path d={'M-1000 330' + 'q30 -14 60 0t60 0'.repeat(25) + 'V1100H-1000Z'} fill="#7cc4e0" />;
}

function Crossing({ round, value, fact, figure, last }: { round: Round; value: number; fact: Fact; figure: FigureId; last: boolean }) {
  const act = round.phase === 'act' ? round.verdict : null;
  const { width, laid, piece } = plan(fact);
  const u = GAP / width;
  // délka celého mostu vůči propasti, přehnaná jen tolik, aby byl rozdíl vždycky vidět
  const need = width - laid;
  const built = act ? need * ratio(round.given!, value, 0, 2.2, 0.06) : 0;
  const long = Math.min(1.45, Math.max((laid + built) / width, act === 'high' ? 1.1 : 0));
  const short = act === 'low' ? Math.min(0.93, long) : long;
  const arch = act === 'high' ? bulge(long) : 0;
  const road = 'M' + LEFT + ' ' + (DECK + 14) + 'Q' + (LEFT + GAP / 2) + ' ' + (DECK + 14 - 2 * arch) + ' ' + (LEFT + GAP) + ' ' + (DECK + 14);
  const far = Math.max(0, Math.round(GAP * short + 40));
  return (
    <g class={'crossing ' + (act ?? '')}>
      <rect x={-1000} y={-600} width={3000} height={1000} fill="#d9eef9" />
      <path d="M-1000 270L-300 120L-60 230L180 90L420 240L640 130L900 250L1200 110L1500 230L2000 130V500H-1000Z" fill="#bcd8ea" />
      {!last && <path d="M300 320Q500 150 700 320Z" fill="#a9cdb0" />}
      {!last && (
        <At x={500} y={232} s={0.28 + round.at * 0.05}>
          <At x={-90} y={0} s={0.8}><Tower h={150} /></At><At x={90} y={0} s={0.8}><Tower h={150} /></At><Tower h={240} tenant />
        </At>
      )}
      <Water />
      <path d={'M-1000 ' + DECK + 'H' + LEFT + 'L' + (LEFT - 14) + ' 420H-1000Z'} fill="#a98a63" /><rect x={-1000} y={DECK - 2} width={1000 + LEFT} height={16} rx={6} fill="var(--grass-dark)" />
      <path d={'M2000 ' + DECK + 'H' + (LEFT + GAP) + 'L' + (LEFT + GAP + 14) + ' 420H2000Z'} fill="#a98a63" /><rect x={LEFT + GAP} y={DECK - 2} width={1400} height={16} rx={6} fill="var(--grass-dark)" />
      <At x={LEFT + GAP + 72} y={DECK}><Tower h={last ? 196 : 92} open={act === 'ok'} tenant={last} /></At>

      <path d={'M' + LEFT + ' ' + (DECK + 62) + 'H' + (LEFT + GAP) + 'M' + LEFT + ' ' + (DECK + 50) + 'v24M' + (LEFT + GAP) + ' ' + (DECK + 50) + 'v24'} stroke="var(--ink)" stroke-width={4} stroke-linecap="round" />
      <Tag x={LEFT + GAP / 2} y={DECK + 62} text={fact.op === '−' || fact.op === ':' || act === 'ok' ? String(width) : '?'} />

      {laid > 0 && act !== 'high' && <Deck from={LEFT} units={laid} u={u} part="a" unit={1} />}
      {!act && <path d={'M' + (LEFT + laid * u + 3) + ' ' + DECK + 'H' + (LEFT + GAP - 3) + 'V' + (DECK + 26) + 'H' + (LEFT + laid * u + 3) + 'Z'} fill="rgb(255 255 255 / .55)" stroke="var(--b-dark)" stroke-width={4} stroke-dasharray="11 8" />}
      {/* díly ze zadání; u dělení ne, tam je jejich počet právě výsledek */}
      {!act && (fact.op === '·' ? Array.from({ length: fact.a - 1 }, (_, k) => (k + 1) / fact.a) : fact.op === '+' ? [fact.a / width] : []).map((f) => <path key={f} d={'M' + (LEFT + GAP * f) + ' ' + DECK + 'v26'} stroke="var(--b-dark)" stroke-width={4} />)}
      {act && act !== 'high' && <Deck from={LEFT + laid * u} units={Math.max(0, width * short - laid)} u={u} part="b" unit={fact.op === ':' ? piece : fact.op === '·' ? fact.b : 1} />}
      {act === 'high' && <g class="spring"><path d={road} transform="translate(0 6)" stroke="var(--b-dark)" stroke-width={24} fill="none" /><path d={road} stroke="var(--b)" stroke-width={24} fill="none" />{laid > 0 && <path d={road} pathLength={100} stroke="var(--a)" stroke-width={24} stroke-dasharray={Math.round((laid / (laid + built)) * 100) + ' 200'} fill="none" />}<path d={road} stroke="var(--ink)" stroke-opacity={0.35} stroke-width={24} stroke-dasharray={'2 ' + Math.max(12, u * (u >= 9 ? 1 : 10))} fill="none" /></g>}

      <At x={LEFT - 74} y={DECK}>
        <g class="walker" style={{ '--far': far + 'px', '--mid': GAP / 2 + 74 + 'px', '--arch': -arch + 'px' }}><g class="body-roll"><Hero id={figure} size={78} /></g></g>
      </At>
      <Water front />
      {act === 'low' && <At x={LEFT - 74 + far} y={352}><g class="splash">{[-54, -28, 0, 28, 54].map((x, i) => <path key={x} d={'M' + x + ' 0q-9 -20 0 -34q9 14 0 34Z'} fill="#fff" transform={'rotate(' + (i - 2) * 16 + ')'} />)}</g><g class="surface"><At x={0} y={26}><Hero id={figure} size={78} /></At><At x={4} y={-42}><Duck /></At></g></At>}
      {act === 'ok' && <Burst x={LEFT + GAP - 30} y={DECK - 60} />}
    </g>
  );
}

function Free({ figure }: { figure: FigureId }) {
  return (
    <g>
      <rect x={-1000} y={-600} width={3000} height={1000} fill="#d9eef9" />
      <path d="M-1000 270L-300 120L-60 230L180 90L420 240L640 130L900 250L1200 110L1500 230L2000 130V500H-1000Z" fill="#bcd8ea" />
      <rect x={-1000} y={330} width={3000} height={700} fill="var(--grass)" />
      <At x={770} y={336}><Tower h={210} open /></At>
      <g class="cheer"><g transform="translate(400 206) scale(1.3)"><Princess /></g></g>
      <g class="cheer other"><At x={330} y={336}><Hero id={figure} size={120} /></At></g>
      <At x={580} y={340} s={1.3}><Duck /></At>
      <Burst x={420} y={150} />
    </g>
  );
}

export function BridgeGame(p: GameProps) {
  const facts = useMemo(() => pickFacts(p.topic, 6, Math.random, p.tough), []);
  const values = facts.map(valueOf);
  const play = useRound(values, (i, clean) => p.onSolved(facts[i], clean), p.onEnd);
  const { round, value } = play;
  const typing = useTyping(round.phase === 'ask', play.submit);
  const i = Math.min(round.at, facts.length - 1);
  const fact = facts[i];
  const last = i === facts.length - 1;
  const { see, todo, piece } = plan(fact);
  const said = (n: number) => (piece > 1 ? count(n, 'díl', 'díly', 'dílů') : count(n, 'kostka', 'kostky', 'kostek'));
  const message = round.verdict === 'ok' ? (round.together ? 'Takhle to vyjde: ' + value + '. ' : 'Přesně! ') + (last ? 'Princezna je volná!' : 'Jdeme dál k zámku.')
    : round.verdict === 'low' ? said(round.given!) + ' je málo. Žbluňk do vody!'
    : round.verdict === 'high' ? said(round.given!) + ' je moc. Most se vyboulil a jede se zpátky!' : '';
  return (
    <GameFrame id="most" round={round} value={value} calm={play.calm} voice={p.voice} see={see} todo={todo} message={message}
      fact={fact} help={play.help} onHelp={play.toggleHelp} onLeave={p.onLeave} onAgain={p.onAgain}
      scene={<Scene crop={round.phase === 'end' ? '210 -120 660 620' : '130 -10 690 460'} wide={round.phase === 'end' ? undefined : '130 0 690 420'}>{round.phase === 'end' ? <Free figure={p.figure} /> : <Crossing key={round.at} round={round} value={value} fact={fact} figure={p.figure} last={last} />}</Scene>}
      write={<Eq toks={[fact.a, fact.op, fact.b, '=', { slot: 0 }]} typed={[round.phase === 'act' ? String(round.given) : typing.typed]} active={round.phase === 'ask' ? 0 : -1} answer={round.verdict === 'ok' ? [value] : null} />}
      dock={<Pad off={round.phase !== 'ask'} empty={typing.typed === ''} calm={play.calm} onKey={typing.key} />}
      end={{ title: 'Princezna je venku!', text: 'Šest mostů drží. Kačena se nastěhovala do věže.' }} />
  );
}
