// Pravidla minihry Aha! (pexeso): karty leží rubem nahoru. Dvojici tvoří obrázek suroviny
// a karta s krátkou pravdivou informací o ní (citron ↔ „Hodně vitaminu C“).
// Otočíš dvě karty: když k sobě patří, zůstanou otočené, jinak se zase zakryjí.
// Srdíčka tu nejsou – kdo fakt ještě nezná, nemá být trestaný. Hraje se na čas.
// Kolo má tři chody: ovoce (na začátku se dá na karty nakouknout) → do salátu (víc karet,
// bez nakouknutí) → velký mix (Tečka občas prohodí dvě zakryté karty).
// Je tu jen logika, žádné kreslení – proto se dá otestovat (testy/aha-pravidla.test.ts).
import type { Surovina } from "../suroviny";   // jen typ – suroviny.ts načítá Phaser, který testy nemají

/** Suroviny, ke kterým má Aha! fakta (v textech aha.karty a aha.vic) */
export type SurovinaAha = Extract<Surovina,
  "citron" | "jahoda" | "banan" | "jablko" | "mrkev" | "rajce" | "brokolice" | "listy" | "vejce" | "syr">;

/** Jeden chod hry */
export interface Chod {
  nazev: "ovoce" | "salat" | "mix";
  /** Z kterých surovin se vyberou dvojice */
  suroviny: readonly SurovinaAha[];
  pocetDvojic: number;
  delka: number;                 // s
  /** Jak dlouho jsou na začátku všechny karty vidět (0 = vůbec) */
  nakouknutiMs: number;
  /** Po kolika sekundách Tečka prohodí dvě zakryté karty (0 = nikdy) */
  michaniKazdych: number;
}

export type NazevChodu = Chod["nazev"];

/** Tři chody jednoho kola – každý s víc kartami a s něčím novým */
export const CHODY: readonly Chod[] = [
  {
    nazev: "ovoce",
    suroviny: ["citron", "jahoda", "banan", "jablko"],
    pocetDvojic: 4,
    delka: 45,
    nakouknutiMs: 3000,
    michaniKazdych: 0,
  },
  {
    // zvrat: víc karet a nakouknout se nedá
    nazev: "salat",
    suroviny: ["mrkev", "rajce", "brokolice", "listy", "vejce", "syr"],
    pocetDvojic: 6,
    delka: 60,
    nakouknutiMs: 0,
    michaniKazdych: 0,
  },
  {
    // finále: všechny suroviny dohromady a Tečka občas dvě zakryté karty prohodí
    nazev: "mix",
    suroviny: ["citron", "jahoda", "banan", "jablko", "mrkev", "rajce", "brokolice", "listy", "vejce", "syr"],
    pocetDvojic: 8,
    delka: 75,
    nakouknutiMs: 0,
    michaniKazdych: 15,
  },
];

/** Všechna čísla, která platí pro celou hru, na jednom místě */
export const HODNOTY = {
  sloupce: 4,
  bodyDvojice: 10,
  bonusKombo: 5,               // navíc za každou dvojici od druhé v řadě
  komboOd: 2,
  bonusZaSekundu: 2,           // za ušetřený čas při dokončení chodu
} as const;

export type DruhKarty = "obrazek" | "fakt";
export type StavKarty = "rubem" | "licem" | "nalezena";

export interface Karta {
  id: number;
  surovina: SurovinaAha;
  druh: DruhKarty;
  stav: StavKarty;
}

/**
 * Co udělalo otočení karty:
 * nic = nejde otočit (už je otočená nebo nalezená, nebo čekají dvě na zakrytí),
 * prvni = první karta z dvojice, dvojice = našel/našla dvojici, vedle = dvě nepatří k sobě
 */
export type Vysledek = "nic" | "prvni" | "dvojice" | "vedle";

export interface Tah {
  vysledek: Vysledek;
  /** U dvojice: poprvé v tomhle kole – hra ukáže „Aha!“ s celou informací */
  novaInformace: boolean;
}

export class KoloAha {
  readonly chody: readonly Chod[];
  private indexChodu = 0;
  /** Karty na stole v pořadí políček (po řádcích zleva doprava) */
  karty: Karta[] = [];
  /** Indexy karet, které jsou právě otočené a ještě nenalezené (nejvýš dvě) */
  private otocene: number[] = [];
  /** Suroviny, jejichž informaci už hráč v tomhle kole viděl celou */
  private readonly poznane = new Set<SurovinaAha>();
  body = 0;
  kombo = 0;
  /** Kolikrát hráč otočil dvojici karet (do souhrnu na konci) */
  tahy = 0;

  constructor(chody: readonly Chod[] = CHODY, nahoda: () => number = Math.random) {
    this.chody = chody;
    this.rozdej(nahoda);
  }

  get chod(): Chod {
    return this.chody[this.indexChodu];
  }

  /** Pořadí chodu od 1 */
  get cisloChodu(): number {
    return this.indexChodu + 1;
  }

  get posledniChod(): boolean {
    return this.indexChodu === this.chody.length - 1;
  }

  get radky(): number {
    return Math.ceil(this.karty.length / HODNOTY.sloupce);
  }

  /** Další chod: nové karty */
  dalsiChod(nahoda: () => number = Math.random) {
    if (this.posledniChod) return;
    this.indexChodu++;
    this.kombo = 0;
    this.rozdej(nahoda);
  }

  /** Otočí kartu na políčku `index` */
  otoc(index: number): Tah {
    const karta = this.karty[index];
    if (!karta || karta.stav !== "rubem" || this.otocene.length >= 2) return { vysledek: "nic", novaInformace: false };

    karta.stav = "licem";
    this.otocene.push(index);
    if (this.otocene.length === 1) return { vysledek: "prvni", novaInformace: false };

    this.tahy++;
    const prvni = this.karty[this.otocene[0]];
    if (patriKSobe(prvni, karta)) {
      prvni.stav = "nalezena";
      karta.stav = "nalezena";
      this.otocene = [];
      this.kombo++;
      this.body += HODNOTY.bodyDvojice + (this.kombo >= HODNOTY.komboOd ? HODNOTY.bonusKombo : 0);
      const novaInformace = !this.poznane.has(karta.surovina);
      this.poznane.add(karta.surovina);
      return { vysledek: "dvojice", novaInformace };
    }
    this.kombo = 0;
    return { vysledek: "vedle", novaInformace: false };
  }

  /** Čekají dvě otočené karty, které k sobě nepatří, na zakrytí? */
  get cekaNaZakryti(): boolean {
    return this.otocene.length === 2;
  }

  /** Zakryje dvě nepatřící karty. Vrátí jejich indexy (scéna je otočí zpátky). */
  zakryj(): number[] {
    if (!this.cekaNaZakryti) return [];
    const zakryte = this.otocene;
    for (const index of zakryte) this.karty[index].stav = "rubem";
    this.otocene = [];
    return zakryte;
  }

  /**
   * Tečka prohodí dvě zakryté karty (v chodu s mícháním).
   * Vrátí indexy prohozených políček, nebo null, když nejsou dvě zakryté.
   */
  zamichej(nahoda: () => number = Math.random): [number, number] | null {
    const zakryte = this.karty.map((k, i) => (k.stav === "rubem" ? i : -1)).filter((i) => i >= 0);
    if (zakryte.length < 2) return null;
    const a = zakryte.splice(Math.floor(nahoda() * zakryte.length), 1)[0];
    const b = zakryte[Math.floor(nahoda() * zakryte.length)];
    [this.karty[a], this.karty[b]] = [this.karty[b], this.karty[a]];
    return [a, b];
  }

  /** Všechny dvojice tohoto chodu jsou nalezené */
  get hotovo(): boolean {
    return this.karty.every((k) => k.stav === "nalezena");
  }

  /** Hotové všechny chody */
  get vsechnoHotovo(): boolean {
    return this.posledniChod && this.hotovo;
  }

  /** Kolik chodů je hotových */
  get hotoveChody(): number {
    return this.indexChodu + (this.hotovo ? 1 : 0);
  }

  pripoctiBonus(zbyvaSekund: number) {
    this.body += zbyvaSekund * HODNOTY.bonusZaSekundu;
  }

  /** Hvězda za každý hotový chod (0–3) */
  hvezdy(): number {
    return Math.min(3, this.hotoveChody);
  }

  /** Vybere suroviny chodu a rozloží jejich dvojice náhodně na stůl */
  private rozdej(nahoda: () => number) {
    const vybrane = zamichane(this.chod.suroviny, nahoda).slice(0, this.chod.pocetDvojic);
    let id = 1;
    const karty: Karta[] = vybrane.flatMap((surovina) => [
      { id: id++, surovina, druh: "obrazek" as const, stav: "rubem" as const },
      { id: id++, surovina, druh: "fakt" as const, stav: "rubem" as const },
    ]);
    this.karty = zamichane(karty, nahoda);
    this.otocene = [];
  }
}

/** Dvojici tvoří obrázek a informace o stejné surovině */
export function patriKSobe(a: Karta, b: Karta): boolean {
  return a.surovina === b.surovina && a.druh !== b.druh;
}

/** Zamíchaná kopie seznamu (Fisher–Yates) */
function zamichane<T>(seznam: readonly T[], nahoda: () => number): T[] {
  const kopie = [...seznam];
  for (let i = kopie.length - 1; i > 0; i--) {
    const j = Math.floor(nahoda() * (i + 1));
    [kopie[i], kopie[j]] = [kopie[j], kopie[i]];
  }
  return kopie;
}
