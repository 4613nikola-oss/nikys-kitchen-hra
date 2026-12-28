// Kresba hrnce: zelený hrnec s ušima, rajská polévka nahoře a pára nad ní.
// Hrnec se po vhození zhoupne, umí bublat a překypět (pěna přes okraj, třesení).
import * as Phaser from "phaser";
import { BARVY } from "../styl";
import { chceOmezitPohyb } from "../ui/pristupnost";

const SIRKA = 380;
const VYSKA = 220;
const OBRYS = 5;
const POLEVKA = { sirka: 360, vyska: 56 };
const OBLAST_VHOZU = { sirka: 440, vyska: 360, posunY: -60 };  // větší než hrnec, ať se snadno trefí
const PENA = { pocet: 9, polomer: { od: 18, do: 30 } };

export interface Hrnec {
  /** Kam míří vhozená surovina (hladina polévky, souřadnice obrazovky) */
  hladina: { x: number; y: number };
  /** Když surovinu pustíš tady, spadne do hrnce */
  oblastVhozu: Phaser.Geom.Rectangle;
  /** Žbluňknutí: hrnec se zhoupne a vyskočí kapky */
  zhoupni: (barvaKapek: number) => void;
  /** Začne kypět: pěna roste přes okraj a hrnec se třese */
  zacniKypet: () => void;
  /** Přestane kypět (Tečka ho přiklopila, nebo už překypěl) */
  prestanKypet: () => void;
}

export function vytvorHrnec(scena: Phaser.Scene, x: number, y: number): Hrnec {
  const klid = chceOmezitPohyb();
  // Všechno je v kontejneru se středem dole uprostřed hrnce,
  // aby se hrnec při zhoupnutí „mačkal“ ke stolu, ne do vzduchu.
  const dno = VYSKA / 2;
  const hrnec = scena.add.container(x, y + dno);
  const horni = -VYSKA;

  const stin = scena.add.graphics().fillStyle(BARVY.inkoust, 0.18).fillEllipse(x, y + dno + 14, SIRKA + 40, 34);
  stin.setDepth(-1);

  const g = scena.add.graphics();
  g.fillStyle(BARVY.zelena).lineStyle(OBRYS, BARVY.inkoust);
  for (const strana of [-1, 1]) {
    const uchoX = strana * (SIRKA / 2 + 18) - 30;
    g.fillRoundedRect(uchoX, horni + 30, 60, 30, 14).strokeRoundedRect(uchoX, horni + 30, 60, 30, 14);
  }
  const roh = { tl: 0, tr: 0, bl: 70, br: 70 };
  g.fillRoundedRect(-SIRKA / 2, horni, SIRKA, VYSKA, roh).strokeRoundedRect(-SIRKA / 2, horni, SIRKA, VYSKA, roh);
  g.fillStyle(BARVY.bila, 0.22).fillRoundedRect(-SIRKA / 2 + 26, horni + 30, 26, VYSKA - 90, 13);
  g.fillStyle(BARVY.terakota).lineStyle(OBRYS, BARVY.inkoust);
  g.fillEllipse(0, horni, POLEVKA.sirka, POLEVKA.vyska).strokeEllipse(0, horni, POLEVKA.sirka, POLEVKA.vyska);
  hrnec.add(g);

  // pěna: bílé bubliny na okraji, normálně schované
  const pena = Array.from({ length: PENA.pocet }, (_, i) => {
    const bx = -POLEVKA.sirka / 2 + 20 + (i * (POLEVKA.sirka - 40)) / (PENA.pocet - 1);
    const polomer = Phaser.Math.Between(PENA.polomer.od, PENA.polomer.do);
    return scena.add.circle(bx, horni - 4, polomer, BARVY.bila).setStrokeStyle(4, BARVY.inkoust).setScale(0);
  });
  hrnec.add(pena);

  const para = vytvorParu(scena, x, y - VYSKA / 2 - 50);
  const hladina = { x, y: y - VYSKA / 2 };
  let tres: Phaser.Tweens.Tween | undefined;

  const zhoupni = (barvaKapek: number) => {
    if (!klid) {
      scena.tweens.add({ targets: hrnec, scaleX: 1.08, scaleY: 0.9, duration: 90, yoyo: true, ease: "Quad.out" });
    }
    vystrikniKapky(scena, hladina.x, hladina.y, barvaKapek);
  };

  const zacniKypet = () => {
    scena.tweens.killTweensOf(pena);
    pena.forEach((bublina, i) => scena.tweens.add({
      targets: bublina, scale: 1, y: horni - 10 - (i % 3) * 8, duration: klid ? 1 : 1500, delay: klid ? 0 : i * 60, ease: "Back.out",
    }));
    para.forEach((vlnka) => vlnka.setAlpha(0.8));
    if (!klid) tres = scena.tweens.add({ targets: hrnec, x: { from: x - 4, to: x + 4 }, duration: 60, yoyo: true, repeat: -1 });
  };

  const prestanKypet = () => {
    tres?.stop();
    hrnec.setX(x);
    // zastavit nafukování pěny, jinak by „vyhrálo“ nad zmenšováním a pěna by zůstala
    scena.tweens.killTweensOf(pena);
    pena.forEach((bublina) => scena.tweens.add({ targets: bublina, scale: 0, duration: klid ? 1 : 200 }));
    para.forEach((vlnka) => vlnka.setAlpha(0.35));
  };

  return {
    hladina,
    oblastVhozu: new Phaser.Geom.Rectangle(
      x - OBLAST_VHOZU.sirka / 2, y + OBLAST_VHOZU.posunY - OBLAST_VHOZU.vyska / 2, OBLAST_VHOZU.sirka, OBLAST_VHOZU.vyska,
    ),
    zhoupni,
    zacniKypet,
    prestanKypet,
  };
}

/** Kapky polévky vyletí do oblouku a spadnou zpátky */
function vystrikniKapky(scena: Phaser.Scene, x: number, y: number, barva: number) {
  const pocet = chceOmezitPohyb() ? 0 : 10;
  for (let i = 0; i < pocet; i++) {
    const kapka = scena.add.circle(x, y, Phaser.Math.Between(6, 12), i % 3 === 0 ? BARVY.terakota : barva)
      .setStrokeStyle(3, BARVY.inkoust).setDepth(4);
    const doba = Phaser.Math.Between(450, 650);
    // vodorovně rovnoměrně, svisle nahoru a zpátky dolů = oblouk
    scena.tweens.add({ targets: kapka, x: x + Phaser.Math.Between(-170, 170), duration: doba, onComplete: () => kapka.destroy() });
    scena.tweens.add({ targets: kapka, y: y - Phaser.Math.Between(60, 150), duration: doba / 2, yoyo: true, ease: "Quad.out" });
  }
}

/** Tři vlnky páry, které se pomalu vznášejí (bez animací jen stojí) */
function vytvorParu(scena: Phaser.Scene, x: number, y: number): Phaser.GameObjects.Graphics[] {
  return [-70, 0, 70].map((posun, i) => {
    const vlnka = scena.add.graphics().lineStyle(4, BARVY.inkoust);
    vlnka.beginPath();
    for (let k = 0; k <= 12; k++) {
      const bodX = Math.sin(k / 2) * 8;
      const bodY = -k * 5;
      if (k === 0) vlnka.moveTo(bodX, bodY); else vlnka.lineTo(bodX, bodY);
    }
    vlnka.strokePath().setPosition(x + posun, y).setAlpha(0.35);
    if (!chceOmezitPohyb()) {
      scena.tweens.add({ targets: vlnka, y: y - 20, duration: 1600, delay: i * 400, yoyo: true, repeat: -1, ease: "Sine.inOut" });
    }
    return vlnka;
  });
}
