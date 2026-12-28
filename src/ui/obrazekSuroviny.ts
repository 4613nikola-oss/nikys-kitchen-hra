// Obrázek suroviny – čerstvé, nebo zkažené. Zkažená je hnědá, nakloněná a stoupá z ní smrad,
// takže se pozná i bez rozlišování barev. Používají ho všechny minihry i návody.
import * as Phaser from "phaser";
import { klicSuroviny, type Surovina } from "../suroviny";
import { chceOmezitPohyb } from "./pristupnost";

const BARVA_ZKAZENI = 0x8a7a4a;   // zahnědnutí (násobí barvy obrázku)
const BARVA_SMRADU = 0x5e7769;

export function vytvorObrazekSuroviny(
  scena: Phaser.Scene, x: number, y: number, surovina: Surovina, zkazena: boolean,
): Phaser.GameObjects.Container {
  const obrazek = scena.add.image(0, 0, klicSuroviny(surovina));
  const prvek = scena.add.container(x, y, [obrazek]);
  if (zkazena) {
    obrazek.setTint(BARVA_ZKAZENI).setAngle(-14);
    prvek.add(vytvorSmrad(scena));
  }
  return prvek;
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
