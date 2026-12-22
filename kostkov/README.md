# Kostkov

Webová hra pro děti 6–9 let. Počty se v ní vidí a staví z kostek: skládání čísel, sčítání a odčítání, násobky, násobení a dělení. Osm kapitol, 44 lekcí a čtyři minihry na procvičení, všechno otevřené od začátku. Statický web bez serveru, po instalaci na plochu běží i bez sítě.

Proč hra vypadá, jak vypadá, je v [docs/design.md](docs/design.md), výzkum v [docs/research.md](docs/research.md).

## Spuštění

Potřebuje Node 24. Všechny příkazy se pouštějí v této složce.

```
npm install
npm run dev        # vývoj, http://localhost:5173
npm run play       # sestaví hru a pustí ji i pro tablet a telefon v domácí síti, port 4180
npm run build      # hotový web ve složce dist/
```

**Tablet nebo telefon v domácí síti:** po `npm run play` na něm otevřete adresu, kterou příkaz vypíše jako Network. Když jich je víc, platí ta s poznámkou Wi-Fi. Když se nenačte, povolte Node.js ve firewallu Windows pro privátní sítě. Přes tuto adresu hra potřebuje zapnutý počítač; instalace a běh bez sítě fungují jen z adresy https.

**Tablet nebo telefon samostatně:** obsah `dist/` nahrajte na libovolný statický hosting s https. Pak na iPadu a iPhonu Sdílet, Přidat na plochu; na Androidu Přidat na plochu přímo ve hře. Na iPadu a iPhonu to udělejte dřív, než dítě začne hrát: postup ze Safari se na plochu sám nepřenese.

**Kostky jsou moc malé nebo velké:** koutek pro rodiče (podržet tři sekundy), Velikost kostek. Platí pro každé zařízení zvlášť.

Postup se ukládá jen v zařízení. Přenést ho jde v koutku pro rodiče (podržet tři sekundy) přes zálohu do souboru.

## Testy

```
npm run typecheck
npm test                                  # úlohy, minihry, úrovně, opakování, záloha
npx playwright install chromium webkit    # jen poprvé
npm run e2e                               # celé lekce a minihry v prohlížeči: tablet, počítač, telefon a Safari
```

Na GitHubu totéž spouští workflow [kostkov](../.github/workflows/kostkov.yml) při každé změně v této složce na větvi `master` a v pull requestech.

Přehled všech podob úloh je při `npm run dev` na `/gallery.html`, jedna úloha na `/gallery.html?mode=bridge`.

## Nasazení

Web běží na Cloudflare Workers jako statické soubory, nastavení je ve `wrangler.jsonc`. Cloudflare sleduje větev `master`, spustí `npm test && npm run build` a složku `dist/` nahraje přes `npx wrangler deploy`. Testy v prohlížeči nasazení nezastaví.

Postup dětí je uložený pod adresou webu. Po změně adresy (jméno ve `wrangler.jsonc`, subdoména účtu, vlastní doména) začnou od nuly, dokud se na novou nepřenese záloha z koutku pro rodiče.

## Kde co je

- `src/model/`: úlohy, kontrola odpovědí, úrovně, opakování, ukládaný profil. Bez DOM.
- `src/content/`: kapitoly a lekce, ukázky, texty, příběhy, album. Nová lekce je jeden záznam v `chapters.ts`, ukázka v `guides.ts` a stavba v `src/town/buildings.ts`.
- `src/stage/`: `layout.ts` převede úlohu a stav na popis plochy, `fit.ts` ho usadí na displej, `Stage.tsx` ho vykreslí. `size.ts` drží zvolenou velikost kostek.
- `src/offline.ts`: jestli jde hru z téhle adresy nainstalovat.
- `src/games/`: minihry. `facts.ts` vybírá příklady, `round.ts` řídí kolo a tři stupně chyby, `play.tsx` je společný rám. Nová hra je jedna komponenta a záznam v `games.ts`.
- `src/screens/`: stavitelé, město, lekce, hry, album, koutek pro rodiče.
- `src/town/`: izometrické stavby a figurky.
- `scripts/icons.mjs`: vyrobí PNG ikony z `public/icon.svg`.
