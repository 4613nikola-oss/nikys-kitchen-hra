// Pravidla minihry Žbluňk! (v kódu Hrnec): co se počítá jako správně, životy, kombo,
// body, hvězdy a jak rychle hra přitvrzuje.
// Kolo má tři chody (polévka → omeleta se skrytým receptem → pizza na rychlost).
// Je tu jen logika, žádné kreslení – proto se dá otestovat (testy/hrnec-pravidla.test.ts)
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
  nazev: "polevka" | "omeleta" | "pizza";
  recept: Recept;
  /** Suroviny, které do receptu nepatří (vykukují ze skříněk jako chyták) */
  chytaky: readonly Surovina[];
  delka: number;               // s
  doba: Rozsah;                // ms, jak dlouho je surovina ve skříňce vidět
  interval: Rozsah;            // ms, jak často se otevře další skříňka
  kazeniOdSekundy: number;
  sanceNaZkazenou: Rozsah;
  /** Šance, že potřebná surovina bude zlatá (bonus navíc) */
  sanceNaZlatou: number;
  /** Recept se ukáže jen na začátku – potom si ho hráč musí pamatovat */
  receptSkryty: boolean;
  prvniPrekypeni: number;      // s od začátku chodu
  dalsiPrekypeni: Rozsah;      // s mezi překypěními
}

export type NazevChodu = Chod["nazev"];

const OVOCE: readonly Surovina[] = ["jahoda", "banan", "jablko", "citron"];

/** Tři chody jednoho kola – každý těžší a s něčím novým */
export const CHODY: readonly Chod[] = [
  {
    // 1. chod: rozjezd
    nazev: "polevka",
    recept: { rajce: 3, mrkev: 3, brokolice: 2, listy: 2 },
    chytaky: OVOCE,
    delka: 50,
    doba: { od: 2400, do: 1700 },
    interval: { od: 1100, do: 850 },
    kazeniOdSekundy: 12,
    sanceNaZkazenou: { od: 0.1, do: 0.2 },
    sanceNaZlatou: 0,
    receptSkryty: false,
    prvniPrekypeni: 18,
    dalsiPrekypeni: { od: 14, do: 18 },
  },
  {
    // 2. chod – zvrat: recept se ukáže jen na začátku, pak si ho musíš pamatovat
    nazev: "omeleta",
    recept: { vejce: 4, syr: 2, rajce: 2, listy: 2 },
    chytaky: [...OVOCE, "mrkev"],
    delka: 50,
    doba: { od: 1900, do: 1300 },
    interval: { od: 900, do: 650 },
    kazeniOdSekundy: 5,
    sanceNaZkazenou: { od: 0.15, do: 0.25 },
    sanceNaZlatou: 0,
    receptSkryty: true,
    prvniPrekypeni: 12,
    dalsiPrekypeni: { od: 12, do: 15 },
  },
  {
    // 3. chod – finále: skříňky jedou rychle, hrnec kypí častěji, občas zlatá surovina
    nazev: "pizza",
    recept: { rajce: 3, syr: 3, brokolice: 2, listy: 2 },
    chytaky: [...OVOCE, "vejce"],
    delka: 50,
    doba: { od: 1400, do: 850 },
    interval: { od: 650, do: 420 },
    kazeniOdSekundy: 0,
    sanceNaZkazenou: { od: 0.2, do: 0.35 },
    sanceNaZlatou: 0.12,
    receptSkryty: false,
    prvniPrekypeni: 8,
    dalsiPrekypeni: { od: 9, do: 12 },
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
  bodyPoklicka: 15,            // za včas zachráněný hrnec
  bonusZaSekundu: 2,           // za ušetřený čas při dovaření chodu

  // Prstem se ťuká rychleji než myší, proto je na mobilu a tabletu všechno svižnější:
  // 0.8 = skříňky se otvírají o 20 % častěji a suroviny vykukují o 20 % kratší dobu
  naDotyk: 0.8,
  sanceNaPotrebnou: 0.55,      // jinak chyták nebo surovina, které už je dost

  casNaPoklicku: 3000,         // ms na ťuknutí na Tečku, když hrnec kypí
  ukazatSkrytyReceptMs: 4000,  // jak dlouho je skrytý recept vidět na začátku chodu
} as const;

/** Druhy chyb – na konci kola se hráči ukáže, které dělal nejčastěji */
export type DruhChyby = "uzDost" | "nepatri" | "zkazene" | "prekypelo";

/** Co se stalo, když hráč hodil surovinu do hrnce */
export type Vysledek = "spravne" | Exclude<DruhChyby, "prekypelo">;

/** Jedno kolo hry: který je chod, co je v hrnci, body, životy a kombo */
export class KoloHrnce {
  readonly chody: readonly Chod[];
  private indexChodu = 0;
  private readonly vHrnci = new Map<Surovina, number>();
  readonly chybyPodleDruhu: Record<DruhChyby, number> = { uzDost: 0, nepatri: 0, zkazene: 0, prekypelo: 0 };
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

  /** Přejde na další chod: prázdný hrnec, vrátí se jedno srdíčko */
  dalsiChod() {
    if (this.posledniChod) return;
    this.indexChodu++;
    this.vHrnci.clear();
    this.kombo = 0;
    this.zivoty = Math.min(HODNOTY.zivoty, this.zivoty + HODNOTY.srdickoZaChod);
  }

  /** Hráč hodil surovinu do hrnce */
  vhod(surovina: Surovina, zkazena: boolean, zlata = false): Vysledek {
    let vysledek: Vysledek;
    if (zkazena) vysledek = "zkazene";
    else if (!(surovina in this.recept)) vysledek = "nepatri";
    else if (this.zbyva(surovina) === 0) vysledek = "uzDost";
    else vysledek = "spravne";

    if (vysledek === "spravne") {
      this.vHrnci.set(surovina, (this.vHrnci.get(surovina) ?? 0) + 1);
      this.kombo++;
      this.body += HODNOTY.bodySpravne
        + (this.kombo >= HODNOTY.komboOd ? HODNOTY.bonusKombo : 0)
        + (zlata ? HODNOTY.bonusZlata : 0);
    } else {
      this.chyba(vysledek);
    }
    return vysledek;
  }

  /** Tečka skočila na hrnec včas */
  zachranenoPoklickou() {
    this.body += HODNOTY.bodyPoklicka;
  }

  /** Hrnec překypěl, nebo hráč hodil něco špatně: −1 život, kombo končí */
  chyba(druh: DruhChyby) {
    this.chybyPodleDruhu[druh]++;
    this.chyby++;
    this.zivoty = Math.max(0, this.zivoty - 1);
    this.kombo = 0;
    this.body = Math.max(0, this.body + HODNOTY.bodyChyba);
  }

  zbyva(surovina: Surovina): number {
    return Math.max(0, (this.recept[surovina] ?? 0) - (this.vHrnci.get(surovina) ?? 0));
  }

  mame(surovina: Surovina): number {
    return this.vHrnci.get(surovina) ?? 0;
  }

  /** Suroviny z receptu, kterých ještě není dost */
  chybejici(): Surovina[] {
    return this.suroviny().filter((s) => this.zbyva(s) > 0);
  }

  /** Suroviny z receptu, kterých už je dost (ve skříňkách fungují jako chyták) */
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

function zrychleni(prstem: boolean): number {
  return prstem ? HODNOTY.naDotyk : 1;
}

/**
 * Jak dlouho (ms) surovina vykukuje ze skříňky. Zkracuje se s druhou mocninou postupu:
 * v polovině chodu je ubráno jen 25 %, zbytek přijde ke konci – tam je to nejnapínavější.
 */
export function dobaVSupliku(chod: Chod, uplynuloSekund: number, prstem = false): number {
  return mezi(chod.doba, postup(chod, uplynuloSekund) ** 2) * zrychleni(prstem);
}

/** Za kolik ms se otevře další skříňka – během chodu se zkracuje */
export function intervalSupliku(chod: Chod, uplynuloSekund: number, prstem = false): number {
  return mezi(chod.interval, postup(chod, uplynuloSekund)) * zrychleni(prstem);
}

/** Co vykoukne ze skříňky */
export interface ObsahSupliku {
  surovina: Surovina;
  zkazena: boolean;
  /** Zlatá = potřebná surovina s bonusem navíc */
  zlata: boolean;
}

/**
 * Vybere, co vykoukne ze skříňky, a jestli je to zkažené nebo zlaté.
 * Zkažená bývá i surovina z receptu – musíš se podívat pořádně.
 * `nahoda` vrací 0–1 (jako Math.random); v testech ji nahradíme pevnými čísly.
 */
export function dalsiDoSupliku(
  kolo: KoloHrnce, uplynuloSekund: number, nahoda: () => number = Math.random,
): ObsahSupliku {
  const { chod } = kolo;
  const chybejici = kolo.chybejici();
  const potrebna = chybejici.length > 0 && nahoda() < HODNOTY.sanceNaPotrebnou;
  const z = potrebna ? chybejici : [...chod.chytaky, ...kolo.hotove()];
  const surovina = z[Math.floor(nahoda() * z.length)];

  const sance = mezi(chod.sanceNaZkazenou, postup(chod, uplynuloSekund));
  const zkazena = uplynuloSekund >= chod.kazeniOdSekundy && nahoda() < sance;
  const zlata = potrebna && !zkazena && chod.sanceNaZlatou > 0 && nahoda() < chod.sanceNaZlatou;
  return { surovina, zkazena, zlata };
}

/** Za kolik sekund od teď hrnec znovu překypí */
export function dalsiPrekypeniZa(chod: Chod, nahoda: () => number = Math.random): number {
  return Math.round(mezi(chod.dalsiPrekypeni, nahoda()));
}
