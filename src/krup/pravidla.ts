// Pravidla minihry Křup!: Tečka skládá talíř. Na prkénku se objeví kousek jídla a hráč ho položí
// na správnou část talíře: polovina zelenina a ovoce, čtvrtina bílkoviny, čtvrtina příloha.
// Co se na talíř už nevejde, odloží. Hotový talíř = KŘUP! a jde se na další.
// Hra má tři chody: oběd → talíř pro sportovce (dvakrát víc všeho) → rychlá večeře se zlatými kousky.
// Je tu jen logika, žádné kreslení – proto se dá otestovat (testy/krup-pravidla.test.ts).
import type { Surovina } from "../suroviny";

/** Část talíře */
export type Cast = "zelenina" | "bilkovina" | "priloha";
export const CASTI: readonly Cast[] = ["zelenina", "bilkovina", "priloha"];

/** Kam hráč kousek dá: na část talíře, nebo ho odloží */
export type Cil = Cast | "odlozit";

/** Kam které jídlo na talíři patří */
export const DRUH: Partial<Record<Surovina, Cast>> = {
  rajce: "zelenina", mrkev: "zelenina", brokolice: "zelenina", listy: "zelenina",
  jablko: "zelenina", banan: "zelenina", jahoda: "zelenina",
  vejce: "bilkovina", syr: "bilkovina", kure: "bilkovina", ryba: "bilkovina", fazole: "bilkovina",
  chleba: "priloha", ryze: "priloha", brambora: "priloha", testoviny: "priloha",
};

export function castJidla(jidlo: Surovina): Cast {
  const cast = DRUH[jidlo];
  if (!cast) throw new Error(`Jídlo ${jidlo} nemá na talíři místo`);
  return cast;
}

/** Kolik kousků které části talíř potřebuje */
export type Objednavka = Record<Cast, number>;

interface Rozsah {
  od: number;
  do: number;
}

export interface Chod {
  nazev: "obed" | "sport" | "vecere";
  objednavka: Objednavka;
  talire: number;              // kolik talířů je potřeba složit
  delka: number;               // s
  vydrz: Rozsah;               // ms, jak dlouho kousek čeká na prkénku – během chodu se zkracuje
  jidla: readonly Surovina[];
  sanceNaZlate: number;
}

export type NazevChodu = Chod["nazev"];

export const CHODY: readonly Chod[] = [
  {
    // 1. chod: rozjezd – malý talíř, dost času
    nazev: "obed",
    objednavka: { zelenina: 2, bilkovina: 1, priloha: 1 },
    talire: 3,
    delka: 60,
    vydrz: { od: 4200, do: 3200 },
    jidla: ["rajce", "mrkev", "brokolice", "listy", "vejce", "kure", "syr", "chleba", "brambora", "ryze"],
    sanceNaZlate: 0,
  },
  {
    // 2. chod: velký talíř pro sportovce – stejný poměr, dvakrát víc kousků
    nazev: "sport",
    objednavka: { zelenina: 4, bilkovina: 2, priloha: 2 },
    talire: 2,
    delka: 70,
    vydrz: { od: 3400, do: 2600 },
    jidla: ["brokolice", "listy", "mrkev", "jablko", "banan", "kure", "ryba", "fazole", "vejce", "ryze", "testoviny", "brambora"],
    sanceNaZlate: 0,
  },
  {
    // 3. chod: rychlá večeře – kousky se střídají rychle, občas zlatý
    nazev: "vecere",
    objednavka: { zelenina: 2, bilkovina: 1, priloha: 1 },
    talire: 4,
    delka: 60,
    vydrz: { od: 2600, do: 1900 },
    jidla: ["rajce", "listy", "mrkev", "jahoda", "ryba", "syr", "fazole", "vejce", "chleba", "testoviny", "ryze", "brambora"],
    sanceNaZlate: 0.15,
  },
];

export const HODNOTY = {
  zivoty: 3,
  srdickoZaChod: 1,
  bodySpravne: 10,
  bodyOdlozeno: 5,             // správně odložený kousek, který se už nevešel
  bonusKombo: 5,
  komboOd: 3,
  bonusZlate: 25,
  bonusTalir: 20,              // za každý složený talíř
  bodyChyba: -5,
  bonusZaSekundu: 2,
  sanceNaPotrebne: 0.7,        // jinak přijde kousek do části, která už je plná
  mezeraMs: 300,               // pauza mezi kousky
} as const;

/** Chyby za srdíčko: položeno na špatnou část / na část, která už je plná */
export type DruhChyby = "spatnaCast" | "plno" | "pustene";

/** Co se stalo, když hráč kousek položil nebo odložil */
export type Vysledek = "spravne" | "odlozeno" | "skoda" | "spatnaCast" | "plno" | "nic";

/** Kousek jídla na prkénku */
export interface Kousek {
  id: number;
  jidlo: Surovina;
  zlate: boolean;
  zbyvaMs: number;
  vydrzMs: number;
}

/** Co se během obnovení stalo */
export interface Zmena {
  novy?: Kousek;
  /** kousek, který nikdo nepoložil, a jestli byl potřeba */
  propadl?: { kousek: Kousek; potrebny: boolean };
}

export class KoloKrup {
  readonly chody: readonly Chod[];
  private indexChodu = 0;
  private naTaliri: Record<Cast, number> = { zelenina: 0, bilkovina: 0, priloha: 0 };
  private dalsiId = 1;
  private pauzaMs = 0;
  private posledni: Surovina | null = null;
  kousek: Kousek | null = null;
  hotoveTalire = 0;
  readonly chybyPodleDruhu: Record<DruhChyby, number> = { spatnaCast: 0, plno: 0, pustene: 0 };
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

  get cisloChodu(): number {
    return this.indexChodu + 1;
  }

  get posledniChod(): boolean {
    return this.indexChodu === this.chody.length - 1;
  }

  /** Pořadí talíře, který se právě skládá (od 1) */
  get cisloTalire(): number {
    return Math.min(this.chod.talire, this.hotoveTalire + 1);
  }

  na(cast: Cast): number {
    return this.naTaliri[cast];
  }

  zbyva(cast: Cast): number {
    return Math.max(0, this.chod.objednavka[cast] - this.naTaliri[cast]);
  }

  get talirHotovy(): boolean {
    return CASTI.every((c) => this.zbyva(c) === 0);
  }

  /** Hráč dá kousek z prkénka na část talíře nebo ho odloží */
  poloz(cil: Cil): Vysledek {
    const kousek = this.kousek;
    if (!kousek || this.talirHotovy) return "nic";
    const cast = castJidla(kousek.jidlo);
    this.uvolniPrkenko();

    if (cil === "odlozit") {
      if (this.zbyva(cast) > 0) {          // na talíři bylo ještě místo – škoda, ale bez srdíčka
        this.chybyPodleDruhu.pustene++;
        this.kombo = 0;
        return "skoda";
      }
      this.body += HODNOTY.bodyOdlozeno;
      return "odlozeno";
    }
    if (cil !== cast) { this.chyba("spatnaCast"); return "spatnaCast"; }
    if (this.zbyva(cast) === 0) { this.chyba("plno"); return "plno"; }

    this.naTaliri[cast]++;
    this.kombo++;
    this.body += HODNOTY.bodySpravne
      + (this.kombo >= HODNOTY.komboOd ? HODNOTY.bonusKombo : 0)
      + (kousek.zlate ? HODNOTY.bonusZlate : 0);
    if (this.talirHotovy) {
      this.hotoveTalire++;
      this.body += HODNOTY.bonusTalir;
    }
    return "spravne";
  }

  /** Po oslavě hotového talíře: prázdný talíř na další objednávku */
  novyTalir() {
    if (this.hotovo) return;
    this.naTaliri = { zelenina: 0, bilkovina: 0, priloha: 0 };
  }

  /**
   * Běží čas: kousek na prkénku ubývá, a když nikdo nic nepoložil, propadne.
   * Na prázdné prkénko (po krátké pauze) přijde nový kousek. Na hotový talíř nic nepřichází.
   */
  obnov(deltaMs: number, uplynuloSekund: number, nahoda: () => number = Math.random): Zmena {
    const zmena: Zmena = {};
    if (this.talirHotovy) return zmena;
    if (this.kousek) {
      this.kousek.zbyvaMs -= deltaMs;
      if (this.kousek.zbyvaMs > 0) return zmena;
      const kousek = this.kousek;
      const potrebny = this.zbyva(castJidla(kousek.jidlo)) > 0;
      if (potrebny) { this.chybyPodleDruhu.pustene++; this.kombo = 0; }
      this.uvolniPrkenko();
      zmena.propadl = { kousek, potrebny };
      return zmena;
    }
    this.pauzaMs -= deltaMs;
    if (this.pauzaMs > 0) return zmena;
    this.kousek = this.vyberKousek(uplynuloSekund, nahoda);
    this.posledni = this.kousek.jidlo;
    zmena.novy = this.kousek;
    return zmena;
  }

  private uvolniPrkenko() {
    this.kousek = null;
    this.pauzaMs = HODNOTY.mezeraMs;
  }

  private vyberKousek(uplynuloSekund: number, nahoda: () => number): Kousek {
    const { chod } = this;
    const chybi = CASTI.filter((c) => this.zbyva(c) > 0);
    const plne = CASTI.filter((c) => this.zbyva(c) === 0);
    const potrebny = plne.length === 0 || nahoda() < HODNOTY.sanceNaPotrebne;
    const casti = potrebny ? chybi : plne;
    let z = chod.jidla.filter((j) => casti.includes(castJidla(j)));
    if (z.length > 1 && this.posledni) z = z.filter((j) => j !== this.posledni);
    const jidlo = z[Math.floor(nahoda() * z.length)];
    const postup = Math.min(1, Math.max(0, uplynuloSekund / chod.delka));
    const vydrzMs = chod.vydrz.od + (chod.vydrz.do - chod.vydrz.od) * postup;
    const zlate = potrebny && chod.sanceNaZlate > 0 && nahoda() < chod.sanceNaZlate;
    return { id: this.dalsiId++, jidlo, zlate, zbyvaMs: vydrzMs, vydrzMs };
  }

  private chyba(druh: Exclude<DruhChyby, "pustene">) {
    this.chybyPodleDruhu[druh]++;
    this.chyby++;
    this.zivoty = Math.max(0, this.zivoty - 1);
    this.kombo = 0;
    this.body = Math.max(0, this.body + HODNOTY.bodyChyba);
  }

  dalsiChod() {
    if (this.posledniChod) return;
    this.indexChodu++;
    this.naTaliri = { zelenina: 0, bilkovina: 0, priloha: 0 };
    this.hotoveTalire = 0;
    this.kousek = null;
    this.pauzaMs = HODNOTY.mezeraMs;
    this.posledni = null;
    this.kombo = 0;
    this.zivoty = Math.min(HODNOTY.zivoty, this.zivoty + HODNOTY.srdickoZaChod);
  }

  get hotovo(): boolean {
    return this.hotoveTalire >= this.chod.talire;
  }

  get vsechnoHotovo(): boolean {
    return this.posledniChod && this.hotovo;
  }

  get prohra(): boolean {
    return this.zivoty === 0;
  }

  get hotoveChody(): number {
    return this.indexChodu + (this.hotovo ? 1 : 0);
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
