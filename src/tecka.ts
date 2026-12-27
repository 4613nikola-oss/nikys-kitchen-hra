// Obrázky Tečky: každá nálada je jeden SVG soubor v public/obrazky/tecka/.
// SVG se při načtení převede na obrázek v dané velikosti, proto má velikost v klíči.
import * as Phaser from "phaser";

export type Nalada = "ahoj" | "vari" | "radost" | "jejda" | "slavi" | "premysli";

/** Jméno obrázku v Phaseru, např. „tecka-radost-150“ */
export function klicTecky(nalada: Nalada, velikost: number): string {
  return `tecka-${nalada}-${velikost}`;
}

/** Zařadí obrázky Tečky do načítání (volat v preload scény) */
export function nactiTecku(scena: Phaser.Scene, nalady: readonly Nalada[], velikost: number) {
  for (const nalada of nalady) {
    scena.load.svg(klicTecky(nalada, velikost), `obrazky/tecka/${nalada}.svg`, { width: velikost, height: velikost });
  }
}
