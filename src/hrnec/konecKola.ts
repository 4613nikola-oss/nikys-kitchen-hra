// Okno na konci kola: nadpis, hvězdy, body a tlačítka Znovu / Menu.
import * as Phaser from "phaser";
import { BARVY, BARVY_TEXTU, PISMA } from "../styl";
import { chceOmezitPohyb } from "../ui/pristupnost";
import { vytvorTlacitko } from "../ui/tlacitko";

const KARTA = { sirka: 580, vyska: 520, stin: 10 };
const HVEZDA = { body: 5, vnitrni: 24, vnejsi: 52, rozestup: 130 };
const BARVA_PRAZDNE_HVEZDY = 0xe3ded5;

export interface KonecKola {
  nadpis: string;
  hodnoceni: string;
  souhrn: string;
  hvezdy: number;           // 0–3
  popisZnovu: string;
  popisMenu: string;
  poZnovu: () => void;
  poMenu: () => void;
}

export function ukazKonecKola(scena: Phaser.Scene, konec: KonecKola) {
  const { width: W, height: H } = scena.scale;
  const stred = { x: W / 2, y: H / 2 };

  // ztmavení hry pod oknem; je „klikací“, aby šlo kliknout jen na tlačítka v okně
  scena.add.rectangle(stred.x, stred.y, W, H, BARVY.inkoust, 0.55).setInteractive().setDepth(20);

  const prvky: Phaser.GameObjects.GameObject[] = [
    scena.add.rectangle(KARTA.stin, KARTA.stin, KARTA.sirka, KARTA.vyska, BARVY.inkoust).setRounded(24),
    scena.add.rectangle(0, 0, KARTA.sirka, KARTA.vyska, BARVY.papir).setRounded(24).setStrokeStyle(5, BARVY.inkoust),
    scena.add.text(0, -200, konec.nadpis, {
      fontFamily: PISMA.nadpis, fontStyle: "900", fontSize: "46px", color: BARVY_TEXTU.zelena,
    }).setOrigin(0.5),
    scena.add.text(0, 10, konec.hodnoceni.toUpperCase(), {
      fontFamily: PISMA.komiks, fontSize: "34px", color: BARVY_TEXTU.inkoust,
    }).setOrigin(0.5),
    scena.add.text(0, 60, konec.souhrn, {
      fontFamily: PISMA.text, fontStyle: "700", fontSize: "24px", color: BARVY_TEXTU.tlumeny,
    }).setOrigin(0.5),
  ];

  const hvezdy = [-1, 0, 1].map((poradi, i) => {
    const plna = i < konec.hvezdy;
    return scena.add.star(poradi * HVEZDA.rozestup, -100, HVEZDA.body, HVEZDA.vnitrni, HVEZDA.vnejsi,
      plna ? BARVY.horcice : BARVA_PRAZDNE_HVEZDY).setStrokeStyle(5, BARVY.inkoust);
  });

  const okno = scena.add.container(stred.x, stred.y, [...prvky, ...hvezdy]).setDepth(21);
  vytvorTlacitko(scena, stred.x - 140, stred.y + 170, konec.popisZnovu, konec.poZnovu, { sirka: 220 }).setDepth(22);
  vytvorTlacitko(scena, stred.x + 140, stred.y + 170, konec.popisMenu, konec.poMenu, {
    sirka: 220, barva: BARVY.bila, barvaHover: BARVY.mata, barvaTextu: BARVY_TEXTU.inkoust,
  }).setDepth(22);

  if (!chceOmezitPohyb()) {
    scena.tweens.add({ targets: okno, scale: { from: 0.7, to: 1 }, duration: 260, ease: "Back.out" });
    // hvězdy „vyskočí“ jedna po druhé
    hvezdy.forEach((h, i) => scena.tweens.add({
      targets: h, scale: { from: 0, to: 1 }, angle: { from: -90, to: 0 }, duration: 350, delay: 300 + i * 220, ease: "Back.out",
    }));
  }
}
