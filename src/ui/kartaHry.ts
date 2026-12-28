// Karta minihry v „menu dne“: obrázek, název a štítek (HRAJ! / BRZY).
// Odemčená karta je bílá se zeleným štítkem, zamčená mátová s razítkem BRZY.
import * as Phaser from "phaser";
import { BARVY, BARVY_TEXTU, PISMA } from "../styl";
import { chceOmezitPohyb } from "./pristupnost";

const SIRKA = 156;
const VYSKA = 130;
const STIN = 6;

export interface KartaHry {
  nazev: string;
  stitek: string;
  obrazek: string;      // klíč načteného obrázku
  odemcena: boolean;
}

export function vytvorKartuHry(
  scena: Phaser.Scene,
  x: number,
  y: number,
  karta: KartaHry,
  poKliknuti: () => void,
): Phaser.GameObjects.Container {
  const barva = karta.odemcena ? BARVY.bila : BARVY.mata;
  const stin = scena.add.rectangle(STIN, STIN, SIRKA, VYSKA, BARVY.inkoust).setRounded(16);
  const plocha = scena.add.rectangle(0, 0, SIRKA, VYSKA, barva).setRounded(16).setStrokeStyle(4, BARVY.inkoust);
  const obrazek = scena.add.image(0, -24, karta.obrazek).setScale(0.6);
  const nazev = scena.add.text(0, 22, karta.nazev, {
    fontFamily: PISMA.text, fontStyle: "700", fontSize: "20px", color: BARVY_TEXTU.inkoust,
  }).setOrigin(0.5);

  // štítek vpravo nahoře, mírně natočený jako razítko
  const stitek = scena.add.text(SIRKA / 2 - 12, -VYSKA / 2 + 4, karta.stitek, {
    fontFamily: PISMA.komiks, fontSize: "22px", color: BARVY_TEXTU.bila,
    backgroundColor: karta.odemcena ? BARVY_TEXTU.zelena : BARVY_TEXTU.tlumeny, padding: { x: 8, y: 2 },
  }).setOrigin(1, 0.5).setAngle(6);

  const prvek = scena.add.container(x, y, [stin, plocha, obrazek, nazev, stitek]);
  prvek.setSize(SIRKA, VYSKA).setInteractive({ useHandCursor: true });
  prvek.on("pointerover", () => plocha.setFillStyle(karta.odemcena ? BARVY.ruzova : BARVY.bila));
  prvek.on("pointerout", () => plocha.setFillStyle(barva));
  prvek.on("pointerup", poKliknuti);

  // odemčená karta se jemně kolébá, aby lákala k ťuknutí
  if (karta.odemcena && !chceOmezitPohyb()) {
    scena.tweens.add({ targets: obrazek, angle: { from: -8, to: 8 }, duration: 900, yoyo: true, repeat: -1, ease: "Sine.inOut" });
  }
  return prvek;
}
