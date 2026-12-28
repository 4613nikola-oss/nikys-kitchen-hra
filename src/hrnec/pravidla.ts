// Pravidla minihry Hrnec: co se počítá jako správně, životy, kombo, body, hvězdy
// a jak rychle hra přitvrzuje. Je tu jen logika, žádné kreslení – proto se dá
// otestovat (testy/hrnec-pravidla.test.ts) a ladit obtížnost na jednom místě.
import type { Surovina } from "../suroviny";

/** Kolik kusů které suroviny recept potřebuje */
export type Recept = Partial<Record<Surovina, number>>;

/** První recept: zeleninová polévka (12 surovin) */
export const ZELENINOVA_POLEVKA: Recept = { rajce: 4, mrkev: 3, brokolice: 3, listy: 2 };

/** Suroviny, které do polévky nepatří (jezdí po pásu jako chyták) */
export const CHYTAKY: readonly Surovina[] = ["jahoda", "banan", "jablko", "citron"];

/** Všechna čísla, která ovlivňují obtížnost, na jednom místě */
export const HODNOTY = {
  delkaKola: 75,               // s
  zivoty: 3,

  bodySpravne: 10,
  bonusKombo: 5,               // navíc za každou správnou od třetí v řadě
  komboOd: 3,
  bodyChyba: -5,
  bodyPoklicka: 15,            // za včas zachráněný hrnec
  bonusZaSekundu: 2,           // za ušetřený čas při dovaření

  // pás: na začátku pomalý, ke konci rychlý (plynule podle uplynulého času)
  pas: {
    rychlost: { od: 90, do: 300 },        // px za sekundu; zrychluje hlavně ke konci (viz rychlostPasu)
    interval: { od: 1300, do: 600 },      // ms mezi surovinami
  },
  sanceNaPotrebnou: 0.55,      // jinak chyták nebo surovina, které už je dost

  // kažení: surovina přijede čerstvá a cestou zhnědne
  kazeniOdSekundy: 8,
  sanceNaKazeni: 0.3,
  zkaziSeZa: { od: 1800, do: 4000 },      // ms od vyjetí na pás
  varovaniPredZkazenim: 1000,             // ms předem se surovina třese, aby to hráč stihl vidět

  // překypění: Tečka musí skočit na hrnec jako poklička
  prvniPrekypeni: 18,          // s
  dalsiPrekypeni: { od: 12, do: 17 },     // s mezi překypěními
  casNaPoklicku: 3000,         // ms na ťuknutí

  hvezdy: { triMinCasu: 15 },  // 3 hvězdy = bez chyby a aspoň 15 s v záloze; 2 = max. 1 chyba
} as const;

/** Druhy chyb – na konci kola se hráči ukáže, které dělal nejčastěji */
export type DruhChyby = "uzDost" | "nepatri" | "zkazene" | "prekypelo";

/** Co se stalo, když hráč hodil surovinu do hrnce */
export type Vysledek = "spravne" | Exclude<DruhChyby, "prekypelo">;

/** Jedno kolo hry: co je v hrnci, body, životy a kombo */
export class KoloHrnce {
  readonly recept: Recept;
  private readonly vHrnci = new Map<Surovina, number>();
  readonly chybyPodleDruhu: Record<DruhChyby, number> = { uzDost: 0, nepatri: 0, zkazene: 0, prekypelo: 0 };
  body = 0;
  chyby = 0;
  zivoty: number = HODNOTY.zivoty;
  kombo = 0;

  constructor(recept: Recept) {
    this.recept = recept;
  }

  /** Hráč hodil surovinu do hrnce */
  vhod(surovina: Surovina, zkazena: boolean): Vysledek {
    let vysledek: Vysledek;
    if (zkazena) vysledek = "zkazene";
    else if (!(surovina in this.recept)) vysledek = "nepatri";
    else if (this.zbyva(surovina) === 0) vysledek = "uzDost";
    else vysledek = "spravne";

    if (vysledek === "spravne") {
      this.vHrnci.set(surovina, (this.vHrnci.get(surovina) ?? 0) + 1);
      this.kombo++;
      this.body += HODNOTY.bodySpravne + (this.kombo >= HODNOTY.komboOd ? HODNOTY.bonusKombo : 0);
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

  /** Suroviny z receptu, kterých už je dost (na pásu fungují jako chyták) */
  hotove(): Surovina[] {
    return this.suroviny().filter((s) => this.zbyva(s) === 0);
  }

  suroviny(): Surovina[] {
    return Object.keys(this.recept) as Surovina[];
  }

  get hotovo(): boolean {
    return this.chybejici().length === 0;
  }

  get prohra(): boolean {
    return this.zivoty === 0;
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

  /** 0 až 3 hvězdy; nedovařená polévka = 0 */
  hvezdy(zbyvaSekund: number): number {
    if (!this.hotovo) return 0;
    if (this.chyby === 0 && zbyvaSekund >= HODNOTY.hvezdy.triMinCasu) return 3;
    if (this.chyby <= 1) return 2;
    return 1;
  }
}

/** Jak daleko je kolo: 0 = začátek, 1 = konec */
function postup(uplynuloSekund: number): number {
  return Math.min(1, Math.max(0, uplynuloSekund / HODNOTY.delkaKola));
}

function mezi(rozsah: { od: number; do: number }, kolik: number): number {
  return rozsah.od + (rozsah.do - rozsah.od) * kolik;
}

/**
 * Rychlost pásu v px/s. Roste s druhou mocninou postupu: v polovině kola
 * je přidáno jen 25 % zrychlení, zbytek přijde ke konci – tam je to nejnapínavější.
 */
export function rychlostPasu(uplynuloSekund: number): number {
  return mezi(HODNOTY.pas.rychlost, postup(uplynuloSekund) ** 2);
}

/** Za kolik ms vyjede další surovina – během kola se zkracuje */
export function intervalPasu(uplynuloSekund: number): number {
  return mezi(HODNOTY.pas.interval, postup(uplynuloSekund));
}

/**
 * Vybere, co vyjede na pás, a jestli se to cestou zkazí (za kolik ms, nebo null = nezkazí).
 * `nahoda` vrací 0–1 (jako Math.random); v testech ji nahradíme pevnými čísly.
 */
export function dalsiNaPas(
  kolo: KoloHrnce,
  uplynuloSekund: number,
  nahoda: () => number = Math.random,
): { surovina: Surovina; zkaziSeZa: number | null } {
  const chybejici = kolo.chybejici();
  const potrebna = chybejici.length > 0 && nahoda() < HODNOTY.sanceNaPotrebnou;
  const z = potrebna ? chybejici : [...CHYTAKY, ...kolo.hotove()];
  const surovina = z[Math.floor(nahoda() * z.length)];

  const muzeSeZkazit = uplynuloSekund >= HODNOTY.kazeniOdSekundy && nahoda() < HODNOTY.sanceNaKazeni;
  const zkaziSeZa = muzeSeZkazit ? mezi(HODNOTY.zkaziSeZa, nahoda()) : null;
  return { surovina, zkaziSeZa };
}

/** Za kolik sekund od teď hrnec znovu překypí */
export function dalsiPrekypeniZa(nahoda: () => number = Math.random): number {
  return Math.round(mezi(HODNOTY.dalsiPrekypeni, nahoda()));
}
