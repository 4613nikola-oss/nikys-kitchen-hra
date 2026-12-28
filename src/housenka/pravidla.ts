// Pravidla minihry Mňam!: Tečka se kutálí po kuchyňském ubruse (mřížka políček) a jí
// suroviny z receptu. Každá snězená se jí připojí za záda jako vagónek – housenka roste.
// Když se Tečka kousne do vlastního ocasu, přijde o srdíčko a ocas za kousnutím upadne.
// Zkažené a nepatřící jídlo stojí srdíčko. Z okraje ubrusu Tečka vyjede na druhé straně.
// Je tu jen logika, žádné kreslení – proto se dá otestovat (testy/housenka-pravidla.test.ts).
import type { Surovina } from "../suroviny";

/** Kolik kusů které suroviny recept potřebuje */
export type Recept = Partial<Record<Surovina, number>>;

/** Recept: smoothie (10 surovin; listy = špenát) */
export const SMOOTHIE: Recept = { jahoda: 3, banan: 3, jablko: 2, listy: 2 };

/** Suroviny, které do smoothie nepatří */
export const CHYTAKY: readonly Surovina[] = ["rajce", "mrkev", "brokolice", "syr", "vejce"];

/** Všechna čísla, která ovlivňují obtížnost, na jednom místě */
export const HODNOTY = {
  delkaKola: 90,               // s
  zivoty: 3,
  pole: { sloupce: 12, radky: 12 },

  bodySpravne: 10,
  bonusKombo: 5,               // navíc za každou správnou od třetí v řadě
  komboOd: 3,
  bodyChyba: -5,
  bonusZaSekundu: 2,           // za ušetřený čas při dokončení

  krok: { od: 240, do: 130 },  // ms na jedno políčko – během kola zrychluje
  pocetJidel: 3,               // kolik jídel leží na ubruse najednou
  zivotnostJidla: { od: 8000, do: 5000 },  // ms, pak jídlo zmizí a objeví se jinde
  sanceNaPotrebnou: 0.4,       // jinak chyták (jedno potřebné je na ubruse vždycky)
  kazeniOdSekundy: 10,
  sanceNaZkazenou: { od: 0.15, do: 0.3 },

  hvezdy: { triMinCasu: 15 },  // 3 hvězdy = bez chyby a aspoň 15 s v záloze; 2 = max. 1 chyba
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
  zbyvaMs: number;
}

/** Druhy chyb – na konci kola se hráči ukáže, které dělal nejčastěji */
export type DruhChyby = "kousnuti" | "uzDost" | "nepatri" | "zkazene";
export type Vysledek = "spravne" | Exclude<DruhChyby, "kousnuti">;

/** Co se stalo během jednoho kroku (podle toho scéna kreslí a ukazuje efekty) */
export type Udalost =
  | { druh: "snedla"; jidlo: Jidlo; vysledek: Vysledek }
  | { druh: "kousla"; odpadlo: Surovina[] };

const stejne = (a: Bod, b: Bod) => a.x === b.x && a.y === b.y;

export class KoloHousenky {
  readonly recept: Recept;
  /** Tečka a za ní vagónky: [0] = Tečka (hlava), dál tělo */
  telo: Bod[];
  /** Co veze který vagónek (vagonky[i] patří k telo[i + 1]) */
  vagonky: Surovina[] = [];
  smer: Smer = "vpravo";
  private dalsiSmer: Smer = "vpravo";
  jidla: Jidlo[] = [];
  private dalsiId = 1;
  private readonly snezeno = new Map<Surovina, number>();
  readonly chybyPodleDruhu: Record<DruhChyby, number> = { kousnuti: 0, uzDost: 0, nepatri: 0, zkazene: 0 };
  body = 0;
  chyby = 0;
  zivoty: number = HODNOTY.zivoty;
  kombo = 0;

  constructor(recept: Recept) {
    this.recept = recept;
    const { sloupce, radky } = HODNOTY.pole;
    this.telo = [{ x: Math.floor(sloupce / 2), y: Math.floor(radky / 2) }];
  }

  /** Hráč chce zatočit; otočit se rovnou dozadu nejde (kousla by se) */
  zatoc(smer: Smer) {
    if (smer !== OPACNY[this.smer]) this.dalsiSmer = smer;
  }

  /** Tečka se posune o políčko. Vrátí, co se stalo (snědla, kousla se). */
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
      this.body += HODNOTY.bodySpravne + (this.kombo >= HODNOTY.komboOd ? HODNOTY.bonusKombo : 0);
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
      const jidlo = { id: this.dalsiId++, bod, ...this.coPolozit(uplynuloSekund, nahoda), zbyvaMs: mezi(HODNOTY.zivotnostJidla, postup(uplynuloSekund)) };
      this.jidla.push(jidlo);
      pribyla.push(jidlo);
    }
    return { zmizela, pribyla };
  }

  /** Co položit na ubrus: když tam není nic potřebného (a čerstvého), tak určitě potřebnou surovinu */
  private coPolozit(uplynuloSekund: number, nahoda: () => number): { surovina: Surovina; zkazena: boolean } {
    const chybejici = this.chybejici();
    const potrebnaLezi = this.jidla.some((j) => !j.zkazena && this.zbyva(j.surovina) > 0);
    if (!potrebnaLezi && chybejici.length > 0) {
      return { surovina: chybejici[Math.floor(nahoda() * chybejici.length)], zkazena: false };
    }
    const potrebna = chybejici.length > 0 && nahoda() < HODNOTY.sanceNaPotrebnou;
    const z = potrebna ? chybejici : [...CHYTAKY, ...this.hotove()];
    const surovina = z[Math.floor(nahoda() * z.length)];
    const sance = mezi(HODNOTY.sanceNaZkazenou, postup(uplynuloSekund));
    const zkazena = uplynuloSekund >= HODNOTY.kazeniOdSekundy && nahoda() < sance;
    return { surovina, zkazena };
  }

  /** Náhodné políčko, kde není Tečka, vagónek ani jiné jídlo – a ne těsně před Tečkou */
  private volnePolicko(nahoda: () => number): Bod | null {
    const { sloupce, radky } = HODNOTY.pole;
    const hlava = this.telo[0];
    const volna: Bod[] = [];
    for (let y = 0; y < radky; y++) {
      for (let x = 0; x < sloupce; x++) {
        const bod = { x, y };
        const blizko = Math.abs(x - hlava.x) + Math.abs(y - hlava.y) < 3;
        if (blizko || this.telo.some((b) => stejne(b, bod)) || this.jidla.some((j) => stejne(j.bod, bod))) continue;
        volna.push(bod);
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

  get hotovo(): boolean {
    return this.chybejici().length === 0;
  }

  get prohra(): boolean {
    return this.zivoty === 0;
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

  /** 0 až 3 hvězdy; nedokončené smoothie = 0 */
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

/** Kolik ms trvá jeden krok o políčko – během kola se zkracuje */
export function delkaKroku(uplynuloSekund: number): number {
  return mezi(HODNOTY.krok, postup(uplynuloSekund));
}
