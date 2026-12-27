// Surovina na polici, kterou jde přetáhnout nebo ťuknout.
// Zkažená je zahnědlá, povadle nakloněná a stoupá z ní smrad – pozná se i bez rozlišování barev.
import * as Phaser from "phaser";
import { klicSuroviny, type Surovina } from "../suroviny";
import { chceOmezitPohyb } from "../ui/pristupnost";

const VELIKOST = 104;                // dotyková plocha (aspoň 44 px i na malém mobilu)
const BARVA_ZKAZENI = 0x8a7a4a;      // zahnědnutí (násobí barvy obrázku)
const BARVA_SMRADU = 0x5e7769;

export interface PolozkaNaPolici {
  objekt: Phaser.GameObjects.Container;
  surovina: Surovina;
  zkazena: boolean;
  /** Kam se položka vrátí, když ji hráč pustí mimo hrnec */
  domov: { x: number; y: number };
}

export function vytvorPolozku(
  scena: Phaser.Scene, x: number, y: number, surovina: Surovina, zkazena: boolean,
): PolozkaNaPolici {
  const obrazek = scena.add.image(0, 0, klicSuroviny(surovina));
  const objekt = scena.add.container(x, y, [obrazek]);

  if (zkazena) {
    obrazek.setTint(BARVA_ZKAZENI).setAngle(-14);
    objekt.add(vytvorSmrad(scena));
  }

  objekt.setSize(VELIKOST, VELIKOST).setInteractive({ draggable: true, useHandCursor: true });
  if (!chceOmezitPohyb()) {
    scena.tweens.add({ targets: objekt, scale: { from: 0, to: 1 }, duration: 220, ease: "Back.out" });
  }
  return { objekt, surovina, zkazena, domov: { x, y } };
}

/** Tři vlnité čárky nad surovinou, které se třesou */
function vytvorSmrad(scena: Phaser.Scene): Phaser.GameObjects.Graphics {
  const g = scena.add.graphics().lineStyle(4, BARVA_SMRADU);
  for (const posunX of [-22, 0, 22]) {
    g.beginPath();
    for (let k = 0; k <= 8; k++) {
      const bodX = posunX + Math.sin(k * 1.2) * 5;
      const bodY = -48 - k * 4;
      if (k === 0) g.moveTo(bodX, bodY); else g.lineTo(bodX, bodY);
    }
    g.strokePath();
  }
  if (!chceOmezitPohyb()) {
    scena.tweens.add({ targets: g, x: { from: -3, to: 3 }, duration: 160, yoyo: true, repeat: -1 });
  }
  return g;
}
