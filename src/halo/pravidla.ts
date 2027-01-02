// Pravidla minihry Haló!: Tečka má bistro. K pultu chodí zákazníci (nebo volají) s objednávkou.
// Hráč nandá jídlo z regálu na podnos a podá ho zákazníkovi. Když podnos sedí s objednávkou,
// zákazník je spokojený; když ne, ztratí kus trpělivosti. Komu trpělivost dojde, odejde.
// Bez srdíček, hraje se na čas. Tři chody: snídaně (objednávky v obrázcích) → telefon
// (objednávka jen napsaná) → přání (zákazník chce třeba „zeleninu a bílkovinu“ a hráč vybere sám).
// Je tu jen logika, žádné kreslení – proto se dá otestovat (testy/halo-pravidla.test.ts).
import type { Surovina } from "../suroviny";
// s koncovkou .ts, aby to šlo načíst i v testech (Node bez Vite)
import { castJidla, type Cast } from "../krup/pravidla.ts";

export type { Cast };

interface Rozsah {
  od: number;
  do: number;
}

/** Jak zákazník říká, co chce */
export type Druh = "obrazky" | "telefon" | "prani";

export interface Chod {
  nazev: "snidane" | "telefon" | "prani";
  druh: Druh;
  regal: readonly Surovina[];  // šest jídel, ze kterých se nandává
  cil: number;                 // kolik zákazníků obsloužit
  delka: number;               // s
  trpelivost: number;          // ms, jak dlouho zákazník počká
  prichod: number;             // ms mezi příchody zákazníků
  polozek: Rozsah;             // kolik kousků jídla chce jeden zákazník
}

export type NazevChodu = Chod["nazev"];

export const CHODY: readonly Chod[] = [
  {
    // 1. chod: snídaně – objednávka je namalovaná, chodí se pomalu
    nazev: "snidane",
    druh: "obrazky",
    regal: ["vejce", "chleba", "syr", "rajce", "jablko", "banan"],
    cil: 6,
    delka: 60,
    trpelivost: 20000,
    prichod: 5000,
    polozek: { od: 1, do: 2 },
  },
  {
    // 2. chod: telefon – objednávka je jen napsaná, kousků je víc
    nazev: "telefon",
    druh: "telefon",
    regal: ["rajce", "mrkev", "listy", "syr", "kure", "testoviny"],
    cil: 7,
    delka: 70,
    trpelivost: 17000,
    prichod: 4500,
    polozek: { od: 2, do: 3 },
  },
  {
    // 3. chod: přání – zákazník řekne jen druh jídla (zelenina, bílkovina, příloha)
    nazev: "prani",
    druh: "prani",
    regal: ["brokolice", "jahoda", "vejce", "ryba", "ryze", "brambora"],
    cil: 8,
    delka: 75,
    trpelivost: 16000,
    prichod: 4000,
    polozek: { od: 2, do: 3 },
  },
];

export const HODNOTY = {
  mist: 3,                     // kolik zákazníků se vejde k pultu
  podnos: 4,                   // kolik kousků se vejde na podnos
  stejnychNejvic: 2,           // kolikrát nejvíc může být v objednávce stejná věc
  bodyZaObsluhu: 10,
  bonusZaTrpelivost: 10,       // navíc, když zákazník nečekal skoro vůbec
  srazkaZaChybu: 0.35,         // o kolik (podíl) trpělivosti přijde zákazník, když dostane špatný podnos
  bonusZaSekundu: 2,
} as const;

/** Co zákazník chce: konkrétní jídla, nebo jen druhy jídla */
export type Objednavka =
  | { druh: "jidla"; jidla: Partial<Record<Surovina, number>> }
  | { druh: "casti"; casti: Partial<Record<Cast, number>> };

export interface Zakaznik {
  id: number;
  objednavka: Objednavka;
  /** kolik ms ještě počká */
  zbyva: number;
}

export type DruhChyby = "spatne" | "odesel";

export type VysledekPridani = "pridano" | "plno";
export type VysledekObsluhy = "obslouzeno" | "spatne" | "prazdnyPodnos" | "nikdo";

/** Co se u pultu stalo samo od sebe */
export interface Udalost {
  misto: number;
  co: "prisel" | "odesel";
}

/** Kolik čeho je na podnosu – podle jídel, nebo podle druhů (u přání) */
function spocitej(objednavka: Objednavka, podnos: readonly Surovina[]): Map<string, number> {
  const pocty = new Map<string, number>();
  for (const jidlo of podnos) {
    const klic = objednavka.druh === "jidla" ? jidlo : castJidla(jidlo);
    pocty.set(klic, (pocty.get(klic) ?? 0) + 1);
  }
  return pocty;
}

function coChce(objednavka: Objednavka): Partial<Record<string, number>> {
  return objednavka.druh === "jidla" ? objednavka.jidla : objednavka.casti;
}

/** Sedí podnos s objednávkou? (na pořadí nezáleží) */
export function sedi(objednavka: Objednavka, podnos: readonly Surovina[]): boolean {
  const pocty = spocitej(objednavka, podnos);
  const chce = coChce(objednavka);
  const klice = new Set([...pocty.keys(), ...Object.keys(chce)]);
  for (const klic of klice) if ((pocty.get(klic) ?? 0) !== (chce[klic] ?? 0)) return false;
  return true;
}

/** Jedna položka objednávky: co (jídlo nebo druh), kolik chce, kolik už je na podnosu (nejvýš kolik chce) */
export interface PolozkaPrubehu {
  klic: string;
  chce: number;
  ma: number;
}

/** Co z objednávky už je na podnosu – aby se dalo v bublině odškrtávat */
export function prubeh(objednavka: Objednavka, podnos: readonly Surovina[]): PolozkaPrubehu[] {
  const pocty = spocitej(objednavka, podnos);
  return Object.entries(coChce(objednavka)).map(([klic, n]) => ({ klic, chce: n ?? 0, ma: Math.min(n ?? 0, pocty.get(klic) ?? 0) }));
}

/** Je na podnosu něco, co zákazník nechce (nebo víc, než chce)? */
export function maNavic(objednavka: Objednavka, podnos: readonly Surovina[]): boolean {
  const chce = coChce(objednavka);
  for (const [klic, n] of spocitej(objednavka, podnos)) if (n > (chce[klic] ?? 0)) return true;
  return false;
}

/** Kolik kousků objednávka má */
export function pocetKousku(objednavka: Objednavka): number {
  const pocty: Partial<Record<string, number>> = objednavka.druh === "jidla" ? objednavka.jidla : objednavka.casti;
  return Object.values(pocty).reduce<number>((soucet, n) => soucet + (n ?? 0), 0);
}

function vyber<T>(seznam: readonly T[], nahoda: () => number): T {
  return seznam[Math.min(seznam.length - 1, Math.floor(nahoda() * seznam.length))];
}

/** Náhodná objednávka pro chod (jen z toho, co je na regálu) */
export function novaObjednavka(chod: Chod, nahoda: () => number = Math.random): Objednavka {
  const { od, do: az } = chod.polozek;
  const kusu = od + Math.min(az - od, Math.floor(nahoda() * (az - od + 1)));
  const moznosti: string[] = chod.druh === "prani"
    ? [...new Set(chod.regal.map(castJidla))]
    : [...chod.regal];
  const pocty: Record<string, number> = {};
  for (let i = 0; i < kusu; i++) {
    const volne = moznosti.filter((m) => (pocty[m] ?? 0) < HODNOTY.stejnychNejvic);
    const co = vyber(volne, nahoda);
    pocty[co] = (pocty[co] ?? 0) + 1;
  }
  return chod.druh === "prani"
    ? { druh: "casti", casti: pocty as Partial<Record<Cast, number>> }
    : { druh: "jidla", jidla: pocty as Partial<Record<Surovina, number>> };
}

export class KoloHalo {
  readonly chody: readonly Chod[];
  private indexChodu = 0;
  mista: (Zakaznik | null)[] = Array.from({ length: HODNOTY.mist }, () => null);
  podnos: Surovina[] = [];
  obslouzeno = 0;
  body = 0;
  chyby = 0;
  readonly chybyPodleDruhu: Record<DruhChyby, number> = { spatne: 0, odesel: 0 };
  private odPrichodu: number;
  private dalsiId = 1;

  constructor(chody: readonly Chod[] = CHODY) {
    this.chody = chody;
    this.odPrichodu = this.chod.prichod;     // první zákazník přijde hned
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

  get cekajici(): number {
    return this.mista.filter((z) => z !== null).length;
  }

  /** Hráč vzal jídlo z regálu (index 0–5) a dal ho na podnos */
  pridej(indexRegalu: number): VysledekPridani {
    if (this.podnos.length >= HODNOTY.podnos) return "plno";
    this.podnos.push(this.chod.regal[indexRegalu]);
    return "pridano";
  }

  /** Vysype podnos. false = už byl prázdný */
  vysyp(): boolean {
    if (this.podnos.length === 0) return false;
    this.podnos = [];
    return true;
  }

  /** Hráč podal podnos zákazníkovi na místě 0–2 */
  obsluz(misto: number): VysledekObsluhy {
    const zakaznik = this.mista[misto];
    if (!zakaznik) return "nikdo";
    if (this.podnos.length === 0) return "prazdnyPodnos";
    const dobre = sedi(zakaznik.objednavka, this.podnos);
    this.podnos = [];
    if (!dobre) {
      zakaznik.zbyva -= this.chod.trpelivost * HODNOTY.srazkaZaChybu;
      this.chyby++;
      this.chybyPodleDruhu.spatne++;
      return "spatne";
    }
    const podil = Math.max(0, zakaznik.zbyva / this.chod.trpelivost);
    this.body += HODNOTY.bodyZaObsluhu + Math.round(HODNOTY.bonusZaTrpelivost * podil);
    this.obslouzeno++;
    this.mista[misto] = null;
    return "obslouzeno";
  }

  /** Běží čas: zákazníkům ubývá trpělivost, noví přicházejí */
  obnov(deltaMs: number, nahoda: () => number = Math.random): Udalost[] {
    const udalosti: Udalost[] = [];
    this.mista.forEach((zakaznik, misto) => {
      if (!zakaznik) return;
      zakaznik.zbyva -= deltaMs;
      if (zakaznik.zbyva > 0) return;
      this.mista[misto] = null;
      this.chyby++;
      this.chybyPodleDruhu.odesel++;
      udalosti.push({ misto, co: "odesel" });
    });
    this.odPrichodu += deltaMs;
    const volna = this.mista.flatMap((z, i) => (z === null ? [i] : []));
    const jesteChybi = this.chod.cil - this.obslouzeno - this.cekajici;
    if (this.odPrichodu >= this.chod.prichod && volna.length > 0 && jesteChybi > 0) {
      const misto = vyber(volna, nahoda);
      this.mista[misto] = { id: this.dalsiId++, objednavka: novaObjednavka(this.chod, nahoda), zbyva: this.chod.trpelivost };
      this.odPrichodu = 0;
      udalosti.push({ misto, co: "prisel" });
    }
    return udalosti;
  }

  /** Kolik trpělivosti zákazníkovi zbývá (0–1) */
  podilTrpelivosti(misto: number): number {
    const zakaznik = this.mista[misto];
    return zakaznik ? Math.max(0, Math.min(1, zakaznik.zbyva / this.chod.trpelivost)) : 0;
  }

  get hotovo(): boolean {
    return this.obslouzeno >= this.chod.cil;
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
    this.mista = Array.from({ length: HODNOTY.mist }, () => null);
    this.podnos = [];
    this.obslouzeno = 0;
    this.odPrichodu = this.chod.prichod;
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
