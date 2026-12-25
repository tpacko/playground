import type { Tok } from '../model/eq';
import type { Task } from '../model/types';
import { count, plural } from './texts';

const is = (n: number) => plural(n, 'je', 'jsou', 'je');
const cubes = (n: number) => count(n, 'kostku', 'kostky', 'kostek');
const blue = (n: number) => count(n, 'modrá', 'modré', 'modrých');
const yellow = (n: number) => count(n, 'žlutá', 'žluté', 'žlutých');
const inside = (n: number) => plural(n, 'Je', 'Jsou', 'Je') + ' v ní ' + blue(n) + '.';

/** Zadání cesty s dírami: co je vidět a co udělat. Stejné při hraní i v úlohách. */
export function roadPrompt(t: Task): string {
  const [a, b] = t.n;
  const rest = 'Vykopej druhou díru přesně na to, co se do první nevejde.';
  switch (t.mode) {
    case 'join': return 'Na vozíku ' + is(a) + ' ' + blue(a) + ' a ' + count(b, 'žlutá kostka', 'žluté kostky', 'žlutých kostek') + '.\nVykopej díru přesně pro všechny.';
    case 'take': case 'minus10': return 'Na vozíku ' + is(a) + ' ' + count(a, 'kostka', 'kostky', 'kostek') + '. První díra je na ' + cubes(b) + '.\n' + rest;
    case 'teen': return 'První díra je na ' + cubes(10) + '.\n' + rest;
    case 'bridge': return 'První díra je na ' + cubes(10) + '. ' + inside(a) + ' Na vozíku ' + is(b) + ' ' + yellow(b) + '.\n' + rest;
    case 'missing': return 'Díra je na ' + cubes(a) + '. ' + inside(b) + '\nKterá hromádka ji přesně doplní?';
    default: return 'Díra je na ' + cubes(10) + '. ' + inside(a) + '\nKterá hromádka ji přesně doplní?';
  }
}

/** Příklad, který dítě právě zahrálo. Ukáže se, až když zvířátko projede. */
export function roadSum(t: Task): Tok[] {
  const [a, b] = t.n;
  switch (t.mode) {
    case 'join': return [a, '+', b, '=', a + b];
    case 'take': case 'minus10': return [a, '−', b, '=', a - b];
    case 'teen': return [10, '+', a, '=', 10 + a];
    case 'bridge': return [a, '+', b, '=', 10, '+', a + b - 10, '=', a + b];
    case 'missing': return [b, '+', a - b, '=', a];
    default: return [a, '+', 10 - a, '=', 10];
  }
}

/** Totéž slovy. Říká to hlas; napsané je to jen tam, kde hlas není. Platí při každém pořadí klepání. */
export function roadWhy(t: Task): string {
  const [a, b] = t.n;
  switch (t.mode) {
    case 'join': return a + ' plus ' + b + ' je ' + (a + b) + '.';
    case 'take': case 'minus10': return a + ' minus ' + b + ' je ' + (a - b) + ', tolik zbylo.';
    case 'teen': return '10 a ' + a + ' je ' + (10 + a) + '.';
    case 'bridge': return a + ' a ' + b + ' je 10 a ' + (a + b - 10) + ', to je ' + (a + b) + '.';
    case 'missing': return b + ' a ' + (a - b) + ' je ' + a + '.';
    default: return a + ' a ' + (10 - a) + ' je 10.';
  }
}
