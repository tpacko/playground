import { int, pick, type TaskSpec } from '../model/tasks';
import type { Level, Rng, SkillId } from '../model/types';

export interface Lesson {
  id: string;
  title: string;
  skill: SkillId;
  /** i = pořadí úlohy v lekci */
  gen: (rng: Rng, level: Level, i: number) => TaskSpec;
  /** starší lekce, která pomůže, když se dítě zasekne */
  helper?: string;
}

export interface Chapter {
  id: number;
  title: string;
  idea: string;
  lessons: Lesson[];
  /** volné hraní s jedním cílem, před lekcí, ke které jeho nástroj patří */
  explore: { lesson: string; spec: TaskSpec };
}

const t = (mode: TaskSpec['mode'], ...n: number[]): TaskSpec => ({ mode, n });
const either = (rng: Rng, p: number) => rng() < p;

export const CHAPTERS: Chapter[] = [
  {
    id: 1, title: 'Kolik jich vidíš', idea: 'Množství jde poznat najednou, bez počítání po jedné.',
    explore: { lesson: '1.5', spec: t('build', 0, 1) },
    lessons: [
      { id: '1.1', title: 'Do pěti', skill: 'pocet5', gen: (r, _l, i) => (i % 3 === 2 ? t('build', int(r, 2, 5), 0) : t('flash', int(r, 1, 5), pick(r, [0, 3]))) },
      { id: '1.2', title: 'Kostky a prsty', skill: 'pocet10', helper: '1.1', gen: (r) => t('flash', int(r, 3, 10), 2) },
      { id: '1.3', title: 'Pět a kousek', skill: 'pocet10', helper: '1.1', gen: (r) => t('flash', int(r, 6, 10), 1) },
      {
        id: '1.4', title: 'Víc, míň, stejně', skill: 'pocet10', helper: '1.3',
        gen: (r) => { const a = int(r, 3, 9); return t('compare', a, either(r, 0.25) ? a : Math.max(1, Math.min(10, a + pick(r, [-2, -1, 1, 2])))); },
      },
      { id: '1.5', title: 'Postav zpaměti', skill: 'pocet10', helper: '1.3', gen: (r) => t('build', int(r, 4, 10), pick(r, [0, 1, 3])) },
    ],
  },
  {
    id: 2, title: 'Části a celek', idea: 'Číslo se dá rozdělit a zase složit. Plus a minus jsou dva pohledy na totéž.',
    explore: { lesson: '2.1', spec: t('ways', 10) },
    lessons: [
      { id: '2.1', title: 'Rozřízni tyč', skill: 'rozklad', helper: '1.3', gen: (r) => { const w = int(r, 5, 10); return t('cut', w, int(r, 1, w - 1)); } },
      { id: '2.2', title: 'Všechny cesty k číslu', skill: 'rozklad', helper: '2.1', gen: (r, _l, i) => { if (i % 3 === 0) return t('ways', [5, 7, 6][Math.floor(i / 3) % 3]); const w = int(r, 5, 9); return t('cut', w, int(r, 1, w - 1)); } },
      { id: '2.3', title: 'Dohromady', skill: 'rozklad', helper: '2.1', gen: (r) => { const a = int(r, 1, 8); return t('join', a, int(r, 1, 10 - a)); } },
      { id: '2.4', title: 'Chybějící část', skill: 'chybi', helper: '2.1', gen: (r) => { const w = int(r, 5, 10); return t('missing', w, int(r, 1, w - 1)); } },
      { id: '2.5', title: 'Něco odešlo', skill: 'chybi', helper: '2.4', gen: (r) => { const w = int(r, 4, 10); return t('take', w, int(r, 1, w - 1)); } },
    ],
  },
  {
    id: 3, title: 'Cesta po ose', idea: 'Číslo má na cestě svoje místo. Plus a minus je skok, rozdíl je vzdálenost.',
    explore: { lesson: '3.3', spec: t('fwd', 6, 0) },
    lessons: [
      { id: '3.1', title: 'Kde bydlí číslo', skill: 'osa', helper: '1.3', gen: (r, _l, i) => (i % 2 ? t('place', int(r, 2, 8), 10) : t('where', int(r, 1, 9), 10)) },
      { id: '3.2', title: 'Deset a kousek', skill: 'teen', helper: '1.3', gen: (r) => t('teen', int(r, 1, 9)) },
      { id: '3.3', title: 'Skok dopředu', skill: 'skok', helper: '2.3', gen: (r) => { const a = int(r, 2, 14); return t('fwd', a, int(r, 2, Math.min(5, 20 - a))); } },
      { id: '3.4', title: 'Skok dozadu', skill: 'skok', helper: '2.5', gen: (r) => { const a = int(r, 6, 20); return t('back', a, int(r, 2, 5)); } },
      { id: '3.5', title: 'Jak daleko je to', skill: 'rozdil', helper: '2.4', gen: (r) => { const a = int(r, 4, 14); return t('dist', a, a + int(r, 2, 5)); } },
      { id: '3.6', title: 'Odhadni místo', skill: 'osa', helper: '3.1', gen: (r) => { let x = int(r, 3, 18); if (x === 10) x = 11; return t('place', x, 20); } },
    ],
  },
  {
    id: 4, title: 'Přes desítku', idea: 'Nejdřív doplň desítku, pak přidej zbytek.',
    explore: { lesson: '4.2', spec: t('bridge', 8, 6) },
    lessons: [
      { id: '4.1', title: 'Dvojice do deseti', skill: 'do10', helper: '2.4', gen: (r) => t('pair10', int(r, 1, 9)) },
      { id: '4.2', title: 'Devět a něco', skill: 'pres10', helper: '4.1', gen: (r) => t('bridge', 9, int(r, 2, 9)) },
      { id: '4.3', title: 'Osm, sedm a něco', skill: 'pres10', helper: '4.2', gen: (r) => { const a = pick(r, [8, 7, 8, 7, 6]); return t('bridge', a, int(r, 11 - a, 9)); } },
      { id: '4.4', title: 'Dvojníci', skill: 'pres10', helper: '4.1', gen: (r, _l, i) => t('doubles', int(r, 3, 9), i % 2) },
      { id: '4.5', title: 'Zpátky přes desítku', skill: 'minus10', helper: '4.1', gen: (r) => { const x = int(r, 11, 17); return t('minus10', x, int(r, x - 9, 9)); } },
    ],
  },
  {
    id: 5, title: 'Desítky a jednotky', idea: 'Deset kostek je jedna tyč. Velká čísla jsou tyče a pár kostek.',
    explore: { lesson: '5.2', spec: t('read', 0) },
    lessons: [
      { id: '5.1', title: 'Spojujeme po deseti', skill: 'desitky', helper: '3.2', gen: (r) => t('bundle', int(r, 1, 4) * 10 + int(r, 1, 9)) },
      { id: '5.2', title: 'Přečti a postav číslo', skill: 'desitky', helper: '5.1', gen: (r) => t('read', int(r, 2, 9) * 10 + int(r, 0, 9)) },
      { id: '5.3', title: 'Celé desítky', skill: 'scit100', helper: '5.2', gen: (r) => { const u = int(r, 0, 9); const a = int(r, 2, 7); const d = either(r, 0.5) ? int(r, 1, 9 - a) : -int(r, 1, a - 1); return t('tens', a * 10 + u, d * 10); } },
      { id: '5.4', title: 'Jen jednotky', skill: 'scit100', helper: '5.2', gen: (r) => { const a = int(r, 2, 8) * 10; const u = int(r, 2, 7); return either(r, 0.5) ? t('ones', a + u, int(r, 1, 9 - u)) : t('ones', a + u, -int(r, 1, u - 1)); } },
      { id: '5.5', title: 'Přes další desítku', skill: 'scit100', helper: '4.3', gen: (r) => { const a = int(r, 1, 7) * 10; if (either(r, 0.6)) { const u = int(r, 5, 9); return t('cross', a + u, int(r, 11 - u, 9)); } const u = int(r, 1, 5); return t('cross', a + 10 + u, -int(r, u + 1, 9)); } },
      { id: '5.6', title: 'Cesta do sta', skill: 'osa', helper: '3.6', gen: (r) => { let x = int(r, 12, 96); if (x % 50 === 0) x += 3; return t('place', x, 100); } },
    ],
  },
  {
    id: 6, title: 'Stejné skupiny', idea: 'Násobek je několik stejných tyčí nebo stejných skoků.',
    explore: { lesson: '6.2', spec: t('times', 10, 4) },
    lessons: [
      { id: '6.1', title: 'Jsou stejné?', skill: 'x2510', helper: '1.4', gen: (r, _l, i) => { const k = int(r, 3, 5); const s = int(r, 2, 5); if (i % 2) return t('times', k, s); return t('equalize', k, s, int(r, 0, k - 1), either(r, 0.5) ? s + int(r, 1, 2) : s - 1); } },
      { id: '6.2', title: 'Kolikrát kolik', skill: 'x2510', helper: '6.1', gen: (r) => t('times', int(r, 2, 6), pick(r, [2, 3, 5])) },
      { id: '6.3', title: 'Po dvou', skill: 'x2510', helper: '6.2', gen: (r, _l, i) => t(i % 2 ? 'skip' : 'times', int(r, 2, 10), 2) },
      { id: '6.4', title: 'Po pěti', skill: 'x2510', helper: '6.2', gen: (r, _l, i) => t(i % 2 ? 'skip' : 'times', int(r, 2, 10), 5) },
      { id: '6.5', title: 'Po deseti', skill: 'x2510', helper: '5.1', gen: (r, _l, i) => t(i % 2 ? 'skip' : 'times', int(r, 2, 10), 10) },
    ],
  },
  {
    id: 7, title: 'Obdélníky', idea: 'Násobení je obdélník. Můžeš ho otočit i rozříznout.',
    explore: { lesson: '7.1', spec: t('grid', 10, 10) },
    lessons: [
      { id: '7.1', title: 'Řady pod sebou', skill: 'otoc', helper: '6.2', gen: (r) => t('grid', int(r, 2, 5), int(r, 2, 6)) },
      { id: '7.2', title: 'Otoč ho', skill: 'otoc', helper: '7.1', gen: (r) => { const a = int(r, 2, 5); let b = int(r, 3, 7); if (a === b) b++; return t('turn', a, b); } },
      { id: '7.3', title: 'Tři a čtyři řady', skill: 'x34', helper: '6.3', gen: (r, _l, i) => (i % 2 ? t('gridcut', 4, int(r, 3, 9), 2) : t('gridcut', 3, int(r, 3, 9), 2)) },
      { id: '7.4', title: 'Řez u pětky', skill: 'x6789', helper: '6.4', gen: (r) => t('gridcut', pick(r, [6, 7]), int(r, 3, 9), 5) },
      { id: '7.5', title: 'Osm je dvakrát čtyři', skill: 'x6789', helper: '7.3', gen: (r) => t('gridcut', 8, int(r, 3, 9), 4) },
      { id: '7.6', title: 'Deset bez jedné', skill: 'x6789', helper: '6.5', gen: (r) => t('gridcut', 9, int(r, 2, 9), -1) },
      { id: '7.7', title: 'Čtverce', skill: 'x6789', helper: '7.4', gen: (r) => { const a = int(r, 3, 9); return t('gridcut', a, a, a > 5 ? 5 : 2); } },
    ],
  },
  {
    id: 8, title: 'Rozděl to', idea: 'Dělení hledá stranu obdélníku, kterou neznáš.',
    explore: { lesson: '8.1', spec: t('deal', 12, 3) },
    lessons: [
      { id: '8.1', title: 'Spravedlivě', skill: 'deleni', helper: '6.1', gen: (r) => { const k = int(r, 2, 5); return t('deal', k * int(r, 2, 5), k); } },
      { id: '8.2', title: 'Kolik tyčí vznikne', skill: 'deleni', helper: '6.2', gen: (r) => { const k = pick(r, [2, 3, 4, 5, 10]); return t('chunk', k * int(r, 2, 8), k); } },
      { id: '8.3', title: 'Chybějící strana', skill: 'deleni', helper: '7.1', gen: (r) => { const k = int(r, 2, 8); return t('side', k * int(r, 2, 8), k); } },
      { id: '8.4', title: 'Čtyři příklady, jeden obdélník', skill: 'deleni', helper: '7.2', gen: (r, _l, i) => { const a = int(r, 2, 7); let b = int(r, 3, 9); if (a === b) b++; return t('family', a, b, [2, 0, 3, 1][i % 4]); } },
      { id: '8.5', title: 'Něco zbylo', skill: 'deleni', helper: '8.2', gen: (r) => { const k = int(r, 2, 6); return t('rest', k * int(r, 2, 6) + int(r, 1, k - 1), k); } },
    ],
  },
];

export const LESSONS: Lesson[] = CHAPTERS.flatMap((c) => c.lessons);
export const lessonById = (id: string): Lesson | undefined => LESSONS.find((l) => l.id === id);
export const chapterOf = (id: string): Chapter => CHAPTERS[Number(id.split('.')[0]) - 1];

/** Doporučený další krok: první nehraná lekce za tou poslední, jinak první nehraná vůbec. */
export function nextLesson(done: Record<string, number>, recent: string | null): Lesson | null {
  const from = recent ? LESSONS.findIndex((l) => l.id === recent) + 1 : 0;
  return LESSONS.slice(from).find((l) => !done[l.id]) ?? LESSONS.find((l) => !done[l.id]) ?? null;
}

export const SKILL_NAMES: Record<SkillId, string> = {
  pocet5: 'Pozná množství do pěti bez počítání',
  pocet10: 'Vidí čísla 6–10 jako pět a kousek',
  rozklad: 'Rozloží a složí čísla do deseti',
  chybi: 'Najde chybějící část',
  teen: 'Vidí 11–19 jako deset a kousek',
  osa: 'Umístí číslo na ose',
  skok: 'Sčítá a odčítá jako skok po ose',
  rozdil: 'Rozumí rozdílu jako vzdálenosti',
  do10: 'Zná dvojice do deseti',
  pres10: 'Sčítá přes desítku a zná dvojnásobky',
  minus10: 'Odčítá přes desítku',
  desitky: 'Rozumí desítkám a jednotkám',
  scit100: 'Sčítá a odčítá do sta',
  x2510: 'Násobí 2, 5 a 10 jako stejné skupiny',
  otoc: 'Vidí násobení jako obdélník, který jde otočit',
  x34: 'Odvodí násobky 3 a 4',
  x6789: 'Odvodí násobky 6 až 9 z jednodušších',
  deleni: 'Dělí jako hledání chybějící strany',
};
