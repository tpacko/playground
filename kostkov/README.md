# Kostkov

Webová hra pro děti 6–9 let. Počty se v ní vidí a staví z kostek: skládání čísel, sčítání a odčítání, násobky, násobení a dělení. Osm kapitol, 44 lekcí, čtyři minihry na procvičení a obchod, kde se platí desítkami a jednotkami, všechno otevřené od začátku. Po instalaci na plochu běží i bez sítě. Kdo chce, založí si účet (přezdívka a PIN) a postup s ním jde na každé zařízení.

Proč hra vypadá, jak vypadá, je v [docs/design.md](docs/design.md), výzkum v [docs/research.md](docs/research.md), účty v [docs/ucty.md](docs/ucty.md).

## Spuštění

Potřebuje Node 24. Všechny příkazy se pouštějí v této složce.

```
npm install
npm run dev        # vývoj, http://localhost:5173
npm run play       # sestaví hru a pustí ji i pro tablet a telefon v domácí síti, port 4180
npm run build      # hotový web ve složce dist/
npm run server     # sestavená hra i s účty, http://localhost:4190, databáze jen v tomto počítači
```

**Tablet nebo telefon v domácí síti:** po `npm run play` na něm otevřete adresu, kterou příkaz vypíše jako Network. Když jich je víc, platí ta s poznámkou Wi-Fi. Když se nenačte, povolte Node.js ve firewallu Windows pro privátní sítě. Přes tuto adresu hra potřebuje zapnutý počítač; instalace a běh bez sítě fungují jen z adresy https.

**Tablet nebo telefon samostatně:** obsah `dist/` nahrajte na libovolný statický hosting s https. Pak na iPadu a iPhonu Sdílet, Přidat na plochu; na Androidu Přidat na plochu přímo ve hře. Na iPadu a iPhonu to udělejte dřív, než dítě začne hrát: postup ze Safari se na plochu sám nepřenese, jen přes účet nebo zálohu. Na čistě statickém hostingu hra běží bez účtů.

**Kostky jsou moc malé nebo velké:** koutek pro rodiče (podržet tři sekundy), Velikost kostek. Platí pro každé zařízení zvlášť. V lekcích s cestou se velikost řídí displejem.

Postup se ukládá v zařízení. Stavitel s účtem ho má i v databázi: hra tam změny posílá na pozadí a slučuje je s tím, co přišlo odjinud. Účet se zakládá PINem u nového stavitele, u dosavadního v koutku pro rodiče (podržet tři sekundy). Tam jde také změnit PIN a uložit zálohu do souboru.

## Testy

```
npm run typecheck
npm test                                  # úlohy, cesta s dírami, úvodní hraní, minihry, obchod, úrovně, opakování, záloha, účty
npx playwright install chromium webkit    # jen poprvé
npm run e2e                               # celé lekce, minihry a obchod v prohlížeči: tablet, počítač, telefon a Safari
```

Na GitHubu totéž spouští workflow [kostkov](../.github/workflows/kostkov.yml) při každé změně v této složce na větvi `master` a v pull requestech.

Přehled všech podob úloh je při `npm run dev` na `/gallery.html`, jedna úloha na `/gallery.html?mode=bridge`.

## Nasazení

Web běží na Cloudflare Workers: statické soubory a malý server pro účty na adresách `/api/*`. Nastavení je ve `wrangler.jsonc`. Cloudflare sleduje větev `master`, spustí `npm test && npm run build` a složku `dist/` nahraje přes `npx wrangler deploy`. Testy v prohlížeči nasazení nezastaví. Číslo verze v menu vedle názvu je počet změn této složky v gitu, takže s každým nasazením vzroste. Podle něj poznáte, jestli má zařízení poslední verzi.

Postup dětí bez účtu je uložený pod adresou webu. Po změně adresy (jméno ve `wrangler.jsonc`, subdoména účtu, vlastní doména) začnou od nuly, dokud se na novou nepřenese záloha z koutku pro rodiče.

### Účty: nastavit jednou

1. Databáze, **před prvním nasazením s účty**. Bez `database_id` by si nasazení zkusilo založit vlastní, prázdnou a mimo EU.

   ```
   npx wrangler login
   npx wrangler d1 create kostkov --jurisdiction eu
   ```
   Vypsané `database_id` doplňte do `wrangler.jsonc` k `DB` a založte tabulku. Teprve potom soubor uložte do gitu.

   ```
   npx wrangler d1 migrations apply kostkov --remote
   ```
   Kdyby nasazení skončilo chybou oprávnění u D1, přidejte tokenu pro Workers Builds (My Profile, API Tokens) právo D1: Edit.
2. Tajné hodnoty, po nasazení. Adresu uvidí ten, na koho se účet nedostal, a chodí na ni upozornění. Klíč je z [Resendu](https://resend.com); účet tam musí být založený na stejnou adresu, na jinou bez vlastní domény nedoručí.

   ```
   npx wrangler secret put CONTACT_EMAIL
   npx wrangler secret put RESEND_API_KEY
   ```

Strop počtu účtů je `MAX_ACCOUNTS` ve `wrangler.jsonc`. Upozornění přijde, když vznikne poslední volný účet. Další změna tabulky je nový soubor v `migrations/` a znovu příkaz `migrations apply` s `--remote`, před nasazením.

Náhledy ostatních větví databázi nemají a běží bez účtů.

## Kde co je

- `server/`: účty, jediná část hry, která běží na serveru. Tabulka je v `migrations/`.
- `src/account.ts`: přihlášení v zařízení a posílání postupu. Slučování je v `src/model/merge.ts`, pravidla přezdívky a PINu v `src/model/account.ts`.
- `src/model/`: úlohy, kontrola odpovědí, úrovně, opakování, ukládaný profil. Bez DOM.
- `src/content/`: kapitoly a lekce, úvodní hraní, ukázky, texty, příběhy, album. Nová lekce je jeden záznam v `chapters.ts`, hraní v `toys.ts` (lekce s cestou ho nemají), ukázka v `guides.ts` a stavba v `src/town/buildings.ts`.
- `src/stage/`: `layout.ts` převede úlohu a stav na popis plochy, `fit.ts` ho usadí na displej, `Stage.tsx` ho vykreslí. `size.ts` drží zvolenou velikost kostek.
- `src/road/`: cesta s dírami, na které se hrají lekce z `ROADS` v `src/model/road.ts`. Pravidla jsou v tom modelu, `place.ts` počítá rozměry, `RoadPlay.tsx` kreslí a věty jsou v `src/content/road.ts`.
- `src/offline.ts`: jestli jde hru z téhle adresy nainstalovat.
- `src/games/`: minihry. `facts.ts` vybírá příklady, `round.ts` řídí kolo a tři stupně chyby, `play.tsx` je společný rám. Nová hra je jedna komponenta a záznam v `games.ts`.
- `src/screens/`: stavitelé, město, lekce, hry, album, koutek pro rodiče.
- `src/town/`: izometrické stavby a figurky.
- `scripts/icons.mjs`: vyrobí PNG ikony z `public/icon.svg`.
