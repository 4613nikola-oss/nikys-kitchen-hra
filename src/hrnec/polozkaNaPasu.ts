// Surovina na pásu, kterou jde přetáhnout nebo ťuknout.
// Přijede čerstvá; když se zkazí, zhnědne, povadle se nakloní a stoupá z ní smrad –
// pozná se tak i bez rozlišování barev.
import * as Phaser from "phaser";
import { BARVY } from "../styl";
import { klicSuroviny, type Surovina } from "../suroviny";
import { chceOmezitPohyb } from "../ui/pristupnost";

const VELIKOST = 104;                // dotyková plocha (aspoň 44 px i na malém mobilu)
const BARVA_KAZENI = 0xd9cfa8;       // začíná se kazit: lehce zbledne
export const BARVA_ZKAZENI = 0x8a7a4a; // zahnědnutí (násobí barvy obrázku)
const BARVA_SMRADU = 0x5e7769;

export interface PolozkaNaPasu {
  objekt: Phaser.GameObjects.Container;
  surovina: Surovina;
  zkazena: boolean;
  /** Hráč ji právě drží – pás s ní nehýbe */
  vRuce: boolean;
  /** Už letí do hrnce nebo padá z pásu – nedá se chytit */
  pryc: boolean;
}

export function vytvorPolozku(scena: Phaser.Scene, x: number, y: number, surovina: Surovina): PolozkaNaPasu {
  const obrazek = scena.add.image(0, 0, klicSuroviny(surovina));
  const objekt = scena.add.container(x, y, [obrazek]);
  objekt.setSize(VELIKOST, VELIKOST).setInteractive({ draggable: true, useHandCursor: true });
  return { objekt, surovina, zkazena: false, vRuce: false, pryc: false };
}

/**
 * Varování: surovina se začne třást a lehce bledne – za chvilku se zkazí.
 * Třesení je vidět i bez rozlišování barev; při „omezit pohyb“ zůstane jen zblednutí.
 */
export function zacniKazit(scena: Phaser.Scene, polozka: PolozkaNaPasu) {
  const obrazek = obrazekPolozky(polozka);
  obrazek.setTint(BARVA_KAZENI);
  if (!chceOmezitPohyb()) {
    scena.tweens.add({ targets: obrazek, angle: { from: -8, to: 8 }, duration: 70, yoyo: true, repeat: -1 });
  }
}

/** Surovina se na pásu zkazí: obláček, zhnědnutí, smrad */
export function zkaz(scena: Phaser.Scene, polozka: PolozkaNaPasu) {
  if (polozka.zkazena || polozka.pryc) return;
  polozka.zkazena = true;
  const obrazek = obrazekPolozky(polozka);
  scena.tweens.killTweensOf(obrazek);   // konec třesení
  obrazek.setTint(BARVA_ZKAZENI).setAngle(-14);
  polozka.objekt.add(vytvorSmrad(scena));

  if (!chceOmezitPohyb()) {
    // šedý obláček „puf“ v okamžiku zkažení, aby si toho hráč všiml
    const oblak = scena.add.circle(polozka.objekt.x, polozka.objekt.y, 30, BARVY.bila, 0.8)
      .setStrokeStyle(4, BARVA_SMRADU).setDepth(3);
    scena.tweens.add({ targets: oblak, scale: 2.2, alpha: 0, duration: 380, onComplete: () => oblak.destroy() });
    scena.tweens.add({ targets: obrazek, scale: { from: 1.25, to: 1 }, duration: 250, ease: "Back.out" });
  }
}

function obrazekPolozky(polozka: PolozkaNaPasu): Phaser.GameObjects.Image {
  return polozka.objekt.list[0] as Phaser.GameObjects.Image;
}

/** Tři vlnité čárky nad surovinou, které se třesou (používá i návod) */
export function vytvorSmrad(scena: Phaser.Scene): Phaser.GameObjects.Graphics {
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
