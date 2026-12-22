import type { JSX } from 'preact';
import { BridgeGame } from './Bridge';
import { DragonGame } from './Dragon';
import type { Topic } from './facts';
import type { GameProps } from './play';
import { PotionGame } from './Potion';
import { RocketGame } from './Rocket';

export type GameId = 'raketa' | 'drak' | 'most' | 'lektvar';
export interface GameInfo { id: GameId; title: string; aim: string; topics: Topic[]; play: (p: GameProps) => JSX.Element }

const ALL: Topic[] = ['do10', 'do20', 'do100', 'krat', 'deleno'];

export const GAMES: GameInfo[] = [
  { id: 'raketa', title: 'Raketa', aim: 'Spočítej, jak má být raketa velká, silná a jak daleko má letět.', topics: ALL, play: RocketGame },
  { id: 'drak', title: 'Hladový drak', aim: 'Hoď drakovi jídlo, na které má právě chuť.', topics: ALL, play: DragonGame },
  { id: 'most', title: 'Most k princezně', aim: 'Postav mosty, které přesně sedí, a dojdi až k věži.', topics: ALL, play: BridgeGame },
  { id: 'lektvar', title: 'Kouzelný lektvar', aim: 'Namíchej do kotlíku přesně tolik, kolik je v receptu.', topics: ['do10', 'do20', 'do100', 'krat'], play: PotionGame },
];
export const gameById = (id: string | undefined) => GAMES.find((g) => g.id === id);
