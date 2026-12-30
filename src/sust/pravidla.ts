// Pravidla minihry Šust!: Tečka hospodaří na záhoncích. Ťuknutím na prázdný záhonek zasadíš to,
// co ze sklizně ještě chybí. Rostlinka roste; když dostane žízeň, musíš ji zalít, a když na ni
// vleze slimák, odeženeš ho – jinak o ni přijdeš. Zralou úrodu sklidíš, než shnije.
// Bez srdíček, hraje se na čas. Tři chody: jaro → léto se slimáky → sucho (velká sklizeň,
// konev má vodu jen na pár zalití a musí se natáčet u studny).
// Je tu jen logika, žádné kreslení – proto se dá otestovat (testy/sust-pravidla.test.ts).
import type { Surovina } from "../suroviny";

export type Recept = Partial<Record<Surovina, number>>;

interface Rozsah {
  od: number;
  do: number;
}

export interface Chod {
  nazev: "jaro" | "leto" | "sklizen";
  sklizen: Recept;
  delka: number;               // s
  rust: number;                // ms od zasazení do zralosti (bez zastávek kvůli žízni a slimákům)
  zrale: number;               // ms, jak dlouho zralá úroda vydrží, než shnije
  zizen: number;               // ms, jak dlouho rostlinka vydrží žíznit, než uvadne
  sanceNaZizen: number;
  slimak: number | null;       // ms, za jak dlouho slimák rostlinku sní (null = slimáci nejsou)
  sanceNaSlimaka: number;
  sanceNaZlatou: number;
  konev: number | null;        // na kolik zalití stačí konev (null = vody je dost)
  natoceni: number;            // ms, jak dlouho trvá natočit plnou konev u studny
}

export type NazevChodu = Chod["nazev"];

export const CHODY: readonly Chod[] = [
  {
    // 1. chod: jaro – v klidu, občas zalít
    nazev: "jaro",
    sklizen: { mrkev: 3, listy: 3 },
    delka: 60,
    rust: 5000,
    zrale: 6000,
    zizen: 5000,
    sanceNaZizen: 0.6,
    slimak: null,
    sanceNaSlimaka: 0,
    sanceNaZlatou: 0,
    konev: null,
    natoceni: 0,
  },
  {
    // 2. chod: léto – víc plodin, rychlá žízeň a hodně slimáků
    nazev: "leto",
    sklizen: { rajce: 4, jahoda: 3, brokolice: 3 },
    delka: 70,
    rust: 5000,
    zrale: 4000,
    zizen: 3200,
    sanceNaZizen: 0.8,
    slimak: 3200,
    sanceNaSlimaka: 0.55,
    sanceNaZlatou: 0,
    konev: null,
    natoceni: 0,
  },
  {
    // 3. chod: sucho – žízní skoro všechno, konev stačí na 4 zalití a pak se natáčí u studny
    nazev: "sklizen",
    sklizen: { brambora: 4, mrkev: 3, rajce: 3, jahoda: 2 },
    delka: 80,
    rust: 4500,
    zrale: 3500,
    zizen: 3000,
    sanceNaZizen: 0.95,
    slimak: 3000,
    sanceNaSlimaka: 0.5,
    sanceNaZlatou: 0.15,
    konev: 4,
    natoceni: 1800,
  },
];

export const HODNOTY = {
  pocetZahonu: 6,
  bodySklizeno: 10,
  bodyPece: 5,                 // za zalití nebo odehnání slimáka
  bonusZlata: 25,
  bonusZaSekundu: 2,
  // kdy během růstu (podíl 0–1) přijde žízeň a kdy slimák – nikdy ne naráz
  kdyZizen: { od: 0.25, do: 0.45 } as Rozsah,
  kdySlimak: { od: 0.55, do: 0.8 } as Rozsah,
} as const;

export type Stav = "prazdny" | "roste" | "zrale";

export interface Zahon {
  stav: Stav;
  plodina: Surovina | null;
  zlata: boolean;
  /** kolik ms už rostlinka rostla */
  narostlo: number;
  /** v jakém bodě růstu (ms) dostane žízeň / přijde slimák; null = nebude */
  zizenV: number | null;
  slimakV: number | null;
  zizni: boolean;
  slimakTu: boolean;
  /** kolik ms zbývá do uvadnutí, snědení nebo shnití (podle toho, co právě hrozí) */
  zbyva: number;
}

export type DruhChyby = "uvadlo" | "snedeno" | "shnilo";

/** Co se stalo po ťuknutí na záhonek */
export type Vysledek = "zasazeno" | "zalito" | "odehnano" | "sklizeno" | "dost" | "roste" | "nemasVodu";

/** Co se na záhonku stalo samo od sebe */
export interface Udalost {
  zahon: number;
  co: "zizen" | "slimak" | "zrale" | DruhChyby;
}

function prazdny(): Zahon {
  return { stav: "prazdny", plodina: null, zlata: false, narostlo: 0, zizenV: null, slimakV: null, zizni: false, slimakTu: false, zbyva: 0 };
}

function mezi(rozsah: Rozsah, kolik: number): number {
  return rozsah.od + (rozsah.do - rozsah.od) * kolik;
}

export class KoloSust {
  readonly chody: readonly Chod[];
  private indexChodu = 0;
  zahony: Zahon[] = Array.from({ length: HODNOTY.pocetZahonu }, prazdny);
  private readonly vKosiku = new Map<Surovina, number>();
  readonly chybyPodleDruhu: Record<DruhChyby, number> = { uvadlo: 0, snedeno: 0, shnilo: 0 };
  body = 0;
  chyby = 0;
  /** kolik zalití zbývá v konvi (jen v chodu s konví) */
  voda = 0;
  /** kolik ms ještě trvá natáčení u studny (0 = nenatáčí se) */
  natacise = 0;

  constructor(chody: readonly Chod[] = CHODY) {
    this.chody = chody;
    this.voda = this.chod.konev ?? 0;
  }

  /** Začne natáčet vodu u studny. false = není konev, už se natáčí, nebo je plná */
  natocVodu(): boolean {
    const { konev, natoceni } = this.chod;
    if (konev === null || this.natacise > 0 || this.voda >= konev) return false;
    this.natacise = natoceni;
    return true;
  }

  /** Běží natáčení. true = konev je právě plná */
  obnovStudnu(deltaMs: number): boolean {
    if (this.natacise <= 0 || this.chod.konev === null) return false;
    this.natacise -= deltaMs;
    if (this.natacise > 0) return false;
    this.natacise = 0;
    this.voda = this.chod.konev;
    return true;
  }

  get chod(): Chod {
    return this.chody[this.indexChodu];
  }

  get cisloChodu(): number {
    return this.indexChodu + 1;
  }

  get posledniChod(): boolean {
    return this.indexChodu === this.chody.length - 1;
  }

  get sklizen(): Recept {
    return this.chod.sklizen;
  }

  mame(plodina: Surovina): number {
    return this.vKosiku.get(plodina) ?? 0;
  }

  /** Kolik kusů plodiny ještě chybí, když se počítá i to, co už roste */
  chybi(plodina: Surovina): number {
    const roste = this.zahony.filter((z) => z.plodina === plodina).length;
    return Math.max(0, (this.sklizen[plodina] ?? 0) - this.mame(plodina) - roste);
  }

  /** Co by se zasadilo: plodina, které chybí nejvíc (null = všechno už roste) */
  coZasadit(): Surovina | null {
    let nejvic: Surovina | null = null;
    for (const plodina of Object.keys(this.sklizen) as Surovina[]) {
      if (this.chybi(plodina) > 0 && (nejvic === null || this.chybi(plodina) > this.chybi(nejvic))) nejvic = plodina;
    }
    return nejvic;
  }

  /** Hráč ťukl na záhonek: zasadit, zalít, odehnat slimáka, nebo sklidit – podle toho, co je potřeba */
  tukni(i: number, nahoda: () => number = Math.random): Vysledek {
    const zahon = this.zahony[i];
    if (zahon.stav === "prazdny") {
      const plodina = this.coZasadit();
      if (!plodina) return "dost";
      this.zasad(i, plodina, nahoda);
      return "zasazeno";
    }
    if (zahon.stav === "zrale") {
      const plodina = zahon.plodina!;
      this.vKosiku.set(plodina, this.mame(plodina) + 1);
      this.body += HODNOTY.bodySklizeno + (zahon.zlata ? HODNOTY.bonusZlata : 0);
      this.zahony[i] = prazdny();
      return "sklizeno";
    }
    if (zahon.slimakTu) {
      zahon.slimakTu = false;
      zahon.slimakV = null;
      this.body += HODNOTY.bodyPece;
      return "odehnano";
    }
    if (zahon.zizni) {
      if (this.chod.konev !== null) {
        if (this.voda <= 0 || this.natacise > 0) return "nemasVodu";
        this.voda--;
      }
      zahon.zizni = false;
      zahon.zizenV = null;
      this.body += HODNOTY.bodyPece;
      return "zalito";
    }
    return "roste";
  }

  private zasad(i: number, plodina: Surovina, nahoda: () => number) {
    const { chod } = this;
    this.zahony[i] = {
      ...prazdny(),
      stav: "roste",
      plodina,
      zlata: chod.sanceNaZlatou > 0 && nahoda() < chod.sanceNaZlatou,
      zizenV: nahoda() < chod.sanceNaZizen ? chod.rust * mezi(HODNOTY.kdyZizen, nahoda()) : null,
      slimakV: chod.slimak !== null && nahoda() < chod.sanceNaSlimaka ? chod.rust * mezi(HODNOTY.kdySlimak, nahoda()) : null,
    };
  }

  /** Běží čas: rostlinky rostou, žízní, přilézají slimáci, zraje a hnije úroda */
  obnov(deltaMs: number): Udalost[] {
    const udalosti: Udalost[] = [];
    this.zahony.forEach((zahon, i) => {
      const co = this.obnovZahon(zahon, deltaMs);
      if (!co) return;
      udalosti.push({ zahon: i, co });
      if (co === "uvadlo" || co === "snedeno" || co === "shnilo") {
        this.chybyPodleDruhu[co]++;
        this.chyby++;
        this.zahony[i] = prazdny();
      }
    });
    return udalosti;
  }

  private obnovZahon(zahon: Zahon, deltaMs: number): Udalost["co"] | null {
    const { chod } = this;
    if (zahon.stav === "zrale") {
      zahon.zbyva -= deltaMs;
      return zahon.zbyva <= 0 ? "shnilo" : null;
    }
    if (zahon.stav !== "roste") return null;
    // slimák nebo žízeň: rostlinka neroste a ubývá jí čas
    if (zahon.slimakTu || zahon.zizni) {
      zahon.zbyva -= deltaMs;
      if (zahon.zbyva > 0) return null;
      return zahon.slimakTu ? "snedeno" : "uvadlo";
    }
    zahon.narostlo += deltaMs;
    if (zahon.zizenV !== null && zahon.narostlo >= zahon.zizenV) {
      zahon.zizni = true;
      zahon.zbyva = chod.zizen;
      return "zizen";
    }
    if (zahon.slimakV !== null && chod.slimak !== null && zahon.narostlo >= zahon.slimakV) {
      zahon.slimakTu = true;
      zahon.zbyva = chod.slimak;
      return "slimak";
    }
    if (zahon.narostlo >= chod.rust) {
      zahon.stav = "zrale";
      zahon.zbyva = chod.zrale;
      return "zrale";
    }
    return null;
  }

  /** Jak daleko je rostlinka (0–1) */
  podilRustu(i: number): number {
    const zahon = this.zahony[i];
    if (zahon.stav === "zrale") return 1;
    return Math.min(1, zahon.narostlo / this.chod.rust);
  }

  get hotovo(): boolean {
    return (Object.keys(this.sklizen) as Surovina[]).every((p) => this.mame(p) >= (this.sklizen[p] ?? 0));
  }

  get vsechnoHotovo(): boolean {
    return this.posledniChod && this.hotovo;
  }

  get hotoveChody(): number {
    return this.indexChodu + (this.hotovo ? 1 : 0);
  }

  dalsiChod() {
    if (this.posledniChod) return;
    this.indexChodu++;
    this.zahony = Array.from({ length: HODNOTY.pocetZahonu }, prazdny);
    this.vKosiku.clear();
    this.voda = this.chod.konev ?? 0;
    this.natacise = 0;
  }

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

  hvezdy(): number {
    return Math.min(3, this.hotoveChody);
  }
}
