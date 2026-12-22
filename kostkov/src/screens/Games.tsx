import type { JSX } from 'preact';
import { useState } from 'preact/hooks';
import { At, Cauldron, Dragon, FOODS, Hero, PLANETS, Rocket, Tower } from '../games/art';
import { keyOf, TOPICS, type Topic } from '../games/facts';
import { GAMES, type GameId, type GameInfo } from '../games/games';
import '../games/games.css';
import { learnTough, type Profile } from '../model/profile';
import type { FigureId } from '../town/Figure';
import { Icon } from './icons';

/** Obrázek hry na kartičce, kreslí se na 400 × 320. */
const PICTURES: Record<GameId, (figure: FigureId) => JSX.Element> = {
  raketa: (figure) => <g><rect x={-300} y={-300} width={1000} height={1000} fill="#1d2550" />{Array.from({ length: 22 }, (_, i) => <circle key={i} cx={(i * 157) % 420 - 10} cy={(i * 89) % 330} r={1.6 + (i % 3)} fill="#fff" opacity={0.7} />)}<At x={300} y={88} s={0.95}>{PLANETS[0].body()}</At><At x={132} y={252} s={1.05} r={24}><Rocket rider={figure} flame /></At></g>,
  drak: () => <g><rect x={-300} y={-300} width={1000} height={1000} fill="#fdebc8" /><path d="M-300 230Q80 170 400 226T900 210V900H-300Z" fill="#8fce86" /><At x={236} y={312} s={0.84}><Dragon /></At><At x={48} y={236} s={1.25}>{FOODS[3]()}</At></g>,
  most: (figure) => <g><rect x={-300} y={-300} width={1000} height={1000} fill="#d9eef9" /><rect x={-300} y={262} width={1000} height={400} fill="#4fa9cf" /><rect x={-300} y={214} width={390} height={300} fill="#a98a63" /><rect x={-300} y={212} width={390} height={14} fill="var(--grass-dark)" /><rect x={248} y={214} width={600} height={300} fill="#a98a63" /><rect x={248} y={212} width={600} height={14} fill="var(--grass-dark)" />{[0, 1, 2, 3].map((i) => <g key={i}><rect x={92 + i * 39} y={219} width={37} height={30} rx={6} fill={i < 2 ? 'var(--a-dark)' : 'var(--b-dark)'} /><rect x={92 + i * 39} y={213} width={37} height={30} rx={6} fill={i < 2 ? 'var(--a)' : 'var(--b)'} /></g>)}<At x={318} y={212} s={0.88}><Tower h={164} tenant /></At><At x={46} y={212}><Hero id={figure} size={78} /></At></g>,
  lektvar: () => <g><rect x={-300} y={-300} width={1000} height={1000} fill="#54447d" /><rect x={-300} y={276} width={1000} height={400} fill="#2f2450" /><At x={200} y={258} s={1.05}><Cauldron>{[[-60, -140, 12], [-16, -160, 17], [30, -146, 11], [58, -172, 9]].map(([x, y, r]) => <circle key={x} cx={x} cy={y} r={r} fill="#c8f7b4" />)}</Cauldron></At></g>,
};

export const GamePicture = ({ id, figure }: { id: GameId; figure: FigureId }) => (
  <i aria-hidden="true"><svg viewBox="0 0 400 320">{PICTURES[id](figure)}</svg></i>
);

/** Rozcestník miniher. Všechny jsou otevřené. */
export function GamesMenu({ profile, go }: { profile: Profile; go: (path: string) => void }) {
  return (
    <main class="page games">
      <header class="top">
        <button type="button" class="round" onClick={() => go('mesto')} aria-label="Zpátky do města"><Icon id="back" /></button>
        <h1>Hry</h1>
      </header>
      <div class="game-cards">
        {GAMES.map((g) => (
          <button type="button" key={g.id} class="game-card" data-open={g.id} onClick={() => go('hra/' + g.id)}>
            <GamePicture id={g.id} figure={profile.figure as FigureId} />
            <span><b>{g.title}</b>{g.aim}</span>
          </button>
        ))}
      </div>
    </main>
  );
}

interface Props { game: GameInfo; profile: Profile; update: (fn: (p: Profile) => Profile) => void; go: (path: string, replace?: boolean) => void }

/** Jedna hra: nejdřív co se má počítat, pak kolo za kolem. Do postupu lekcí ani do opakování nezasahuje. */
export function GameScreen({ game, profile, update, go }: Props) {
  const [topic, setTopic] = useState<Topic | null>(null);
  const [turn, setTurn] = useState(0);
  const figure = profile.figure as FigureId;
  const leave = () => go('hry', true);
  if (!topic) {
    return (
      <main class="page games">
        <header class="top">
          <button type="button" class="round" onClick={leave} aria-label="Zpátky ke hrám"><Icon id="back" /></button>
          <h1>{game.title}</h1>
        </header>
        <div class="setup">
          <GamePicture id={game.id} figure={figure} />
          <div class="setup-text">
            <p>{game.aim}</p>
            <h2>Co chceš počítat?</h2>
            <div class="topics">
              {game.topics.map((t) => (
                <button type="button" key={t} class={profile.gameTopic === t ? 'big last' : 'big'} data-topic={t}
                  onClick={() => { update((p) => ({ ...p, gameTopic: t })); setTopic(t); }}>{TOPICS[t].name}<small>{TOPICS[t].sample}</small></button>
              ))}
            </div>
          </div>
        </div>
      </main>
    );
  }
  const Game = game.play;
  return (
    <Game key={turn} topic={topic} figure={figure} voice={profile.voice} nth={profile.games[game.id] ?? 0} tough={profile.tough}
      onSolved={(fact, clean) => update((p) => learnTough(p, keyOf(fact), clean))}
      onEnd={() => update((p) => ({ ...p, games: { ...p.games, [game.id]: (p.games[game.id] ?? 0) + 1 } }))}
      onAgain={() => setTurn(turn + 1)} onLeave={leave} />
  );
}
