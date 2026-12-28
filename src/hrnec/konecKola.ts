// Okno na konci kola: nadpis, hvězdy, body, co se pokazilo, tip a tlačítka Znovu / Menu.
import * as Phaser from "phaser";
import { pridejZtmaveni, viditelnaPlocha } from "../obrazovka";
import { BARVY, BARVY_TEXTU, PISMA } from "../styl";
import { chceOmezitPohyb } from "../ui/pristupnost";
import { vytvorTlacitko } from "../ui/tlacitko";

const KARTA = { sirka: 600, vyska: 660, stin: 10 };
// svislé polohy řádků v okně (od jeho středu)
const RADKY = { nadpis: -265, hvezdy: -170, hodnoceni: -75, souhrn: -30, coSePokazilo: 20, tip: 90, tlacitka: 250 };
const SIRKA_TEXTU = 520;
const HVEZDA = { body: 5, vnitrni: 24, vnejsi: 52, rozestup: 130 };
const BARVA_PRAZDNE_HVEZDY = 0xe3ded5;

export interface KonecKola {
  nadpis: string;
  hodnoceni: string;
  souhrn: string;
  /** „Co se pokazilo: 2× zkažená · 1× překypělo“ – prázdné, když nic */
  coSePokazilo: string;
  /** Rada na příště – prázdná, když není co radit */
  tip: string;
  hvezdy: number;           // 0–3
  popisZnovu: string;
  popisMenu: string;
  poZnovu: () => void;
  poMenu: () => void;
}

export function ukazKonecKola(scena: Phaser.Scene, konec: KonecKola) {
  // okno je uprostřed toho, co je právě vidět (na vysokém mobilu i níž než návrh hry)
  const plocha = viditelnaPlocha(scena);
  const stred = { x: plocha.centerX, y: plocha.centerY };
  // ztmavení hry pod oknem; je „klikací“, aby šlo kliknout jen na tlačítka v okně
  pridejZtmaveni(scena, BARVY.inkoust, 0.55).setInteractive().setDepth(20);

  const prvky: Phaser.GameObjects.GameObject[] = [
    scena.add.rectangle(KARTA.stin, KARTA.stin, KARTA.sirka, KARTA.vyska, BARVY.inkoust).setRounded(24),
    scena.add.rectangle(0, 0, KARTA.sirka, KARTA.vyska, BARVY.papir).setRounded(24).setStrokeStyle(5, BARVY.inkoust),
    scena.add.text(0, RADKY.nadpis, konec.nadpis, {
      fontFamily: PISMA.nadpis, fontStyle: "900", fontSize: "46px", color: BARVY_TEXTU.zelena,
    }).setOrigin(0.5),
    scena.add.text(0, RADKY.hodnoceni, konec.hodnoceni.toUpperCase(), {
      fontFamily: PISMA.komiks, fontSize: "34px", color: BARVY_TEXTU.inkoust,
    }).setOrigin(0.5),
    scena.add.text(0, RADKY.souhrn, konec.souhrn, {
      fontFamily: PISMA.text, fontStyle: "700", fontSize: "24px", color: BARVY_TEXTU.tlumeny,
    }).setOrigin(0.5),
    scena.add.text(0, RADKY.coSePokazilo, konec.coSePokazilo, {
      fontFamily: PISMA.text, fontStyle: "700", fontSize: "22px", color: BARVY_TEXTU.terakota,
      align: "center", wordWrap: { width: SIRKA_TEXTU },
    }).setOrigin(0.5, 0),
    scena.add.text(0, RADKY.tip, konec.tip, {
      fontFamily: PISMA.text, fontStyle: "700", fontSize: "22px", color: BARVY_TEXTU.zelena,
      align: "center", wordWrap: { width: SIRKA_TEXTU }, backgroundColor: konec.tip ? BARVY_TEXTU.bila : undefined,
      padding: { x: 12, y: 8 },
    }).setOrigin(0.5, 0),
  ];

  const hvezdy = [-1, 0, 1].map((poradi, i) => {
    const plna = i < konec.hvezdy;
    return scena.add.star(poradi * HVEZDA.rozestup, RADKY.hvezdy, HVEZDA.body, HVEZDA.vnitrni, HVEZDA.vnejsi,
      plna ? BARVY.horcice : BARVA_PRAZDNE_HVEZDY).setStrokeStyle(5, BARVY.inkoust);
  });

  const okno = scena.add.container(stred.x, stred.y, [...prvky, ...hvezdy]).setDepth(21);
  vytvorTlacitko(scena, stred.x - 140, stred.y + RADKY.tlacitka, konec.popisZnovu, konec.poZnovu, { sirka: 220 }).setDepth(22);
  vytvorTlacitko(scena, stred.x + 140, stred.y + RADKY.tlacitka, konec.popisMenu, konec.poMenu, {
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
