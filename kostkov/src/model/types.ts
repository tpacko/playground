export type Level = 1 | 2 | 3;

/** Osm druhů úloh ze zadání se skládá z těchto konkrétních podob. */
export type Mode =
  | 'flash' | 'compare' | 'build'
  | 'ways' | 'cut' | 'join' | 'missing' | 'take'
  | 'where' | 'teen' | 'fwd' | 'back' | 'dist' | 'place'
  | 'pair10' | 'bridge' | 'doubles' | 'minus10'
  | 'bundle' | 'read' | 'tens' | 'ones' | 'cross'
  | 'equalize' | 'times' | 'skip'
  | 'grid' | 'turn' | 'gridcut'
  | 'deal' | 'chunk' | 'side' | 'family' | 'rest'
  | 'cutShow' | 'gridShow';

export type SkillId =
  | 'pocet5' | 'pocet10' | 'rozklad' | 'chybi' | 'teen' | 'osa' | 'skok' | 'rozdil'
  | 'do10' | 'pres10' | 'minus10' | 'desitky' | 'scit100'
  | 'x2510' | 'otoc' | 'x34' | 'x6789' | 'deleni';

/** pad = číselnice, stage = odpovědí je stavba na ploše, choice = tři tlačítka, road = cesta s dírami (model/road.ts) */
export type Input = 'pad' | 'stage' | 'choice' | 'road';

export interface Task {
  mode: Mode;
  skill: SkillId;
  lesson: string;
  level: Level;
  /** čísla úlohy, význam podle mode (viz tasks.ts) */
  n: number[];
  answer: number[];
  input: Input;
  story: boolean;
  review: boolean;
  /** volné zkoumání: nic se nehodnotí */
  free: boolean;
  /** hromádky na výběr u cesty s dírou, po chybě se vrátí stejné */
  piles?: number[];
}

/** Stav plochy během jedné úlohy. */
export interface View {
  /** krok úvodní animace, -1 = čeká, až ji dítě spustí */
  step: number;
  /** výsledek je odhalený */
  open: boolean;
  v: number;
  w: number;
  arr: number[];
  found: number[];
  /** poslední chybná odpověď, dokud ji dítě nezačne měnit */
  given: number[] | null;
  /** krok ukázky strategie, 0 = neukazuje se */
  plan: number;
  /** dítě si přivolalo kostky nebo nahlédlo do krabice */
  help: boolean;
}

export type Rng = () => number;
