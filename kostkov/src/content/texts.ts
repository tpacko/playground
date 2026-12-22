import type { Task } from '../model/types';

/** Český tvar podle počtu: tvar(1) kostka, tvar(3) kostky, tvar(7) kostek. */
export function plural(n: number, one: string, few: string, many: string): string {
  return n === 1 ? one : n >= 2 && n <= 4 ? few : many;
}
export const count = (n: number, one: string, few: string, many: string) => n + ' ' + plural(n, one, few, many);

const cubes = (n: number) => count(n, 'kostku', 'kostky', 'kostek');
const rods = (n: number) => count(n, 'tyč', 'tyče', 'tyčí');
const rowsOf = (n: number) => count(n, 'řadu', 'řady', 'řad');

/** Jde skok přes desítku? Jen tehdy má smysl zastávka na ní. */
const crosses = (t: Task) => {
  const [a, b] = t.n;
  return t.mode === 'fwd' ? a < 10 && a + b > 10 : a > 10 && a - b < 10;
};

const blue = (n: number) => count(n, 'modrou', 'modré', 'modrých');
const yellow = (n: number) => count(n, 'žlutou kostku', 'žluté kostky', 'žlutých kostek');
const is = (n: number) => plural(n, 'je', 'jsou', 'je');
const leave = (n: number) => n + ' z nich ' + plural(n, 'odejde', 'odejdou', 'odejde');
const join = (n: number) => plural(n, 'přibude', 'přibudou', 'přibude');
/** Desítky a jednotky čísla ve čtvrtém pádu: 4 desítky a 3 jednotky. */
const parts = (n: number) => {
  const d = Math.floor(n / 10);
  const u = n % 10;
  return count(d, 'desítku', 'desítky', 'desítek') + (u ? ' a ' + count(u, 'jednotku', 'jednotky', 'jednotek') : '');
};
const rectangle = (r: number, c: number) => count(r, 'řada', 'řady', 'řad') + ' po ' + c + ' kostkách';

/**
 * Zadání má dvě části oddělené koncem řádku: co dítě vidí a co má zjistit nebo udělat.
 * Obě jsou jedna krátká věta, jak se to dělá, předvede ruka na ploše.
 */
export function prompt(t: Task): string {
  const [a, b, c] = t.n;
  const L = t.level;
  const together = 'Kolik jich je dohromady?';
  switch (t.mode) {
    case 'flash':
      if (b === 2) return 'Krabice se na chvilku otevře.\nKolik prstů uvidíš?';
      return L === 3 && a > 1 ? 'V krabici jsou kostky a pak k nim další přibudou.\nKolik jich je nakonec dohromady?' : 'Krabice se na chvilku otevře.\nKolik kostek v ní uvidíš?';
    case 'compare': return L === 3 ? 'Porovnej dvě čísla.\nKteré je větší, nebo jsou stejná?' : L === 2 ? 'Obě krabice se na chvilku otevřou.\nVe které je víc kostek, nebo je jich stejně?' : 'Vlevo jsou modré kostky, vpravo žluté.\nKterých je víc, nebo je jich stejně?';
    case 'build': return L === 1 ? 'Klepnutím na kostku ji přidáš do rámečku.\nDej do rámečku ' + cubes(a) + '.' : 'Krabice se na chvilku otevře. Zapamatuj si, kolik v ní je kostek.\nDej do rámečku stejný počet.';
    case 'ways': return 'Tyč má ' + cubes(a) + '. Nůž ji rozdělí na dvě části.\nPosouvej nůž a najdi ' + (a <= 5 ? 'všechny ' : 'všech ') + count(a - 1, 'způsob', 'způsoby', 'způsobů') + '.';
    case 'cut': return L === 1
      ? 'Tyč má ' + cubes(a) + '.\nOdřízni ' + count(b, 'modrou', 'modré', 'modrých') + ' a podívej se, kolik žlutých zbude.'
      : L === 2 ? 'Tyč má ' + cubes(a) + '. Krabice ji zakryje a vidět ' + plural(b, 'zůstane', 'zůstanou', 'zůstane') + ' jen ' + b + '.\nKolik jich je schovaných?' : 'Číslo ' + a + ' se rozdělilo na dvě části. Jedna je ' + b + '.\nKolik je ta druhá?';
    case 'join': return (L === 1 ? 'Vidíš ' : L === 2 ? 'Do krabice dáme ' : 'Představ si ') + blue(a) + ' a ' + yellow(b) + '.\n' + together;
    case 'missing': return L === 1
      ? 'Horní tyč má ' + cubes(a) + ', dolní má jen ' + b + '.\nPřidej dolů kostky, které chybí.'
      : L === 2 ? 'Celá tyč má ' + cubes(a) + ', ale vidíš jen ' + b + '.\nKolik kostek je v krabici?' : 'Máš ' + cubes(b) + ' a chceš jich mít ' + a + '.\nKolik jich ještě chybí?';
    case 'take': case 'minus10':
      if (L === 1 && t.mode === 'minus10') return 'Máš ' + cubes(a) + '.\nKlepáním jich ' + b + ' odeber. Kolik jich zůstane?';
      return L === 2
        ? 'V krabici ' + is(a) + ' ' + count(a, 'kostka', 'kostky', 'kostek') + ' a ' + leave(b) + '.\nKolik jich v krabici zůstane?'
        : (L === 1 ? 'Máš ' : 'Představ si ') + cubes(a) + ' a ' + leave(b) + '.\nKolik jich zůstane?';
    case 'where': return 'Figurka stojí na nule.\nDojdi s ní na číslo ' + a + '.';
    case 'place': return 'Na téhle cestě bydlí čísla od 0 do ' + b + '.\nDej vlaječku tam, kde asi bydlí ' + a + '.';
    case 'teen': return (L === 3 ? 'Představ si ' : L === 2 ? 'V krabici uvidíš ' : 'Vidíš ') + blue(10) + ' a ' + yellow(a) + '.\n' + together;
    case 'fwd': case 'back': {
      const way = t.mode === 'fwd' ? 'dopředu' : 'dozadu';
      return L === 1
        ? 'Figurka stojí na čísle ' + a + '.\nSkoč s ní o ' + b + ' ' + way + '. Kam doskočí?'
        : 'Stojíš na čísle ' + a + ' a skočíš o ' + b + ' ' + way + '.\nNa kterém čísle budeš?';
    }
    case 'dist': return L === 1 ? 'Jak daleko je od čísla ' + a + ' k číslu ' + b + '?\nVyplň místo mezi nimi kostkami. Kolik se jich vejde?' : 'Stojíš na čísle ' + a + ' a chceš na číslo ' + b + '.\nO kolik musíš skočit?';
    case 'pair10': return L === 1
      ? 'Rámeček má 10 políček a leží v něm ' + count(a, 'kostka', 'kostky', 'kostek') + '.\nPřidej tolik kostek, aby byl plný.'
      : L === 2 ? 'Do krabice se vejde 10 kostek a leží v ní ' + a + '.\nKolik se jich tam ještě vejde?' : 'Máš ' + cubes(a) + ' a chceš jich mít 10.\nKolik jich ještě chybí?';
    case 'bridge': return L === 2
      ? 'V krabici ' + is(a) + ' ' + count(a, 'modrá', 'modré', 'modrých') + ' a ' + join(b) + ' k nim ' + count(b, 'žlutá', 'žluté', 'žlutých') + '.\nKolik jich bude dohromady?'
      : (L === 1 ? 'Máš ' : 'Představ si ') + blue(a) + ' a ' + yellow(b) + '.\n' + (L === 1 ? 'Klepáním dej žluté k modrým. ' : '') + together;
    case 'doubles':
      if (L === 2) return (b ? 'V krabici je o jednu kostku víc než nad ní.' : 'V krabici je stejně kostek jako nad ní.') + '\nKolik kostek je to dohromady?';
      if (L === 3) return 'Představ si ' + blue(a) + ' a ' + yellow(a + b) + '.\n' + together;
      return (b ? 'Žlutých kostek je o jednu víc než modrých.' : 'Obě řady mají stejně kostek.') + '\n' + together;
    case 'bundle': case 'read':
      if (L === 3) return 'Představ si ' + parts(a) + '.\nKteré číslo to je?';
      if (L === 2) return 'Krabice se na chvilku otevře. Jsou v ní tyče po deseti a kostky.\nKolik kostek je to dohromady?';
      return t.mode === 'bundle' ? 'Kostek je hodně. Modrá tyč jich vždycky 10 spojí dohromady.\nKlepej na ni. Kolik kostek je celkem?' : 'Modrá tyč je deset, žlutá kostka je jedna.\nPostav z nich číslo ' + a + '.';
    case 'tens': case 'ones': case 'cross': {
      const n = Math.abs(b);
      const start = L === 1 ? 'Máš ' + cubes(a) : L === 2 ? 'V krabici ' + is(a) + ' ' + count(a, 'kostka', 'kostky', 'kostek') : 'Představ si ' + cubes(a);
      return b > 0 ? start + ' a ' + join(n) + ' ' + n + '.\nKolik jich bude?' : start + ' a ' + leave(n) + '.\nKolik jich zůstane?';
    }
    case 'equalize': return 'Jeden sloupec je jiný než ostatní.\nUprav ho, aby byly všechny stejné.';
    case 'times': return L === 1
      ? 'Jedna tyč má ' + cubes(b) + '.\nPřidej ' + count(a, 'takovou tyč', 'takové tyče', 'takových tyčí') + '. Kolik kostek to bude?'
      : (L === 2 ? 'V krabici ' + is(a) + ' ' + count(a, 'tyč', 'tyče', 'tyčí') : 'Představ si ' + rods(a)) + ' a každá má ' + cubes(b) + '.\nKolik kostek je to dohromady?';
    case 'skip': return L === 1
      ? 'Začínáš na nule a každý skok je o ' + b + '.\nSkoč ' + a + 'krát. Na kterém čísle budeš?'
      : 'Začínáš na nule a skočíš ' + a + 'krát o ' + b + '.\nNa kterém čísle budeš?';
    case 'grid': return t.input === 'stage'
      ? 'Zatáhni za roh a obdélník poroste.\nPostav ' + rowsOf(a) + ' po ' + b + ' kostkách.'
      : (L === 2 ? 'V krabici je obdélník: ' + rectangle(a, b) : 'Představ si obdélník: ' + rectangle(a, b)) + '.\nKolik kostek má?';
    case 'turn': return L === 1
      ? 'Obdélník má ' + rowsOf(a) + ' po ' + b + ' kostkách, to je ' + a * b + '.\nOtoč ho. Kolik kostek má teď?'
      : L === 2 ? 'V krabici je obdélník: ' + rectangle(a, b) + ', to je ' + a * b + '.\nObdélník se otočí. Kolik kostek bude mít potom?'
      : 'Obdélník má ' + rowsOf(a) + ' po ' + b + ' kostkách a otočí se.\nKolik kostek bude mít potom?';
    case 'gridcut': {
      const it = (L === 1 ? 'Obdélník má ' + rowsOf(a) + ' po ' + b + ' kostkách' : L === 2 ? 'V krabici je obdélník: ' + rectangle(a, b) : 'Představ si obdélník: ' + rectangle(a, b)) + '.';
      if (c === -1) return L === 1 ? 'Deset řad po ' + b + ' by bylo ' + 10 * b + '. Tady jedna řada chybí.\nKolik kostek má devět řad?' : it + '\nKolik kostek má?';
      return it + '\n' + (L === 1 ? 'Rozřízni ho nožem za ' + c + '. řadou. Kolik kostek má celkem?' : 'Kolik kostek má?');
    }
    case 'gridShow': return 'Dole je příklad rozdělený na dva lehčí.\nRozřízni obdélník stejně.';
    case 'cutShow': return c > 0
      ? 'K číslu ' + c + ' přidáváš tuhle tyč.\nOdřízni kousek, který doplní desítku.'
      : 'Od čísla ' + -c + ' odebíráš tuhle tyč.\nOdřízni kousek, po kterém zbude přesně deset.';
    case 'deal': {
      const plates = count(b, 'talíř', 'talíře', 'talířů');
      if (L === 2) return 'Rozdáme ' + cubes(a) + ' do ' + b + ' krabic, do každé stejně.\nKolik jich bude v jedné krabici?';
      return (L === 3 ? 'Představ si ' : 'Máš ') + cubes(a) + ' a ' + plates + ', na každý stejně.\n' + (L === 1 ? 'Rozdej je. ' : '') + 'Kolik jich bude na jednom talíři?';
    }
    case 'chunk': return L === 2
      ? 'V krabici je ' + a + ' kostek složených do tyčí po ' + b + '.\nKolik je tam tyčí?'
      : (L === 1 ? 'Máš ' : 'Představ si ') + cubes(a) + '. Na jednu tyč ' + plural(b, 'je potřeba ', 'jsou potřeba ', 'je potřeba ') + b + '.\nKolik tyčí z nich složíš?';
    case 'side': return L === 1
      ? 'Máš ' + cubes(a) + '. Do jedné řady patří ' + b + '.\nTáhni za kolečko, dokud zbývají šedé kostky. Kolik řad vznikne?'
      : 'Obdélník má ' + cubes(a) + ', v každé řadě ' + b + '.\nKolik má řad?';
    case 'family':
      if (c === 0) return 'Obdélník má ' + rowsOf(a) + ' po ' + b + ' kostkách.\nKolik kostek má?';
      if (c === 1) return 'Když obdélník otočíš, má ' + rowsOf(b) + ' po ' + a + ' kostkách.\nKolik kostek má?';
      return c === 2 ? 'Obdélník má ' + cubes(a * b) + ' a ' + rowsOf(a) + '.\nKolik kostek je v jedné řadě?' : 'Obdélník má ' + cubes(a * b) + ', v každé řadě ' + b + '.\nKolik má řad?';
    case 'rest': return (L === 3 ? 'Představ si ' : 'Máš ') + cubes(a) + '. Na jednu tyč ' + plural(b, 'je potřeba ', 'jsou potřeba ', 'je potřeba ') + b + '.\nKolik tyčí složíš a kolik kostek zbude?';
  }
}

/** Jednopísmenné slovo nezůstane viset na konci řádku. */
export const tie = (s: string) => s.replace(/(^|[\s„(])([ksvzouai]) /gi, '$1$2\xa0');

/** Popisek tlačítka, kterým dítě spustí ukázku, až má zadání přečtené. */
export function startText(t: Task, again: boolean): string {
  if (again) return 'Podívat se znovu';
  if (['cut', 'join', 'take', 'bridge', 'minus10', 'tens', 'ones', 'cross', 'turn', 'deal'].includes(t.mode)) return 'Ukázat, co se stane';
  // v příběhu je košík nebo talíř, ne krabice
  return t.story ? 'Podívat se' : t.mode === 'compare' ? 'Otevřít krabice' : 'Otevřít krabici';
}

/** Volné hraní má vždy jeden cíl, jen se nehodnotí. */
const FREE = 'Zkus si to nanečisto, nic se nehodnotí.\n';
export const EXPLORE: Record<number, string> = {
  1: FREE + 'Zjisti, kolik kostek se vejde do rámečku.',
  2: FREE + 'Zjisti, jak různě jde rozříznout tyč z deseti kostek.',
  3: FREE + 'Doskoč s figurkou na číslo 10. Jak dlouhý to byl skok?',
  4: FREE + 'Zjisti, kolik žlutých kostek zaplní rámeček.',
  5: FREE + 'Postav číslo 25.',
  6: FREE + 'Postav z tyčí po čtyřech přesně 12 kostek.',
  7: FREE + 'Postav obdélník, který má 12 kostek.',
  8: FREE + 'Rozdej kostky tak, aby žádná nezbyla.',
};

/** Proč to vyšlo: jedna věta po správné odpovědi, spojuje obrázek s číslem. */
export function because(t: Task): string {
  const [a, b, c] = t.n;
  const add = (x: number, y: number) => x + ' + ' + y + ' = ' + (x + y);
  const sub = (x: number, y: number) => x + ' − ' + y + ' = ' + (x - y);
  /** Přes desítku ve dvou krocích, jinak jedním. */
  const over = (x: number, d: number) => {
    const first = d > 0 ? 10 - (x % 10) : x % 10;
    const n = Math.abs(d);
    const step = d > 0 ? add : sub;
    const mid = d > 0 ? x + first : x - first;
    return first > 0 && first < n && (d > 0 ? first < 10 : true) ? step(x, first) + ' a ' + step(mid, n - first) + '.' : step(x, n) + '.';
  };
  const times = (r: number, k: number) => r + 'krát ' + k + ' je ' + r * k;
  switch (t.mode) {
    case 'flash': case 'build': return a > 5 ? '5 a ' + (a - 5) + ' je ' + a + '.' : plural(a, 'Byla to ', 'Byly to ', 'Bylo to ') + (b === 2 && t.mode === 'flash' ? count(a, 'prst', 'prsty', 'prstů') : count(a, 'kostka', 'kostky', 'kostek')) + '.';
    case 'compare': return a === b ? 'Na obou stranách je ' + a + '.' : Math.max(a, b) + ' je o ' + Math.abs(a - b) + ' víc než ' + Math.min(a, b) + '.';
    case 'ways': return 'Číslo ' + a + ' jde rozdělit ' + (a - 1) + ' způsoby.';
    case 'cut': case 'missing': return b + ' a ' + (a - b) + ' je ' + a + '.';
    case 'join': return a + ' a ' + b + ' je ' + (a + b) + '.';
    case 'take': return 'Zbylo ' + (a - b) + ', protože ' + (a - b) + ' a ' + b + ' je ' + a + '.';
    case 'where': return 'Od nuly k číslu ' + a + ' ' + is(a) + ' ' + count(a, 'krok', 'kroky', 'kroků') + '.';
    case 'place': {
      if (b === 100) { const d = Math.floor(a / 10) * 10; return a % 10 ? a + ' bydlí mezi ' + d + ' a ' + (d + 10) + '.' : a + ' je ' + count(a / 10, 'desítka', 'desítky', 'desítek') + ' od nuly.'; }
      const mid = b / 2;
      const far = Math.abs(a - mid);
      return far ? a + ' je ' + count(far, 'krok', 'kroky', 'kroků') + (a > mid ? ' za číslem ' : ' před číslem ') + mid + '.' : a + ' je přesně uprostřed.';
    }
    case 'teen': return '10 a ' + a + ' je ' + (10 + a) + '.';
    case 'fwd': case 'bridge': return over(a, b);
    case 'back': case 'minus10': return over(a, -b);
    case 'cross': return over(a, b);
    case 'dist': return 'Od ' + a + ' k ' + b + ' ' + is(b - a) + ' ' + count(b - a, 'krok', 'kroky', 'kroků') + '.';
    case 'pair10': return a + ' a ' + (10 - a) + ' je 10.';
    case 'doubles': return b ? a + ' a ' + a + ' je ' + 2 * a + ', a ještě 1 je ' + (2 * a + 1) + '.' : a + ' a ' + a + ' je ' + 2 * a + '.';
    case 'bundle': case 'read': { const d = Math.floor(a / 10); const u = a % 10; return count(d, 'desítka', 'desítky', 'desítek') + (u ? ' a ' + count(u, 'jednotka', 'jednotky', 'jednotek') : '') + '.'; }
    case 'tens': { const d = Math.floor(a / 10); return 'Desítky: ' + (b > 0 ? add(d, b / 10) : sub(d, -b / 10)) + '. Jednotky zůstaly.'; }
    case 'ones': return 'Jednotky: ' + (b > 0 ? add(a % 10, b) : sub(a % 10, -b)) + '. Desítky zůstaly.';
    case 'equalize': return 'Teď má každý sloupec ' + cubes(b) + '.';
    case 'times': case 'skip': case 'grid': return times(a, b) + '.';
    case 'turn': return times(a, b) + ' a ' + times(b, a) + ' taky.';
    case 'gridcut': return c === -1 ? times(10, b) + ', bez jedné řady ' + a * b + '.' : times(c, b) + ' a ' + times(a - c, b) + '. Dohromady ' + a * b + '.';
    case 'gridShow': return 'Z jednoho těžkého obdélníku jsou dva lehčí.';
    case 'cutShow': return c > 0 ? add(c, b) + ' a zbývá přidat ' + (a - b) + '.' : sub(-c, b) + ' a zbývá odebrat ' + (a - b) + '.';
    case 'deal': return times(b, a / b) + '.';
    case 'chunk': case 'side': return times(a / b, b) + '.';
    case 'family': return times(a, b) + '.';
    case 'rest': { const q = Math.floor(a / b); return times(q, b) + ' a ' + (a % b) + ' ' + plural(a % b, 'zbude', 'zbudou', 'zbude') + '.'; }
  }
}

export type IconId = 'bus' | 'apple' | 'egg' | 'bird' | 'stairs' | 'coin' | 'sock' | 'choco' | 'cookie' | 'snail' | 'book' | 'pencil';

/** Příběh k úloze: stejná čísla v situaci, kterou dítě zná. */
export function story(t: Task): { icon: IconId; text: string } | null {
  const [a, b] = t.n;
  const n = Math.abs(b);
  const apples = (x: number) => count(x, 'jablko', 'jablka', 'jablek');
  const steps = (x: number) => count(x, 'schod', 'schody', 'schodů');
  const eggs = (x: number) => count(x, 'vajíčko', 'vajíčka', 'vajíček');
  const kids = (x: number) => count(x, 'dítě', 'děti', 'dětí');
  switch (t.mode) {
    case 'flash': return { icon: 'apple', text: b === 2 ? 'Kamarád na prstech ukazuje, kolik chce jablek.\nKolik to je?' : 'Podívej se do košíku.\nKolik je v něm jablek?' };
    case 'compare': return { icon: 'cookie', text: 'Na dvou talířích jsou sušenky.\nKde jich je víc, nebo je jich stejně?' };
    case 'build': return t.level === 1 ? { icon: 'egg', text: 'Krabička na vajíčka je prázdná.\nDej do ní ' + eggs(a) + '.' } : null;
    case 'cut': return t.level === 1 ? null : { icon: 'egg', text: 'V krabičce ' + plural(a, 'bylo ', 'byla ', 'bylo ') + eggs(a) + '. ' + b + ' vidíš, zbytek je schovaný.\nKolik jich je schovaných?' };
    case 'join': return { icon: 'bird', text: 'Na stromě sedí ' + count(a, 'pták', 'ptáci', 'ptáků') + ' a ' + b + ' přiletí.\nKolik jich tam je teď?' };
    case 'missing': return t.level === 1 ? null : { icon: 'book', text: 'Do poličky se vejde ' + count(a, 'kniha', 'knihy', 'knih') + '. Stojí v ní ' + b + '.\nKolik se jich ještě vejde?' };
    case 'take': case 'minus10': return { icon: 'apple', text: 'Na stole ' + plural(a, 'je ', 'jsou ', 'je ') + apples(a) + '. ' + plural(b, 'Sní se ', 'Snědí se ', 'Sní se ') + b + '.\nKolik jich zbude?' };
    case 'where': case 'place': return { icon: 'snail', text: 'Šnek dolezl k číslu ' + a + '.\n' + (t.mode === 'place' ? 'Ukaž vlaječkou, kde asi je.' : 'Dojdi s figurkou za ním.') };
    case 'teen': return { icon: 'egg', text: 'Plná krabička má 10 vajíček a vedle leží ' + a + '.\nKolik je vajíček dohromady?' };
    case 'fwd': return { icon: 'stairs', text: 'Stojíš na ' + a + '. schodu a vyjdeš o ' + steps(b) + ' výš.\nNa kolikátém schodu budeš?' };
    case 'back': return { icon: 'stairs', text: 'Stojíš na ' + a + '. schodu a sejdeš o ' + steps(b) + ' níž.\nNa kolikátém schodu budeš?' };
    case 'dist': return { icon: 'stairs', text: 'Jsi na ' + a + '. schodu, kamarád na ' + b + '. schodu.\nO kolik schodů je výš než ty?' };
    case 'pair10': return { icon: 'egg', text: 'Do krabičky se vejde 10 vajíček. Leží v ní ' + a + '.\nKolik se jich ještě vejde?' };
    case 'bridge': return { icon: 'bus', text: 'V autobuse ' + plural(a, 'jede ', 'jedou ', 'jede ') + kids(a) + '. ' + 'Přistoupí ' + b + '.\nKolik jich jede teď?' };
    case 'doubles': return { icon: 'sock', text: 'Na jedné šňůře visí ' + count(a, 'ponožka', 'ponožky', 'ponožek') + ', na druhé ' + (b ? 'o jednu víc' : 'stejně') + '.\nKolik jich visí dohromady?' };
    case 'bundle': case 'read': return t.level === 1 ? null : { icon: 'coin', text: 'V pokladničce ' + plural(Math.floor(a / 10), 'je ', 'jsou ', 'je ') + count(Math.floor(a / 10), 'desetikoruna', 'desetikoruny', 'desetikorun') + (a % 10 ? ' a ' + count(a % 10, 'koruna', 'koruny', 'korun') : '') + '.\nKolik je to korun?' };
    case 'tens': case 'ones': case 'cross': return { icon: 'coin', text: 'Máš ' + count(a, 'korunu', 'koruny', 'korun') + ' a ' + (b > 0 ? 'dostaneš ' : 'utratíš ') + n + '.\nKolik máš teď?' };
    case 'equalize': return { icon: 'cookie', text: 'Na každém talíři má být stejně sušenek.\nSrovnej je.' };
    case 'times': return { icon: 'pencil', text: 'Koupíš ' + count(a, 'balíček', 'balíčky', 'balíčků') + ' po ' + b + ' pastelkách.\nKolik pastelek máš?' };
    case 'skip': return { icon: 'coin', text: 'Máš ' + (b === 2 ? count(a, 'dvoukorunu', 'dvoukoruny', 'dvoukorun') : b === 5 ? count(a, 'pětikorunu', 'pětikoruny', 'pětikorun') : count(a, 'desetikorunu', 'desetikoruny', 'desetikorun')) + '.\nKolik je to korun?' };
    case 'grid': case 'gridcut': return t.input === 'stage' ? null : { icon: 'choco', text: 'Čokoláda má ' + rowsOf(a) + ' po ' + b + '.\nKolik má čtverečků?' };
    case 'turn': return { icon: 'choco', text: 'Čokoláda má ' + rowsOf(a) + ' po ' + b + '. Otočíš ji.\nKolik má čtverečků teď?' };
    case 'deal': return { icon: 'cookie', text: 'Máš ' + count(a, 'sušenku', 'sušenky', 'sušenek') + ' pro ' + kids(b) + '.\nKolik dostane každé?' };
    case 'chunk': return { icon: 'pencil', text: 'Máš ' + count(a, 'pastelku', 'pastelky', 'pastelek') + '. Do balíčku patří ' + b + '.\nKolik balíčků naplníš?' };
    case 'side': return t.level === 1 ? null : { icon: 'choco', text: 'Čokoláda má ' + a + ' čtverečků, v každé řadě ' + b + '.\nKolik má řad?' };
    case 'rest': return { icon: 'egg', text: 'Máš ' + eggs(a) + '. Do krabičky jich patří ' + b + '.\nKolik krabiček naplníš a kolik vajíček zbude?' };
    default: return null;
  }
}

export const PRAISE = ['Ano!', 'Přesně!', 'Sedí to!', 'Máš to!'];
export const almost = (n: number) => 'Skoro přesně! Značka ukazuje, kde bydlí ' + n + '.';

/** Co dítěti řekneme po první chybě: pojmenuje se jen to, co vzniklo. */
export function consequence(t: Task, given: number[]): string {
  const g = given[0];
  if (t.mode === 'flash') return 'Tady ' + plural(g, 'je ', 'jsou ', 'je ') + g + '. Podívej se znovu a porovnej.';
  if (t.input === 'pad' && (t.mode === 'chunk' || t.mode === 'side' || t.mode === 'rest')) {
    const [n, k] = t.n;
    const extra = t.mode === 'rest' ? given[1] : 0;
    if (extra >= k && g * k + extra === n) return 'Z toho, co zbylo, jde složit ještě jedna tyč.';
    const rows = t.mode === 'side' ? count(g, 'řada', 'řady', 'řad') : rods(g);
    return 'Tady ' + plural(g, 'je ', 'jsou ', 'je ') + rows + ' po ' + k + (extra ? ' a ' + extra + ' navíc' : '') + '. Je to dohromady ' + n + '?';
  }
  if (t.level === 2 && t.mode === 'missing') return 'Dole je tvoje odpověď: ' + g + '. Je stejně dlouhá jako krabice?';
  if (t.level === 2 && t.mode === 'doubles') return 'Dole je tvoje odpověď: ' + g + '. Porovnej ji s horní řadou.';
  if (t.level === 2 && t.input === 'pad' && !['fwd', 'back', 'dist', 'skip'].includes(t.mode)) return 'Zkus se podívat ještě jednou.';
  switch (t.mode) {
    case 'build': case 'read': return 'Tady ' + plural(g, 'je ', 'jsou ', 'je ') + g + '.';
    case 'where': return 'Na tomhle místě bydlí ' + g + '.';
    case 'place': return 'Tady bydlí ' + g + '. Zkus vlaječku posunout.';
    case 'fwd': case 'back': return t.input === 'stage' ? 'To byl skok o ' + Math.abs(g - t.n[0]) + '.' : 'Podívej, kam ten skok vede. Sedí jeho délka?';
    case 'cut': case 'cutShow': return t.input === 'stage' ? 'Modrá část má ' + g + '.' : 'Podívej, jestli to sedí.';
    case 'gridShow': return 'Nahoře ' + plural(g, 'je ', 'jsou ', 'je ') + count(g, 'řada', 'řady', 'řad') + '.';
    case 'grid': return t.input === 'stage' ? 'Tady ' + plural(g, 'je ', 'jsou ', 'je ') + count(g, 'řada', 'řady', 'řad') + ' po ' + given[1] + '.' : 'Vejde se to do obdélníku?';
    case 'gridcut': return 'S tolika kostkami obdélník nevyjde přesně.';
    case 'compare': return 'Teď jsou pod sebou. Porovnej je.';
    case 'equalize': return 'Ještě nejsou všechny stejně vysoké.';
    case 'side': return 'Kostky ještě nevycházejí.';
    case 'deal': return 'Když bude na každém ' + g + ', nevyjde to.';
    default: return 'Tvoje odpověď je ' + g + '. Podívej, jestli to sedí.';
  }
}

/** Rada ke strategii. Ukazuje, kam se dívat, výsledek neříká. */
export const strategyText = (t: Task): string => {
  const [a, b, c] = t.n;
  const staged = t.input === 'stage';
  const forward = 'Nejdřív do celé desítky, pak zbytek.';
  const backward = 'Nejdřív zpátky na celou desítku, pak zbytek.';
  const split = 'Jednu část znáš. Hledej druhou.';
  const fill = 'Vyplň označené místo.';
  switch (t.mode) {
    case 'flash': return a > 5 ? 'Pět a ještě kousek.' : 'Podívej, takhle je to vidět.';
    case 'compare': return 'Podívej, jestli některá řada přečnívá.';
    case 'build': return fill;
    case 'grid': return staged ? fill : 'Rozřízni ho na dva jednodušší.';
    case 'missing': return staged ? fill : split;
    case 'cut': return staged ? 'Řez patří na konec označeného místa.' : split;
    case 'cutShow': case 'gridShow': return 'Řez patří na konec označeného místa.';
    case 'ways': return 'Posouvej řez vždy o jednu kostku.';
    case 'take': return split;
    case 'join': case 'teen': return 'Spoj obě části.';
    case 'where': return 'Tyč ukazuje cestu od nuly. Dojdi na její konec.';
    case 'place': return 'Pomůžou ti čísla kolem.';
    case 'dist': return 'Kolik kroků je od prvního čísla ke druhému?';
    case 'pair10': return 'Kolik políček zbývá do deseti?';
    case 'bridge': return forward;
    case 'minus10': return backward;
    case 'cross': return b > 0 ? forward : backward;
    case 'fwd': case 'back':
      if (crosses(t)) return t.mode === 'fwd' ? forward : backward;
      return 'Žluté kostky ukazují délku skoku. Kde skok skončí?';
    case 'doubles': return b ? 'Dvě stejné a jedna navíc.' : a > 5 ? 'Nejdřív spoj dvě pětky, pak přidej zbytek.' : 'Dvě stejné řady.';
    case 'bundle': case 'read': return 'Zvlášť desítky, zvlášť jednotky.';
    case 'tens': return 'Mění se jen desítky.';
    case 'ones': return 'Mění se jen jednotky.';
    case 'equalize': return 'Všechny skupiny mají sahat k čáře.';
    case 'times': case 'skip': return 'Přidávej po stejných krocích.';
    case 'turn': return 'Otočením žádná kostka nepřibyla ani neubyla.';
    case 'gridcut': return c === -1 ? 'Deset řad bez jedné.' : 'Rozřízni ho na dva jednodušší.';
    case 'deal': return 'Dej na každý talíř jednu, pak zase jednu, dokud nějaké zbývají.';
    case 'chunk': return 'Kolikrát se ' + b + ' vejde do ' + a + '?';
    case 'side': return 'Kolik řad po ' + b + ' dá dohromady ' + a + '?';
    case 'rest': return 'Přidávej po ' + b + '. Kam až se vejdeš do ' + a + '?';
    case 'family': return 'Počet řad krát počet v řadě je celý obdélník.';
  }
};

/** Karty na hraní bez obrazovky, jedna sada pro kapitolu. */
export const HOME_CARDS: Record<number, { title: string; text: string }[]> = {
  1: [{ title: 'Hrst fazolí', text: 'Hoď na stůl pár fazolí a hned je přikryj rukou. Kolik jich bylo?' }, { title: 'Ukaž to na prstech', text: 'Jeden řekne číslo do deseti, druhý ho ukáže na prstech najednou, bez počítání.' }],
  2: [{ title: 'Schovka pod hrnkem', text: 'Vezmi 8 knoflíků. Pár jich schovej pod hrnek. Kolik jich je pod ním?' }, { title: 'Dva talíře', text: 'Rozděl 7 kuliček hroznového vína na dva talíře. Na každém musí být aspoň jedna. Kolika způsoby to jde?' }],
  3: [{ title: 'Schody', text: 'Stoupni si na čtvrtý schod a vyjdi o tři. Na kterém jsi? Uhodni to dřív, než vyjdeš.' }, { title: 'Provázek', text: 'Natáhni provázek od 0 do 20. Kam pověsíš kolíček s číslem 14?' }],
  4: [{ title: 'Krabička od vajec', text: 'Vezmi krabičku na 10 vajec. Dej do ní 8 kaštanů a pak přidej dalších 5. Kolik se jich dovnitř nevejde?' }, { title: 'Kolik chybí do deseti?', text: 'Jeden řekne číslo, druhý hned to, které mu chybí do deseti. Pak si to prohoďte.' }],
  5: [{ title: 'Svazky špejlí', text: 'Svazuj špejle gumičkou po deseti. Kolik jich máš celkem?' }, { title: 'Obchod', text: 'Zaplať 47 korun jen desetikorunami a korunami.' }],
  6: [{ title: 'Páry bot', text: 'Kolik bot je v předsíni? Počítej po dvou.' }, { title: 'Pětikoruny', text: 'Naskládej pětikoruny do řady a počítej po pěti.' }],
  7: [{ title: 'Hon na obdélníky', text: 'Najdi doma okno, čokoládu nebo dlaždice. Kolik řad a kolik v řadě?' }, { title: 'Plato od vajec', text: 'Otoč plato na výšku a na šířku. Změní se počet?' }],
  8: [{ title: 'Spravedlivé rozdávání', text: 'Rozděl 15 rozinek třem lidem. Odhadni předem, kolik každý dostane.' }, { title: 'Prostírání', text: 'Máš 14 lžiček a na každý stůl patří 4. Kolik stolů prostřeš a kolik lžiček zbude?' }],
};
