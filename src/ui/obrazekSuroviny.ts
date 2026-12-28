// Obrázek suroviny – čerstvé, zkažené, nebo zlaté (bonus). Zkažená je hnědá, nakloněná a stoupá z ní smrad,
// takže se pozná i bez rozlišování barev. Používají ho všechny minihry i návody.
import * as Phaser from "phaser";
import { BARVY } from "../styl";
import { klicSuroviny, type Surovina } from "../suroviny";
import { chceOmezitPohyb } from "./pristupnost";

const BARVA_ZKAZENI = 0x8a7a4a;   // zahnědnutí (násobí barvy obrázku)
const BARVA_SMRADU = 0x5e7769;

export function vytvorObrazekSuroviny(
  scena: Phaser.Scene, x: number, y: number, surovina: Surovina, zkazena: boolean, zlata = false,
): Phaser.GameObjects.Container {
  const obrazek = scena.add.image(0, 0, klicSuroviny(surovina));
  const prvek = scena.add.container(x, y, [obrazek]);
  if (zkazena) {
    obrazek.setTint(BARVA_ZKAZENI).setAngle(-14);
    prvek.add(vytvorSmrad(scena));
  } else if (zlata) {
    prvek.addAt(vytvorZlatouZaru(scena), 0);   // záře za obrázkem
  }
  return prvek;
}

/**
 * Zlatá cípatá záře za surovinou – pozná se tvarem, nejen barvou.
 * Uprostřed je bílý kruh, aby byla vidět i žlutá surovina (banán, citron).
 */
function vytvorZlatouZaru(scena: Phaser.Scene): Phaser.GameObjects.Container {
  const zare = scena.add.container(0, 0, [
    scena.add.star(0, 0, 10, 46, 72, BARVY.horcice).setStrokeStyle(4, BARVY.inkoust),
    scena.add.circle(0, 0, 40, BARVY.bila).setStrokeStyle(3, BARVY.inkoust),
  ]);
  if (!chceOmezitPohyb()) {
    scena.tweens.add({ targets: zare, scale: { from: 0.92, to: 1.08 }, duration: 300, yoyo: true, repeat: -1 });
  }
  return zare;
}

/** Tři vlnité čárky nad surovinou, které se třesou */
function vytvorSmrad(scena: Phaser.Scene): Phaser.GameObjects.Graphics {
  const g = scena.add.graphics().lineStyle(4, BARVA_SMRADU);
  for (const posunX of [-22, 0, 22]) {
    g.beginPath();
    for (let k = 0; k <= 8; k++) {
      const bodX = posunX + Math.sin(k * 1.2) * 5;
      const bodY = -44 - k * 3.5;
      if (k === 0) g.moveTo(bodX, bodY); else g.lineTo(bodX, bodY);
    }
    g.strokePath();
  }
  if (!chceOmezitPohyb()) {
    scena.tweens.add({ targets: g, x: { from: -3, to: 3 }, duration: 160, yoyo: true, repeat: -1 });
  }
  return g;
}
