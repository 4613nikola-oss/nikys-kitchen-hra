// Úvodní obrazovka: titulní strana novin, Tečka v komiksovém okénku, tlačítko Hrát.
import * as Phaser from "phaser";
import { BARVY, BARVY_TEXTU, PISMA } from "../styl";
import { nactiJazyk, texty, ulozJazyk, type Jazyk } from "../texty/jazyk";
import { vytvorBublinu } from "../ui/bublina";
import { chceOmezitPohyb } from "../ui/pristupnost";
import { vytvorTlacitko } from "../ui/tlacitko";

// Rozvržení obrazovky (hra má 720 × 960, viz main.ts)
const OKRAJ = 40;
const HLAVICKA = { horniLinka: 60, dolniLinka: 98, nazevY: 180, podtitulY: 250 };
const OKENKO = { stredY: 520, sirka: 600, vyska: 420, stin: 10 };
// Polohy v okénku se počítají od jeho středu
const TECKA = { posunX: 40, posunY: 85, odStreduKHlave: 112 };  // obrázek má 260 × 260
const BUBLINA = { posunX: -40, posunY: -120, sirka: 460 };

export class Uvod extends Phaser.Scene {
  private jazyk: Jazyk = nactiJazyk();

  constructor() {
    super("Uvod");
  }

  /** Načte obrázky dřív, než se obrazovka ukáže */
  preload() {
    this.load.svg("tecka-ahoj", "obrazky/tecka/ahoj.svg", { width: 260, height: 260 });
  }

  /** Postaví obrazovku (spustí se jednou, po načtení) */
  create() {
    const t = texty(this.jazyk).uvod;
    const stred = this.scale.width / 2;

    this.vytvorHlavicku(t.hlavicka, t.nazev, t.podtitul);
    this.vytvorOkenkoSTeckou(t.bublina);

    const hrat = () => this.ukazHlasku(t.pripravujeme);
    vytvorTlacitko(this, stred, 830, t.hrat, hrat);
    this.input.keyboard?.on("keydown-ENTER", hrat);

    // přepínač jazyka v pravém horním rohu, nad novinovou hlavičkou
    vytvorTlacitko(this, this.scale.width - OKRAJ - 36, 28, t.prepnoutJazyk, () => this.prepniJazyk(), {
      sirka: 72, vyska: 40, barva: BARVY.bila, barvaHover: BARVY.mata, barvaTextu: BARVY_TEXTU.inkoust,
    });
  }

  /** Hlavička jako noviny: linka, řádek s textem, linka, velký titulek a podtitul */
  private vytvorHlavicku(radek: string, nazev: string, podtitul: string) {
    const W = this.scale.width;
    const { horniLinka, dolniLinka, nazevY, podtitulY } = HLAVICKA;
    this.add.graphics().lineStyle(3, BARVY.inkoust)
      .lineBetween(OKRAJ, horniLinka, W - OKRAJ, horniLinka)
      .lineBetween(OKRAJ, dolniLinka, W - OKRAJ, dolniLinka);
    this.add.text(W / 2, (horniLinka + dolniLinka) / 2, radek, {
      fontFamily: PISMA.text, fontStyle: "700", fontSize: "16px", color: BARVY_TEXTU.inkoust, letterSpacing: 2,
    }).setOrigin(0.5);
    this.add.text(W / 2, nazevY, nazev, {
      fontFamily: PISMA.nadpis, fontStyle: "900", fontSize: "88px", color: BARVY_TEXTU.zelena,
    }).setOrigin(0.5);
    this.add.text(W / 2, podtitulY, podtitul, {
      fontFamily: PISMA.nadpis, fontStyle: "italic", fontSize: "28px", color: BARVY_TEXTU.tlumeny,
    }).setOrigin(0.5);
  }

  /** Žluté komiksové okénko s tmavým obrysem a stínem, v něm Tečka a bublina */
  private vytvorOkenkoSTeckou(textBubliny: string) {
    const stred = this.scale.width / 2;
    const { stredY, sirka, vyska, stin } = OKENKO;
    this.add.rectangle(stred + stin, stredY + stin, sirka, vyska, BARVY.inkoust);
    this.add.rectangle(stred, stredY, sirka, vyska, BARVY.horcice).setStrokeStyle(5, BARVY.inkoust);

    // Tečka dole uprostřed okénka, bublina nad ní, ocásek míří na její hlavu
    const tecka = this.add.image(stred + TECKA.posunX, stredY + TECKA.posunY, "tecka-ahoj");
    if (!chceOmezitPohyb()) {
      this.tweens.add({ targets: tecka, y: tecka.y - 15, duration: 1400, yoyo: true, repeat: -1, ease: "Sine.inOut" });
    }
    const nadHlavou = { x: tecka.x, y: tecka.y - TECKA.odStreduKHlave };
    vytvorBublinu(this, stred + BUBLINA.posunX, stredY + BUBLINA.posunY, textBubliny, nadHlavou, BUBLINA.sirka);
  }

  /** Přepne češtinu ↔ angličtinu a postaví obrazovku znovu */
  private prepniJazyk() {
    this.jazyk = this.jazyk === "cs" ? "en" : "cs";
    ulozJazyk(this.jazyk);
    this.scene.restart();
  }

  /** Krátká hláška dole (jako „toast“ v appce), po 2,5 s zmizí */
  private ukazHlasku(text: string) {
    const hlaska = this.add.text(this.scale.width / 2, 910, text, {
      fontFamily: PISMA.text, fontStyle: "700", fontSize: "22px", color: BARVY_TEXTU.bila,
      backgroundColor: "#1f1d1a", padding: { x: 18, y: 10 },
    }).setOrigin(0.5);
    this.time.delayedCall(2500, () => hlaska.destroy());
  }
}
