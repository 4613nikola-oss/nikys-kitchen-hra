// Návod k Hrnci: okno se čtyřmi kroky, u každého obrázek.
// Napoprvé se ukáže samo (pamatuje si to prohlížeč), pak jen přes tlačítko „?“.
import * as Phaser from "phaser";
import { pridejZtmaveni, viditelnaPlocha } from "../obrazovka";
import { BARVY, BARVY_TEXTU, PISMA } from "../styl";
import { klicSuroviny } from "../suroviny";
import { klicTecky } from "../tecka";
import type { Texty } from "../texty/jazyk";
import { chceOmezitPohyb } from "../ui/pristupnost";
import { nakresliSrdce } from "../ui/srdicka";
import { vytvorTlacitko } from "../ui/tlacitko";
import { vytvorObrazekSuroviny } from "./suplik";

const KLIC_ULOZENI = "hra-hrnec-navod-videno";
const KARTA = { sirka: 640, vyska: 760, stin: 10 };
const KROKY = { prvniY: -200, rozestup: 125, obrazekX: -240, textX: -170, sirkaTextu: 440 };

/** Viděl už hráč návod? (v soukromém okně bez úložiště bereme, že ne) */
export function navodUzVidel(): boolean {
  try { return localStorage.getItem(KLIC_ULOZENI) === "ano"; } catch { return false; }
}

function zapamatujSiNavod() {
  try { localStorage.setItem(KLIC_ULOZENI, "ano"); } catch { /* nevadí, ukáže se příště znovu */ }
}

export function ukazNavod(scena: Phaser.Scene, t: Texty["hrnec"]["navod"], velikostTecky: number, poZavreni: () => void) {
  // okno je uprostřed toho, co je právě vidět (na vysokém mobilu i níž než návrh hry)
  const plocha = viditelnaPlocha(scena);
  const stred = { x: plocha.centerX, y: plocha.centerY };
  const ztmaveni = pridejZtmaveni(scena, BARVY.inkoust, 0.6).setInteractive().setDepth(30);

  const prvky: Phaser.GameObjects.GameObject[] = [
    scena.add.rectangle(KARTA.stin, KARTA.stin, KARTA.sirka, KARTA.vyska, BARVY.inkoust).setRounded(24),
    scena.add.rectangle(0, 0, KARTA.sirka, KARTA.vyska, BARVY.papir).setRounded(24).setStrokeStyle(5, BARVY.inkoust),
    scena.add.text(0, -KARTA.vyska / 2 + 60, t.nadpis, {
      fontFamily: PISMA.nadpis, fontStyle: "900", fontSize: "48px", color: BARVY_TEXTU.zelena,
    }).setOrigin(0.5),
  ];

  const obrazky = [
    () => scena.add.image(0, 0, klicSuroviny("rajce")),
    () => vytvorObrazekSuroviny(scena, 0, 0, "mrkev", true),
    () => scena.add.image(0, 0, klicTecky("jejda", velikostTecky)).setScale(0.7),
    () => { const g = scena.add.graphics().setScale(1.8); nakresliSrdce(g, true); return g; },
  ];

  t.kroky.forEach((text, i) => {
    const y = KROKY.prvniY + i * KROKY.rozestup;
    const obrazek = obrazky[i]?.();
    if (obrazek) prvky.push((obrazek as Phaser.GameObjects.Image).setPosition(KROKY.obrazekX, y));
    prvky.push(scena.add.text(KROKY.textX, y, text, {
      fontFamily: PISMA.text, fontStyle: "700", fontSize: "24px", color: BARVY_TEXTU.inkoust,
      wordWrap: { width: KROKY.sirkaTextu }, lineSpacing: 4,
    }).setOrigin(0, 0.5));
  });

  const okno = scena.add.container(stred.x, stred.y, prvky).setDepth(31);
  let zavreno = false;
  const zavri = () => {
    if (zavreno) return;   // tlačítko i Enter – zavřít jen jednou
    zavreno = true;
    zapamatujSiNavod();
    ztmaveni.destroy();
    okno.destroy();
    tlacitko.destroy();
    poZavreni();
  };
  const tlacitko = vytvorTlacitko(scena, stred.x, stred.y + KARTA.vyska / 2 - 80, t.zacit, zavri, { sirka: 300 }).setDepth(32);
  scena.input.keyboard?.once("keydown-ENTER", zavri);

  if (!chceOmezitPohyb()) {
    scena.tweens.add({ targets: [okno, tlacitko], scale: { from: 0.8, to: 1 }, duration: 220, ease: "Back.out" });
  }
}
