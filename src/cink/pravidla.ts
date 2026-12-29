// Pravidla minihry Cink!: Tečka jde na trh s nákupním seznamem. Na třech stáncích se
// střídá zboží s cenou; ťukneš na stánek a koupíš. Co není na seznamu, je vyhozená útrata.
// Prohraješ, když dojde čas, nebo když už nemáš čím zaplatit zbytek seznamu.
// Kolo má tři chody: nákup (mince) → sezóna (z farmy levně, z dovozu draze) →
// směna (peníze nejsou, platí se úrodou ze záhonku).
// Je tu jen logika, žádné kreslení – proto se dá otestovat (testy/cink-pravidla.test.ts).
import type { Surovina } from "../suroviny";   // jen typ – suroviny.ts načítá Phaser, který testy nemají

/** Kolik kusů které suroviny je potřeba (nebo kolik jich je na záhonku) */
export type Recept = Partial<Record<Surovina, number>>;

/** Čím se platí: mincemi, nebo surovinou ze záhonku */
export type Platidlo = "mince" | Surovina;

/** Odkud zboží je: obyčejný stánek, farma (sezónní, levné), dovoz (zdaleka, drahé) */
export type Puvod = "trh" | "farma" | "dovoz";

interface Rozsah {
  od: number;
  do: number;
}

export interface Chod {
  nazev: "nakup" | "sezona" | "smena";
  seznam: Recept;
  /** Zboží, které na seznamu není */
  chytaky: readonly Surovina[];
  delka: number;                 // s
  /** Mince na začátku chodu (ve směně 0) */
  penize: number;
  /** Úroda ze záhonku, kterou se platí ve směně */
  zahonek: Recept;
  /** Jak dlouho zboží na stánku vydrží (ms) – během chodu se zkracuje */
  vydrzNabidky: Rozsah;
  /** Šance, že potřebné zboží bude z dovozu (jen v sezóně) */
  sanceNaDovoz: number;
}

export type NazevChodu = Chod["nazev"];

export const CHODY: readonly Chod[] = [
  {
    nazev: "nakup",
    seznam: { rajce: 2, mrkev: 2, syr: 1, vejce: 1 },
    chytaky: ["banan", "jahoda", "citron", "brokolice"],
    delka: 55,
    penize: 12,
    zahonek: {},
    vydrzNabidky: { od: 4200, do: 3000 },
    sanceNaDovoz: 0,
  },
  {
    // zvrat: stejné zboží je z farmy za 1 minci, nebo z dovozu za 3 – peněz je tak akorát
    nazev: "sezona",
    seznam: { jahoda: 3, jablko: 2, listy: 2 },
    chytaky: ["syr", "vejce", "brokolice"],
    delka: 55,
    penize: 11,
    zahonek: {},
    vydrzNabidky: { od: 3800, do: 2700 },
    sanceNaDovoz: 0.5,
  },
  {
    // finále: peníze nejsou, platí se mrkví a rajčaty ze záhonku
    nazev: "smena",
    seznam: { jahoda: 2, syr: 1, vejce: 2 },
    chytaky: ["banan", "citron", "brokolice", "listy"],
    delka: 55,
    penize: 0,
    zahonek: { mrkev: 5, rajce: 4 },
    vydrzNabidky: { od: 3500, do: 2400 },
    sanceNaDovoz: 0,
  },
];

export const HODNOTY = {
  pocetStanku: 3,
  cena: { od: 1, do: 2 },        // běžná cena (mince nebo kusy úrody)
  cenaFarma: 1,
  cenaDovoz: 3,
  sanceNaPotrebne: 0.55,         // jinak chyták (aspoň jeden stánek má vždycky něco potřebného)

  bodySpravne: 10,
  bonusFarma: 5,                 // za sezónní zboží z farmy
  bonusKombo: 5,
  komboOd: 3,
  bodyChyba: -5,
  bonusZaSekundu: 2,
  bonusZaUsetrene: 3,            // za každou minci nebo kus úrody, který zbyde
} as const;

export interface Nabidka {
  id: number;
  surovina: Surovina;
  cena: number;
  platidlo: Platidlo;
  puvod: Puvod;
  zbyvaMs: number;
}

export type DruhChyby = "nepatri" | "uzDost";
/** spravne / chyba (zaplaceno, ale zbytečně) / nemasNa (na tohle nemáš – nic se nestane) / nic (prázdný stánek) */
export type Vysledek = "spravne" | DruhChyby | "nemasNa" | "nic";

export class KoloCink {
  readonly chody: readonly Chod[];
  private indexChodu = 0;
  /** Co má Tečka u sebe: mince, případně úrodu ze záhonku */
  penezenka = new Map<Platidlo, number>();
  /** Zboží na stáncích (null = stánek je zrovna prázdný) */
  nabidky: (Nabidka | null)[] = [];
  private readonly koupeno = new Map<Surovina, number>();
  private dalsiId = 1;
  readonly chybyPodleDruhu: Record<DruhChyby, number> = { nepatri: 0, uzDost: 0 };
  /** Kolikrát Tečka koupila drahý dovoz (do tipu na konci) */
  dovozu = 0;
  body = 0;
  chyby = 0;
  kombo = 0;

  constructor(chody: readonly Chod[] = CHODY) {
    this.chody = chody;
    this.zacniChod();
  }

  get chod(): Chod {
    return this.chody[this.indexChodu];
  }

  get seznam(): Recept {
    return this.chod.seznam;
  }

  get cisloChodu(): number {
    return this.indexChodu + 1;
  }

  get posledniChod(): boolean {
    return this.indexChodu === this.chody.length - 1;
  }

  dalsiChod() {
    if (this.posledniChod) return;
    this.indexChodu++;
    this.zacniChod();
  }

  /** Nový chod: plná peněženka (nebo úroda ze záhonku), prázdný košík a prázdné stánky */
  private zacniChod() {
    this.penezenka = new Map();
    if (this.chod.penize > 0) this.penezenka.set("mince", this.chod.penize);
    for (const [surovina, kolik] of Object.entries(this.chod.zahonek) as [Surovina, number][]) {
      this.penezenka.set(surovina, kolik);
    }
    this.koupeno.clear();
    this.nabidky = Array.from({ length: HODNOTY.pocetStanku }, () => null);
    this.kombo = 0;
  }

  /** Kolik čeho má Tečka u sebe */
  mam(platidlo: Platidlo): number {
    return this.penezenka.get(platidlo) ?? 0;
  }

  /** Všechno, čím se dá platit, dohromady (mince + kusy úrody) */
  get celkemNaPlaceni(): number {
    let celkem = 0;
    for (const kolik of this.penezenka.values()) celkem += kolik;
    return celkem;
  }

  /** Ťuknutí na stánek: koupí, co na něm je (když na to Tečka má) */
  kup(stanek: number): Vysledek {
    const nabidka = this.nabidky[stanek];
    if (!nabidka) return "nic";
    if (this.mam(nabidka.platidlo) < nabidka.cena) return "nemasNa";

    this.penezenka.set(nabidka.platidlo, this.mam(nabidka.platidlo) - nabidka.cena);
    this.nabidky[stanek] = null;

    let vysledek: Vysledek;
    if (!(nabidka.surovina in this.seznam)) vysledek = "nepatri";
    else if (this.zbyva(nabidka.surovina) === 0) vysledek = "uzDost";
    else vysledek = "spravne";

    if (vysledek === "spravne") {
      this.koupeno.set(nabidka.surovina, this.vKosiku(nabidka.surovina) + 1);
      this.kombo++;
      if (nabidka.puvod === "dovoz") this.dovozu++;
      this.body += HODNOTY.bodySpravne
        + (nabidka.puvod === "farma" ? HODNOTY.bonusFarma : 0)
        + (this.kombo >= HODNOTY.komboOd ? HODNOTY.bonusKombo : 0);
    } else {
      this.chybyPodleDruhu[vysledek]++;
      this.chyby++;
      this.kombo = 0;
      this.body = Math.max(0, this.body + HODNOTY.bodyChyba);
    }
    return vysledek;
  }

  /**
   * Uběhl čas: staré zboží ze stánků zmizí a na prázdné stánky přijde nové.
   * Vrátí čísla stánků, kde se něco změnilo (scéna je překreslí).
   */
  obnovNabidky(deltaMs: number, uplynuloSekund: number, nahoda: () => number = Math.random): number[] {
    const zmenene: number[] = [];
    this.nabidky.forEach((nabidka, i) => {
      if (!nabidka) return;
      nabidka.zbyvaMs -= deltaMs;
      if (nabidka.zbyvaMs <= 0) { this.nabidky[i] = null; zmenene.push(i); }
    });
    this.nabidky.forEach((nabidka, i) => {
      if (nabidka) return;
      this.nabidky[i] = this.novaNabidka(uplynuloSekund, nahoda);
      if (!zmenene.includes(i)) zmenene.push(i);
    });
    return zmenene;
  }

  /** Nové zboží: když na žádném stánku není nic potřebného, tak určitě potřebné */
  private novaNabidka(uplynuloSekund: number, nahoda: () => number): Nabidka {
    const { chod } = this;
    const chybejici = this.chybejici();
    const potrebneLezi = this.nabidky.some((n) => n && this.zbyva(n.surovina) > 0);
    const potrebna = chybejici.length > 0 && (!potrebneLezi || nahoda() < HODNOTY.sanceNaPotrebne);
    const z = potrebna ? chybejici : [...chod.chytaky, ...this.hotove()];
    const surovina = z[Math.floor(nahoda() * z.length)];

    let puvod: Puvod = "trh";
    let cena = HODNOTY.cena.od + Math.floor(nahoda() * (HODNOTY.cena.do - HODNOTY.cena.od + 1));
    if (potrebna && chod.sanceNaDovoz > 0) {
      puvod = nahoda() < chod.sanceNaDovoz ? "dovoz" : "farma";
      cena = puvod === "dovoz" ? HODNOTY.cenaDovoz : HODNOTY.cenaFarma;
    }
    const vydrz = mezi(chod.vydrzNabidky, Math.min(1, uplynuloSekund / chod.delka));
    return { id: this.dalsiId++, surovina, cena, platidlo: this.cimPlatit(nahoda), puvod, zbyvaMs: vydrz };
  }

  /** Čím se za nové zboží platí: mincemi, ve směně některou úrodou, které ještě něco zbývá */
  private cimPlatit(nahoda: () => number): Platidlo {
    if (this.chod.penize > 0) return "mince";
    const uroda = [...this.penezenka.entries()].filter(([, kolik]) => kolik > 0).map(([co]) => co);
    const vse = Object.keys(this.chod.zahonek) as Surovina[];
    const z = uroda.length > 0 ? uroda : vse;
    return z[Math.floor(nahoda() * z.length)];
  }

  zbyva(surovina: Surovina): number {
    return Math.max(0, (this.seznam[surovina] ?? 0) - this.vKosiku(surovina));
  }

  /** Kolik už je v košíku */
  vKosiku(surovina: Surovina): number {
    return this.koupeno.get(surovina) ?? 0;
  }

  chybejici(): Surovina[] {
    return this.suroviny().filter((s) => this.zbyva(s) > 0);
  }

  hotove(): Surovina[] {
    return this.suroviny().filter((s) => this.zbyva(s) === 0);
  }

  suroviny(): Surovina[] {
    return Object.keys(this.seznam) as Surovina[];
  }

  /** Kolik kusů ze seznamu ještě chybí */
  get zbyvaKusu(): number {
    return this.chybejici().reduce((s, surovina) => s + this.zbyva(surovina), 0);
  }

  get hotovo(): boolean {
    return this.zbyvaKusu === 0;
  }

  get vsechnoHotovo(): boolean {
    return this.posledniChod && this.hotovo;
  }

  /** Nákup už nejde dokončit: i kdyby všechno stálo 1, nezbývá dost na zaplacení */
  get prohra(): boolean {
    return !this.hotovo && this.celkemNaPlaceni < this.zbyvaKusu * HODNOTY.cena.od;
  }

  get hotoveChody(): number {
    return this.indexChodu + (this.hotovo ? 1 : 0);
  }

  /** Konec chodu: body za ušetřené peníze (úrodu) a za zbylý čas */
  pripoctiBonus(zbyvaSekund: number) {
    this.body += zbyvaSekund * HODNOTY.bonusZaSekundu + this.celkemNaPlaceni * HODNOTY.bonusZaUsetrene;
  }

  hvezdy(): number {
    return Math.min(3, this.hotoveChody);
  }

  nejcastejsiChyba(): DruhChyby | null {
    const { nepatri, uzDost } = this.chybyPodleDruhu;
    if (nepatri === 0 && uzDost === 0) return null;
    return nepatri >= uzDost ? "nepatri" : "uzDost";
  }
}

function mezi(rozsah: Rozsah, kolik: number): number {
  return rozsah.od + (rozsah.do - rozsah.od) * kolik;
}
