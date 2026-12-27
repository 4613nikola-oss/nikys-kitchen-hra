// Komiksová bublina s textem a „ocáskem“, který míří dolů vlevo k postavě.
import * as Phaser from "phaser";
import { BARVY, BARVY_TEXTU, PISMA } from "../styl";

const OKRAJ = 20;          // vnitřní okraj kolem textu
const ZAOBLENI = 28;
const DELKA_OCASKU = 34;

export function vytvorBublinu(
  scena: Phaser.Scene,
  x: number,
  y: number,
  obsah: string,
  sirka = 300,
): Phaser.GameObjects.Container {
  const text = scena.add.text(0, 0, obsah.toUpperCase(), {
    fontFamily: PISMA.komiks, fontSize: "30px", color: BARVY_TEXTU.inkoust, align: "center",
    wordWrap: { width: sirka - 2 * OKRAJ }, lineSpacing: 2,
  }).setOrigin(0.5);
  const vyska = text.height + 2 * OKRAJ;

  // ocásek: trojúhelník pod bublinou, ve čtvrtině šířky zleva
  const ocasekX = -sirka / 4;
  const spodek = vyska / 2;
  const spicka = { x: ocasekX - 10, y: spodek + DELKA_OCASKU };

  const g = scena.add.graphics().fillStyle(BARVY.bila).lineStyle(4, BARVY.inkoust);
  g.fillRoundedRect(-sirka / 2, -vyska / 2, sirka, vyska, ZAOBLENI);
  g.strokeRoundedRect(-sirka / 2, -vyska / 2, sirka, vyska, ZAOBLENI);
  g.fillTriangle(ocasekX, spodek - 3, ocasekX + DELKA_OCASKU, spodek - 3, spicka.x, spicka.y);
  g.lineBetween(ocasekX, spodek, spicka.x, spicka.y);
  g.lineBetween(ocasekX + DELKA_OCASKU, spodek, spicka.x, spicka.y);

  return scena.add.container(x, y, [g, text]);
}
