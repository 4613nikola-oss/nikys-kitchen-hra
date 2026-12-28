# Tečka vaří – hra Niky's Kitchen

Minihry s maskotem Tečkou pro web [Niky's Kitchen](https://4613nikola-oss.github.io/nikys-kitchen-web/) a appku [Jídlo od A–Z](https://4613nikola-oss.github.io/jidlo-od-a-z/). První minihra je **Hrnec**: přetahuješ suroviny do hrnce, hlídáš pasti a za tři hvězdičky odemkneš tajný recept.

> Stav: **krok 1 – kostra projektu a úvodní obrazovka.** Hratelný Hrnec přijde v kroku 2.

## Technologie

| Co | Proč |
|---|---|
| [Phaser 4](https://phaser.io) (licence MIT) | herní engine: vykreslování, dotyk i myš, animace, zvuky – nemusíme psát od nuly |
| TypeScript | JavaScript s kontrolou typů: chybu najde dřív, než hra spadne |
| Vite | spustí hru při vývoji a zabalí ji k vydání |
| Docker | všechno běží v kontejneru, nic se neinstaluje do Windows |

Vzhled je stejný jako na webu: novinový a komiksový styl, barvy a písma Niky's Kitchen, maskot Tečka.

## Spuštění

```
docker compose up -d                                    # hra → http://localhost:5173
docker compose logs -f hra                              # co se děje (Ctrl+C ukončí výpis)
docker compose run --rm --no-deps hra npm run kontrola  # kontrola typů (TypeScript)
docker compose run --rm --no-deps hra npm test          # testy pravidel (Node test runner)
docker compose run --rm --no-deps hra npm run build     # hotová hra do složky dist/
docker compose down                                     # zastavit
```

Změny v kódu se v prohlížeči projeví samy, bez obnovení stránky.

## Struktura

```
index.html            stránka s plátnem hry a písmy z Google Fonts
src/
  main.ts             vstup: nastavení Phaseru (velikost 720 × 960, přizpůsobení oknu), seznam obrazovek
  styl.ts             barvy a písma – jediné místo, kde se mění vzhled
  suroviny.ts         seznam surovin a načtení jejich obrázků
  tecka.ts            obrázky Tečky podle nálady (ahoj, radost, jejda…)
  sceny/              obrazovky hry (jedna obrazovka = jeden soubor)
    Uvod.ts           úvodní obrazovka a menu miniher
    Hrnec.ts          minihra Hrnec – co je vidět a na co se kliká
  hrnec/              části Hrnce
    pravidla.ts       body, životy, kombo, hvězdy a všechna čísla obtížnosti (bez kreslení)
    kresbaHrnce.ts    hrnec s polévkou a párou, zhoupnutí, překypění
    suplik.ts         skříňka v kuchyňské lince: dvířka, vykukující surovina (i zkažená)
    efekty.ts         citoslovce (ŠPLÍCH!), velké nápisy, body, varování s vykřičníkem
    navod.ts          návod – sám jen napoprvé, pak přes „?“
    konecKola.ts      okno na konci: hvězdy, co se pokazilo, tip
  ui/                 opakovaně použitelné prvky (jeden prvek = jeden soubor)
    tlacitko.ts       komiksové tlačítko
    bublina.ts        komiksová bublina, ocásek míří na postavu
    kartaHry.ts       karta minihry v menu
    srdicka.ts        životy jako srdíčka
    padajiciSuroviny.ts ozdoba pozadí
    pristupnost.ts    „omezit pohyb“ a další nastavení přístupnosti
  texty/              všechny texty hry
    cs.json, en.json  čeština a angličtina (stejné klíče, hlídá TypeScript)
    jazyk.ts          zvolený jazyk, jeho uložení a doplňování čísel do textů
testy/                testy pravidel (spouští Node přímo z TypeScriptu)
public/obrazky/       obrázky: tecka/ (Tečka z webu), suroviny/ (kresby z appky)
```

**Pravidla, aby se v kódu dalo vyznat i za rok:**

- texty jen v `texty/*.json`, barvy a písma jen v `styl.ts` – v obrazovkách žádné natvrdo napsané texty ani barvy,
- každá obrazovka a každý prvek má vlastní soubor, který přímo importuje, co potřebuje (žádné „přeposílací“ soubory),
- čísla rozvržení jsou pojmenované konstanty nahoře v souboru (`HLAVICKA`, `OKENKO`), ne rozházená v kódu,
- komentáře a názvy česky, stejně jako ve webu a appce.

## Přístupnost

- kontrast textu aspoň 4,5 : 1 (stejné barvy jako web),
- „omezit pohyb“ v systému vypne animace,
- ovládání i klávesnicí (Enter spustí hru),
- čeština i angličtina, jazyk se pamatuje.

Připravujeme: zvuky jako komiksové bubliny (hra jde hrát i bez zvuku), vypnutí zvuku, automatická pauza při odchodu ze hry a výuka v prvním kole.

## Větve

- `dev` – rozpracované změny
- `main` – hotové a zveřejněné

## Licence a poděkování

Herní engine [Phaser](https://github.com/phaserjs/phaser) © Phaser Studio Inc., licence MIT. Grafika, pravidla hry a maskot Tečka: Niky's Kitchen.
