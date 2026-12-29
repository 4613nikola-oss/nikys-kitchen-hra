// Pravidla minihry Mňam!: Tečka se kutálí po kuchyňském ubruse (mřížka políček) a jí
// suroviny z receptu. Každá snězená se jí připojí za záda jako vagónek – housenka roste.
// Když se Tečka kousne do vlastního ocasu, přijde o srdíčko a ocas za kousnutím upadne.
// Zkažené a nepatřící jídlo stojí srdíčko. Z okraje ubrusu Tečka vyjede na druhé straně.
// Kolo má tři chody: ovocné smoothie → salát se slánkami (do slánky nenaraz, kýchneš) →
// zelené smoothie na rychlost se zlatými surovinami.
// Je tu jen logika, žádné kreslení – proto se dá otestovat (testy/housenka-pravidla.test.ts).
import type { Surovina } from "../suroviny";

/** Kolik kusů které suroviny recept potřebuje */
export type Recept = Partial<Record<Surovina, number>>;

/** Rozsah hodnoty od začátku do konce chodu */
interface Rozsah {
  od: number;
  do: number;
}

/** Jeden chod hry */
export interface Chod {
  nazev: "ovocneSmoothie" | "salat" | "zeleneSmoothie";
  recept: Recept;
  /** Suroviny, které do receptu nepatří */
  chytaky: readonly Surovina[];
  delka: number;               // s
  krok: Rozsah;                // ms na jedno políčko – během chodu zrychluje
  zivotnostJidla: Rozsah;      // ms, pak jídlo zmizí a objeví se jinde
  kazeniOdSekundy: number;
  sanceNaZkazenou: Rozsah;
  /** Kolik slánek stojí na ubruse (překážky) */
  pocetSlanek: number;
  /** Šance, že potřebná surovina bude zlatá (bonus navíc) */
  sanceNaZlatou: number;
}

export type NazevChodu = Chod["nazev"];

/** Tři chody jednoho kola – každý rychlejší a s něčím novým */
export const CHODY: readonly Chod[] = [
  {
    nazev: "ovocneSmoothie",
    recept: { jahoda: 3, banan: 3, jablko: 2, citron: 1 },
    chytaky: ["rajce", "mrkev", "brokolice", "syr", "vejce"],
    delka: 50,
    krok: { od: 230, do: 180 },
    zivotnostJidla: { od: 8000, do: 6500 },
    kazeniOdSekundy: 12,
    sanceNaZkazenou: { od: 0.1, do: 0.2 },
    pocetSlanek: 0,
    sanceNaZlatou: 0,
  },
  {
    // zvrat: na ubruse stojí slánky – kdo do nich vrazí, kýchne a přijde o srdíčko
    nazev: "salat",
    recept: { rajce: 3, mrkev: 2, listy: 3, syr: 1 },
    chytaky: ["jahoda", "banan", "jablko", "citron", "vejce"],
    delka: 50,
    krok: { od: 200, do: 160 },
    zivotnostJidla: { od: 7000, do: 5500 },
    kazeniOdSekundy: 6,
    sanceNaZkazenou: { od: 0.15, do: 0.25 },
    pocetSlanek: 6,
    sanceNaZlatou: 0,
  },
  {
    // finále: rychle, pár slánek a zlaté suroviny
    nazev: "zeleneSmoothie",
    recept: { banan: 3, listy: 3, jablko: 3, citron: 1 },
    chytaky: ["rajce", "mrkev", "brokolice", "syr", "vejce", "jahoda"],
    delka: 50,
    krok: { od: 170, do: 120 },
    zivotnostJidla: { od: 6000, do: 4500 },
    kazeniOdSekundy: 0,
    sanceNaZkazenou: { od: 0.2, do: 0.3 },
    pocetSlanek: 3,
    sanceNaZlatou: 0.15,
  },
];

/** Všechna čísla, která platí pro celou hru, na jednom místě */
export const HODNOTY = {
  zivoty: 3,
  srdickoZaChod: 1,            // za hotový chod se vrátí jedno srdíčko (víc než 3 jich nebude)
  pole: { sloupce: 12, radky: 12 },

  bodySpravne: 10,
  bonusKombo: 5,               // navíc za každou správnou od třetí v řadě
  komboOd: 3,
  bonusZlata: 25,              // navíc za zlatou surovinu
  bodyChyba: -5,
  bonusZaSekundu: 2,           // za ušetřený čas při dokončení chodu

  pocetJidel: 3,               // kolik jídel leží na ubruse najednou
  sanceNaPotrebnou: 0.4,       // jinak chyták (jedno potřebné je na ubruse vždycky)
  odstupOdTecky: 3,            // jídlo ani slánka se neobjeví blíž k Tečce (políčka)
} as const;

export type Smer = "nahoru" | "dolu" | "vlevo" | "vpravo";
export interface Bod { x: number; y: number }

const POSUN: Record<Smer, Bod> = { nahoru: { x: 0, y: -1 }, dolu: { x: 0, y: 1 }, vlevo: { x: -1, y: 0 }, vpravo: { x: 1, y: 0 } };
const OPACNY: Record<Smer, Smer> = { nahoru: "dolu", dolu: "nahoru", vlevo: "vpravo", vpravo: "vlevo" };

/** Jídlo ležící na ubruse */
export interface Jidlo {
  id: number;
  bod: Bod;
  surovina: Surovina;
  zkazena: boolean;
  zlata: boolean;
  zbyvaMs: number;
}

/** Druhy chyb – na konci kola se hráči ukáže, které dělal nejčastěji */
export type DruhChyby = "kousnuti" | "slanka" | "uzDost" | "nepatri" | "zkazene";
export type Vysledek = "spravne" | Exclude<DruhChyby, "kousnuti" | "slanka">;

/** Co se stalo během jednoho kroku (podle toho scéna kreslí a ukazuje efekty) */
export type Udalost =
  | { druh: "snedla"; jidlo: Jidlo; vysledek: Vysledek }
  | { druh: "kousla"; odpadlo: Surovina[] }
  | { druh: "slanka"; bod: Bod };

const stejne = (a: Bod, b: Bod) => a.x === b.x && a.y === b.y;

function startTecky(): Bod {
  const { sloupce, radky } = HODNOTY.pole;
  return { x: Math.floor(sloupce / 2), y: Math.floor(radky / 2) };
}

export class KoloHousenky {
  readonly chody: readonly Chod[];
  private indexChodu = 0;
  /** Tečka a za ní vagónky: [0] = Tečka (hlava), dál tělo */
  telo: Bod[] = [startTecky()];
  /** Co veze který vagónek (vagonky[i] patří k telo[i + 1]) */
  vagonky: Surovina[] = [];
  smer: Smer = "vpravo";
  private dalsiSmer: Smer = "vpravo";
  jidla: Jidlo[] = [];
  /** Slánky na ubruse – překážky */
  slanky: Bod[] = [];
  private dalsiId = 1;
  private readonly snezeno = new Map<Surovina, number>();
  readonly chybyPodleDruhu: Record<DruhChyby, number> = { kousnuti: 0, slanka: 0, uzDost: 0, nepatri: 0, zkazene: 0 };
  body = 0;
  chyby = 0;
  zivoty: number = HODNOTY.zivoty;
  kombo = 0;

  constructor(chody: readonly Chod[] = CHODY, nahoda: () => number = Math.random) {
    this.chody = chody;
    this.rozestavSlanky(nahoda);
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

  /** Další chod: Tečka zase sama uprostřed, prázdný ubrus, nové slánky, jedno srdíčko zpátky */
  dalsiChod(nahoda: () => number = Math.random) {
    if (this.posledniChod) return;
    this.indexChodu++;
    this.snezeno.clear();
    this.telo = [startTecky()];
    this.vagonky = [];
    this.jidla = [];
    this.smer = "vpravo";
    this.dalsiSmer = "vpravo";
    this.kombo = 0;
    this.zivoty = Math.min(HODNOTY.zivoty, this.zivoty + HODNOTY.srdickoZaChod);
    this.rozestavSlanky(nahoda);
  }

  /** Hráč chce zatočit; otočit se rovnou dozadu nejde (kousla by se) */
  zatoc(smer: Smer) {
    if (smer !== OPACNY[this.smer]) this.dalsiSmer = smer;
  }

  /** Tečka se posune o políčko. Vrátí, co se stalo (snědla, kousla se, vrazila do slánky). */
  krok(): Udalost[] {
    this.smer = this.dalsiSmer;
    const { sloupce, radky } = HODNOTY.pole;
    const hlava = this.telo[0];
    const posun = POSUN[this.smer];
    // z okraje ubrusu vyjede na druhé straně
    const nova = { x: (hlava.x + posun.x + sloupce) % sloupce, y: (hlava.y + posun.y + radky) % radky };
    const udalosti: Udalost[] = [];

    const jidlo = this.jidla.find((j) => stejne(j.bod, nova));
    let roste = false;
    if (jidlo) {
      this.jidla = this.jidla.filter((j) => j !== jidlo);
      const vysledek = this.snez(jidlo);
      roste = vysledek === "spravne";
      udalosti.push({ druh: "snedla", jidlo, vysledek });
    }

    this.telo.unshift(nova);
    if (roste && jidlo) this.vagonky.unshift(jidlo.surovina);
    else this.telo.pop();
    // vagónky se posouvají s tělem: první vagónek je hned za Tečkou
    this.vagonky = this.vagonky.slice(0, this.telo.length - 1);

    // vrazila do slánky? kýchne, slánka odletí a stojí to srdíčko
    const slanka = this.slanky.find((b) => stejne(b, nova));
    if (slanka) {
      this.slanky = this.slanky.filter((b) => b !== slanka);
      this.chyba("slanka");
      udalosti.push({ druh: "slanka", bod: slanka });
    }

    // kousla se do ocasu? (do políčka, kde je teď některý vagónek)
    const kousnuti = this.telo.findIndex((b, i) => i > 0 && stejne(b, nova));
    if (kousnuti > 0) {
      const odpadlo = this.vagonky.slice(kousnuti - 1);
      this.telo = this.telo.slice(0, kousnuti);
      this.vagonky = this.vagonky.slice(0, kousnuti - 1);
      this.chyba("kousnuti");
      udalosti.push({ druh: "kousla", odpadlo });
    }
    return udalosti;
  }

  private snez(jidlo: Jidlo): Vysledek {
    let vysledek: Vysledek;
    if (jidlo.zkazena) vysledek = "zkazene";
    else if (!(jidlo.surovina in this.recept)) vysledek = "nepatri";
    else if (this.zbyva(jidlo.surovina) === 0) vysledek = "uzDost";
    else vysledek = "spravne";

    if (vysledek === "spravne") {
      this.snezeno.set(jidlo.surovina, this.mame(jidlo.surovina) + 1);
      this.kombo++;
      this.body += HODNOTY.bodySpravne
        + (this.kombo >= HODNOTY.komboOd ? HODNOTY.bonusKombo : 0)
        + (jidlo.zlata ? HODNOTY.bonusZlata : 0);
    } else {
      this.chyba(vysledek);
    }
    return vysledek;
  }

  /** −1 život, kombo končí */
  private chyba(druh: DruhChyby) {
    this.chybyPodleDruhu[druh]++;
    this.chyby++;
    this.zivoty = Math.max(0, this.zivoty - 1);
    this.kombo = 0;
    this.body = Math.max(0, this.body + HODNOTY.bodyChyba);
  }

  /**
   * Uběhl čas: staré jídlo zmizí a doplní se nové na volná políčka.
   * Vrátí jídla, která zmizela, a ta, která přibyla (scéna je smaže / nakreslí).
   */
  obnovJidla(deltaMs: number, uplynuloSekund: number, nahoda: () => number = Math.random): { zmizela: Jidlo[]; pribyla: Jidlo[] } {
    for (const j of this.jidla) j.zbyvaMs -= deltaMs;
    const zmizela = this.jidla.filter((j) => j.zbyvaMs <= 0);
    this.jidla = this.jidla.filter((j) => j.zbyvaMs > 0);

    const pribyla: Jidlo[] = [];
    while (this.jidla.length < HODNOTY.pocetJidel) {
      const bod = this.volnePolicko(nahoda);
      if (!bod) break;
      const zivotnost = mezi(this.chod.zivotnostJidla, postup(this.chod, uplynuloSekund));
      const jidlo = { id: this.dalsiId++, bod, ...this.coPolozit(uplynuloSekund, nahoda), zbyvaMs: zivotnost };
      this.jidla.push(jidlo);
      pribyla.push(jidlo);
    }
    return { zmizela, pribyla };
  }

  /** Co položit na ubrus: když tam není nic potřebného (a čerstvého), tak určitě potřebnou surovinu */
  private coPolozit(uplynuloSekund: number, nahoda: () => number): { surovina: Surovina; zkazena: boolean; zlata: boolean } {
    const { chod } = this;
    const chybejici = this.chybejici();
    const zlata = () => chod.sanceNaZlatou > 0 && nahoda() < chod.sanceNaZlatou;
    const potrebnaLezi = this.jidla.some((j) => !j.zkazena && this.zbyva(j.surovina) > 0);
    if (!potrebnaLezi && chybejici.length > 0) {
      return { surovina: chybejici[Math.floor(nahoda() * chybejici.length)], zkazena: false, zlata: zlata() };
    }
    const potrebna = chybejici.length > 0 && nahoda() < HODNOTY.sanceNaPotrebnou;
    const z = potrebna ? chybejici : [...chod.chytaky, ...this.hotove()];
    const surovina = z[Math.floor(nahoda() * z.length)];
    const sance = mezi(chod.sanceNaZkazenou, postup(chod, uplynuloSekund));
    const zkazena = uplynuloSekund >= chod.kazeniOdSekundy && nahoda() < sance;
    return { surovina, zkazena, zlata: potrebna && !zkazena && zlata() };
  }

  /** Rozestaví slánky chodu na náhodná volná políčka */
  private rozestavSlanky(nahoda: () => number) {
    this.slanky = [];
    for (let i = 0; i < this.chod.pocetSlanek; i++) {
      const bod = this.volnePolicko(nahoda);
      if (bod) this.slanky.push(bod);
    }
  }

  /** Náhodné políčko, kde není Tečka, vagónek, jídlo ani slánka – a ne blízko Tečky */
  private volnePolicko(nahoda: () => number): Bod | null {
    const { sloupce, radky } = HODNOTY.pole;
    const hlava = this.telo[0];
    const volna: Bod[] = [];
    for (let y = 0; y < radky; y++) {
      for (let x = 0; x < sloupce; x++) {
        const bod = { x, y };
        const blizko = Math.abs(x - hlava.x) + Math.abs(y - hlava.y) < HODNOTY.odstupOdTecky;
        const obsazeno = this.telo.some((b) => stejne(b, bod))
          || this.jidla.some((j) => stejne(j.bod, bod))
          || this.slanky.some((b) => stejne(b, bod));
        if (!blizko && !obsazeno) volna.push(bod);
      }
    }
    return volna.length > 0 ? volna[Math.floor(nahoda() * volna.length)] : null;
  }

  zbyva(surovina: Surovina): number {
    return Math.max(0, (this.recept[surovina] ?? 0) - this.mame(surovina));
  }

  mame(surovina: Surovina): number {
    return this.snezeno.get(surovina) ?? 0;
  }

  chybejici(): Surovina[] {
    return this.suroviny().filter((s) => this.zbyva(s) > 0);
  }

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

/** Kolik ms trvá jeden krok o políčko – během chodu se zkracuje */
export function delkaKroku(chod: Chod, uplynuloSekund: number): number {
  return mezi(chod.krok, postup(chod, uplynuloSekund));
}
