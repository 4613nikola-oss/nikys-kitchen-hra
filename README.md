# Tečka vaří – hra Niky's Kitchen

### 🎮 [Hrát hru → 4613nikola-oss.github.io/nikys-kitchen-hra](https://4613nikola-oss.github.io/nikys-kitchen-hra/)

Minihry s maskotem Tečkou pro web Niky's Kitchen a appku Jídlo od A–Z. Minihry mají komiksové názvy: **Žbluňk!** (v kódu `Hrnec`), **Chňap!**, **Mňam!**, **Aha!** (pexeso), **Cink!** (trh), **Křup!** (talíř), **Fakt?!** (pravda, nebo ne), **Šust!** (zahrádka) a **Haló!** (bistro).

- **Žbluňk!** – ze skříněk vykukují suroviny, ťukáš na ty z receptu, hlídáš zkažené kousky a překypění. Tři chody: polévka, omeleta s tajným receptem (ukáže se jen na začátku) a pizza na rychlost.
- **Chňap!** – Tečka vyhazuje suroviny a ty je chytáš (na mobilu ťukáním, na počítači miskou). Tři chody: ovocný salát, zeleninový salát (pravidla naopak) a smoothie se zlatými surovinami.
- **Mňam!** – kutálíš Tečku po ubrusu (na mobilu tahem prstu, na počítači šipkami nebo WASD), sbíráš suroviny a táhne se za ní vláček. Nesmíš se kousnout do ocasu ani narazit do slánky. Tři chody: ovocné smoothie, salát se slánkami a zelené smoothie na rychlost.
- **Aha!** – pexeso: k obrázku suroviny hledáš kartu s pravdivou informací o ní, po nalezení se dozvíš víc. Bez srdíček, hraje se na čas. Tři chody: ovoce (dá se nakouknout), do salátu (víc karet) a velký mix (Tečka prohazuje karty).
- **Cink!** – Tečka nakupuje na trhu: na třech stáncích se střídá zboží s cenou a ty kupuješ jen to, co je na seznamu, a hlídáš, aby ti vystačily peníze. Bez srdíček, hraje se na čas. Tři chody: nákup, letní trh (zboží z farmy je levnější než dovoz) a směna (místo mincí platíš úrodou ze záhonku).
- **Křup!** – Tečka skládá talíř: na prkénku se objeví jídlo a ty ťukneš na část talíře, kam patří (půlka zelenina a ovoce, čtvrtka bílkoviny, čtvrtka příloha), nebo ho odložíš, když už se nevejde. Tři chody: oběd, talíř pro sportovce (dvakrát víc kousků) a rychlá večeře se zlatými kousky.
- **Fakt?!** – Tečka ukáže kartu s výrokem o jídle a ty řekneš, jestli je to pravda (tlačítkem, odsunutím karty nebo šipkami). Po odpovědi se dozvíš, jak to je. Bez srdíček – karty, které nevíš, se vrátí. Tři chody: ze zahrady, mýty a bleskovka (na kartu jen pár sekund).
- **Šust!** – Tečka hospodaří na šesti záhoncích. Ťuknutím zasadíš, zaliješ žíznící rostlinku, odeženeš slimáka nebo sklidíš zralou úrodu, než shnije. Bez srdíček, hraje se na čas. Tři chody: jaro, léto se slimáky a sucho, kdy konev stačí jen na 4 zalití a vodu musíš natáčet u studny (mezerník).
- **Haló!** – Tečkino bistro: k pultu chodí zákazníci s objednávkou v bublině. Nandáš jídlo z regálu na podnos a podáš ho tomu, kdo ho chce, než mu dojde trpělivost. Bez srdíček, hraje se na čas. Tři chody: snídaně (objednávka v obrázcích), telefon (objednávka jen napsaná) a přání (zákazník chce třeba „zeleninu a bílkovinu“ a jídlo vybereš sám). Na počítači klávesy 1–6, Q W E a X.

Za každý hotový chod je hvězda (a ve hrách se srdíčky i srdíčko zpátky).

> Stav: **Žbluňk!, Chňap!, Mňam!, Aha!, Cink!, Křup!, Fakt?!, Šust! a Haló! – všech devět miniher je hratelných** (mobil i počítač, čeština i angličtina).

## Odkazy

| | Živá verze | Kód |
|---|---|---|
| 🎮 Hra Tečka vaří | [nikys-kitchen-hra](https://4613nikola-oss.github.io/nikys-kitchen-hra/) | [repozitář hry](https://github.com/4613nikola-oss/nikys-kitchen-hra) |
| 🌐 Web Niky's Kitchen | [nikys-kitchen-web](https://4613nikola-oss.github.io/nikys-kitchen-web/cs/) | [repozitář webu](https://github.com/4613nikola-oss/nikys-kitchen-web) |
| 📱 Appka Jídlo od A–Z | [jidlo-od-a-z](https://4613nikola-oss.github.io/jidlo-od-a-z/) | [repozitář appky](https://github.com/4613nikola-oss/jidlo-od-a-z) |
| 🗂️ Starý web (HTML) | – | [repozitář starého webu](https://github.com/4613nikola-oss/nikys-kitchen) |
| 📒 Podklady a plán projektu | – | [nikys-kitchen-projekt](https://github.com/4613nikola-oss/nikys-kitchen-projekt) |

Hra se zveřejní sama: po každém nahrání do větve `main` ji GitHub zkontroluje, otestuje, sestaví a nahraje na web (viz [nasazeni.yml](.github/workflows/nasazeni.yml) a záložka [Actions](https://github.com/4613nikola-oss/nikys-kitchen-hra/actions)).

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
  main.ts             vstup: nastavení Phaseru, seznam obrazovek
  obrazovka.ts        návrh 720 × 960 a přizpůsobení oknu (hra vyplní celé okno, nic se neořízne)
  styl.ts             barvy a písma – jediné místo, kde se mění vzhled
  suroviny.ts         seznam surovin a načtení jejich obrázků
  tecka.ts            obrázky Tečky podle nálady (ahoj, radost, jejda…)
  sceny/              obrazovky hry (jedna obrazovka = jeden soubor)
    Uvod.ts           úvodní obrazovka a menu miniher
    Hrnec.ts          minihra Hrnec – co je vidět a na co se kliká
    Chnap.ts          minihra Chňap! – na mobilu ťukání, na počítači miska (myš, šipky)
  hrnec/              části Hrnce
    pravidla.ts       chody, body, životy, kombo, hvězdy a všechna čísla obtížnosti (bez kreslení)
    kresbaHrnce.ts    hrnec s polévkou a párou, zhoupnutí, překypění
    suplik.ts         skříňka v kuchyňské lince: dvířka, vykukující surovina
  chnap/              části minihry Chňap!
    pravidla.ts       chody, body, životy, hody, let a všechna čísla obtížnosti (bez kreslení)
  housenka/           části minihry Mňam! (Tečka-housenka)
    pravidla.ts       pohyb po ubrusu, jídlo, kousnutí do ocasu (bez kreslení)
  ikony.ts            ikony mimo suroviny (mince na kartě Cink!)
  ui/                 opakovaně použitelné prvky (jeden prvek = jeden soubor, sdílí je všechny hry)
    tlacitko.ts       komiksové tlačítko
    bublina.ts        komiksová bublina, ocásek míří na postavu
    kartaHry.ts       karta minihry v menu
    srdicka.ts        životy jako srdíčka
    efekty.ts         citoslovce (ŠPLÍCH!), velké nápisy, body, varování s vykřičníkem
    navod.ts          návod – sám jen napoprvé, pak přes „?“ (kroky dodá hra)
    lista.ts          horní lišta minihry: Zpět, ?, odpočet, srdíčka, body
    kartaReceptu.ts   karta s receptem (umí se i schovat – tajný recept)
    predelChodu.ts    přestávka mezi chody („2. CHOD“)
    konecKola.ts      okno na konci: hvězdy, co se pokazilo, tip
    obrazekSuroviny.ts surovina čerstvá, zkažená (hnědá, nakloněná, smrdí) nebo zlatá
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

- hra se přizpůsobí každému oknu – mobil na výšku i na šířku, tablet, široký monitor,
- kontrast textu aspoň 4,5 : 1 (stejné barvy jako web),
- „omezit pohyb“ v systému vypne animace,
- ovládání i klávesnicí (Enter spustí hru),
- čeština i angličtina, jazyk se pamatuje.

- krátký návod napoprvé, pak kdykoli přes „?“,
- citoslovce jako komiksové bubliny (hra jde hrát i bez zvuku).

Připravujeme: zvuky s tlačítkem pro vypnutí a automatickou pauzu při odchodu ze hry.

## Větve

- `dev` – rozpracované změny
- `main` – hotové a zveřejněné

## Licence a poděkování

Herní engine [Phaser](https://github.com/phaserjs/phaser) © Phaser Studio Inc., licence MIT. Grafika, pravidla hry a maskot Tečka: Niky's Kitchen.
