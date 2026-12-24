# Účty a přenos postupu (návrh, 24. 12. 2026)

Stav: schváleno 24. 12. 2026.

## Proč

Postup je dnes jen v zařízení. Dítě má mít svůj účet a pokračovat na jakémkoli tabletu, telefonu nebo počítači. Je to pro rodinu, takže co nejjednodušší: přezdívka a PIN, bez mailu. Účet si může založit kdokoli, kdo zná adresu.

**Nesmí se stát:** ztráta dosavadního postupu, hra, která bez internetu nejde spustit, dítě, které omylem hraje na cizím účtu.

**Nebude:** přihlášení přes Google, obnova PINu mailem, správa účtů, žebříčky, přehled cizích účtů.

## Cesty, které jsme zvažovali

| Cesta | Výhoda | Nevýhoda |
|---|---|---|
| **Worker a databáze D1 (vybráno)** | jeden projekt a jedno nasazení se hrou; databáze sama pohlídá jedinečnou přezdívku a strop; rodině stačí tarif zdarma | přibude kousek serverového kódu |
| Worker a úložiště KV | ještě o něco jednodušší zápis | změna se jinde může projevit až po minutě i déle, dva lidé by mohli založit stejnou přezdívku |
| Hotová služba na přihlašování | nic se neprogramuje | chce mail nebo cizí účet, pro děti zbytečně složité |

## Jak to bude fungovat

**Účet je jeden stavitel.** Kdo dnes staví, se vybírá jako dosud, klepnutím na figurku.

```
Kdo dnes staví?
[🦊 Anička] [🐻 Kuba] [+ Nový stavitel] [Už mám účet]
```

- **Nový stavitel:** figurka, přezdívka, PIN o 4 číslicích. Bez PINu nebo bez internetu vznikne stavitel jen v zařízení a účet se dá přidat později.
- **Už mám účet:** přezdívka a PIN. Zadává se na každém zařízení jednou. Když je v zařízení stavitel bez účtu se stejnou přezdívkou, jeho postup se s účtem sloučí.
- **Obsazená přezdívka:** „Tuhle přezdívku už někdo má. Jsi to ty? Zadej svůj PIN. Jinak si vyber jinou.“ Nerozlišují se velikost písmen, háčky a čárky ani mezery navíc.
- **Dosavadní stavitelé** dostanou v koutku pro rodiče tlačítko Vytvořit účet. Postup jim zůstane.
- **Zapomenutý PIN:** v koutku pro rodiče na zařízení, kde je dítě přihlášené, se nastaví nový. Jinak ho změní správce v databázi.
- **Smazání** nabídne dvě možnosti: jen z tohoto zařízení, nebo celý účet.
- Koutek pro rodiče ukáže, kdy se postup naposledy uložil do účtu.

**Strop 30 účtů.** Třicátý první člověk uvidí: „Účtů je teď plno. Napište na *(mail)* a pomůžu vám. Zatím se dá hrát jen na tomhle zařízení.“ Mail je odkaz s předvyplněným předmětem. Strop je číslo ve `wrangler.jsonc`.

**Upozornění správci.** Jakmile vznikne třicátý účet, přijde správci mail, tedy dřív, než hra někoho odmítne. Neobsahuje jména. Když se mail nepodaří poslat, účet přesto vznikne.

- Cloudflare umí poslat mail jen z vlastní domény vedené v Cloudflare. Hra běží na `workers.dev`.
- Proto ho pošle služba Resend. Zdarma a bez domény doručuje jen na adresu, na kterou je u ní založený účet, což tady stačí.

**Adresa správce** není v repozitáři, protože ten je veřejný. Je v tajném nastavení Workeru a server ji pošle jen tomu, koho odmítne kvůli stropu. Ten ji ale uvidí, takže to má být adresa, u které to nevadí.

## Ukládání a slučování

- Zařízení zůstává první: hra ukládá do něj jako dosud a do účtu posílá změny na pozadí. Bez internetu počká. Chyba serveru hru nikdy nezastaví.
- Posílá se chvíli po změně, při odchodu ze hry a po návratu internetu. Při otevření, výběru stavitele a návratu do hry se postup z účtu načte, otevřená hra se podívá každých 15 sekund.
- Postupy z více zařízení se slučují, nepřepisují:
  - dohrané lekce a hry: vyšší počet,
  - objevy, ukázky a podoby úloh: vše dohromady, u objevů dřívější den,
  - dovednost: stav z toho zařízení, kde se cvičila naposledy; jednou zvládnutá zůstane zvládnutá,
  - figurka, zvuky, hlas, naposledy hrané a příklady, které nevyšly: podle zařízení, které poslalo změnu poslední.
- Stejná lekce dohraná na dvou zařízeních bez internetu se počítá jednou. To nevadí.
- Obnova ze starší zálohy se u stavitele s účtem sloučí, takže postup nevrátí zpátky.
- Přihlášení je v zařízení uložené mimo postup, takže není v souboru se zálohou. Formát postupu se nemění a starší verze hry na ploše ho dál přečtou.

## Bezpečnost, přiměřeně rodině

- PIN chrání před záměnou, ne před útočníkem. Ukládá se jen jeho otisk se solí. U pole bude: „Nepoužívejte PIN od telefonu ani karty.“
- Pokusy o PIN se nepočítají a účet se nezamyká (rozhodnutí 24. 12. 2026).
- V databázi je přezdívka, figurka a postup, nic dalšího. Data zůstanou v EU.
- Server kontroluje tvar i velikost toho, co dostane.

## Co se změní v kódu

- `migrations/`: jedna tabulka s účty, jedinečná přezdívka.
- `server/`: Worker jen pro adresy `/api/*`: založit, přihlásit, načíst a uložit postup, změnit PIN, smazat. Ostatní zůstává statické.
- `src/model/`: slučování jako čistá funkce, společná pro hru i server.
- `src/store.ts`, `Profiles.tsx`, `Parent.tsx`: posílání na pozadí a obrazovky.
- `README.md`, `docs/design.md` a texty v koutku pro rodiče, které dnes říkají, že postup je jen v zařízení.
- Testy: slučování, server (obsazená přezdívka, strop, souběh), v prohlížeči dvě zařízení s jedním účtem. Dosavadní testy musí projít i bez serveru.

Náhledy ostatních větví databázi nedostanou a poběží jako hra bez internetu, aby nesahaly na skutečné účty.

## Co udělá správce, jednou

1. `npx wrangler login`. Databázi a tabulku pak založí dva příkazy z tohoto počítače. Token, který si Cloudflare pro nasazování vytváří sám, podle dokumentace nemá právo k D1, proto to nepoběží při nasazení. Příkaz pro nasazení se nemění.
2. Uložit do tajného nastavení Workeru svou adresu.
3. Založit si účet v Resendu na stejnou adresu a uložit jeho klíč tamtéž.
