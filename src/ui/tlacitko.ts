// Komiksové tlačítko: barevný obdélník s tmavým obrysem a posunutým stínem.
// Při najetí myší ztmavne, při stisku se „zamáčkne“ do stínu.
import * as Phaser from "phaser";
import { BARVY, BARVY_TEXTU, PISMA } from "../styl";

export interface VzhledTlacitka {
  sirka?: number;
  vyska?: number;
  barva?: number;
  barvaHover?: number;
  barvaTextu?: string;
}

const VYCHOZI: Required<VzhledTlacitka> = {
  sirka: 260,
  vyska: 72,
  barva: BARVY.terakota,
  barvaHover: BARVY.terakotaHover,
  barvaTextu: BARVY_TEXTU.bila,
};

const POSUN_STINU = 6;
const ZAMACKNUTI = 4;

export function vytvorTlacitko(
  scena: Phaser.Scene,
  x: number,
  y: number,
  popis: string,
  poKliknuti: () => void,
  vzhled: VzhledTlacitka = {},
): Phaser.GameObjects.Container {
  const { sirka, vyska, barva, barvaHover, barvaTextu } = { ...VYCHOZI, ...vzhled };

  const stin = scena.add.rectangle(POSUN_STINU, POSUN_STINU, sirka, vyska, BARVY.inkoust).setRounded(18);
  const plocha = scena.add.rectangle(0, 0, sirka, vyska, barva).setRounded(18).setStrokeStyle(4, BARVY.inkoust);
  const text = scena.add.text(0, 0, popis, {
    fontFamily: PISMA.text, fontStyle: "700", fontSize: "30px", color: barvaTextu,
  }).setOrigin(0.5);

  const posun = (o: number) => { plocha.setPosition(o, o); text.setPosition(o, o); };

  const tlacitko = scena.add.container(x, y, [stin, plocha, text]);
  tlacitko.setSize(sirka, vyska).setInteractive({ useHandCursor: true });
  tlacitko.on("pointerover", () => plocha.setFillStyle(barvaHover));
  tlacitko.on("pointerout", () => { plocha.setFillStyle(barva); posun(0); });
  tlacitko.on("pointerdown", () => posun(ZAMACKNUTI));
  tlacitko.on("pointerup", () => { posun(0); poKliknuti(); });
  return tlacitko;
}
