// Přestávka mezi chody: „2. CHOD“, název jídla, co je nového a tlačítko, kterým hráč
// pokračuje, až si to přečte (žádný spěch – čas mezitím stojí).
import * as Phaser from "phaser";
import { pridejZtmaveni, viditelnaPlocha } from "../obrazovka";
import { BARVY, BARVY_TEXTU, PISMA } from "../styl";
import { chceOmezitPohyb } from "./pristupnost";
import { vytvorTlacitko } from "./tlacitko";

const KARTA = { sirka: 580, vyska: 440, stin: 10 };
// svislé polohy řádků (od středu karty)
const RADKY = { nadpis: -150, nazev: -75, popis: -20, tlacitko: 150 };
const SIRKA_TEXTU = 500;

export interface PredelChodu {
  nadpis: string;       // „2. CHOD“
  nazev: string;        // „Zeleninový salát“
  popis: string;        // co je v tomhle chodu jinak
  pokracovat: string;   // popis tlačítka
}

export function ukazPredelChodu(scena: Phaser.Scene, predel: PredelChodu, poZavreni: () => void) {
  const plocha = viditelnaPlocha(scena);
  const ztmaveni = pridejZtmaveni(scena, BARVY.inkoust, 0.5).setInteractive().setDepth(20);

  const okno = scena.add.container(plocha.centerX, plocha.centerY, [
    scena.add.rectangle(KARTA.stin, KARTA.stin, KARTA.sirka, KARTA.vyska, BARVY.inkoust).setRounded(24),
    scena.add.rectangle(0, 0, KARTA.sirka, KARTA.vyska, BARVY.horcice).setRounded(24).setStrokeStyle(5, BARVY.inkoust),
    scena.add.text(0, RADKY.nadpis, predel.nadpis, {
      fontFamily: PISMA.komiks, fontSize: "64px", color: BARVY_TEXTU.inkoust, stroke: BARVY_TEXTU.bila, strokeThickness: 8,
    }).setOrigin(0.5).setAngle(-3),
    scena.add.text(0, RADKY.nazev, predel.nazev, {
      fontFamily: PISMA.nadpis, fontStyle: "900", fontSize: "42px", color: BARVY_TEXTU.inkoust,
    }).setOrigin(0.5),
    scena.add.text(0, RADKY.popis, predel.popis, {
      fontFamily: PISMA.text, fontStyle: "700", fontSize: "26px", color: BARVY_TEXTU.inkoust,
      align: "center", wordWrap: { width: SIRKA_TEXTU }, lineSpacing: 6,
    }).setOrigin(0.5, 0),
  ]).setDepth(21);

  let zavreno = false;
  const zavri = () => {
    if (zavreno) return;
    zavreno = true;
    scena.input.keyboard?.off("keydown-ENTER", zavri);
    ztmaveni.destroy();
    okno.destroy();
    tlacitko.destroy();
    poZavreni();
  };
  const tlacitko = vytvorTlacitko(scena, plocha.centerX, plocha.centerY + RADKY.tlacitko, predel.pokracovat, zavri, { sirka: 260 })
    .setDepth(22);
  scena.input.keyboard?.on("keydown-ENTER", zavri);   // jde to i bez myši

  if (!chceOmezitPohyb()) {
    scena.tweens.add({ targets: okno, scale: { from: 0.6, to: 1 }, angle: { from: -6, to: 0 }, duration: 300, ease: "Back.out" });
  }
}
