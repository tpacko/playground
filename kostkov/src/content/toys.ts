import { int, pick, type TaskSpec } from '../model/tasks';
import type { Rng, View } from '../model/types';
import { count, plural } from './texts';

/**
 * Hraní před lekcí. Dítě má jeden cíl a sahá na kostky, výsledek nikam nepíše.
 * Teprve když se to povede, hra jednou větou pojmenuje, co je na ploše vidět.
 */
export interface Toy {
  /** n může mít navíc cílové číslo, plocha ho nekreslí */
  spec: (r: Rng) => TaskSpec;
  /** co je vidět, konec řádku, co zkusit */
  ask: (n: number[]) => string;
  /** označení podoby, která se povedla, nebo null */
  hit: (n: number[], v: View) => number | null;
  /** kolik různých podob je potřeba, jinak stačí jedna */
  need?: number;
  /** co z toho je vidět */
  aha: (n: number[], v: View) => string;
}

const t = (mode: TaskSpec['mode'], ...n: number[]): TaskSpec => ({ mode, n });
const at = (ok: boolean, key = 1) => (ok ? key : null);
const cubes = (n: number) => count(n, 'kostka', 'kostky', 'kostek');
const rods = (n: number) => count(n, 'tyč', 'tyče', 'tyčí');
const rows = (n: number) => count(n, 'řada', 'řady', 'řad');
const tens = (n: number) => count(Math.floor(n / 10), 'desítka', 'desítky', 'desítek') + ' a ' + count(n % 10, 'jednotka', 'jednotky', 'jednotek');
const enough = (n: number) => plural(n, 'Stačila ', 'Stačily ', 'Stačilo ') + n;
const even = (v: View) => v.arr[0] > 0 && v.arr.every((x) => x === v.arr[0]);

/** Rozříznout na dvě stejné půlky. */
const halves = (r: number): Toy => ({
  spec: (g) => t('gridcut', r, int(g, 3, 7), r / 2),
  ask: () => 'Obdélník má ' + rows(r) + '.\nPosuň nůž tak, aby byly obě části stejné.',
  hit: ([a], v) => at(v.v === a / 2),
  aha: ([a]) => a + ' řad' + (a < 5 ? 'y' : '') + ' jsou dvakrát ' + a / 2 + ' řady. Stačí spočítat jednu půlku.',
});
/** Doskákat na cíl po stejných skocích. */
const hops = (m: number): Toy => ({
  spec: (g) => t('skip', 10, m, int(g, 3, 6)),
  ask: ([, k, n]) => 'Každý skok je o ' + k + '.\nDoskoč přesně na ' + k * n + '.',
  hit: ([, , n], v) => at(v.v === n),
  aha: ([, k, n]) => count(n, 'skok', 'skoky', 'skoků') + ' po ' + k + ' je ' + n * k + '.',
});

export const TOYS: Record<string, Toy> = {
  '1.1': {
    spec: () => t('build', 5, 1),
    ask: () => 'Rámeček je prázdný.\nKlepáním vyplň celou horní řadu. Kolik kostek se do ní vejde?',
    hit: (_, v) => at(v.v === 5), aha: () => 'Horní řada je vždycky 5.',
  },
  '1.2': {
    spec: () => t('build', 10, 1),
    ask: () => 'Rámeček má dvě řady, ty máš dvě ruce.\nKlepáním ho vyplň celý, jedna kostka je jeden prst.',
    hit: (_, v) => at(v.v === 10), aha: () => '5 a 5 je 10. Stejně jako prsty na obou rukou.',
  },
  '1.3': {
    spec: (r) => t('build', int(r, 6, 9), 1),
    ask: ([n]) => 'Nahoře se vejde 5 kostek.\nPostav ' + n + ' a podívej se, kolik jich bude dole.',
    hit: ([n], v) => at(v.v === n), aha: ([n]) => n + ' je 5 nahoře a ' + (n - 5) + ' dole.',
  },
  '1.4': {
    spec: (r) => { const n = int(r, 5, 8); return t('equalize', 2, n, int(r, 0, 1), n - int(r, 2, 3)); },
    ask: () => 'Jeden sloupec je menší.\nPřidávej nebo ubírej, až budou oba stejně vysoké.',
    hit: (_, v) => at(even(v)), aha: (_, v) => 'Teď nic nepřečnívá. Je jich stejně: ' + v.arr[0] + ' a ' + v.arr[0] + '.',
  },
  '1.5': {
    spec: (r) => t('build', int(r, 6, 9), 1),
    ask: ([n]) => 'Rámeček má 10 políček.\nPostav ' + n + ' a podívej se, kolik políček zůstane prázdných.',
    hit: ([n], v) => at(v.v === n), aha: ([n]) => 'Do deseti chybí ' + (10 - n) + '. Proto ' + n + ' poznáš hned.',
  },

  '2.1': {
    spec: (r) => { const m = int(r, 3, 5); return t('cut', 2 * m, m); },
    ask: ([n]) => 'Tyč má ' + cubes(n) + '.\nPosuň nůž tak, aby byly obě části stejné.',
    hit: ([, m], v) => at(v.v === m), aha: ([n, m]) => n + ' je ' + m + ' a ' + m + '.',
  },
  '2.2': {
    spec: (r) => t('ways', int(r, 5, 6)), need: 3,
    ask: () => 'Nůž rozdělí tyč na modrou a žlutou část.\nPosouvej ho a najdi tři různé řezy.',
    hit: ([n], v) => at(v.v > 0 && v.v < n, v.v), aha: ([n]) => 'Když modrých přibude, žlutých ubude. Dohromady je jich pořád ' + n + '.',
  },
  '2.3': {
    spec: (r) => t('join', int(r, 3, 6), int(r, 2, 4)),
    ask: () => 'Vlevo jsou modré kostky, vpravo žluté.\nKlepáním z nich udělej jednu tyč.',
    hit: ([, b], v) => at(v.v === b), aha: ([a, b]) => 'Ze dvou částí je jedna tyč. ' + a + ' a ' + b + ' je ' + (a + b) + '.',
  },
  '2.4': {
    spec: (r) => { const w = int(r, 6, 10); return t('missing', w, w - int(r, 2, 4)); },
    ask: () => 'Dolní tyč je kratší než horní.\nKlepáním ji dorovnej, ať jsou stejné.',
    hit: ([w, a], v) => at(v.v === w - a), aha: ([w, a]) => 'Chyběly ' + (w - a) + '. ' + a + ' a ' + (w - a) + ' je ' + w + '.',
  },
  '2.5': {
    spec: (r) => { const w = int(r, 7, 10); return t('take', w, int(r, 2, 4)); },
    ask: ([w, k]) => 'Máš ' + cubes(w) + '.\nKlepáním ubírej, dokud jich nezbude ' + (w - k) + '.',
    hit: ([, k], v) => at(v.v === k), aha: ([w, k]) => 'Odešly ' + k + ' a ' + plural(w - k, 'zbyla ', 'zbyly ', 'zbylo ') + (w - k) + '. Když je vrátíš, máš zase ' + w + '.',
  },

  '3.1': {
    spec: () => t('where', 5, 10),
    ask: () => 'Cesta vede od 0 do 10.\nDojdi s figurkou přesně doprostřed.',
    hit: ([n], v) => at(v.v === n), aha: () => 'Od nuly je to 5 kroků a do deseti taky 5. Uprostřed bydlí 5.',
  },
  '3.2': {
    spec: (r) => t('teen', 9, int(r, 2, 7)),
    ask: ([, u]) => 'V prvním rámečku je 10 kostek.\nKlepáním přidávej žluté, až jich bude dohromady ' + (10 + u) + '.',
    hit: ([, u], v) => at(v.v === u), aha: ([, u]) => '10 a ' + u + ' je ' + (10 + u) + '. Desítku nemusíš počítat znovu.',
  },
  '3.3': {
    spec: (r) => t('fwd', int(r, 5, 8), 0, 10),
    ask: ([a, , g]) => 'Figurka stojí na čísle ' + a + '.\nSkoč s ní na ' + g + '. Jak dlouhý to bude skok?',
    hit: ([, , g], v) => at(v.v === g), aha: ([a, , g]) => 'Byl to skok o ' + (g - a) + ' dopředu. ' + a + ' + ' + (g - a) + ' = ' + g + '.',
  },
  '3.4': {
    spec: (r) => { const a = int(r, 9, 14); return t('fwd', a, 0, a - int(r, 3, 5)); },
    ask: ([a, , g]) => 'Figurka stojí na čísle ' + a + '.\nSkoč s ní dozadu na ' + g + '. Jak dlouhý to bude skok?',
    hit: ([, , g], v) => at(v.v === g), aha: ([a, , g]) => 'Byl to skok o ' + (a - g) + ' dozadu. ' + a + ' − ' + (a - g) + ' = ' + g + '.',
  },
  '3.5': {
    spec: (r) => { const a = int(r, 5, 13); return t('dist', a, a + int(r, 3, 5)); },
    ask: ([a, b]) => 'Mezi čísly ' + a + ' a ' + b + ' je mezera.\nKlepáním ji vyplň kostkami.',
    hit: ([a, b], v) => at(v.v === b - a), aha: ([a, b]) => 'Od ' + a + ' k ' + b + ' ' + plural(b - a, 'je ', 'jsou ', 'je ') + count(b - a, 'krok', 'kroky', 'kroků') + '.',
  },
  '3.6': {
    spec: () => t('place', 15, 20),
    ask: () => 'Na cestě je napsáno jen 0, 10 a 20.\nPosuň vlaječku doprostřed mezi 10 a 20.',
    hit: ([n], v) => at(Math.abs(v.v - n) <= 1), aha: ([n]) => 'Uprostřed mezi 10 a 20 bydlí ' + n + '.',
  },

  '4.1': {
    spec: (r) => t('pair10', int(r, 4, 8)),
    ask: () => 'V rámečku je pár prázdných políček.\nKlepáním ho doplň, aby byl plný.',
    hit: ([a], v) => at(v.v === 10 - a), aha: ([a]) => a + ' a ' + (10 - a) + ' je 10. Tyhle dvě k sobě patří.',
  },
  '4.2': {
    spec: (r) => t('bridge', 9, int(r, 4, 7)),
    ask: ([a, b]) => 'Máš ' + a + ' modrých a ' + b + ' žlutých.\nKlepáním je dej k sobě. Všimni si, co udělá první žlutá.',
    hit: ([, b], v) => at(v.v === b), aha: ([a, b]) => 'První žlutá doplnila desítku. Z ' + a + ' a ' + b + ' je 10 a ' + (b - 1) + '.',
  },
  '4.3': {
    spec: (r) => t('bridge', int(r, 7, 8), int(r, 5, 7)),
    ask: ([a, b]) => 'Máš ' + a + ' modrých a ' + b + ' žlutých.\nPřidej jen tolik žlutých, aby byl první rámeček plný.',
    hit: ([a], v) => at(v.v === 10 - a), aha: ([a, b]) => enough(10 - a) + '. V rámečku je 10 a ' + plural(b - 10 + a, 'zbyla ', 'zbyly ', 'zbylo ') + (b - 10 + a) + '.',
  },
  '4.4': {
    spec: (r) => t('doubles', int(r, 5, 8), 1),
    ask: ([a]) => 'Nahoře je ' + a + ' modrých.\nKlepáním pod ně dej stejně žlutých, ani o jednu víc.',
    hit: ([a], v) => at(v.v === a), aha: ([a]) => a + ' a ' + a + ' jsou dvojčata. Je jich ' + 2 * a + '.',
  },
  '4.5': {
    spec: (r) => t('minus10', int(r, 12, 16), 9),
    ask: ([a]) => 'Máš ' + cubes(a) + '.\nKlepáním ubírej, dokud nezbude přesně 10.',
    hit: ([a], v) => at(v.v === a - 10), aha: ([a]) => enough(a - 10) + '. ' + a + ' − ' + (a - 10) + ' = 10.',
  },

  '5.1': {
    spec: (r) => t('bundle', int(r, 2, 3) * 10 + int(r, 2, 8)),
    ask: () => 'Kostek je na počítání moc.\nKlepáním je spojuj po deseti, dokud to jde.',
    hit: ([n], v) => at(v.v === Math.floor(n / 10)), aha: ([n]) => rods(Math.floor(n / 10)) + ' po deseti a k tomu ' + (n % 10) + '. Je jich ' + n + '.',
  },
  '5.2': {
    spec: (r) => t('read', int(r, 2, 5) * 10 + int(r, 2, 7)),
    ask: ([n]) => 'Modrá tyč je 10, žlutá kostka je 1.\nPostav z nich ' + n + '.',
    hit: ([n], v) => at(v.v * 10 + v.w === n), aha: ([n]) => n + ' ' + plural(Math.floor(n / 10), 'je ', 'jsou ', 'je ') + tens(n) + '.',
  },
  '5.3': {
    spec: (r) => t('tens', int(r, 2, 4) * 10 + int(r, 2, 8), 40, int(r, 2, 3)),
    ask: ([a, , k]) => 'Máš ' + cubes(a) + ' a vedle leží celé žluté tyče.\nKlepáním jich přidej tolik, aby bylo ' + (a + 10 * k) + '.',
    hit: ([, , k], v) => at(v.v === k), aha: ([a, , k]) => a + ' + ' + 10 * k + ' = ' + (a + 10 * k) + '. Tyčí přibylo, kostky zůstaly ' + (a % 10) + '.',
  },
  '5.4': {
    spec: (r) => { const u = int(r, 2, 4); return t('ones', int(r, 2, 6) * 10 + u, 9 - u, int(r, 2, 4)); },
    ask: ([a, , k]) => 'Máš ' + cubes(a) + ' a vedle leží žluté.\nKlepáním jich přidej tolik, aby bylo ' + (a + k) + '.',
    hit: ([, , k], v) => at(v.v === k), aha: ([a, , k]) => a + ' + ' + k + ' = ' + (a + k) + '. Modrých tyčí je pořád ' + Math.floor(a / 10) + '.',
  },
  '5.5': {
    spec: (r) => t('cross', int(r, 2, 5) * 10 + int(r, 7, 8), int(r, 5, 7)),
    ask: ([a, b]) => 'Máš ' + cubes(a) + ' a vedle leží ' + b + ' žlutých.\nKlepáním přidávej, dokud nevznikne další celá tyč.',
    hit: ([a], v) => at(v.v === 10 - (a % 10)), aha: ([a]) => { const k = 10 - (a % 10); return enough(k) + '. ' + a + ' + ' + k + ' = ' + (a + k) + ', to jsou samé celé tyče.'; },
  },
  '5.6': {
    spec: () => t('place', 75, 100),
    ask: () => 'Na cestě je napsáno jen 0, 50 a 100.\nPosuň vlaječku doprostřed mezi 50 a 100.',
    hit: ([n], v) => at(Math.abs(v.v - n) <= 4), aha: ([n]) => 'Uprostřed mezi 50 a 100 bydlí ' + n + '.',
  },

  '6.1': {
    spec: (r) => { const n = int(r, 3, 5); return t('equalize', int(r, 3, 4), n, int(r, 0, 2), n - 2); },
    ask: () => 'Jedna skupina je menší než ostatní.\nPřidávej nebo ubírej, až budou všechny stejné.',
    hit: (_, v) => at(even(v)), aha: (_, v) => 'Teď jsou to ' + v.arr.length + ' stejné skupiny po ' + v.arr[0] + '.',
  },
  '6.2': {
    spec: (r) => t('times', 10, pick(r, [3, 4, 5]), int(r, 3, 4)),
    ask: ([, m, k]) => 'Každá tyč má ' + cubes(m) + '.\nKlepáním z nich postav přesně ' + m * k + ' kostek.',
    hit: ([, , k], v) => at(v.v === k), aha: ([, m, k]) => rods(k) + ' po ' + m + ' je ' + m * k + '. Říká se tomu ' + k + 'krát ' + m + '.',
  },
  '6.3': hops(2),
  '6.4': hops(5),
  '6.5': hops(10),

  '7.1': {
    spec: (r) => t('grid', 10, 10, pick(r, [12, 18, 20])), need: 2,
    ask: ([, , n]) => 'Tahem za roh měníš velikost obdélníku.\nPostav dva různé obdélníky, které mají ' + n + ' kostek.',
    hit: ([, , n], v) => at(v.v * v.w === n, v.v), aha: ([, , n]) => 'Vypadají jinak, a přitom má každý ' + n + ' kostek.',
  },
  '7.2': {
    spec: (r) => { const a = int(r, 2, 4); return t('turn', a, a + int(r, 1, 3)); },
    ask: ([a, b]) => 'Obdélník má ' + count(a, 'řadu', 'řady', 'řad') + ' po ' + b + ' kostkách.\nOtoč ho a zjisti, jestli nějaká kostka přibyla.',
    hit: (_, v) => at(v.v === 1), aha: ([a, b]) => 'Žádná nepřibyla. ' + a + ' · ' + b + ' i ' + b + ' · ' + a + ' je ' + a * b + '.',
  },
  '7.3': halves(4),
  '7.4': {
    spec: (r) => t('gridcut', int(r, 6, 7), int(r, 3, 7), 5),
    ask: ([a]) => 'Obdélník má ' + rows(a) + ', to se počítá těžko.\nPosuň nůž tak, aby nahoře bylo 5 řad.',
    hit: ([, , c], v) => at(v.v === c), aha: ([a]) => 'Nahoře 5 řad, dole už jen ' + (a - 5) + '. Místo jednoho těžkého jsou dva lehké.',
  },
  '7.5': halves(8),
  '7.6': {
    spec: (r) => t('grid', 10, 10, int(r, 3, 6)),
    ask: ([, , c]) => 'Do velkého rámečku se vejde 10 řad.\nPostav 9 řad po ' + c + '. Kolik řad chybí do deseti?',
    hit: ([, , c], v) => at(v.v === 9 && v.w === c), aha: () => 'Chybí jediná. 9 řad je 10 řad bez jedné.',
  },
  '7.7': {
    spec: () => t('grid', 10, 10), need: 2,
    ask: () => 'Čtverec má stejně řad jako kostek v řadě.\nPostav dva různě velké čtverce.',
    hit: (_, v) => at(v.v === v.w && v.v > 1, v.v), aha: (_, v) => 'Obě strany jsou vždycky stejné, třeba ' + v.v + ' · ' + v.v + '.',
  },

  '8.1': {
    spec: (r) => { const k = int(r, 2, 4); return t('deal', k * int(r, 3, 4), k); },
    ask: () => 'Talíře jsou prázdné.\nKlepáním rozdávej, dokud nějaké kostky zbývají.',
    hit: ([a, k], v) => at(v.v === a / k), aha: ([a, k]) => 'Na každém talíři jsou ' + a / k + '. Je to spravedlivé.',
  },
  '8.2': {
    spec: (r) => { const k = int(r, 3, 5); return t('chunk', k * int(r, 3, 4), k); },
    ask: ([, k]) => 'Do jedné tyče patří ' + k + '.\nKlepáním skládej tyče, dokud kostky stačí.',
    hit: ([a, k], v) => at(v.v === a / k), aha: ([a, k]) => 'Z ' + a + ' kostek jsou ' + rods(a / k) + ' po ' + k + '.',
  },
  '8.3': {
    spec: (r) => { const k = int(r, 3, 6); return t('side', k * int(r, 3, 4), k); },
    ask: () => 'Šedé kostky čekají na svoje místo.\nTáhni za kolečko, až v obdélníku budou všechny.',
    hit: ([a, k], v) => at(v.v === a / k), aha: ([a, k]) => 'Vyšly ' + rows(a / k) + ' po ' + k + '. Je to ' + a + ' kostek.',
  },
  '8.4': {
    spec: (r) => t('grid', 10, 10, int(r, 2, 4), int(r, 5, 7)),
    ask: ([, , a, b]) => 'Obdélník má mít ' + rows(a) + ' a dohromady ' + a * b + ' kostek.\nPostav ho. Kolik kostek bude v jedné řadě?',
    hit: ([, , a, b], v) => at(v.v === a && v.w === b), aha: ([, , a, b]) => 'V řadě je ' + b + '. ' + a + ' · ' + b + ' = ' + a * b + ', a tak ' + a * b + ' : ' + a + ' = ' + b + '.',
  },
  '8.5': {
    spec: (r) => { const k = int(r, 3, 5); return t('rest', k * int(r, 2, 4) + int(r, 1, 2), k); },
    ask: ([, k]) => 'Do jedné tyče patří ' + k + '.\nKlepáním skládej tyče, dokud kostky stačí. Zbude něco?',
    hit: ([a, k], v) => at(v.v === Math.floor(a / k)), aha: ([a, k]) => 'Na další tyč už nestačí. ' + plural(a % k, 'Zbyla ', 'Zbyly ', 'Zbylo ') + (a % k) + '.',
  },
};
