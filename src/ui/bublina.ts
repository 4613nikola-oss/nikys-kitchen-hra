// Komiksová bublina s textem a „ocáskem“, který míří k postavě, která mluví.
import * as Phaser from "phaser";
import { BARVY, BARVY_TEXTU, PISMA } from "../styl";

const OKRAJ = 20;            // vnitřní okraj kolem textu
const ZAOBLENI = 28;
const SIRKA_OCASKU = 36;     // jak široký je ocásek u bubliny

/** Bod na obrazovce (souřadnice hry 720 × 960) */
export interface Bod {
  x: number;
  y: number;
}

/**
 * Vytvoří bublinu se středem v (x, y).
 * `ocasekKam` je bod, kde končí špička ocásku – dej ho kousek nad hlavu postavy.
 */
export function vytvorBublinu(
  scena: Phaser.Scene,
  x: number,
  y: number,
  obsah: string,
  ocasekKam: Bod,
  sirka = 300,
): Phaser.GameObjects.Container {
  const text = scena.add.text(0, 0, obsah.toUpperCase(), {
    fontFamily: PISMA.komiks, fontSize: "30px", color: BARVY_TEXTU.inkoust, align: "center",
    wordWrap: { width: sirka - 2 * OKRAJ }, lineSpacing: 2,
  }).setOrigin(0.5);
  const vyska = text.height + 2 * OKRAJ;

  // Ocásek vychází ze spodní hrany bubliny co nejblíž nad postavou,
  // ale nesmí vyjet do zaobleného rohu. Souřadnice jsou vůči středu bubliny.
  const pulka = SIRKA_OCASKU / 2;
  const nejdal = sirka / 2 - ZAOBLENI - pulka;
  const patka = Phaser.Math.Clamp(ocasekKam.x - x, -nejdal, nejdal);
  const spodek = vyska / 2;
  const spicka = { x: ocasekKam.x - x, y: ocasekKam.y - y };

  const g = scena.add.graphics().fillStyle(BARVY.bila).lineStyle(4, BARVY.inkoust);
  g.fillRoundedRect(-sirka / 2, -vyska / 2, sirka, vyska, ZAOBLENI);
  g.strokeRoundedRect(-sirka / 2, -vyska / 2, sirka, vyska, ZAOBLENI);
  // bílý trojúhelník lehce zasahuje do bubliny, aby překryl její spodní linku
  g.fillTriangle(patka - pulka, spodek - 3, patka + pulka, spodek - 3, spicka.x, spicka.y);
  g.lineBetween(patka - pulka, spodek, spicka.x, spicka.y);
  g.lineBetween(patka + pulka, spodek, spicka.x, spicka.y);

  return scena.add.container(x, y, [g, text]);
}
