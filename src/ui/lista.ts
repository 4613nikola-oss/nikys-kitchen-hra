// Horní lišta minihry: Zpět, návod (?), odpočet času, srdíčka a pod tím body.
// Stejná ve všech minihrách. Posledních 10 sekund je čas červený a tepe.
import * as Phaser from "phaser";
import { NAVRH } from "../obrazovka";
import { BARVY, BARVY_TEXTU, PISMA } from "../styl";
import { doplnText } from "../texty/jazyk";
import { chceOmezitPohyb } from "./pristupnost";
import { vytvorSrdicka } from "./srdicka";
import { vytvorTlacitko } from "./tlacitko";

const OKRAJ = 40;
const LISTA_Y = 44;
const BODY_Y = 98;
const CAS_VAROVANI = 10;   // s – od kdy je čas červený a tepe

export interface TextyListy {
  zpet: string;
  body: string;        // „Body: {body}“
  cas: string;         // „{cas} s“
  navod: { otevrit: string };
}

export interface Lista {
  /** Ukáže zbývající čas a body */
  nastav: (zbyvaSekund: number, body: number) => void;
  /** Kolik srdíček je plných; ubyté pukne */
  nastavZivoty: (zivoty: number) => void;
}

export function vytvorListu(
  scena: Phaser.Scene, t: TextyListy, zivoty: number, akce: { zpet: () => void; navod: () => void },
): Lista {
  const bileTlacitko = { barva: BARVY.bila, barvaHover: BARVY.mata, barvaTextu: BARVY_TEXTU.inkoust, vyska: 50 };
  vytvorTlacitko(scena, 100, LISTA_Y, t.zpet, akce.zpet, { ...bileTlacitko, sirka: 140 });
  vytvorTlacitko(scena, 216, LISTA_Y, t.navod.otevrit, akce.navod, { ...bileTlacitko, sirka: 56 });
  const textCasu = scena.add.text(NAVRH.sirka / 2, LISTA_Y, "", {
    fontFamily: PISMA.komiks, fontSize: "52px", color: BARVY_TEXTU.inkoust,
  }).setOrigin(0.5);
  const srdicka = vytvorSrdicka(scena, NAVRH.sirka - OKRAJ, LISTA_Y, zivoty);
  const textBodu = scena.add.text(OKRAJ, BODY_Y, "", {
    fontFamily: PISMA.text, fontStyle: "700", fontSize: "24px", color: BARVY_TEXTU.inkoust,
  }).setOrigin(0, 0.5);

  let posledniCas = -1;
  const nastav = (zbyvaSekund: number, body: number) => {
    textBodu.setText(doplnText(t.body, { body }));
    if (zbyvaSekund === posledniCas) return;
    posledniCas = zbyvaSekund;
    textCasu.setText(doplnText(t.cas, { cas: zbyvaSekund }));
    const dochazi = zbyvaSekund <= CAS_VAROVANI;
    textCasu.setColor(dochazi ? BARVY_TEXTU.terakota : BARVY_TEXTU.inkoust);
    if (dochazi && zbyvaSekund > 0 && !chceOmezitPohyb()) {
      scena.tweens.add({ targets: textCasu, scale: { from: 1.4, to: 1 }, duration: 300, ease: "Quad.out" });
    }
  };
  return { nastav, nastavZivoty: srdicka.nastav };
}
