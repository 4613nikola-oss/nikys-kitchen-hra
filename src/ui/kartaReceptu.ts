// Karta s receptem pod lištou: nadpis a u každé suroviny „máme / potřebujeme“.
// Hotová surovina zezelená. Stejná ve všech minihrách; mezi chody se vymění za novou.
import * as Phaser from "phaser";
import { NAVRH } from "../obrazovka";
import { BARVY, BARVY_TEXTU, PISMA } from "../styl";
import { klicSuroviny, type Surovina } from "../suroviny";
import { chceOmezitPohyb } from "./pristupnost";

const KARTA = { y: 172, sirka: 640, vyska: 100, rozestup: 150, stin: 6 };

export interface KartaReceptu {
  /** Přepíše čísla podle toho, kolik čeho už je */
  obnov: (mame: (surovina: Surovina) => number) => void;
  /** Karta zmizí (třeba když přijde další chod) */
  znic: () => void;
}

export function vytvorKartuReceptu(
  scena: Phaser.Scene, nadpis: string, recept: Partial<Record<Surovina, number>>,
): KartaReceptu {
  const stred = NAVRH.sirka / 2;
  const { y, sirka, vyska, rozestup, stin } = KARTA;
  // vše je v jedné „krabičce“ (container), aby šla karta najednou ukázat a schovat
  const karta = scena.add.container(stred, y, [
    scena.add.rectangle(stin, stin, sirka, vyska, BARVY.inkoust).setRounded(16),
    scena.add.rectangle(0, 0, sirka, vyska, BARVY.bila).setRounded(16).setStrokeStyle(4, BARVY.inkoust),
    scena.add.text(0, -28, nadpis, {
      fontFamily: PISMA.komiks, fontSize: "26px", color: BARVY_TEXTU.zelena, letterSpacing: 1,
    }).setOrigin(0.5),
  ]);

  const suroviny = Object.keys(recept) as Surovina[];
  const texty = suroviny.map((surovina, i) => {
    const x = (i - (suroviny.length - 1) / 2) * rozestup;
    const text = scena.add.text(x + 4, 16, "", {
      fontFamily: PISMA.text, fontStyle: "700", fontSize: "26px", color: BARVY_TEXTU.inkoust,
    }).setOrigin(0, 0.5);
    karta.add([scena.add.image(x - 32, 16, klicSuroviny(surovina)).setScale(0.5), text]);
    return text;
  });

  if (!chceOmezitPohyb()) {
    scena.tweens.add({ targets: karta, scale: { from: 0.8, to: 1 }, duration: 240, ease: "Back.out" });
  }

  const obnov = (mame: (surovina: Surovina) => number) => {
    suroviny.forEach((surovina, i) => {
      const potreba = recept[surovina] ?? 0;
      const ma = mame(surovina);
      texty[i].setText(`${ma}/${potreba}`);
      texty[i].setColor(ma >= potreba ? BARVY_TEXTU.zelena : BARVY_TEXTU.inkoust);
    });
  };
  obnov(() => 0);
  return { obnov, znic: () => karta.destroy() };
}
