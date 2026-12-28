// Drobné ikony, které nejsou suroviny ani Tečka (např. mince na kartě minihry Cink!).
// Obrázky jsou v public/obrazky/ikony/.
import * as Phaser from "phaser";

export const IKONY = ["mince"] as const;
export type Ikona = (typeof IKONY)[number];

/** Klíč obrázku ikony v dané velikosti (textury jsou v Phaseru společné pro celou hru) */
export function klicIkony(ikona: Ikona, velikost: number): string {
  return `ikona-${ikona}-${velikost}`;
}

export function nactiIkony(scena: Phaser.Scene, ikony: readonly Ikona[], velikost: number) {
  for (const ikona of ikony) {
    scena.load.svg(klicIkony(ikona, velikost), `obrazky/ikony/${ikona}.svg`, { width: velikost, height: velikost });
  }
}
