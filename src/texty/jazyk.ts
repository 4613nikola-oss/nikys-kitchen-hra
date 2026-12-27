// Jazyk hry: který je zvolený a texty v něm. Texty samotné jsou v cs.json a en.json.
import cs from "./cs.json";
import en from "./en.json";

export type Jazyk = "cs" | "en";

/** Podoba textů podle češtiny. Angličtina musí mít stejné klíče – jinak TypeScript nahlásí chybu. */
export type Texty = typeof cs;
const TEXTY: Record<Jazyk, Texty> = { cs, en };

const KLIC_ULOZENI = "hra-jazyk";

/** Zvolený jazyk: uložený v prohlížeči, napoprvé podle jazyka prohlížeče */
export function nactiJazyk(): Jazyk {
  try {
    const ulozeny = localStorage.getItem(KLIC_ULOZENI);
    if (ulozeny === "cs" || ulozeny === "en") return ulozeny;
  } catch { /* soukromé okno bez úložiště – použijeme jazyk prohlížeče */ }
  return /^(cs|sk)/.test(navigator.language) ? "cs" : "en";
}

export function ulozJazyk(jazyk: Jazyk): void {
  try { localStorage.setItem(KLIC_ULOZENI, jazyk); } catch { /* nevadí, jen se nezapamatuje */ }
}

export function texty(jazyk: Jazyk): Texty {
  return TEXTY[jazyk];
}
