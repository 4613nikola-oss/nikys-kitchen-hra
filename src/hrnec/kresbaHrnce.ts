// Kresba hrnce: zelený hrnec s ušima, rajská polévka nahoře a pára nad ní.
// Vrací i oblast, kam se dají suroviny pustit, a funkci na „bublání“ po vhození.
import * as Phaser from "phaser";
import { BARVY } from "../styl";
import { chceOmezitPohyb } from "../ui/pristupnost";

const SIRKA = 380;
const VYSKA = 220;
const OBRYS = 5;
const POLEVKA = { sirka: 360, vyska: 56 };
const OBLAST_VHOZU = { sirka: 440, vyska: 360, posunY: -60 };  // větší než hrnec, ať se snadno trefí

export interface Hrnec {
  /** Kam míří vhozená surovina (hladina polévky) */
  hladina: { x: number; y: number };
  /** Když surovinu pustíš tady, spadne do hrnce */
  oblastVhozu: Phaser.Geom.Rectangle;
  /** Pár bublinek z polévky – po každém vhození */
  bublej: () => void;
}

export function vytvorHrnec(scena: Phaser.Scene, x: number, y: number): Hrnec {
  const horni = y - VYSKA / 2;
  const g = scena.add.graphics();

  // stín pod hrncem
  g.fillStyle(BARVY.inkoust, 0.18).fillEllipse(x, y + VYSKA / 2 + 14, SIRKA + 40, 34);

  // uši hrnce
  g.fillStyle(BARVY.zelena).lineStyle(OBRYS, BARVY.inkoust);
  for (const strana of [-1, 1]) {
    const uchoX = x + strana * (SIRKA / 2 + 18) - 30;
    g.fillRoundedRect(uchoX, horni + 30, 60, 30, 14).strokeRoundedRect(uchoX, horni + 30, 60, 30, 14);
  }

  // tělo: rovně nahoře, zaoblené dole
  const roh = { tl: 0, tr: 0, bl: 70, br: 70 };
  g.fillRoundedRect(x - SIRKA / 2, horni, SIRKA, VYSKA, roh).strokeRoundedRect(x - SIRKA / 2, horni, SIRKA, VYSKA, roh);
  // odlesk vlevo, aby hrnec nebyl placatý
  g.fillStyle(BARVY.bila, 0.22).fillRoundedRect(x - SIRKA / 2 + 26, horni + 30, 26, VYSKA - 90, 13);

  // polévka = elipsa nahoře, její obrys tvoří okraj hrnce
  g.fillStyle(BARVY.terakota).lineStyle(OBRYS, BARVY.inkoust);
  g.fillEllipse(x, horni, POLEVKA.sirka, POLEVKA.vyska).strokeEllipse(x, horni, POLEVKA.sirka, POLEVKA.vyska);

  vytvorParu(scena, x, horni - 50);

  const bublej = () => {
    for (let i = 0; i < 5; i++) {
      const bublina = scena.add.circle(
        x + Phaser.Math.Between(-POLEVKA.sirka / 3, POLEVKA.sirka / 3), horni, Phaser.Math.Between(6, 12), BARVY.horcice,
      ).setStrokeStyle(3, BARVY.inkoust);
      scena.tweens.add({
        targets: bublina, y: horni - Phaser.Math.Between(30, 70), alpha: 0, duration: 500,
        delay: i * 40, onComplete: () => bublina.destroy(),
      });
    }
  };

  return {
    hladina: { x, y: horni },
    oblastVhozu: new Phaser.Geom.Rectangle(
      x - OBLAST_VHOZU.sirka / 2, y + OBLAST_VHOZU.posunY - OBLAST_VHOZU.vyska / 2, OBLAST_VHOZU.sirka, OBLAST_VHOZU.vyska,
    ),
    bublej,
  };
}

/** Tři vlnky páry, které se pomalu vznášejí (bez animací jen stojí) */
function vytvorParu(scena: Phaser.Scene, x: number, y: number) {
  [-70, 0, 70].forEach((posun, i) => {
    const vlnka = scena.add.graphics().lineStyle(4, BARVY.inkoust, 0.35);
    vlnka.beginPath();
    for (let k = 0; k <= 12; k++) {
      const bodX = Math.sin(k / 2) * 8;
      const bodY = -k * 5;
      if (k === 0) vlnka.moveTo(bodX, bodY); else vlnka.lineTo(bodX, bodY);
    }
    vlnka.strokePath().setPosition(x + posun, y);
    if (!chceOmezitPohyb()) {
      scena.tweens.add({ targets: vlnka, y: y - 20, alpha: 0.2, duration: 1600, delay: i * 400, yoyo: true, repeat: -1, ease: "Sine.inOut" });
    }
  });
}
