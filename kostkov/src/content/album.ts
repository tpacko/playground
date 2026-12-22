import type { Outcome } from '../model/levels';
import type { Profile } from '../model/profile';
import { makeTask, type TaskSpec } from '../model/tasks';
import type { Mode, Task } from '../model/types';

export interface Discovery { id: string; title: string; text: string; sample: TaskSpec }

/** Objevy odměňují myšlenku nebo vytrvalost, nikdy rychlost. */
export const DISCOVERIES: Discovery[] = [
  { id: 'pohled', title: 'Vidím to najednou', text: 'Malé množství jde poznat hned, bez počítání po jedné.', sample: { mode: 'flash', n: [4, 0] } },
  { id: 'petka', title: 'Pět a kousek', text: 'Čísla od šesti do deseti jsou pět a ještě něco.', sample: { mode: 'flash', n: [8, 1] } },
  { id: 'cesty', title: 'Všechny cesty k sedmičce', text: 'Sedm jde rozdělit šesti způsoby. Pod sebou vypadají jako schody.', sample: { mode: 'ways', n: [7] } },
  { id: 'sourozenci', title: 'Plus a minus jsou sourozenci', text: 'Co spojíš, to můžeš zase rozdělit.', sample: { mode: 'take', n: [8, 3] } },
  { id: 'krabice', title: 'Vidím i do zavřené krabice', text: 'Kostky si jde představit, i když nejsou vidět.', sample: { mode: 'join', n: [4, 3] } },
  { id: 'vzdalenost', title: 'Minus je vzdálenost', text: 'Rozdíl dvou čísel je cesta mezi nimi.', sample: { mode: 'dist', n: [8, 13] } },
  { id: 'most', title: 'Most přes desítku', text: 'Nejdřív doplň desítku, pak přidej zbytek.', sample: { mode: 'bridge', n: [8, 5] } },
  { id: 'dvojnik', title: 'Dvojník a jedna navíc', text: '6 + 7 je skoro 6 + 6.', sample: { mode: 'doubles', n: [6, 1] } },
  { id: 'svazek', title: 'Deset je jedna tyč', text: 'Deset kostek se spojí a počítá se s nimi najednou.', sample: { mode: 'bundle', n: [34] } },
  { id: 'skoky', title: 'Stejné skoky', text: 'Násobek je několik stejně dlouhých skoků.', sample: { mode: 'skip', n: [4, 5] } },
  { id: 'otoceny', title: 'Otočený obdélník', text: 'Když obdélník otočíš, kostek je pořád stejně.', sample: { mode: 'turn', n: [3, 5] } },
  { id: 'rez', title: 'Rozříznutý obdélník', text: 'Těžké násobení rozdělíš na dvě lehká.', sample: { mode: 'gridcut', n: [7, 6, 5] } },
  { id: 'devitka', title: 'Deset bez jedné', text: 'Devět řad je deset řad bez jedné.', sample: { mode: 'gridcut', n: [9, 6, -1] } },
  { id: 'ctverec', title: 'Čtverec', text: 'Když jsou obě strany stejné, vznikne čtverec.', sample: { mode: 'gridcut', n: [6, 6, 5] } },
  { id: 'strana', title: 'Dělení je strana obdélníku', text: 'Dělit znamená najít stranu, kterou neznáš.', sample: { mode: 'side', n: [24, 4] } },
  { id: 'oprava', title: 'Opravená chyba', text: 'Chyba ukázala, kudy dál.', sample: { mode: 'pair10', n: [7] } },
];

export const sampleTask = (d: Discovery): Task => makeTask(d.sample, 1, 'pocet5', '1.1');

export interface Solved { task: Task; outcome: Outcome; attempts: number }

/** Které objevy právě přibyly. Volá se po vyřešení úlohy, p už obsahuje její výsledek. */
export function discovered(p: Profile, s: Solved): string[] {
  const { task: t, outcome, attempts } = s;
  if (t.free) return [];
  const clean = outcome === 'clean';
  const has = (m: Mode) => p.modes.includes(m);
  const hits: Record<string, boolean> = {
    pohled: clean && t.mode === 'flash' && t.level >= 2 && t.n[0] >= 4,
    petka: clean && t.mode === 'flash' && t.level >= 2 && t.n[0] > 5 && t.n[1] === 1,
    cesty: t.mode === 'ways' && t.n[0] === 7,
    sourozenci: has('join') && (has('take') || has('missing')),
    krabice: clean && t.level === 2 && ['join', 'take', 'missing', 'bridge', 'minus10', 'gridcut', 'times', 'cross'].includes(t.mode),
    vzdalenost: clean && t.mode === 'dist' && t.level >= 2,
    most: t.mode === 'cutShow' && t.n[2] > 0 && outcome !== 'miss',
    dvojnik: clean && t.mode === 'doubles' && t.n[1] === 1 && t.level >= 2,
    svazek: clean && t.mode === 'bundle',
    skoky: clean && t.mode === 'skip' && t.level >= 2,
    otoceny: clean && t.mode === 'turn',
    rez: t.mode === 'gridShow' && outcome !== 'miss',
    devitka: clean && t.mode === 'gridcut' && t.n[2] === -1 && t.level >= 2,
    ctverec: clean && t.mode === 'gridcut' && t.n[0] === t.n[1] && t.level >= 2,
    strana: clean && (t.mode === 'side' || t.mode === 'family') && t.level >= 2,
    oprava: outcome === 'helped' && attempts === 2,
  };
  return DISCOVERIES.map((d) => d.id).filter((id) => hits[id] && p.album[id] === undefined);
}
