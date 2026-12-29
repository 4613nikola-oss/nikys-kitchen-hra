// Úvodní obrazovka: titulní strana novin, Tečka v komiksovém okénku (dá se na ni ťukat),
// tlačítko Hrát a „menu dne“ s minihrami. V pozadí padají suroviny.
import * as Phaser from "phaser";
import { NAVRH, vycentrujKameru } from "../obrazovka";
import { klicIkony, nactiIkony } from "../ikony";
import { BARVY, BARVY_TEXTU, PISMA } from "../styl";
import { klicSuroviny, nactiObrazkySurovin } from "../suroviny";
import { klicTecky, nactiTecku } from "../tecka";
import { nactiJazyk, texty, ulozJazyk, type Jazyk, type Texty } from "../texty/jazyk";
import { vytvorBublinu } from "../ui/bublina";
import { vytvorKartuHry } from "../ui/kartaHry";
import { spustPadajiciSuroviny } from "../ui/padajiciSuroviny";
import { chceOmezitPohyb } from "../ui/pristupnost";
import { vytvorTlacitko } from "../ui/tlacitko";

// Rozvržení obrazovky (návrh 720 × 960, viz obrazovka.ts)
const OKRAJ = 40;
const HLAVICKA = { horniLinka: 60, dolniLinka: 98, nazevY: 180, podtitulY: 250 };
const OKENKO = { stredY: 470, sirka: 600, vyska: 330, stin: 10 };
// Polohy v okénku se počítají od jeho středu
const TECKA = { velikost: 220, posunX: 60, posunY: 60, odStreduKHlave: 112 };
const BUBLINA = { posunX: -40, posunY: -105, sirka: 460 };
const TUKNI_NA_ME = { posunX: -150, posunY: 95 };
const TLACITKO_HRAT_Y = 700;
const MENU = { nadpisY: 792, kartyY: 880, rozestup: 164 };

// Obrázky Tečky: velká v okénku (v klidu, když se raduje, když slaví) a malá na kartě Hrnce
const TECKA_KLID = klicTecky("ahoj", TECKA.velikost);
const TECKA_RADOST = klicTecky("radost", TECKA.velikost);
const TECKA_SLAVI = klicTecky("slavi", TECKA.velikost);
const VELIKOST_NA_KARTE = 96;
const TECKA_VARI = klicTecky("vari", VELIKOST_NA_KARTE);
const MINCE = klicIkony("mince", VELIKOST_NA_KARTE);

export class Uvod extends Phaser.Scene {
  private jazyk: Jazyk = nactiJazyk();
  private tecka!: Phaser.GameObjects.Image;
  private bublina?: Phaser.GameObjects.Container;
  private pocetTuknuti = 0;

  constructor() {
    super("Uvod");
  }

  /** Načte obrázky dřív, než se obrazovka ukáže */
  preload() {
    nactiTecku(this, ["ahoj", "radost", "slavi"], TECKA.velikost);
    nactiTecku(this, ["vari"], VELIKOST_NA_KARTE);
    nactiObrazkySurovin(this, 96);
    nactiIkony(this, ["mince"], VELIKOST_NA_KARTE);
  }

  /** Postaví obrazovku (spustí se po načtení a znovu po přepnutí jazyka) */
  create() {
    const t = texty(this.jazyk).uvod;
    this.pocetTuknuti = 0;

    vycentrujKameru(this);
    spustPadajiciSuroviny(this);   // první = úplně vzadu
    this.vytvorHlavicku(t.hlavicka, t.nazev, t.podtitul);
    this.vytvorOkenkoSTeckou(t);
    this.vytvorTlacitkoHrat(t);
    this.vytvorMenu(t);

    // přepínač jazyka v pravém horním rohu, nad novinovou hlavičkou
    vytvorTlacitko(this, NAVRH.sirka - OKRAJ - 36, 28, t.prepnoutJazyk, () => this.prepniJazyk(), {
      sirka: 72, vyska: 40, barva: BARVY.bila, barvaHover: BARVY.mata, barvaTextu: BARVY_TEXTU.inkoust,
    });
  }

  /** Hlavička jako noviny: linka, řádek s textem, linka, velký titulek a podtitul */
  private vytvorHlavicku(radek: string, nazev: string, podtitul: string) {
    const W = NAVRH.sirka;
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

  /** Žluté komiksové okénko, v něm Tečka (dá se na ni ťuknout) a bublina nad ní */
  private vytvorOkenkoSTeckou(t: Texty["uvod"]) {
    const stred = NAVRH.sirka / 2;
    const { stredY, sirka, vyska, stin } = OKENKO;
    this.add.rectangle(stred + stin, stredY + stin, sirka, vyska, BARVY.inkoust);
    this.add.rectangle(stred, stredY, sirka, vyska, BARVY.horcice).setStrokeStyle(5, BARVY.inkoust);

    // Tečka je v „krabičce“ (container): krabička se pohupuje, Tečka v ní skáče a točí se.
    // Kdyby obojí dělal jeden objekt, animace by se praly.
    const krabicka = this.add.container(stred + TECKA.posunX, stredY + TECKA.posunY);
    this.tecka = this.add.image(0, 0, TECKA_KLID).setInteractive({ useHandCursor: true });
    krabicka.add(this.tecka);
    if (!chceOmezitPohyb()) {
      this.tweens.add({ targets: krabicka, y: krabicka.y - 12, duration: 1400, yoyo: true, repeat: -1, ease: "Sine.inOut" });
    }

    const napoveda = this.add.text(stred + TUKNI_NA_ME.posunX, stredY + TUKNI_NA_ME.posunY, t.tukniNaMe.toUpperCase(), {
      fontFamily: PISMA.komiks, fontSize: "28px", color: BARVY_TEXTU.inkoust,
    }).setOrigin(0.5).setAngle(-6);

    const nadHlavou = { x: krabicka.x, y: krabicka.y - TECKA.odStreduKHlave };
    const ukazBublinu = (text: string) => {
      this.bublina?.destroy();
      this.bublina = vytvorBublinu(this, stred + BUBLINA.posunX, stredY + BUBLINA.posunY, text, nadHlavou, BUBLINA.sirka);
      if (!chceOmezitPohyb()) {
        this.tweens.add({ targets: this.bublina, scale: { from: 0.85, to: 1 }, duration: 160, ease: "Back.out" });
      }
    };
    ukazBublinu(t.hlasky[0]);

    this.tecka.on("pointerup", () => {
      napoveda.setVisible(false);
      // hlášky jdou popořadě; po poslední se Tečka zatočí a začíná se znovu od druhé
      this.pocetTuknuti++;
      const poradi = this.pocetTuknuti % t.hlasky.length;
      if (poradi === 0) {
        ukazBublinu(t.toceni);
        this.teckaSeZatoci();
      } else {
        ukazBublinu(t.hlasky[poradi]);
        this.teckaPoskoci();
      }
    });
  }

  /** Tečka se zaraduje a poskočí */
  private teckaPoskoci() {
    this.tecka.setTexture(TECKA_RADOST);
    if (!chceOmezitPohyb()) {
      this.tweens.add({ targets: this.tecka, y: -40, duration: 180, yoyo: true, ease: "Quad.out" });
    }
    this.time.delayedCall(900, () => this.tecka.setTexture(TECKA_KLID));
  }

  /** Odměna za vytrvalé ťukání: Tečka slaví a dvakrát se otočí */
  private teckaSeZatoci() {
    this.tecka.setTexture(TECKA_SLAVI);
    if (!chceOmezitPohyb()) {
      this.tweens.add({ targets: this.tecka, angle: 720, duration: 900, ease: "Cubic.inOut", onComplete: () => this.tecka.setAngle(0) });
    }
    this.time.delayedCall(1400, () => this.tecka.setTexture(TECKA_KLID));
  }

  /** Velké tlačítko Hrát, které jemně „dýchá“, aby se na něj chtělo kliknout */
  private vytvorTlacitkoHrat(t: Texty["uvod"]) {
    const hrat = () => this.scene.start("Hrnec");
    const tlacitko = vytvorTlacitko(this, NAVRH.sirka / 2, TLACITKO_HRAT_Y, t.hrat, hrat);
    if (!chceOmezitPohyb()) {
      this.tweens.add({ targets: tlacitko, scale: 1.06, duration: 700, yoyo: true, repeat: -1, ease: "Sine.inOut" });
    }
    this.input.keyboard?.on("keydown-ENTER", hrat);
  }

  /** „Dnes v menu“: nadpis mezi linkami a tři karty miniher */
  private vytvorMenu(t: Texty["uvod"]) {
    const W = NAVRH.sirka;
    const stred = W / 2;
    const nadpis = this.add.text(stred, MENU.nadpisY, t.menu, {
      fontFamily: PISMA.nadpis, fontStyle: "900", fontSize: "26px", color: BARVY_TEXTU.inkoust, letterSpacing: 3,
      backgroundColor: BARVY_TEXTU.papir, padding: { x: 14, y: 0 },
    }).setOrigin(0.5);
    // linka za nadpisem – nadpis má barvu papíru, takže linku uprostřed „přeruší“
    this.add.graphics().lineStyle(3, BARVY.inkoust).lineBetween(OKRAJ, MENU.nadpisY, W - OKRAJ, MENU.nadpisY);
    nadpis.setDepth(1);

    const zamceno = () => this.ukazHlasku(t.zamceno);
    const karty = [
      { nazev: t.hry.hrnec, obrazek: TECKA_VARI, odemcena: true, akce: () => this.scene.start("Hrnec") },
      { nazev: t.hry.chnap, obrazek: klicSuroviny("citron"), odemcena: true, akce: () => this.scene.start("Chnap") },
      { nazev: t.hry.housenka, obrazek: klicSuroviny("jahoda"), odemcena: true, akce: () => this.scene.start("Housenka") },
      { nazev: t.hry.trh, obrazek: MINCE, odemcena: false, akce: zamceno },
    ];
    karty.forEach((karta, i) => {
      const x = stred + (i - (karty.length - 1) / 2) * MENU.rozestup;
      const stitek = karta.odemcena ? t.stitekHraj : t.stitekBrzy;
      vytvorKartuHry(this, x, MENU.kartyY, { ...karta, stitek }, karta.akce);
    });
  }

  /** Přepne češtinu ↔ angličtinu a postaví obrazovku znovu */
  private prepniJazyk() {
    this.jazyk = this.jazyk === "cs" ? "en" : "cs";
    ulozJazyk(this.jazyk);
    this.scene.restart();
  }

  /** Krátká hláška dole (jako „toast“ v appce), po 2,5 s zmizí */
  private ukazHlasku(text: string) {
    const hlaska = this.add.text(NAVRH.sirka / 2, TLACITKO_HRAT_Y + 50, text, {
      fontFamily: PISMA.text, fontStyle: "700", fontSize: "22px", color: BARVY_TEXTU.bila,
      backgroundColor: BARVY_TEXTU.tmavePozadi, padding: { x: 18, y: 10 },
    }).setOrigin(0.5).setDepth(10);
    this.time.delayedCall(2500, () => hlaska.destroy());
  }
}
