// Úvodní obrazovka: titulní strana novin, Tečka v komiksovém okénku (dá se na ni ťukat),
// tlačítko Hrát a „menu dne“ s minihrami. V pozadí padají suroviny.
import * as Phaser from "phaser";
import { NAVRH, vycentrujKameru, viditelnaPlocha } from "../obrazovka";
import { BARVY, BARVY_TEXTU, PISMA } from "../styl";
import { nactiObrazkySurovin } from "../suroviny";
import { klicPromeny, nactiPromeny } from "../promeny";
import { klicTecky, nactiTecku } from "../tecka";
import { nactiJazyk, texty, ulozJazyk, type Jazyk, type Texty } from "../texty/jazyk";
import { vytvorBublinu } from "../ui/bublina";
import { vytvorKartuHry } from "../ui/kartaHry";
import { spustPadajiciSuroviny } from "../ui/padajiciSuroviny";
import { chceOmezitPohyb } from "../ui/pristupnost";
import { vytvorTlacitko } from "../ui/tlacitko";

// Rozvržení obrazovky (návrh 720 × 960, viz obrazovka.ts)
const OKRAJ = 40;
const HLAVICKA = { horniLinka: 22, dolniLinka: 60, nazevY: 130, podtitulY: 192 };
const OKENKO = { stredY: 346, sirka: 600, vyska: 250, stin: 10 };
// Polohy v okénku se počítají od jeho středu
const TECKA = { velikost: 140, posunX: 90, posunY: 50, odStreduKHlave: 73 };
// bublina se musí vejít do okénka a končit nad hlavou Tečky, jinak by ocásek mířil dovnitř bubliny
const BUBLINA = { posunX: -40, posunY: -72, sirka: 520 };
const TUKNI_NA_ME = { posunX: -160, posunY: 75 };
const TLACITKO_HRAT_Y = 526;
// Karty miniher ve třech řadách po třech (karta má 180 × 98 px, viz kartaHry.ts);
// první řada je tak nízko, aby razítko HRAJ! nezasahovalo do nadpisu
const MENU = { nadpisY: 586, prvniRadaY: 670, sloupce: 3, rozestupX: 192, rozestupY: 108 };
const POD_HRAT = 50;     // „Tahle hra se ještě vaří“ – kousek pod tlačítkem Hrát
// Na vysokém okně (mobil, okno na výšku) zbývá dole místo: rozdělí se do mezer mezi částmi
// obrazovky, ať není všechno nalepené. Na širokém monitoru místo nezbývá a mezery zůstanou malé.
const NAVIC = { nejvic: 160, pocetMezer: 4 };

// Obrázky Tečky: velká v okénku (v klidu, když se raduje, když slaví) a malá na kartách miniher
const TECKA_KLID = klicTecky("ahoj", TECKA.velikost);
const TECKA_RADOST = klicTecky("radost", TECKA.velikost);
const TECKA_SLAVI = klicTecky("slavi", TECKA.velikost);
const VELIKOST_NA_KARTE = 96;

export class Uvod extends Phaser.Scene {
  private jazyk: Jazyk = nactiJazyk();
  private tecka!: Phaser.GameObjects.Image;
  private bublina?: Phaser.GameObjects.Container;
  private pocetTuknuti = 0;
  /** Mezera navíc mezi částmi obrazovky (px), když je okno vyšší než návrh */
  private navic = 0;

  constructor() {
    super("Uvod");
  }

  /** Načte obrázky dřív, než se obrazovka ukáže */
  preload() {
    nactiTecku(this, ["ahoj", "radost", "slavi"], TECKA.velikost);
    nactiPromeny(this, VELIKOST_NA_KARTE);
    nactiObrazkySurovin(this, 96);
  }

  /** Postaví obrazovku (spustí se po načtení a znovu po přepnutí jazyka) */
  create() {
    const t = texty(this.jazyk).uvod;
    this.pocetTuknuti = 0;

    vycentrujKameru(this, "nahore");   // obrazovka začíná hned nahoře (přání Niky), volné místo zbude dole
    const volno = Math.max(0, viditelnaPlocha(this).height - NAVRH.vyska);
    this.navic = Math.min(volno, NAVIC.nejvic) / NAVIC.pocetMezer;
    spustPadajiciSuroviny(this);   // první = úplně vzadu
    this.vytvorHlavicku(t.hlavicka, t.nazev, t.podtitul);
    this.vytvorOkenkoSTeckou(t);
    this.vytvorTlacitkoHrat(t);
    this.vytvorMenu(t);

    // přepínač jazyka vpravo v novinové hlavičce (mezi linkami, vedle řádku textu)
    const radekHlavicky = (HLAVICKA.horniLinka + HLAVICKA.dolniLinka) / 2;
    vytvorTlacitko(this, NAVRH.sirka - OKRAJ - 36, radekHlavicky, t.prepnoutJazyk, () => this.prepniJazyk(), {
      sirka: 72, vyska: 32, barva: BARVY.bila, barvaHover: BARVY.mata, barvaTextu: BARVY_TEXTU.inkoust,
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
    const { sirka, vyska, stin } = OKENKO;
    const stredY = OKENKO.stredY + this.navic;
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
    const tlacitko = vytvorTlacitko(this, NAVRH.sirka / 2, this.hratY(), t.hrat, hrat);
    if (!chceOmezitPohyb()) {
      this.tweens.add({ targets: tlacitko, scale: 1.06, duration: 700, yoyo: true, repeat: -1, ease: "Sine.inOut" });
    }
    this.input.keyboard?.on("keydown-ENTER", hrat);
  }

  /** „Dnes v menu“: nadpis mezi linkami a karty miniher */
  private vytvorMenu(t: Texty["uvod"]) {
    const W = NAVRH.sirka;
    const stred = W / 2;
    const nadpisY = MENU.nadpisY + 3 * this.navic;
    const nadpis = this.add.text(stred, nadpisY, t.menu, {
      fontFamily: PISMA.nadpis, fontStyle: "900", fontSize: "26px", color: BARVY_TEXTU.inkoust, letterSpacing: 3,
      backgroundColor: BARVY_TEXTU.papir, padding: { x: 14, y: 0 },
    }).setOrigin(0.5);
    // linka za nadpisem – nadpis má barvu papíru, takže linku uprostřed „přeruší“
    this.add.graphics().lineStyle(3, BARVY.inkoust).lineBetween(OKRAJ, nadpisY, W - OKRAJ, nadpisY);
    nadpis.setDepth(1);

    const karty = [
      { nazev: t.hry.hrnec, promena: "hrnec", odemcena: true, akce: () => this.scene.start("Hrnec") },
      { nazev: t.hry.chnap, promena: "miska", odemcena: true, akce: () => this.scene.start("Chnap") },
      { nazev: t.hry.housenka, promena: "olizuje", odemcena: true, akce: () => this.scene.start("Housenka") },
      { nazev: t.hry.aha, promena: "zarovka", odemcena: true, akce: () => this.scene.start("Aha") },
      { nazev: t.hry.trh, promena: "mince", odemcena: true, akce: () => this.scene.start("Cink") },
      { nazev: t.hry.krup, promena: "talir", odemcena: true, akce: () => this.scene.start("Krup") },
      { nazev: t.hry.fakt, promena: "lupa", odemcena: true, akce: () => this.scene.start("Fakt") },
      { nazev: t.hry.sust, promena: "kvetinac", odemcena: true, akce: () => this.scene.start("Sust") },
      { nazev: t.hry.halo, promena: "zvonek", odemcena: true, akce: () => this.scene.start("Halo") },
    ] as const;
    karty.forEach((karta, i) => {
      // na kartě je jen Tečka proměněná ve věc z té hry (přání Niky 2026-12-29)
      const sloupec = i % MENU.sloupce;
      const x = stred + (sloupec - (MENU.sloupce - 1) / 2) * MENU.rozestupX;
      const y = MENU.prvniRadaY + 4 * this.navic + Math.floor(i / MENU.sloupce) * MENU.rozestupY;
      const stitek = karta.odemcena ? t.stitekHraj : t.stitekBrzy;
      vytvorKartuHry(this, x, y, {
        nazev: karta.nazev, odemcena: karta.odemcena, stitek,
        promena: klicPromeny(karta.promena, VELIKOST_NA_KARTE),
      }, karta.odemcena ? karta.akce : () => this.ukazHlasku(t.zamceno));   // zamčená hra jen řekne „Brzy!“
    });
  }

  /** Kde je tlačítko Hrát (pod okénkem, na vysokém okně s mezerou navíc) */
  private hratY(): number {
    return TLACITKO_HRAT_Y + 2 * this.navic;
  }

  /** Přepne češtinu ↔ angličtinu a postaví obrazovku znovu */
  private prepniJazyk() {
    this.jazyk = this.jazyk === "cs" ? "en" : "cs";
    ulozJazyk(this.jazyk);
    this.scene.restart();
  }

  /** Krátká hláška dole (jako „toast“ v appce), po 2,5 s zmizí */
  private ukazHlasku(text: string) {
    const hlaska = this.add.text(NAVRH.sirka / 2, this.hratY() + POD_HRAT, text, {
      fontFamily: PISMA.text, fontStyle: "700", fontSize: "22px", color: BARVY_TEXTU.bila,
      backgroundColor: BARVY_TEXTU.tmavePozadi, padding: { x: 18, y: 10 },
    }).setOrigin(0.5).setDepth(10);
    this.time.delayedCall(2500, () => hlaska.destroy());
  }
}
