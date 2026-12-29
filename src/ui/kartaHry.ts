// Karta minihry v „menu dne“: obrázek, název a štítek (HRAJ! / BRZY).
// Odemčená karta je bílá se zeleným štítkem (pod myší zezelená), zamčená růžová s červeným razítkem BRZY.
import * as Phaser from "phaser";
import { BARVY, BARVY_TEXTU, PISMA } from "../styl";
import { chceOmezitPohyb } from "./pristupnost";

const SIRKA = 180;
const VYSKA = 98;
const STIN = 6;
// Kdy se Tečka na kartě proměňuje (ms): první karta, zpoždění každé další, pauza mezi proměnami
const PROMENA = { prvni: 1500, rozestup: 250, pauza: 2600 };

export interface KartaHry {
  nazev: string;
  stitek: string;
  promena: string;      // klíč obrázku: Tečka proměněná ve věc z té hry (hrnec, miska…)
  tecka: string;        // klíč obrázku obyčejné Tečky, do které se proměna vrací
  poradi: number;       // kolikátá je karta v menu – karty se mění jedna po druhé, ne všechny naráz
  odemcena: boolean;
}

export function vytvorKartuHry(
  scena: Phaser.Scene,
  x: number,
  y: number,
  karta: KartaHry,
  poKliknuti: () => void,
): Phaser.GameObjects.Container {
  const barva = karta.odemcena ? BARVY.bila : BARVY.ruzova;
  const stin = scena.add.rectangle(STIN, STIN, SIRKA, VYSKA, BARVY.inkoust).setRounded(16);
  const plocha = scena.add.rectangle(0, 0, SIRKA, VYSKA, barva).setRounded(16).setStrokeStyle(4, BARVY.inkoust);
  const obrazek = scena.add.image(0, -13, karta.promena).setScale(0.56);
  const nazev = scena.add.text(0, 27, karta.nazev, {
    fontFamily: PISMA.text, fontStyle: "700", fontSize: "20px", color: BARVY_TEXTU.inkoust,
  }).setOrigin(0.5);

  // štítek vpravo nahoře, mírně natočený jako razítko
  const stitek = scena.add.text(SIRKA / 2 - 12, -VYSKA / 2 + 4, karta.stitek, {
    fontFamily: PISMA.komiks, fontSize: "22px", color: BARVY_TEXTU.bila,
    backgroundColor: karta.odemcena ? BARVY_TEXTU.zelena : BARVY_TEXTU.terakota, padding: { x: 8, y: 2 },
  }).setOrigin(1, 0.5).setAngle(6);

  const prvek = scena.add.container(x, y, [stin, plocha, obrazek, nazev, stitek]);
  prvek.setSize(SIRKA, VYSKA).setInteractive({ useHandCursor: true });
  // pod myší: odemčená zezelená, zamčená zůstane růžová (hrát se na ni ještě nedá)
  prvek.on("pointerover", () => { if (karta.odemcena) plocha.setFillStyle(BARVY.mata); });
  prvek.on("pointerout", () => plocha.setFillStyle(barva));
  prvek.on("pointerup", poKliknuti);

  // odemčená karta se jemně kolébá, aby lákala k ťuknutí
  if (karta.odemcena && !chceOmezitPohyb()) {
    scena.tweens.add({ targets: obrazek, angle: { from: -8, to: 8 }, duration: 900, yoyo: true, repeat: -1, ease: "Sine.inOut" });
  }

  // Tečka se na kartě proměňuje: obrázek se zúží do čárky, vymění se a zase roztáhne (jako otočení mince).
  // Při omezeném pohybu zůstane na kartě jen proměna, podle ní se hra pozná.
  if (!chceOmezitPohyb()) {
    scena.tweens.add({
      targets: obrazek, scaleX: 0, duration: 150, yoyo: true, repeat: -1, ease: "Sine.in",
      delay: PROMENA.prvni + karta.poradi * PROMENA.rozestup, repeatDelay: PROMENA.pauza,
      onYoyo: () => obrazek.setTexture(obrazek.texture.key === karta.promena ? karta.tecka : karta.promena),
    });
  }
  return prvek;
}
