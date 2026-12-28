// Návod k minihře: okno s nadpisem a čtyřmi kroky, u každého obrázek.
// Napoprvé se ukáže samo (pamatuje si to prohlížeč – každá hra pod svým klíčem),
// pak jen přes tlačítko „?“. Kroky a obrázky dodá každá hra sama.
import * as Phaser from "phaser";
import { pridejZtmaveni, viditelnaPlocha } from "../obrazovka";
import { BARVY, BARVY_TEXTU, PISMA } from "../styl";
import { chceOmezitPohyb } from "./pristupnost";
import { vytvorTlacitko } from "./tlacitko";

const KARTA = { sirka: 640, vyska: 760, stin: 10 };
const KROKY = { prvniY: -200, rozestup: 125, obrazekX: -240, textX: -170, sirkaTextu: 440 };

/** Jeden krok návodu: obrázek vlevo (nakreslí se v bodě 0, 0 – okno ho samo posune) a text vpravo */
export interface KrokNavodu {
  obrazek: () => Phaser.GameObjects.Components.Transform & Phaser.GameObjects.GameObject;
  text: string;
}

export interface Navod {
  /** Pod tímhle klíčem si prohlížeč pamatuje, že hráč návod viděl (např. „hra-hrnec-navod-videno“) */
  klicUlozeni: string;
  nadpis: string;
  kroky: KrokNavodu[];
  zacit: string;
}

/** Viděl už hráč návod? (v soukromém okně bez úložiště bereme, že ne) */
export function navodUzVidel(klicUlozeni: string): boolean {
  try { return localStorage.getItem(klicUlozeni) === "ano"; } catch { return false; }
}

function zapamatujSiNavod(klicUlozeni: string) {
  try { localStorage.setItem(klicUlozeni, "ano"); } catch { /* nevadí, ukáže se příště znovu */ }
}

export function ukazNavod(scena: Phaser.Scene, navod: Navod, poZavreni: () => void) {
  // okno je uprostřed toho, co je právě vidět (na vysokém mobilu i níž než návrh hry)
  const plocha = viditelnaPlocha(scena);
  const stred = { x: plocha.centerX, y: plocha.centerY };
  const ztmaveni = pridejZtmaveni(scena, BARVY.inkoust, 0.6).setInteractive().setDepth(30);

  const prvky: Phaser.GameObjects.GameObject[] = [
    scena.add.rectangle(KARTA.stin, KARTA.stin, KARTA.sirka, KARTA.vyska, BARVY.inkoust).setRounded(24),
    scena.add.rectangle(0, 0, KARTA.sirka, KARTA.vyska, BARVY.papir).setRounded(24).setStrokeStyle(5, BARVY.inkoust),
    scena.add.text(0, -KARTA.vyska / 2 + 60, navod.nadpis, {
      fontFamily: PISMA.nadpis, fontStyle: "900", fontSize: "48px", color: BARVY_TEXTU.zelena,
    }).setOrigin(0.5),
  ];

  navod.kroky.forEach((krok, i) => {
    const y = KROKY.prvniY + i * KROKY.rozestup;
    prvky.push(krok.obrazek().setPosition(KROKY.obrazekX, y));
    prvky.push(scena.add.text(KROKY.textX, y, krok.text, {
      fontFamily: PISMA.text, fontStyle: "700", fontSize: "24px", color: BARVY_TEXTU.inkoust,
      wordWrap: { width: KROKY.sirkaTextu }, lineSpacing: 4,
    }).setOrigin(0, 0.5));
  });

  const okno = scena.add.container(stred.x, stred.y, prvky).setDepth(31);
  let zavreno = false;
  const zavri = () => {
    if (zavreno) return;   // tlačítko i Enter – zavřít jen jednou
    zavreno = true;
    zapamatujSiNavod(navod.klicUlozeni);
    ztmaveni.destroy();
    okno.destroy();
    tlacitko.destroy();
    poZavreni();
  };
  const tlacitko = vytvorTlacitko(scena, stred.x, stred.y + KARTA.vyska / 2 - 80, navod.zacit, zavri, { sirka: 300 }).setDepth(32);
  scena.input.keyboard?.once("keydown-ENTER", zavri);

  if (!chceOmezitPohyb()) {
    scena.tweens.add({ targets: [okno, tlacitko], scale: { from: 0.8, to: 1 }, duration: 220, ease: "Back.out" });
  }
}
