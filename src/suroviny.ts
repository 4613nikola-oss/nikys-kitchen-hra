// Suroviny ve hře: jeden seznam pro všechny obrazovky.
// Obrázky jsou v public/obrazky/suroviny/<jméno>.svg (stejné kresby jako v appce Jídlo od A–Z).
import * as Phaser from "phaser";

export const SUROVINY = [
  "rajce", "mrkev", "jablko", "brokolice", "citron", "vejce", "banan", "listy", "jahoda", "syr",
  // přílohy a další bílkoviny (zatím jen pro Křup!)
  "chleba", "ryze", "brambora", "testoviny", "kure", "ryba", "fazole",
] as const;

export type Surovina = (typeof SUROVINY)[number];

/** Jméno obrázku v Phaseru, pod kterým je surovina načtená */
export function klicSuroviny(surovina: Surovina): string {
  return `surovina-${surovina}`;
}

/** Zařadí obrázky všech surovin do načítání (volat v preload scény) */
export function nactiObrazkySurovin(scena: Phaser.Scene, velikost: number) {
  for (const surovina of SUROVINY) {
    scena.load.svg(klicSuroviny(surovina), `obrazky/suroviny/${surovina}.svg`, { width: velikost, height: velikost });
  }
}
