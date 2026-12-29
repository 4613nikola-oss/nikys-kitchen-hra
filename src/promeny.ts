// Proměny Tečky: na kartě každé minihry se Tečka promění v něco z té hry (hrnec, miska…)
// a zase zpátky. Obličej a lístek si nechává vždycky. Obrázky jsou v public/obrazky/promeny/.
import * as Phaser from "phaser";

export const PROMENY = [
  "hrnec", "miska", "housenka", "zarovka", "mince", "talir", "lupa", "kvetinac", "zvonek",
] as const;
export type Promena = (typeof PROMENY)[number];

/** Klíč obrázku proměny v dané velikosti */
export function klicPromeny(promena: Promena, velikost: number): string {
  return `promena-${promena}-${velikost}`;
}

export function nactiPromeny(scena: Phaser.Scene, velikost: number) {
  for (const promena of PROMENY) {
    scena.load.svg(klicPromeny(promena, velikost), `obrazky/promeny/${promena}.svg`, { width: velikost, height: velikost });
  }
}
