// Pravidla minihry Žonglování: Tečka vyhazuje suroviny do vzduchu a hráč chytá
// ťuknutím ty z receptu, než spadnou na zem. Zkažené a nepatřící nechá spadnout.
// Je tu jen logika, žádné kreslení – proto se dá otestovat (testy/zonglovani-pravidla.test.ts)
// a ladit obtížnost na jednom místě.
import type { Surovina } from "../suroviny";

/** Kolik kusů které suroviny recept potřebuje */
export type Recept = Partial<Record<Surovina, number>>;

/** Recept: ovocný salát (12 surovin) */
export const OVOCNY_SALAT: Recept = { jahoda: 4, banan: 3, jablko: 3, citron: 2 };

/** Suroviny, které do salátu nepatří (Tečka je vyhazuje jako chyták) */
export const CHYTAKY: readonly Surovina[] = ["rajce", "mrkev", "brokolice", "syr", "vejce"];

/** Všechna čísla, která ovlivňují obtížnost, na jednom místě */
export const HODNOTY = {
  delkaKola: 60,               // s
  zivoty: 3,

  bodySpravne: 10,
  bonusKombo: 5,               // navíc za každou správnou od třetí v řadě
  komboOd: 3,
  bodyChyba: -5,
  bonusZaSekundu: 2,           // za ušetřený čas při dokončení

  // hody: na začátku jeden za druhým s rozestupem, ke konci rychleji a často dva naráz
  interval: { od: 1500, do: 720 },        // ms mezi hody
  rychlost: { od: 1.1, do: 1.45 },        // jak rychle suroviny letí (1 = základ)
  dvojhodOdSekundy: 20,
  sanceNaDvojhod: { od: 0.2, do: 0.45 },  // Tečka vyhodí dvě suroviny naráz

  // Prstem se ťuká rychleji než myší, proto je na mobilu a tabletu všechno svižnější
  naDotyk: { interval: 0.8, rychlost: 1.1 },
  sanceNaPotrebnou: 0.55,      // jinak chyták nebo surovina, které už je dost

  kazeniOdSekundy: 8,
  sanceNaZkazenou: { od: 0.15, do: 0.35 },

  // let (v bodech návrhu 720 × 960 a sekundách): slabší gravitace = suroviny se
  // ve vzduchu „vznášejí“ skoro dvě sekundy, jako při žonglování
  let: {
    // rychlost do strany (px/s): „obe“ = Tečka uprostřed hází vlevo i vpravo,
    // „doprava“ = Tečka v levém rohu (na počítači s miskou) hází jen doprava
    doStrany: { obe: { od: -190, do: 190 }, doprava: { od: 70, do: 260 } },
    nahoru: { od: 820, do: 920 },         // výskok (px/s)
    gravitace: 1000,           // jak rychle padá zpátky (px/s²)
    // dvě suroviny naráz: druhá letí aspoň o tolik px/s jinam do strany a o 15 % níž,
    // takže dopadnou daleko od sebe a v jinou chvíli
    rozestupDvojhodu: 150,
    druhaNiz: 0.85,
  },

  hvezdy: { triMinCasu: 12 },  // 3 hvězdy = bez chyby a aspoň 12 s v záloze; 2 = max. 1 chyba
} as const;

/** Druhy chyb – na konci kola se hráči ukáže, které dělal nejčastěji */
export type DruhChyby = "spadlo" | "uzDost" | "nepatri" | "zkazene";

/** Co se stalo, když hráč chytil surovinu */
export type Vysledek = "spravne" | Exclude<DruhChyby, "spadlo">;

/** Jedno kolo hry: co je v misce, body, životy a kombo */
export class KoloZonglovani {
  readonly recept: Recept;
  private readonly vMisce = new Map<Surovina, number>();
  readonly chybyPodleDruhu: Record<DruhChyby, number> = { spadlo: 0, uzDost: 0, nepatri: 0, zkazene: 0 };
  body = 0;
  chyby = 0;
  zivoty: number = HODNOTY.zivoty;
  kombo = 0;

  constructor(recept: Recept) {
    this.recept = recept;
  }

  /** Hráč chytil surovinu ťuknutím */
  chyt(surovina: Surovina, zkazena: boolean): Vysledek {
    let vysledek: Vysledek;
    if (zkazena) vysledek = "zkazene";
    else if (!(surovina in this.recept)) vysledek = "nepatri";
    else if (this.zbyva(surovina) === 0) vysledek = "uzDost";
    else vysledek = "spravne";

    if (vysledek === "spravne") {
      this.vMisce.set(surovina, (this.vMisce.get(surovina) ?? 0) + 1);
      this.kombo++;
      this.body += HODNOTY.bodySpravne + (this.kombo >= HODNOTY.komboOd ? HODNOTY.bonusKombo : 0);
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

  /** 0 až 3 hvězdy; nedokončený salát = 0 */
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

/** Za kolik ms Tečka hodí znovu – během kola se zkracuje */
export function intervalHodu(uplynuloSekund: number, prstem = false): number {
  return mezi(HODNOTY.interval, postup(uplynuloSekund)) * (prstem ? HODNOTY.naDotyk.interval : 1);
}

/**
 * Jak rychle suroviny letí (1 = základ). Zrychluje s druhou mocninou postupu:
 * v polovině kola je přidaná jen čtvrtina, zbytek přijde ke konci.
 */
export function rychlostLetu(uplynuloSekund: number, prstem = false): number {
  return mezi(HODNOTY.rychlost, postup(uplynuloSekund) ** 2) * (prstem ? HODNOTY.naDotyk.rychlost : 1);
}

/** Kolik surovin Tečka vyhodí naráz (1, později občas 2) */
function pocetVHodu(uplynuloSekund: number, nahoda: () => number = Math.random): number {
  if (uplynuloSekund < HODNOTY.dvojhodOdSekundy) return 1;
  return nahoda() < mezi(HODNOTY.sanceNaDvojhod, postup(uplynuloSekund)) ? 2 : 1;
}

/** Jedna vyhozená surovina: co to je a jakou rychlostí vyletí (px/s, záporné vy = nahoru) */
export interface Hod {
  surovina: Surovina;
  zkazena: boolean;
  vx: number;
  vy: number;
}

/** Kam Tečka hází: „obe“ = stojí uprostřed (mobil), „doprava“ = stojí v levém rohu (počítač s miskou) */
export type SmerHodu = keyof typeof HODNOTY.let.doStrany;

/**
 * Vybere, co Tečka vyhodí, jestli je to zkažené a kam to poletí.
 * `nahoda` vrací 0–1 (jako Math.random); v testech ji nahradíme pevnými čísly.
 */
export function dalsiHod(
  kolo: KoloZonglovani, uplynuloSekund: number, smer: SmerHodu = "obe", nahoda: () => number = Math.random,
): Hod {
  const chybejici = kolo.chybejici();
  const potrebna = chybejici.length > 0 && nahoda() < HODNOTY.sanceNaPotrebnou;
  const z = potrebna ? chybejici : [...CHYTAKY, ...kolo.hotove()];
  const surovina = z[Math.floor(nahoda() * z.length)];

  const sance = mezi(HODNOTY.sanceNaZkazenou, postup(uplynuloSekund));
  const zkazena = uplynuloSekund >= HODNOTY.kazeniOdSekundy && nahoda() < sance;

  return {
    surovina,
    zkazena,
    vx: mezi(HODNOTY.let.doStrany[smer], nahoda()),
    vy: -mezi(HODNOTY.let.nahoru, nahoda()),
  };
}

/**
 * Jeden hod Tečky: jedna surovina, později občas dvě naráz.
 * Když letí dvě, druhá letí na opačnou stranu rozsahu (aspoň o `rozestupDvojhodu` jinam)
 * a níž – dopadnou tedy daleko od sebe a v jinou chvíli, ať se dají obě chytit.
 */
export function hody(
  kolo: KoloZonglovani, uplynuloSekund: number, smer: SmerHodu = "obe", nahoda: () => number = Math.random,
): Hod[] {
  const prvni = dalsiHod(kolo, uplynuloSekund, smer, nahoda);
  if (pocetVHodu(uplynuloSekund, nahoda) === 1) return [prvni];

  const druhy = dalsiHod(kolo, uplynuloSekund, smer, nahoda);
  const { doStrany, rozestupDvojhodu, druhaNiz } = HODNOTY.let;
  const stredRozsahu = (doStrany[smer].od + doStrany[smer].do) / 2;
  druhy.vx = prvni.vx < stredRozsahu ? prvni.vx + rozestupDvojhodu : prvni.vx - rozestupDvojhodu;
  druhy.vy = prvni.vy * druhaNiz;
  return [prvni, druhy];
}

/** Posune letící surovinu o `sekund` (jednoduchá fyzika: rychlost + gravitace) */
export function posunLet(polozka: { x: number; y: number; vx: number; vy: number }, sekund: number) {
  polozka.vy += HODNOTY.let.gravitace * sekund;
  polozka.x += polozka.vx * sekund;
  polozka.y += polozka.vy * sekund;
}
