// Ozdoba pozadí: suroviny pomalu padají a točí se, jako by pršelo jídlo.
// Kdo má v systému zapnuté „omezit pohyb“, uvidí jich pár v klidu na okrajích.
import * as Phaser from "phaser";
import { SUROVINY, klicSuroviny } from "../suroviny";
import { chceOmezitPohyb } from "./pristupnost";

const POCET = 14;
const PRUHLEDNOST = 0.35;               // ať neruší hlavní obsah
const DOBA_PADU = { od: 9000, do: 16000 }; // ms, každá surovina padá jinak rychle
const VELIKOST = { od: 0.6, do: 1.1 };    // měřítko obrázku

// Bez animací stojí suroviny jen na okrajích, aby nezakrývaly nadpis a text
const MISTA_V_KLIDU = [
  { x: 28, y: 330 }, { x: 692, y: 400 }, { x: 30, y: 560 },
  { x: 690, y: 640 }, { x: 36, y: 740 }, { x: 684, y: 760 },
];

export function spustPadajiciSuroviny(scena: Phaser.Scene) {
  if (chceOmezitPohyb()) {
    MISTA_V_KLIDU.forEach(({ x, y }, i) => {
      scena.add.image(x, y, klicSuroviny(SUROVINY[i % SUROVINY.length]))
        .setAlpha(PRUHLEDNOST).setScale(0.6).setAngle(i * 40);
    });
    return;
  }

  const { width: W, height: H } = scena.scale;
  for (let i = 0; i < POCET; i++) {
    const surovina = SUROVINY[i % SUROVINY.length];
    const obrazek = scena.add.image(Phaser.Math.Between(0, W), Phaser.Math.Between(0, H), klicSuroviny(surovina))
      .setAlpha(PRUHLEDNOST)
      .setScale(Phaser.Math.FloatBetween(VELIKOST.od, VELIKOST.do))
      .setAngle(Phaser.Math.Between(0, 360));

    // každá surovina padá od své náhodné výšky dolů, pak se vrátí nahoru a padá znovu
    const pad = () => {
      const doba = Phaser.Math.Between(DOBA_PADU.od, DOBA_PADU.do) * ((H + 100 - obrazek.y) / (H + 200));
      scena.tweens.add({
        targets: obrazek,
        y: H + 100,
        angle: obrazek.angle + Phaser.Math.Between(-180, 180),
        duration: doba,
        onComplete: () => {
          obrazek.setPosition(Phaser.Math.Between(0, W), -100);
          pad();
        },
      });
    };
    pad();
  }
}
