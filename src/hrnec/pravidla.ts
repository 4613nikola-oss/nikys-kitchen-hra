// Pravidla minihry Hrnec: co se počítá jako správně, kolik je bodů a hvězd.
// Je tu jen logika, žádné kreslení – proto se dá otestovat (testy/hrnec-pravidla.test.ts)
// a později na ní zkoušet, jestli je hra moc lehká nebo těžká.
import type { Surovina } from "../suroviny";

/** Kolik kusů které suroviny recept potřebuje */
export type Recept = Partial<Record<Surovina, number>>;

/** První recept: zeleninová polévka */
export const ZELENINOVA_POLEVKA: Recept = { rajce: 3, mrkev: 2, brokolice: 2 };

/** Suroviny, které do polévky nepatří (objevují se na polici jako chyták) */
export const CHYTAKY: readonly Surovina[] = ["jahoda", "banan", "jablko"];

/** Všechna čísla, která ovlivňují obtížnost, na jednom místě */
export const HODNOTY = {
  delkaKola: 60,            // s
  bodySpravne: 10,
  bodySpatne: -5,
  bodyZkazene: -10,
  bonusZaSekundu: 1,        // za každou ušetřenou sekundu při dovaření
  pastiOdSekundy: 10,       // prvních 10 s nic zkaženého (ať se hráč rozkouká)
  sanceNaZkazenou: 0.2,
  sanceNaPotrebnou: 0.6,    // jinak přijde chyták
  naPolici: { od: 4000, do: 7000 },  // ms, pak surovina zmizí a přijde jiná (police se nezasekne)
  pauzaPredDoplnenim: 450,           // ms mezi odebráním a novou surovinou
  hvezdy: { triMaxChyb: 0, triMinCasu: 20, dveMaxChyb: 2 },
} as const;

/** Co se stalo, když hráč hodil surovinu do hrnce */
export type Vysledek = "spravne" | "uzDost" | "nepatri" | "zkazene";

/** Jedno kolo hry: pamatuje si, co je v hrnci, body a chyby */
export class KoloHrnce {
  private readonly vHrnci = new Map<Surovina, number>();
  body = 0;
  chyby = 0;

  readonly recept: Recept;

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
      this.body += HODNOTY.bodySpravne;
    } else {
      this.chyby++;
      this.body += vysledek === "zkazene" ? HODNOTY.bodyZkazene : HODNOTY.bodySpatne;
    }
    return vysledek;
  }

  /** Kolik kusů suroviny ještě chybí */
  zbyva(surovina: Surovina): number {
    return Math.max(0, (this.recept[surovina] ?? 0) - (this.vHrnci.get(surovina) ?? 0));
  }

  /** Kolik kusů už je v hrnci */
  mame(surovina: Surovina): number {
    return this.vHrnci.get(surovina) ?? 0;
  }

  /** Suroviny z receptu, kterých ještě není dost */
  chybejici(): Surovina[] {
    return (Object.keys(this.recept) as Surovina[]).filter((s) => this.zbyva(s) > 0);
  }

  get hotovo(): boolean {
    return this.chybejici().length === 0;
  }

  /** Bonus za ušetřený čas – připočte se jednou, při dovaření */
  pripoctiBonus(zbyvaSekund: number) {
    this.body += zbyvaSekund * HODNOTY.bonusZaSekundu;
  }

  /** 0 až 3 hvězdy; nedovařená polévka = 0 */
  hvezdy(zbyvaSekund: number): number {
    if (!this.hotovo) return 0;
    const h = HODNOTY.hvezdy;
    if (this.chyby <= h.triMaxChyb && zbyvaSekund >= h.triMinCasu) return 3;
    if (this.chyby <= h.dveMaxChyb) return 2;
    return 1;
  }
}

/**
 * Vybere, co se objeví na polici. `nahoda` vrací číslo 0–1 (jako Math.random);
 * v testech ji nahradíme pevnými čísly, aby výsledek byl pokaždé stejný.
 */
export function dalsiNaPolici(
  kolo: KoloHrnce,
  uplynuloSekund: number,
  nahoda: () => number = Math.random,
): { surovina: Surovina; zkazena: boolean } {
  const chybejici = kolo.chybejici();
  const potrebna = chybejici.length > 0 && nahoda() < HODNOTY.sanceNaPotrebnou;
  const z = potrebna ? chybejici : CHYTAKY;
  const surovina = z[Math.floor(nahoda() * z.length)];
  const zkazena = uplynuloSekund >= HODNOTY.pastiOdSekundy && nahoda() < HODNOTY.sanceNaZkazenou;
  return { surovina, zkazena };
}
