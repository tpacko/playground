import type { Tok } from '../model/eq';
import type { TaskSpec } from '../model/tasks';
import type { Level, View } from '../model/types';

/** Jeden krok ukázky: co je na ploše, co se k tomu řekne a co se zapíše. */
export interface Frame {
  text: string;
  look: Partial<View>;
  eq?: Tok[];
  /** ruka předvede, čím se to na ploše dělá */
  hand?: boolean;
}

export interface Guide {
  /** pokračování věty „Naučíš se …“ */
  goal: string;
  /** pokračování věty „Teď víš: …“ na konci lekce */
  learned: string;
  spec: TaskSpec;
  level?: Level;
  frames: Frame[];
}

const f = (text: string, look: Partial<View>, eq?: Tok[], hand = false): Frame => ({ text, look, eq, hand });

/** Ukázka před každou lekcí: jeden vyřešený příklad a jedna myšlenka. */
export const GUIDES: Record<string, Guide> = {
  '1.1': {
    goal: 'poznat malý počet jedním pohledem', learned: 'Pár kostek poznáš hned, i bez počítání po jedné.',
    spec: { mode: 'flash', n: [4, 0] },
    frames: [
      f('Krabice se otevře jen na chvilku. Takhle uvidíš kostky.', {}),
      f('Pak se zavře. Kolik jich v ní bylo?', { step: 1 }),
      f('Byly tam 2 a 2. Dohromady 4, to je odpověď.', { open: true }, [2, 'a', 2, 'je', 4]),
    ],
  },
  '1.2': {
    goal: 'poznat počet prstů jedním pohledem', learned: 'Celá ruka je 5. Zbylé prsty k ní jen přidáš.',
    spec: { mode: 'flash', n: [8, 2] },
    frames: [
      f('Krabice se otevře. Na jedné ruce je 5 prstů, na druhé 3.', {}),
      f('Pak se zavře. Pamatuj si: celá ruka a 3.', { step: 1 }),
      f('5 a 3 je 8. S kostkami je to stejné.', { plan: 1 }, [5, '+', 3, '=', 8]),
    ],
  },
  '1.3': {
    goal: 'vidět čísla od 6 do 10 jako pět a kousek', learned: 'Čísla od 6 do 10 jsou pět a ještě kousek.',
    spec: { mode: 'flash', n: [7, 1] },
    frames: [
      f('V horní řadě je vždycky 5 kostek. Ty počítat nemusíš.', {}),
      f('Dole jsou ještě 2.', { plan: 1 }, [5, 'a', 2]),
      f('5 a 2 je 7.', { open: true }, [5, '+', 2, '=', 7]),
    ],
  },
  '1.4': {
    goal: 'poznat, kterých kostek je víc', learned: 'Když dáš kostky do dvou řad pod sebe, hned vidíš, kterých je víc.',
    spec: { mode: 'compare', n: [7, 5] },
    frames: [
      f('Kterých kostek je víc? Takhle se to pozná těžko.', {}),
      f('Srovnáme je do dvou řad pod sebe.', { open: true }),
      f('Modré přečnívají o 2. Modrých je víc.', { plan: 1 }, [7, 'je víc než', 5]),
    ],
  },
  '1.5': {
    goal: 'zapamatovat si počet a postavit stejný', learned: 'Počet si zapamatuješ líp jako obrázek: třeba pět a dva.',
    spec: { mode: 'build', n: [7, 1] }, level: 2,
    frames: [
      f('Krabice se na chvilku otevře. Je v ní 5 a 2 kostky.', {}),
      f('Zavře se. Klepáním na kostku postavíš stejný počet.', { step: 1, v: 7 }, undefined, true),
      f('Je to stejně: 5 a 2 je 7.', { open: true, v: 7 }, [5, '+', 2, '=', 7]),
    ],
  },

  '2.1': {
    goal: 'rozdělit číslo na dvě části', learned: 'Každé číslo se dá složit ze dvou menších.',
    spec: { mode: 'cut', n: [7, 3] },
    frames: [
      f('Tohle je tyč. Je spojená ze 7 kostek.', {}, [7]),
      f('Nožem odřízneme 3 kostky. Ty zmodrají.', { v: 3 }, undefined, true),
      f('Žluté zbyly 4. Takže 7 je 3 a 4.', { v: 3, open: true }, [7, '=', 3, '+', 4]),
    ],
  },
  '2.2': {
    goal: 'najít všechny dvojice, ze kterých se číslo složí', learned: 'Jedno číslo se dá rozdělit několika způsoby. Pod sebou tvoří schody.',
    spec: { mode: 'ways', n: [4] },
    frames: [
      f('Tyč má 4 kostky. Řízneme za první: 1 a 3.', { v: 1, found: [1] }, [4, '=', 1, '+', 3], true),
      f('Posuneme nůž o kostku dál: 2 a 2.', { v: 2, found: [1, 2] }, [4, '=', 2, '+', 2], true),
      f('A ještě dál: 3 a 1. Vpravo jsou všechny způsoby.', { v: 3, found: [1, 2, 3] }, [4, '=', 3, '+', 1], true),
    ],
  },
  '2.3': {
    goal: 'spojit dvě části dohromady', learned: 'Plus znamená, že dvě části spojíš do jedné.',
    spec: { mode: 'join', n: [4, 3] },
    frames: [
      f('Tady jsou 4 modré a 3 žluté kostky.', {}, [4, 'a', 3]),
      f('Spojíme je do jedné tyče. Tomu se říká plus.', { open: true }, [4, '+', 3]),
      f('V rámečku je to vidět hned: 5 a 2 je 7.', { plan: 1 }, [4, '+', 3, '=', 7]),
    ],
  },
  '2.4': {
    goal: 'zjistit, kolik kostek chybí', learned: 'Když znáš celek a jednu část, najdeš i tu druhou.',
    spec: { mode: 'missing', n: [8, 5] },
    frames: [
      f('Horní tyč má 8 kostek, dolní má jen 5.', {}, [5, '+', '?', '=', 8]),
      f('Přidáváme žluté, až jsou obě stejně dlouhé.', { v: 3 }, undefined, true),
      f('Chyběly 3 kostky, protože 5 a 3 je 8.', { v: 3, open: true }, [5, '+', 3, '=', 8]),
    ],
  },
  '2.5': {
    goal: 'zjistit, kolik zůstane, když něco odejde', learned: 'Minus znamená, že část odejde. Když se vrátí, máš zase celek.',
    spec: { mode: 'take', n: [8, 3] },
    frames: [
      f('Máme 8 kostek.', {}, [8]),
      f('3 kostky odejdou. Tomu se říká minus.', { step: 1 }, [8, '−', 3]),
      f('Zůstalo jich 5. Kdyby se 3 vrátily, bylo by jich zase 8.', { step: 1, open: true }, [8, '−', 3, '=', 5]),
    ],
  },

  '3.1': {
    goal: 'najít, kde na cestě bydlí číslo', learned: 'Každé číslo má na cestě své místo. Říká, kolik je k němu kroků od nuly.',
    spec: { mode: 'where', n: [7, 10] },
    frames: [
      f('Tohle je cesta čísel. Začíná nulou a každá čárka je jeden krok.', {}),
      f('Figurku táhneme po krocích. Tady je 5.', { v: 5 }, [5], true),
      f('Ještě 2 kroky a stojí na čísle 7.', { v: 7, open: true }, [7]),
    ],
  },
  '3.2': {
    goal: 'vidět čísla od 11 do 19 jako deset a kousek', learned: 'Čísla od 11 do 19 jsou deset a ještě kousek.',
    spec: { mode: 'teen', n: [4] },
    frames: [
      f('Plný rámeček je vždycky 10. Ten počítat nemusíš.', {}, [10]),
      f('Ve druhém rámečku jsou ještě 4.', { plan: 1 }, [10, '+', 4]),
      f('10 a 4 je 14.', { open: true }, [10, '+', 4, '=', 14]),
    ],
  },
  '3.3': {
    goal: 'přičítat skokem dopředu', learned: 'Plus je skok dopředu. Říká, jak je skok dlouhý.',
    spec: { mode: 'fwd', n: [6, 3] },
    frames: [
      f('Figurka stojí na čísle 6.', {}, [6]),
      f('Plus 3 znamená: skoč o 3 dopředu.', { v: 9 }, [6, '+', 3], true),
      f('Doskočila na 9. Proto 6 plus 3 je 9.', { v: 9, open: true }, [6, '+', 3, '=', 9]),
    ],
  },
  '3.4': {
    goal: 'odčítat skokem dozadu', learned: 'Minus je skok dozadu.',
    spec: { mode: 'back', n: [9, 4] },
    frames: [
      f('Figurka stojí na čísle 9.', {}, [9]),
      f('Minus 4 znamená: skoč o 4 dozadu.', { v: 5 }, [9, '−', 4], true),
      f('Doskočila na 5. Proto 9 minus 4 je 5.', { v: 5, open: true }, [9, '−', 4, '=', 5]),
    ],
  },
  '3.5': {
    goal: 'zjistit, jak daleko jsou dvě čísla od sebe', learned: 'Minus ti řekne i to, jak daleko jsou dvě čísla od sebe.',
    spec: { mode: 'dist', n: [8, 12] },
    frames: [
      f('Jak daleko je od čísla 8 k číslu 12?', {}),
      f('Klepáním vyplníme místo mezi nimi kostkami.', { v: 4 }, undefined, true),
      f('Vešly se 4. Od 8 k 12 jsou 4 kroky. Zapíšeme to minusem.', { v: 4, open: true }, [12, '−', 8, '=', 4]),
    ],
  },
  '3.6': {
    goal: 'odhadnout, kde na cestě číslo leží', learned: 'Když víš, kde je 10 a 20, odhadneš i čísla mezi nimi.',
    spec: { mode: 'place', n: [15, 20] },
    frames: [
      f('Kde je číslo 15? Na cestě je napsáno jen 0, 10 a 20.', {}),
      f('15 je víc než 10. Vlaječka půjde za desítku.', { v: 10 }, undefined, true),
      f('15 leží přesně uprostřed mezi 10 a 20.', { v: 15, open: true }, [15]),
    ],
  },

  '4.1': {
    goal: 'najít, kolik chybí do deseti', learned: 'Každé číslo má do deseti svého kamaráda, třeba 7 a 3.',
    spec: { mode: 'pair10', n: [7] },
    frames: [
      f('Rámeček má 10 políček. Leží v něm 7 kostek.', {}, [7, '+', '?', '=', 10]),
      f('Přidáváme žluté, až je rámeček plný.', { v: 3 }, undefined, true),
      f('Chyběly 3, protože 7 a 3 je 10.', { v: 3, open: true }, [7, '+', 3, '=', 10]),
    ],
  },
  '4.2': {
    goal: 'přičítat k devítce', learned: 'K devítce stačí přidat jednu a máš deset. Pak přidáš zbytek.',
    spec: { mode: 'bridge', n: [9, 4] },
    frames: [
      f('Máme 9 modrých a 4 žluté kostky. Kolik jich je dohromady?', {}, [9, '+', 4]),
      f('Klepneme na tlačítko. Jedna žlutá doplní rámeček a je v něm 10.', { v: 1 }, [9, '+', 1, '=', 10], true),
      f('Klepneme ještě 3krát. 10 a 3 je 13.', { v: 4 }, [9, '+', 4, '=', 13], true),
    ],
  },
  '4.3': {
    goal: 'přičítat k osmičce, sedmičce a šestce přes desítku', learned: 'Nejdřív doplníš deset, potom přidáš zbytek.',
    spec: { mode: 'bridge', n: [8, 5] },
    frames: [
      f('Máme 8 modrých a 5 žlutých kostek. Do deseti chybí 2.', {}, [8, '+', 5]),
      f('Klepneme 2krát. Dvě žluté doplní rámeček a je v něm 10.', { v: 2 }, [8, '+', 2, '=', 10], true),
      f('Klepneme ještě 3krát. 10 a 3 je 13.', { v: 5 }, [8, '+', 5, '=', 13], true),
    ],
  },
  '4.4': {
    goal: 'sčítat dvě stejná nebo skoro stejná čísla', learned: 'Dvě skoro stejná čísla sečteš jako dvojčata a přidáš jednu.',
    spec: { mode: 'doubles', n: [6, 1] },
    frames: [
      f('Modrých kostek je 6, žlutých o jednu víc.', {}, [6, '+', 7]),
      f('Začneme dvojčaty: 6 a 6 je 12.', { plan: 1 }, [6, '+', 6, '=', 12]),
      f('Přidáme jednu navíc. 12 a 1 je 13.', { plan: 2 }, [6, '+', 7, '=', 13]),
    ],
  },
  '4.5': {
    goal: 'odčítat přes desítku', learned: 'Nejdřív se vrátíš na deset, potom odebereš zbytek.',
    spec: { mode: 'minus10', n: [13, 5] },
    frames: [
      f('Máme 13 kostek a chceme jich 5 odebrat.', {}, [13, '−', 5]),
      f('Nejdřív odebereme 3. Zůstane přesně 10.', { v: 3 }, [13, '−', 3, '=', 10], true),
      f('Pak ještě 2, dohromady je to 5. Zůstalo 8.', { v: 5 }, [13, '−', 5, '=', 8], true),
    ],
  },

  '5.1': {
    goal: 'spočítat hodně kostek po desítkách', learned: 'Hodně kostek spočítáš rychleji, když je spojíš po deseti.',
    spec: { mode: 'bundle', n: [23] },
    frames: [
      f('Kostek je moc. Počítat je po jedné by trvalo dlouho.', {}),
      f('Klepneme na modrou tyč. Spojí vždycky 10 kostek.', { v: 2 }, undefined, true),
      f('Máme 2 desítky a 3 kostky. To je 23.', { v: 2, open: true }, [20, '+', 3, '=', 23]),
    ],
  },
  '5.2': {
    goal: 'postavit číslo z desítek a jednotek', learned: 'První číslice říká, kolik je desítek. Druhá, kolik je jednotek.',
    spec: { mode: 'read', n: [34] },
    frames: [
      f('Postavíme číslo 34. Modrá tyč je deset, žlutá kostka je jedna.', {}, [34]),
      f('Číslice 3 znamená 3 desítky.', { v: 3 }, [30], true),
      f('Číslice 4 znamená 4 jednotky. Dohromady 34.', { v: 3, w: 4 }, [30, '+', 4, '=', 34]),
    ],
  },
  '5.3': {
    goal: 'přidávat a odebírat celé desítky', learned: 'Když přidáš celé desítky, jednotky se nezmění.',
    spec: { mode: 'tens', n: [34, 20] },
    frames: [
      f('Máme 34 kostek a přibude 20. To jsou 2 celé tyče.', {}, [34, '+', 20]),
      f('Počítáme jen tyče: 3 a 2 je 5. To je padesát.', { plan: 1 }, [30, '+', 20, '=', 50]),
      f('4 kostky zůstaly, jak byly. Je to 54.', { open: true }, [34, '+', 20, '=', 54]),
    ],
  },
  '5.4': {
    goal: 'přidávat a odebírat jen jednotky', learned: 'Když přidáš pár jednotek, desítky se nezmění.',
    spec: { mode: 'ones', n: [43, 5] },
    frames: [
      f('Máme 43 kostek a přibude 5.', {}, [43, '+', 5]),
      f('Tyče necháme být. Počítáme jen kostky: 3 a 5 je 8.', { plan: 1 }, [3, '+', 5, '=', 8]),
      f('40 a 8 je 48.', { open: true }, [43, '+', 5, '=', 48]),
    ],
  },
  '5.5': {
    goal: 'počítat přes další desítku', learned: 'I u velkých čísel nejdřív doplníš desítku a pak přidáš zbytek.',
    spec: { mode: 'cross', n: [38, 5] },
    frames: [
      f('Máme 38 kostek a přibude 5.', {}, [38, '+', 5]),
      f('Dvě žluté doplní další tyč. Je to 40.', { plan: 1 }, [38, '+', 2, '=', 40]),
      f('Zbyly 3. 40 a 3 je 43.', { plan: 2 }, [38, '+', 5, '=', 43]),
    ],
  },
  '5.6': {
    goal: 'odhadnout, kde leží čísla do sta', learned: 'Když víš, kde je 50 a 100, odhadneš i čísla mezi nimi.',
    spec: { mode: 'place', n: [70, 100] },
    frames: [
      f('Kde je číslo 70? Na cestě je napsáno jen 0, 50 a 100.', {}),
      f('70 je víc než 50. Vlaječka půjde za padesátku.', { v: 50 }, undefined, true),
      f('A ještě dvě desítky dál. Tady bydlí 70.', { v: 70, open: true }, [50, '+', 20, '=', 70]),
    ],
  },

  '6.1': {
    goal: 'udělat a spočítat stejné skupiny', learned: 'Když jsou skupiny stejné, stačí říct, kolikrát kolik.',
    spec: { mode: 'equalize', n: [3, 4, 1, 2] },
    frames: [
      f('Prostřední sloupec je menší než ostatní.', { arr: [4, 2, 4] }),
      f('Přidáme mu 2 kostky. Teď jsou všechny stejné.', { arr: [4, 4, 4] }),
      f('Jsou tu 3 skupiny po 4. Řekneme „třikrát čtyři“ a píšeme tečku.', { arr: [4, 4, 4], open: true }, [3, '·', 4]),
    ],
  },
  '6.2': {
    goal: 'spočítat několik stejných tyčí', learned: 'Krát znamená, že stejnou věc máš několikrát.',
    spec: { mode: 'times', n: [4, 5] },
    frames: [
      f('Jedna tyč má 5 kostek.', { v: 1 }, [5]),
      f('Přidáme další stejné, až jsou 4. Tečka znamená krát.', { v: 4 }, [4, '·', 5], true),
      f('Počítáme po pěti: 5, 10, 15, 20.', { v: 4, open: true }, [4, '·', 5, '=', 20]),
    ],
  },
  '6.3': {
    goal: 'počítat po dvou', learned: 'Po dvou se počítá 2, 4, 6, 8, 10.',
    spec: { mode: 'skip', n: [4, 2] },
    frames: [
      f('Začínáme na nule. Každý skok je o 2.', { v: 1 }, [2]),
      f('Skočíme 4krát. Čtyři skoky po dvou.', { v: 4 }, [4, '·', 2], true),
      f('Dopadli jsme na 2, 4, 6 a 8. Proto 4krát 2 je 8.', { v: 4, open: true }, [4, '·', 2, '=', 8]),
    ],
  },
  '6.4': {
    goal: 'počítat po pěti', learned: 'Po pěti se počítá 5, 10, 15, 20. Končí vždycky pětkou nebo nulou.',
    spec: { mode: 'skip', n: [3, 5] },
    frames: [
      f('Začínáme na nule. Každý skok je o 5.', { v: 1 }, [5]),
      f('Skočíme 3krát. Tři skoky po pěti.', { v: 3 }, [3, '·', 5], true),
      f('Dopadli jsme na 5, 10 a 15. Proto 3krát 5 je 15.', { v: 3, open: true }, [3, '·', 5, '=', 15]),
    ],
  },
  '6.5': {
    goal: 'počítat po deseti', learned: 'Kolik je desítek, takové je číslo. 4 desítky jsou 40.',
    spec: { mode: 'skip', n: [4, 10] },
    frames: [
      f('Začínáme na nule. Každý skok je o 10.', { v: 1 }, [10]),
      f('Skočíme 4krát. Čtyři skoky po deseti.', { v: 4 }, [4, '·', 10], true),
      f('Dopadli jsme na 10, 20, 30 a 40. Proto 4krát 10 je 40.', { v: 4, open: true }, [4, '·', 10, '=', 40]),
    ],
  },

  '7.1': {
    goal: 'postavit obdélník ze stejných řad', learned: 'Obdélník ze stejných řad je násobení: počet řad krát kostky v řadě.',
    spec: { mode: 'grid', n: [3, 5] },
    frames: [
      f('Jedna řada má 5 kostek.', { v: 1, w: 5 }, [5], true),
      f('Táhneme za roh dolů, až jsou řady 3. Tečka znamená krát.', { v: 3, w: 5 }, [3, '·', 5], true),
      f('Počítáme po řadách: 5, 10, 15. Třikrát 5 je 15.', { v: 3, w: 5, open: true }, [3, '·', 5, '=', 15]),
    ],
  },
  '7.2': {
    goal: 'poznat, co se stane, když obdélník otočíš', learned: 'Čísla v násobení můžeš prohodit. Vyjde to stejně.',
    spec: { mode: 'turn', n: [3, 5] },
    frames: [
      f('Obdélník má 3 řady po 5 kostkách. To je 15.', {}, [3, '·', 5, '=', 15]),
      f('Otočíme ho. Teď má 5 řad po 3 kostkách.', { v: 1 }, [5, '·', 3], true),
      f('Žádná kostka nepřibyla ani nezmizela. Je to pořád 15.', { v: 1, open: true }, [5, '·', 3, '=', 15]),
    ],
  },
  '7.3': {
    goal: 'násobit třemi a čtyřmi pomocí dvojky', learned: 'Čtyři řady jsou dvakrát dvě řady. Tři řady jsou dvě a ještě jedna.',
    spec: { mode: 'gridcut', n: [4, 6, 2] },
    frames: [
      f('Kolik kostek mají 4 řady po 6? Naráz se to počítá těžko.', {}, [4, '·', 6]),
      f('Nožem je rozřízneme v půlce. 2 řady po 6 je 12.', { v: 2 }, [2, '·', 6, '=', 12], true),
      f('Druhá půlka je stejná. 12 a 12 je 24.', { v: 2, open: true }, [4, '·', 6, '=', 24]),
    ],
  },
  '7.4': {
    goal: 'násobit šesti a sedmi pomocí pětky', learned: 'Těžký obdélník rozřízneš za pátou řadou a sečteš dvě lehčí části.',
    spec: { mode: 'gridcut', n: [7, 6, 5] },
    frames: [
      f('Kolik kostek má 7 řad po 6? Naráz se to počítá těžko.', {}, [7, '·', 6]),
      f('Nožem řízneme za pátou řadou. 5 řad po 6 je 30.', { v: 5 }, [5, '·', 6, '=', 30], true),
      f('Dole zbyly 2 řady, to je 12. 30 a 12 je 42.', { v: 5, open: true }, [7, '·', 6, '=', 42]),
    ],
  },
  '7.5': {
    goal: 'násobit osmi pomocí čtyřky', learned: 'Osm řad jsou dvě stejné půlky po čtyřech řadách.',
    spec: { mode: 'gridcut', n: [8, 6, 4] },
    frames: [
      f('Kolik kostek má 8 řad po 6? Naráz se to počítá těžko.', {}, [8, '·', 6]),
      f('Nožem je rozřízneme v půlce. 4 řady po 6 je 24.', { v: 4 }, [4, '·', 6, '=', 24], true),
      f('Druhá půlka je stejná. 24 a 24 je 48.', { v: 4, open: true }, [8, '·', 6, '=', 48]),
    ],
  },
  '7.6': {
    goal: 'násobit devíti pomocí desítky', learned: 'Devět řad spočítáš jako deset řad a jednu ubereš.',
    spec: { mode: 'gridcut', n: [9, 6, -1] }, level: 3,
    frames: [
      f('Kolik kostek má 9 řad po 6?', { help: true }, [9, '·', 6]),
      f('Deset řad by bylo lehkých: 10krát 6 je 60. Jedna ale chybí.', { plan: 1 }, [10, '·', 6, '=', 60]),
      f('Od 60 odebereme jednu řadu, to je 6. Proto 9krát 6 je 54.', { open: true }, [60, '−', 6, '=', 54]),
    ],
  },
  '7.7': {
    goal: 'spočítat čtverec', learned: 'Čtverec má stejně řad jako kostek v řadě. I ten jde rozříznout.',
    spec: { mode: 'gridcut', n: [6, 6, 5] },
    frames: [
      f('6 řad po 6 kostkách. Obě strany jsou stejné, je to čtverec.', {}, [6, '·', 6]),
      f('Nožem řízneme za pátou řadou. 5 řad po 6 je 30.', { v: 5 }, [5, '·', 6, '=', 30], true),
      f('Zbyla jedna řada, to je 6. 30 a 6 je 36.', { v: 5, open: true }, [6, '·', 6, '=', 36]),
    ],
  },

  '8.1': {
    goal: 'rozdělit kostky spravedlivě', learned: 'Děleno znamená rozdat všechno tak, aby měl každý stejně.',
    spec: { mode: 'deal', n: [12, 3] },
    frames: [
      f('Máme 12 kostek a 3 talíře. Na každém má být stejně.', {}, [12, ':', 3]),
      f('Každý talíř dostane jednu. A znovu, dokud nějaké zbývají.', { v: 4 }, undefined, true),
      f('Na každém talíři jsou 4. Dvojtečka znamená děleno.', { v: 4, open: true }, [12, ':', 3, '=', 4]),
    ],
  },
  '8.2': {
    goal: 'zjistit, kolik stejných tyčí z kostek složíš', learned: 'Dělit znamená i ptát se, kolikrát se jedno číslo vejde do druhého.',
    spec: { mode: 'chunk', n: [12, 4] },
    frames: [
      f('Máme 12 kostek. Na jednu tyč jsou potřeba 4.', {}, [12, ':', 4]),
      f('Skládáme tyče, dokud kostky stačí.', { v: 3 }, undefined, true),
      f('Vznikly 3 tyče, protože 3krát 4 je 12.', { v: 3, open: true }, [12, ':', 4, '=', 3]),
    ],
  },
  '8.3': {
    goal: 'zjistit, kolik řad obdélník má', learned: 'Dělení hledá stranu obdélníku, kterou neznáš.',
    spec: { mode: 'side', n: [12, 4] },
    frames: [
      f('Máme 12 kostek. Do jedné řady patří 4.', { v: 1 }, ['?', '·', 4, '=', 12]),
      f('Táhneme za kolečko dolů, až jsou všechny kostky použité.', { v: 3 }, undefined, true),
      f('Vznikly 3 řady, protože 3krát 4 je 12.', { v: 3, open: true }, [3, '·', 4, '=', 12]),
    ],
  },
  '8.4': {
    goal: 'vidět násobení a dělení v jednom obdélníku', learned: 'Kdo umí násobit, umí i dělit. Je to pořád stejný obdélník.',
    spec: { mode: 'family', n: [3, 5, 0] },
    frames: [
      f('3 řady po 5 kostkách. Třikrát 5 je 15.', { open: true }, [3, '·', 5, '=', 15]),
      f('Kolik je v jedné řadě? 15 děleno 3 je 5.', { open: true, w: 1 }, [15, ':', 3, '=', 5]),
      f('A kolik je řad? 15 děleno 5 je 3.', { open: true, w: 2 }, [15, ':', 5, '=', 3]),
    ],
  },
  '8.5': {
    goal: 'zjistit, kolik kostek zbude', learned: 'Někdy dělení nevyjde přesně. Co nestačí na další tyč, je zbytek.',
    spec: { mode: 'rest', n: [14, 4] },
    frames: [
      f('Máme 14 kostek. Na jednu tyč jsou potřeba 4.', {}, [14, ':', 4]),
      f('Složíme 3 tyče. To je 12 kostek.', { v: 3 }, [3, '·', 4, '=', 12], true),
      f('Zbyly 2 kostky. Na další tyč nestačí.', { v: 3, open: true }, [14, ':', 4, '=', 3, '(zb.', 2, ')']),
    ],
  },
};

/** Cíl jako samostatná věta do hlavičky a na kartu lekce. */
export const goalOf = (lesson: string) => { const g = GUIDES[lesson].goal; return g[0].toUpperCase() + g.slice(1); };
