// Pravidla minihry Fakt?!: Tečka ukáže kartu s výrokem o jídle a hráč řekne, jestli je to
// pravda, nebo nepravda. Po odpovědi se dozví, jak to je. Bez srdíček (kdo fakt nezná, nemá být
// trestaný) – špatně zodpovězená karta se ale vrátí později, takže se to hráč naučí.
// Hra má tři chody: ze zahrady → mýty → bleskovka (na kartu jen pár sekund).
// Je tu jen logika, žádné kreslení – proto se dá otestovat (testy/fakt-pravidla.test.ts).
// Texty výroků a vysvětlení jsou v src/texty/*.json (fakt.vyroky), tady je jen, co je pravda.
import type { Surovina } from "../suroviny";

/** Jeden výrok: jestli je pravdivý a jaký obrázek k němu patří (když nějaký máme) */
export interface Vyrok {
  id: IdVyroku;
  pravda: boolean;
  obrazek?: Surovina;
}

export const VYROKY = {
  mrkevPodZemi: { pravda: true, obrazek: "mrkev" },
  bananStrom: { pravda: false, obrazek: "banan" },
  rajceOvoce: { pravda: true, obrazek: "rajce" },
  jahodaSeminka: { pravda: true, obrazek: "jahoda" },
  brokolicePoupata: { pravda: true, obrazek: "brokolice" },
  citronSladky: { pravda: false, obrazek: "citron" },
  hnedaVejce: { pravda: false, obrazek: "vejce" },
  syrMleko: { pravda: true, obrazek: "syr" },
  jablkoPlave: { pravda: true, obrazek: "jablko" },
  mrazenaZelenina: { pravda: false, obrazek: "brokolice" },
  tukySpatne: { pravda: false },
  fazoleBilkoviny: { pravda: true, obrazek: "fazole" },
  mrkevTma: { pravda: false, obrazek: "mrkev" },
  hnedyCukr: { pravda: false },
  ovoceVecer: { pravda: false, obrazek: "jablko" },
  salatVoda: { pravda: true, obrazek: "listy" },
  celozrnne: { pravda: true, obrazek: "chleba" },
  bananDraslik: { pravda: true, obrazek: "banan" },
  citronPaprika: { pravda: false, obrazek: "citron" },
  kureBilkoviny: { pravda: true, obrazek: "kure" },
  medNezkazi: { pravda: true },
  testovinyVejce: { pravda: false, obrazek: "testoviny" },
  bramboraKoren: { pravda: false, obrazek: "brambora" },
  ryzeVoda: { pravda: true, obrazek: "ryze" },
  bananBobule: { pravda: true, obrazek: "banan" },
} as const satisfies Record<string, { pravda: boolean; obrazek?: Surovina }>;

export type IdVyroku = keyof typeof VYROKY;

export function vyrok(id: IdVyroku): Vyrok {
  return { id, ...VYROKY[id] };
}

export interface Chod {
  nazev: "zahrada" | "myty" | "bleskovka";
  vyroky: readonly IdVyroku[];
  /** kolik správných odpovědí je potřeba */
  cil: number;
  delka: number;                     // s
  /** na kartu je jen omezený čas (ms), jinak null */
  casNaKartu: number | null;
}

export type NazevChodu = Chod["nazev"];

export const CHODY: readonly Chod[] = [
  {
    // 1. chod: jednoduché věci o tom, jak jídlo roste
    nazev: "zahrada",
    vyroky: ["mrkevPodZemi", "bananStrom", "rajceOvoce", "jahodaSeminka", "brokolicePoupata", "citronSladky", "hnedaVejce", "syrMleko", "jablkoPlave"],
    cil: 6,
    delka: 70,
    casNaKartu: null,
  },
  {
    // 2. chod: mýty, které se o jídle říkají
    nazev: "myty",
    vyroky: ["mrazenaZelenina", "tukySpatne", "fazoleBilkoviny", "mrkevTma", "hnedyCukr", "ovoceVecer", "salatVoda", "celozrnne"],
    cil: 6,
    delka: 70,
    casNaKartu: null,
  },
  {
    // 3. chod: bleskovka – nové výroky a na každou kartu jen pár sekund
    nazev: "bleskovka",
    vyroky: ["bananDraslik", "citronPaprika", "kureBilkoviny", "medNezkazi", "testovinyVejce", "bramboraKoren", "ryzeVoda", "bananBobule"],
    cil: 7,
    delka: 60,
    casNaKartu: 6000,
  },
];

export const HODNOTY = {
  bodySpravne: 10,
  bonusKombo: 5,
  komboOd: 3,
  bonusZaSekundu: 2,
  bonusZaRychlost: 5,          // v bleskovce za odpověď v první polovině času na kartu
} as const;

export type DruhChyby = "spatne" | "pozde";
export type Vysledek = "spravne" | DruhChyby | "nic";

export class KoloFakt {
  readonly chody: readonly Chod[];
  private indexChodu = 0;
  private balicek: Vyrok[] = [];
  private readonly nahoda: () => number;
  karta: Vyrok | null = null;
  /** poslední ukázaná karta (zůstává i po odpovědi) – ať nepřijde dvakrát po sobě */
  private posledni: IdVyroku | null = null;
  /** kolik ms má aktuální karta ještě čas (jen v bleskovce) */
  zbyvaNaKartu = 0;
  spravne = 0;
  readonly chybyPodleDruhu: Record<DruhChyby, number> = { spatne: 0, pozde: 0 };
  body = 0;
  chyby = 0;
  kombo = 0;

  constructor(chody: readonly Chod[] = CHODY, nahoda: () => number = Math.random) {
    this.chody = chody;
    this.nahoda = nahoda;
    this.balicek = this.zamichany();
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

  /** Vezme další kartu z balíčku (když dojde, zamíchá se znovu celý chod) */
  dalsiKarta(): Vyrok {
    if (this.balicek.length === 0) this.balicek = this.zamichany(this.posledni ?? undefined);
    // vrácená špatná karta může v balíčku ležet hned na začátku – pak ji posuneme o jednu dál
    if (this.balicek.length > 1 && this.balicek[0].id === this.posledni) this.balicek.splice(1, 0, this.balicek.shift()!);
    this.karta = this.balicek.shift()!;
    this.posledni = this.karta.id;
    this.zbyvaNaKartu = this.chod.casNaKartu ?? 0;
    return this.karta;
  }

  /** Hráč odpověděl pravda (true) nebo nepravda (false) */
  odpovez(pravda: boolean): Vysledek {
    const karta = this.karta;
    if (!karta || this.hotovo) return "nic";
    this.karta = null;
    if (karta.pravda === pravda) {
      this.spravne++;
      this.kombo++;
      const casNaKartu = this.chod.casNaKartu;
      const rychle = casNaKartu !== null && this.zbyvaNaKartu > casNaKartu / 2;
      this.body += HODNOTY.bodySpravne
        + (this.kombo >= HODNOTY.komboOd ? HODNOTY.bonusKombo : 0)
        + (rychle ? HODNOTY.bonusZaRychlost : 0);
      return "spravne";
    }
    this.chyba("spatne", karta);
    return "spatne";
  }

  /** Běží čas na kartu (jen v bleskovce). Vrátí true, když čas došel – karta propadla. */
  odpocitej(deltaMs: number): boolean {
    if (!this.karta || this.chod.casNaKartu === null) return false;
    this.zbyvaNaKartu -= deltaMs;
    if (this.zbyvaNaKartu > 0) return false;
    const karta = this.karta;
    this.karta = null;
    this.chyba("pozde", karta);
    return true;
  }

  /** Špatná odpověď nic nebere, jen kombo; karta se vrátí do balíčku, ať se fakt naučí */
  private chyba(druh: DruhChyby, karta: Vyrok) {
    this.chybyPodleDruhu[druh]++;
    this.chyby++;
    this.kombo = 0;
    const kam = Math.min(this.balicek.length, 2 + Math.floor(this.nahoda() * 3));   // za 2–4 karty
    this.balicek.splice(kam, 0, karta);
  }

  private zamichany(nePrvni?: IdVyroku): Vyrok[] {
    const karty = this.chod.vyroky.map(vyrok);
    for (let i = karty.length - 1; i > 0; i--) {
      const j = Math.floor(this.nahoda() * (i + 1));
      [karty[i], karty[j]] = [karty[j], karty[i]];
    }
    // stejná karta nemá přijít dvakrát po sobě
    if (nePrvni && karty.length > 1 && karty[0].id === nePrvni) karty.push(karty.shift()!);
    return karty;
  }

  dalsiChod() {
    if (this.posledniChod) return;
    this.indexChodu++;
    this.spravne = 0;
    this.kombo = 0;
    this.karta = null;
    this.posledni = null;
    this.balicek = this.zamichany();
  }

  get hotovo(): boolean {
    return this.spravne >= this.chod.cil;
  }

  get vsechnoHotovo(): boolean {
    return this.posledniChod && this.hotovo;
  }

  get hotoveChody(): number {
    return this.indexChodu + (this.hotovo ? 1 : 0);
  }

  nejcastejsiChyba(): DruhChyby | null {
    const { spatne, pozde } = this.chybyPodleDruhu;
    if (spatne === 0 && pozde === 0) return null;
    return pozde > spatne ? "pozde" : "spatne";
  }

  pripoctiBonus(zbyvaSekund: number) {
    this.body += zbyvaSekund * HODNOTY.bonusZaSekundu;
  }

  hvezdy(): number {
    return Math.min(3, this.hotoveChody);
  }
}
