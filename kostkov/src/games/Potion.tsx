import { useEffect, useMemo, useState } from 'preact/hooks';
import * as sound from '../audio/sound';
import type { FigureId } from '../town/Figure';
import { At, Burst, Cauldron, HERBS, Hero, Tag } from './art';
import { GameFrame, Scene, useRound, useTall, type GameProps } from './play';
import { makeRecipes, MAX_ITEMS, type PotionTopic } from './recipes';

/** Co lektvar udělá, když je v něm přesně tolik, kolik má být. */
const SPELLS = [
  { id: 'let', name: 'Lektvar na létání', done: 'Létáš!' },
  { id: 'duha', name: 'Duhový lektvar', done: 'Svítíš jako duha!' },
  { id: 'obr', name: 'Lektvar na růst', done: 'Je z tebe obr!' },
  { id: 'duch', name: 'Lektvar neviditelnosti', done: 'Kam se to poděl kouzelník?' },
];

const Room = () => (
  <g>
    <rect x={-1000} y={-600} width={3000} height={1000} fill="#54447d" />
    {Array.from({ length: 16 }, (_, i) => <path key={i} d={'M' + (-900 + i * 180) + ' -600V350'} stroke="#4a3b70" stroke-width={5} />)}
    <rect x={-1000} y={344} width={3000} height={700} fill="#2f2450" />
    <rect x={812} y={34} width={120} height={132} rx={60} fill="#1d2550" stroke="#8b78bd" stroke-width={9} /><circle cx={886} cy={82} r={21} fill="#ffe9a8" /><circle cx={842} cy={118} r={3} fill="#fff" /><circle cx={850} cy={66} r={2} fill="#fff" />
  </g>
);

function Taster({ figure, spell }: { figure: FigureId; spell: string }) {
  return (
    <g class={'taster ' + spell}>
      {spell === 'duha' && <g class="rainbow">{['#d8433b', '#ff8f33', '#ffd34f', '#4fb062', '#2b59c3', '#8a5fc0'].map((c, i) => <path key={c} d={'M' + (-124 + i * 13) + ' -6A' + (124 - i * 13) + ' ' + (124 - i * 13) + ' 0 0 1 ' + (124 - i * 13) + ' -6'} stroke={c} stroke-width={13} fill="none" />)}</g>}
      <g class="one">
        {spell === 'let' && <g class="flap"><path d="M-40 -56Q-104 -112 -112 -46Q-92 -52 -90 -34Q-70 -42 -40 -34Z" fill="#fff" /><path d="M40 -56Q104 -112 112 -46Q92 -52 90 -34Q70 -42 40 -34Z" fill="#fff" /></g>}
        <g class="self"><Hero id={figure} size={112} /></g>
        {spell === 'duch' && <g class="ghost"><rect x={-46} y={-94} width={92} height={90} rx={34} fill="none" stroke="#fff" stroke-width={4} stroke-dasharray="9 9" />{[-17, 17].map((x) => <g key={x}><circle cx={x} cy={-50} r={12} fill="#fff" /><circle cx={x} cy={-50} r={6} fill="var(--ink)" /></g>)}</g>}
        {spell === 'pena' && <g class="beard">{[[-34, -22, 17], [-12, -14, 21], [14, -14, 20], [36, -24, 16], [0, -96, 22], [-22, -90, 16], [22, -92, 17]].map(([x, y, r]) => <circle key={x + '-' + y} cx={x} cy={y} r={r} fill="#d8f8c8" />)}</g>}
      </g>
    </g>
  );
}

export function PotionGame(p: GameProps) {
  const recipes = useMemo(() => makeRecipes(p.topic as PotionTopic, 4, Math.random), []);
  const play = useRound(recipes.map((r) => r.target), () => undefined, p.onEnd);
  const { round, value } = play;
  const i = Math.min(round.at, recipes.length - 1);
  const recipe = recipes[i];
  const spell = SPELLS[(p.nth + i) % SPELLS.length];
  const [pot, setPot] = useState<number[]>([]);
  /** suroviny, které už v tomhle receptu prošly kotlíkem: u nich je vidět i výsledek */
  const [known, setKnown] = useState<number[]>([]);
  useEffect(() => { setPot([]); setKnown([]); }, [round.at]);
  // po třetí chybě ukáže hra jednu z cest
  useEffect(() => { if (round.together) setPot(recipe.solution); }, [round.together]);
  const live = round.phase === 'ask';
  const tall = useTall();
  const act = round.phase === 'act' ? round.verdict : null;
  const full = pot.length >= MAX_ITEMS;
  const sum = pot.reduce((s, k) => s + recipe.items[k].value, 0);
  const add = (k: number) => { if (!live || full) return; sound.tap(pot.length + 2); setPot([...pot, k]); };
  const drop = (at: number) => { if (!live) return; sound.tap(0); setPot(pot.filter((_, j) => j !== at)); };
  // jakmile se suroviny změní, stará hláška už neplatí
  const message = live && sum !== round.given ? '' : round.verdict === 'ok' ? (round.together ? 'Takhle to vyjde. ' : 'Přesně ' + value + '! ') + spell.done
    : round.verdict === 'low' ? 'Vyšlo ' + round.given + ', to je málo. Něco přidej.'
    : round.verdict === 'high' ? 'Vyšlo ' + round.given + ', to je moc. Něco vyndej.' : '';
  const mood = act === 'ok' ? spell.id : act === 'low' ? 'mini' : act === 'high' ? 'pena' : '';

  return (
    <GameFrame id="lektvar" round={round} value={value} calm={play.calm} voice={p.voice}
      see={spell.name + '. Každou surovinu můžeš přidat i víckrát.'} todo={'Přidej dohromady přesně ' + value + ' a zamíchej.'} message={message}
      onLeave={p.onLeave} onAgain={p.onAgain}
      scene={round.phase === 'end' ? (
        <Scene crop="190 -120 500 560">
          <Room />
          <At x={440} y={316}><Cauldron><g class="bath"><At x={0} y={-104}><Hero id={p.figure} size={124} /></At>{[[-88, -124, 22], [-58, -112, 26], [62, -112, 27], [92, -124, 20], [-20, -106, 22], [22, -106, 22]].map(([x, y, r]) => <circle key={x} cx={x} cy={y} r={r} fill="#e6fbdc" />)}</g></Cauldron></At>
          <Burst x={440} y={110} />
        </Scene>
      ) : (
        <Scene crop="270 -110 600 560">
          <Room />
          {/* nastojato visí cedulka nad kouzelníkem místo nad levým okrajem */}
          <At x={tall ? 762 : 126} y={tall ? -6 : 104}><rect x={-88} y={-72} width={176} height={132} rx={14} fill="#fff3cf" stroke="#c99a5a" stroke-width={5} /><text x={0} y={-36} text-anchor="middle" font-size={20} fill="var(--ink)" font-family="var(--font-text)">V kotlíku má být</text><text class="num" y={36} text-anchor="middle" font-size={68} fill="var(--ink)">{value}</text></At>
          <At x={440} y={316}>
            <g class={'pot ' + (act ?? '')}><Cauldron>
              {[[-60, 8], [-14, 11], [34, 7], [66, 10]].map(([x, r], k) => <circle key={x} class="bub" cx={x} cy={-124} r={r} fill="#c8f7b4" style={{ animationDelay: k * 0.4 + 's' }} />)}
              {act && <g class="spoon"><path d="M0 -118L46 -262" stroke="#b98452" stroke-width={15} stroke-linecap="round" /></g>}
              {act === 'high' && <g class="foam">{[[-96, -112, 34], [-52, -128, 40], [0, -134, 46], [54, -128, 40], [98, -110, 34], [-120, -66, 27], [122, -60, 28], [-116, -20, 23], [120, -14, 24], [-30, -98, 30], [36, -96, 30]].map(([x, y, r]) => <circle key={x + '-' + y} cx={x} cy={y} r={r} fill={r % 2 ? '#c8f7b4' : '#e6fbdc'} />)}</g>}
            </Cauldron></g>
            {pot.length > 0 && <g key={pot.length} class="plop"><g transform="translate(0 -200) scale(1.2)">{HERBS[pot[pot.length - 1]].pic()}</g></g>}
          </At>
          {act && <g class="late-pop"><Tag x={440} y={92} text={String(round.given)} tone={act === 'ok' ? '#c8f7b4' : 'var(--b-light)'} size={40} /></g>}
          <At x={760} y={346}><Taster key={round.at + '-' + round.tries + round.phase} figure={p.figure} spell={mood} /></At>
          {act === 'ok' && <Burst x={760} y={250} />}
        </Scene>
      )}
      write={
        <div class="mix" aria-label="V kotlíku">
          {pot.length === 0 ? <span class="empty">Zatím bez surovin.</span> : pot.map((k, at) => (
            <button type="button" key={at} class="chip" disabled={!live} onClick={() => drop(at)} aria-label={'Vyndat ' + recipe.items[k].label}>{at > 0 && <i>+</i>}<span>{recipe.items[k].label}{known.includes(k) && recipe.items[k].label !== String(recipe.items[k].value) && <small>{'= ' + recipe.items[k].value}</small>}</span><b><svg width={12} height={12} viewBox="0 0 12 12" aria-hidden="true"><path d="M2 2L10 10M10 2L2 10" stroke="#fff" stroke-width={2.6} stroke-linecap="round" /></svg></b></button>
          ))}
        </div>
      }
      dock={
        <div class="shelf">
          {recipe.items.map((it, k) => (
            <button type="button" key={k} class="big jar" data-item={k} data-worth={it.value} disabled={!live || full} onClick={() => add(k)} aria-label={'Přidat ' + it.label}>
              <svg width={48} height={48} viewBox="-25 -25 50 50" aria-hidden="true">{HERBS[k].pic()}</svg>{it.label}
            </button>
          ))}
          <button type="button" class="big go stir" disabled={!live || !pot.length} aria-disabled={play.calm} onClick={() => { if (play.submit(sum)) setKnown([...known, ...pot]); }}>Zamíchat</button>
        </div>
      }
      end={{ title: 'Všechny lektvary hotové!', text: 'Kotlík už má volno, tak je v něm koupel s pěnou.' }} />
  );
}
