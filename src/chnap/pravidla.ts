// Pravidla minihry Chňap!: Tečka vyhazuje suroviny do vzduchu a hráč chytá
// ty z receptu, než spadnou na zem. Zkažené a nepatřící nechá spadnout.
// Hra má tři chody (ovocný salát → zeleninový salát → smoothie). Ve druhém se pravidla
// otočí: chytá se zelenina a ovoce je najednou špatně.
// Je tu jen logika, žádné kreslení – proto se dá otestovat (testy/chnap-pravidla.test.ts)
// a ladit obtížnost na jednom místě.
import type { Surovina } from "../suroviny";

/** Kolik kusů které suroviny recept potřebuje */
export type Recept = Partial<Record<Surovina, number>>;

/** Rozsah hodnoty od začátku do konce chodu */
interface Rozsah {
  od: number;
  do: number;
}

/** Jeden chod hry: recept, chytáky a jak je těžký */
export interface Chod {
  nazev: "ovocnySalat" | "zeleninovySalat" | "smoothie";
  recept: Recept;
  /** Suroviny, které do receptu nepatří (Tečka je vyhazuje jako chyták) */
  chytaky: readonly Surovina[];
  delka: number;               // s
  interval: Rozsah;            // ms mezi hody – během chodu se zkracuje
  rychlost: Rozsah;            // jak rychle suroviny letí (1 = základ)
  dvojhodOdSekundy: number;    // od kdy Tečka občas hodí dvě rychle po sobě
  sanceNaDvojhod: Rozsah;
  kazeniOdSekundy: number;
  sanceNaZkazenou: Rozsah;
  /** Šance, že potřebná surovina bude zlatá (bonus navíc) */
  sanceNaZlatou: number;
}

export type NazevChodu = Chod["nazev"];

/** Nikdy (pro chod bez dvojhodů) */
const NIKDY = Number.POSITIVE_INFINITY;

/** Tři chody jednoho kola – každý těžší a s něčím novým */
export const CHODY: readonly Chod[] = [
  {
    // 1. chod: rozjezd – jedna surovina po druhé
    nazev: "ovocnySalat",
    recept: { jahoda: 4, banan: 3, jablko: 3, citron: 2 },
    chytaky: ["rajce", "mrkev", "brokolice", "syr", "vejce"],
    delka: 60,
    interval: { od: 1300, do: 1050 },
    rychlost: { od: 1.3, do: 1.45 },
    dvojhodOdSekundy: NIKDY,
    sanceNaDvojhod: { od: 0, do: 0 },
    kazeniOdSekundy: 12,
    sanceNaZkazenou: { od: 0.1, do: 0.2 },
    sanceNaZlatou: 0,
  },
  {
    // 2. chod – zvrat: chytá se zelenina, ovoce je teď chyták
    nazev: "zeleninovySalat",
    recept: { rajce: 4, mrkev: 3, brokolice: 3, listy: 2 },
    chytaky: ["jahoda", "banan", "jablko", "citron", "vejce"],
    delka: 60,
    interval: { od: 1100, do: 850 },
    rychlost: { od: 1.45, do: 1.6 },
    dvojhodOdSekundy: 10,
    sanceNaDvojhod: { od: 0.2, do: 0.35 },
    kazeniOdSekundy: 5,
    sanceNaZkazenou: { od: 0.15, do: 0.25 },
    sanceNaZlatou: 0,
  },
  {
    // 3. chod – finále: rychle, často dvě naráz a občas zlatá surovina
    nazev: "smoothie",
    recept: { banan: 4, jahoda: 4, listy: 3, citron: 1 },
    chytaky: ["rajce", "mrkev", "brokolice", "vejce", "syr", "jablko"],
    delka: 60,
    interval: { od: 850, do: 620 },
    rychlost: { od: 1.6, do: 1.8 },
    dvojhodOdSekundy: 0,
    sanceNaDvojhod: { od: 0.35, do: 0.5 },
    kazeniOdSekundy: 0,
    sanceNaZkazenou: { od: 0.2, do: 0.3 },
    sanceNaZlatou: 0.12,
  },
];

/** Všechna čísla, která platí pro celou hru, na jednom místě */
export const HODNOTY = {
  zivoty: 3,
  srdickoZaChod: 1,            // za hotový chod se vrátí jedno srdíčko (víc než 3 jich nebude)

  bodySpravne: 10,
  bonusKombo: 5,               // navíc za každou správnou od třetí v řadě
  komboOd: 3,
  bonusZlata: 25,              // navíc za zlatou surovinu
  bodyChyba: -5,
  bonusZaSekundu: 2,           // za ušetřený čas při dokončení chodu

  zpozdeniDruhe: 550,          // ms – druhá ze dvou vyletí o tolik později, ať se dají chytit obě

  // Prstem se ťuká rychleji než myší, proto je na mobilu a tabletu všechno svižnější
  naDotyk: { interval: 0.8, rychlost: 1.1 },
  sanceNaPotrebnou: 0.55,      // jinak chyták nebo surovina, které už je dost

  // let (v bodech návrhu 720 × 960 a sekundách): slabší gravitace = suroviny se
  // ve vzduchu „vznášejí“ skoro dvě sekundy
  let: {
    // rychlost do strany (px/s): „obe“ = Tečka uprostřed hází vlevo i vpravo,
    // „doprava“ = Tečka v levém rohu (na počítači s miskou) hází jen doprava
    doStrany: { obe: { od: -190, do: 190 }, doprava: { od: 70, do: 260 } },
    nahoru: { od: 820, do: 920 },         // výskok (px/s)
    gravitace: 1000,           // jak rychle padá zpátky (px/s²)
    // dvě suroviny po sobě: druhá letí aspoň o tolik px/s jinam do strany, ať nejsou u sebe
    rozestupDvojhodu: 110,
  },
} as const;

/** Druhy chyb – na konci kola se hráči ukáže, které dělal nejčastěji */
export type DruhChyby = "spadlo" | "uzDost" | "nepatri" | "zkazene";

/** Co se stalo, když hráč chytil surovinu */
export type Vysledek = "spravne" | Exclude<DruhChyby, "spadlo">;

/** Jedno kolo hry: který je chod, co je v misce, body, životy a kombo */
export class KoloChnap {
  readonly chody: readonly Chod[];
  private indexChodu = 0;
  private readonly vMisce = new Map<Surovina, number>();
  readonly chybyPodleDruhu: Record<DruhChyby, number> = { spadlo: 0, uzDost: 0, nepatri: 0, zkazene: 0 };
  body = 0;
  chyby = 0;
  zivoty: number = HODNOTY.zivoty;
  kombo = 0;

  constructor(chody: readonly Chod[] = CHODY) {
    this.chody = chody;
  }

  get chod(): Chod {
    return this.chody[this.indexChodu];
  }

  get recept(): Recept {
    return this.chod.recept;
  }

  /** Pořadí chodu od 1 */
  get cisloChodu(): number {
    return this.indexChodu + 1;
  }

  get posledniChod(): boolean {
    return this.indexChodu === this.chody.length - 1;
  }

  /** Přejde na další chod: prázdná miska, vrátí se jedno srdíčko */
  dalsiChod() {
    if (this.posledniChod) return;
    this.indexChodu++;
    this.vMisce.clear();
    this.kombo = 0;
    this.zivoty = Math.min(HODNOTY.zivoty, this.zivoty + HODNOTY.srdickoZaChod);
  }

  /** Hráč chytil surovinu (ťuknutím nebo miskou) */
  chyt(surovina: Surovina, zkazena: boolean, zlata = false): Vysledek {
    let vysledek: Vysledek;
    if (zkazena) vysledek = "zkazene";
    else if (!(surovina in this.recept)) vysledek = "nepatri";
    else if (this.zbyva(surovina) === 0) vysledek = "uzDost";
    else vysledek = "spravne";

    if (vysledek === "spravne") {
      this.vMisce.set(surovina, (this.vMisce.get(surovina) ?? 0) + 1);
      this.kombo++;
      this.body += HODNOTY.bodySpravne
        + (this.kombo >= HODNOTY.komboOd ? HODNOTY.bonusKombo : 0)
        + (zlata ? HODNOTY.bonusZlata : 0);
    } else {
      this.chyba(vysledek);
    }
    return vysledek;
  }

  /**
   * Surovina dopadla na zem. Vadí jen ta, kterou recept ještě potřebuje (a není zkažená).
   * Vrátí true, když to byla chyba.
   */
  spadla(surovina: Surovina, zkazena: boolean): boolean {
    const potrebna = !zkazena && this.zbyva(surovina) > 0;
    if (potrebna) this.chyba("spadlo");
    return potrebna;
  }

  /** −1 život, kombo končí */
  private chyba(druh: DruhChyby) {
    this.chybyPodleDruhu[druh]++;
    this.chyby++;
    this.zivoty = Math.max(0, this.zivoty - 1);
    this.kombo = 0;
    this.body = Math.max(0, this.body + HODNOTY.bodyChyba);
  }

  zbyva(surovina: Surovina): number {
    return Math.max(0, (this.recept[surovina] ?? 0) - (this.vMisce.get(surovina) ?? 0));
  }

  mame(surovina: Surovina): number {
    return this.vMisce.get(surovina) ?? 0;
  }

  /** Suroviny z receptu, kterých ještě není dost */
  chybejici(): Surovina[] {
    return this.suroviny().filter((s) => this.zbyva(s) > 0);
  }

  /** Suroviny z receptu, kterých už je dost (teď fungují jako chyták) */
  hotove(): Surovina[] {
    return this.suroviny().filter((s) => this.zbyva(s) === 0);
  }

  suroviny(): Surovina[] {
    return Object.keys(this.recept) as Surovina[];
  }

  /** Recept tohoto chodu je hotový */
  get hotovo(): boolean {
    return this.chybejici().length === 0;
  }

  /** Hotové všechny chody */
  get vsechnoHotovo(): boolean {
    return this.posledniChod && this.hotovo;
  }

  get prohra(): boolean {
    return this.zivoty === 0;
  }

  /** Kolik chodů je hotových */
  get hotoveChody(): number {
    return this.indexChodu + (this.hotovo ? 1 : 0);
  }

  /** Chyba, kterou hráč dělal nejčastěji (null = žádná) – podle ní dostane tip */
  nejcastejsiChyba(): DruhChyby | null {
    let nejcastejsi: DruhChyby | null = null;
    for (const druh of Object.keys(this.chybyPodleDruhu) as DruhChyby[]) {
      const pocet = this.chybyPodleDruhu[druh];
      if (pocet > 0 && (nejcastejsi === null || pocet > this.chybyPodleDruhu[nejcastejsi])) nejcastejsi = druh;
    }
    return nejcastejsi;
  }

  pripoctiBonus(zbyvaSekund: number) {
    this.body += zbyvaSekund * HODNOTY.bonusZaSekundu;
  }

  /** Hvězda za každý hotový chod (0–3) */
  hvezdy(): number {
    return Math.min(3, this.hotoveChody);
  }
}

/** Jak daleko je chod: 0 = začátek, 1 = konec */
function postup(chod: Chod, uplynuloSekund: number): number {
  return Math.min(1, Math.max(0, uplynuloSekund / chod.delka));
}

function mezi(rozsah: Rozsah, kolik: number): number {
  return rozsah.od + (rozsah.do - rozsah.od) * kolik;
}

/** Za kolik ms Tečka hodí znovu – během chodu se zkracuje */
export function intervalHodu(chod: Chod, uplynuloSekund: number, prstem = false): number {
  return mezi(chod.interval, postup(chod, uplynuloSekund)) * (prstem ? HODNOTY.naDotyk.interval : 1);
}

/**
 * Jak rychle suroviny letí (1 = základ). Zrychluje s druhou mocninou postupu:
 * v polovině chodu je přidaná jen čtvrtina, zbytek přijde ke konci.
 */
export function rychlostLetu(chod: Chod, uplynuloSekund: number, prstem = false): number {
  return mezi(chod.rychlost, postup(chod, uplynuloSekund) ** 2) * (prstem ? HODNOTY.naDotyk.rychlost : 1);
}

/** Kolik surovin Tečka vyhodí naráz (1, později občas 2) */
function pocetVHodu(chod: Chod, uplynuloSekund: number, nahoda: () => number): number {
  if (uplynuloSekund < chod.dvojhodOdSekundy) return 1;
  return nahoda() < mezi(chod.sanceNaDvojhod, postup(chod, uplynuloSekund)) ? 2 : 1;
}

/** Jedna vyhozená surovina: co to je a jakou rychlostí vyletí (px/s, záporné vy = nahoru) */
export interface Hod {
  surovina: Surovina;
  zkazena: boolean;
  /** Zlatá = potřebná surovina s bonusem navíc */
  zlata: boolean;
  vx: number;
  vy: number;
  /** Za kolik ms od hodu surovina vyletí (druhá z dvojice o chvilku později) */
  zpozdeniMs: number;
}

/** Kam Tečka hází: „obe“ = stojí uprostřed (mobil), „doprava“ = stojí v levém rohu (počítač s miskou) */
export type SmerHodu = keyof typeof HODNOTY.let.doStrany;

/**
 * Vybere, co Tečka vyhodí, jestli je to zkažené nebo zlaté a kam to poletí.
 * `nahoda` vrací 0–1 (jako Math.random); v testech ji nahradíme pevnými čísly.
 */
export function dalsiHod(
  kolo: KoloChnap, uplynuloSekund: number, smer: SmerHodu = "obe", nahoda: () => number = Math.random,
): Hod {
  const { chod } = kolo;
  const chybejici = kolo.chybejici();
  const potrebna = chybejici.length > 0 && nahoda() < HODNOTY.sanceNaPotrebnou;
  const z = potrebna ? chybejici : [...chod.chytaky, ...kolo.hotove()];
  const surovina = z[Math.floor(nahoda() * z.length)];

  const sance = mezi(chod.sanceNaZkazenou, postup(chod, uplynuloSekund));
  const zkazena = uplynuloSekund >= chod.kazeniOdSekundy && nahoda() < sance;
  const zlata = potrebna && !zkazena && chod.sanceNaZlatou > 0 && nahoda() < chod.sanceNaZlatou;

  return {
    surovina,
    zkazena,
    zlata,
    vx: mezi(HODNOTY.let.doStrany[smer], nahoda()),
    vy: -mezi(HODNOTY.let.nahoru, nahoda()),
    zpozdeniMs: 0,
  };
}

/**
 * Jeden hod Tečky: jedna surovina, později občas dvě rychle po sobě.
 * Druhá vyletí o `zpozdeniDruhe` později a na druhou stranu rozsahu (aspoň o `rozestupDvojhodu` jinam):
 * dopadnou tedy jedna po druhé a ne na jedno místo – obě se dají chytit, i miskou.
 */
export function hody(
  kolo: KoloChnap, uplynuloSekund: number, smer: SmerHodu = "obe", nahoda: () => number = Math.random,
): Hod[] {
  const prvni = dalsiHod(kolo, uplynuloSekund, smer, nahoda);
  if (pocetVHodu(kolo.chod, uplynuloSekund, nahoda) === 1) return [prvni];

  const druhy = dalsiHod(kolo, uplynuloSekund, smer, nahoda);
  const { doStrany, rozestupDvojhodu } = HODNOTY.let;
  const stredRozsahu = (doStrany[smer].od + doStrany[smer].do) / 2;
  druhy.vx = prvni.vx < stredRozsahu ? prvni.vx + rozestupDvojhodu : prvni.vx - rozestupDvojhodu;
  druhy.zpozdeniMs = HODNOTY.zpozdeniDruhe;
  return [prvni, druhy];
}

/** Posune letící surovinu o `sekund` (jednoduchá fyzika: rychlost + gravitace) */
export function posunLet(polozka: { x: number; y: number; vx: number; vy: number }, sekund: number) {
  polozka.vy += HODNOTY.let.gravitace * sekund;
  polozka.x += polozka.vx * sekund;
  polozka.y += polozka.vy * sekund;
}
